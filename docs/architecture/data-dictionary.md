# Physical data dictionary

F001–F011 and F020–F021 / application 0.14.0. This describes implemented persistence. The [domain model](domain-model.md) also covers future concepts. Drizzle manages migration bookkeeping separately. Paths below use the default configuration unless overridden. Source entry points are in the [repository map](../REPO_MAP.md).

## `app_metadata` and `auditColumns()`

`src/persistence/schema/app-metadata.ts` spreads `auditColumns()` from `schema/common.ts`. The migration stores identifiers as **text**, with UUIDv4 generation in the ORM, not a PostgreSQL UUID column/default. Restore validates UUIDv4 format.

| SQL field    | Drizzle property/type                        | Default and constraint                                             |
| ------------ | -------------------------------------------- | ------------------------------------------------------------------ |
| `id`         | `id`, text                                   | Primary key, non-null; ORM `$defaultFn` uses `crypto.randomUUID()` |
| `created_at` | `createdAt`, timestamp with time zone / Date | Non-null, SQL `now()`                                              |
| `updated_at` | `updatedAt`, timestamp with time zone / Date | Non-null, SQL `now()`; ORM `$onUpdate` supplies Date on update     |
| `created_by` | `createdBy`, text                            | Non-null, SQL default `local:sm`                                   |
| `updated_by` | `updatedBy`, text                            | Non-null, SQL default `local:sm`                                   |
| `key`        | `key`, text                                  | Non-null, unique (`app_metadata_key_unique`)                       |
| `value`      | `value`, JSONB                               | Non-null; application validates against the schema for its key     |

Timestamps represent UTC instants and serialize as ISO strings (`Z`) in generated API responses. `$onUpdate` is an ORM hook, not a SQL trigger; raw SQL must maintain audit fields. Diagnostic conflict updates explicitly use SQL `now()` and the resolved actor. Actor precedence is trimmed explicit internal value, then `AZUSA_ACTOR_ID`, then `local:sm`; HTTP bodies cannot set actor. Creation identity/timestamps survive updates.

| Key                     | `value` payload                                                                                                           | Write semantics                                                                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `foundation.init`       | `schemaVersion` (`0000_foundation_init`), `appVersion` (`0.14.0` for new rows), `initializedAt` ISO datetime | Insert only if absent after migration. Upgrades preserve the whole original row. The seed label remains constant across migrations. |
| `local_operator_member_id` | `memberId` (Member ID) | Written after explicit selection of an active Member and removed on unlink. The JSON value has no foreign key. The service detects missing or archived Members on read. |
| `diagnostic.last_check` | `note` nonempty string up to 280 characters, `checkCount` nonnegative integer, `checkedAt` ISO datetime                   | Strict request trims note, defaults to `Manual diagnostic check`; blank/unknown fields rejected. First count 1; SQL-side increment on subsequent writes preserves ID/creation audit. |

`AppMetadataEntrySchema` ties key to payload. `app_metadata` can contain only foundation metadata in a fresh cluster; the diagnostic row appears after a manual check. Health is a derived response, not an extra persisted table.

## F002 organization and cadence tables

All ten tables include the shared audit columns above. Date fields below are inclusive ISO calendar dates (`YYYY-MM-DD`) stored as text without a time zone. SQL checks enforce date shape and ordered ranges. Domain validation checks actual calendar dates and business rules. Every F002 foreign key uses `ON DELETE RESTRICT`.

| Table | Columns besides shared audit columns | Constraints and meaning |
| --- | --- | --- |
| `trains` | `name`, `record_status` | ART name is nonblank and case-insensitively unique. |
| `teams` | `train_id`, `name`, `hours_per_day` (default 8), `sprint_offset_workdays` (default 0), `record_status`, and the F004 settings below | Nonblank name unique per ART. Offset is −1, 0, or +1 weekday. Workday limits are documented under F004 below. |
| `members` | `location_id`, `full_name`, `nickname` (default empty), `initials`, `role`, `fte_factor` (default 1), `avatar_color` (default `#2F62C8`), `record_status` | Nonblank name, 1–4 trimmed initials, six-digit hex color, and FTE greater than 0 up to 1. Roles are Admin, RTE, SM, PO, and Team member. |
| `member_team_assignments` | `member_id`, `team_id`, `start_date`, nullable `end_date` | Partial unique index allows one open-ended row per Member. Services maintain date-resolved, non-overlapping history. |
| `pis` | `train_id`, `name`, `start_date`, `end_date`, `lifecycle_status` (default `planning`), `record_status` | Nonblank name unique per ART. Lifecycle permits `planning`, `in_progress`, and `closed`. Services check cadence overlaps. |
| `iterations` | `pi_id`, `name`, `kind` (default `development`), `start_date`, `end_date`, `record_status` (default `active`) | Nonblank name unique per PI. Kind is `development` or `ip`. Services check weekday boundaries, PI containment, and overlap. Archiving preserves the Sprint and its references. |
| `locations` | `code`, `name`, `country_code`, nullable `subdivision_code`, `time_zone`, `calendar_source`, nullable `last_refreshed_at`, `seeded_years` (JSON array, default empty), nullable `library_seed_cutoff_date`, `record_status` | Immutable unique nonblank code, nonblank name, two uppercase country letters, and optional one-to-three-character uppercase alphanumeric subdivision. The application normalizes IANA zones and validates subdivisions. Refresh time is an instant. |
| `holidays` | `location_id`, `date`, `name`, `portion` (default `full`), `source` (default `library`), `confirmed` (default true) | Nonblank name. Portion is `full` or `half`. Source is `library`, `company`, or `manual`. `holidays_library_identity_unique` constrains `(location_id, date, name)` only for library rows. |
| `absence_types` | `code`, `name`, `color`, `affects_capacity` | Nonblank unique code, nonblank name, and six-digit hex color. |
| `absences` | `member_id`, `absence_type_id`, `date`, `portion` (default `full`), `planned` (default true), `status` (default `active`), nullable `extra_hours`, nullable `note` | Portion is `full`, `am`, or `pm`. Status is `active` or `cancelled`. `extra_hours` is a deprecated legacy field. F005 preserves stored values, excludes them from capacity, and rejects new non-null `extraHours` submissions. Services reject overlapping active capacity-reducing absences on the same Member and date. |

Name and code uniqueness above uses `lower(trim(...))` where specified, including the scoped Team, PI, and Iteration names and the Location and Absence Type codes. The SQL checks constrain `record_status` to `active` or `archived`, with `active` as the default. PI lifecycle and archival are independent. `TeamIterationSchedule` derives Team boundaries from the canonical Iteration and the Team offset by counting Mon–Fri weekdays. It has no table.

### Holiday and reference seeding

- `runMigrations()` fills missing default Locations and Absence Types by code, then seeds each Location's missing years. The year set is the server-local year minus one through plus two, union 2026–2028. `seeded_years` records completed years even when no eligible holidays are returned. Library inserts and seed tracking commit together. Startup leaves recorded years and existing reference edits intact.
- `date-holidays` 3.39.2 supplies public and bank holidays offline. Karnataka (`IN`/`KA`) is supported by that version. If the seed probe yields no regional calendar, the default falls back to country-level India and records `Public holidays, IN` with no subdivision. Islamic/Hijri rule strings set `confirmed = false`.
- Company and manual rows suppress library rows for the same Location and date when resolving effective holidays. Jurisdiction edits replace only library holidays from the server-local edit date onward. The stored `library_seed_cutoff_date` keeps later seeding from applying that jurisdiction to earlier dates. Operational refresh follows the F005 rules below.

## F003 category and allocation tables

Both tables include shared audit columns. All foreign keys use `ON DELETE RESTRICT`.

| Table | Columns and constraints |
| --- | --- |
| `categories` | `train_id` references `trains.id`. `name` and `short_label` are nonempty text. `color` is six-digit hex. `kind` is `development` or `overhead`. Nullable `semantic_role` and `default_pct` are governed by the kind check below. `sort_order` is a nonnegative integer, default `0`, scoped to ART and kind. `record_status` is `active` (default) or `archived`. |
| `team_category_allocations` | `team_id`, `pi_id`, and `category_id` form a unique tuple with restricted foreign keys. `override_pct` is an integer in 0–100. Rows store explicit PI percentages, including `0`. |
| `team_category_defaults` | Unique by Team and category. `override_pct` is an integer in 0–100. An absent Team default uses the ART default when seeding or resetting a PI. |

`categories_kind_fields_valid` explicitly checks that development rows have non-null `semantic_role` (`feature`, `maintenance_bugs`, or `standard`) and non-null integer `default_pct` from 0 to 100. Overhead rows require both fields to be null. Names are unique per ART using `lower(trim(name))`. The partial unique index `categories_train_active_bugs_unique` permits at most one active `maintenance_bugs` row per ART. `categories_train_kind_sort_idx` covers ordered catalog reads by ART and kind. `team_cat_alloc_unique` also serves Team/PI lookups, and `team_cat_alloc_category_idx` serves reference checks by category. The application validates ART ownership and active development targets when writing overrides.

The application copies effective Team defaults at PI creation and when creating a Team for its active non-closed PIs. Migration `0005` fills missing rows in existing pairs without overwriting saved percentages. `TeamPiAllocationView` is derived from stored PI rows and the active catalog. Categories missing a stored PI row are shown at 0%, and a wholly empty pair is unconfigured. Reads never write allocations. Reset makes a new explicit copy from current defaults.

## F004 capacity settings and tables

| Table | Columns and constraints |
| --- | --- |
| `teams` | `deduction_mode` is `fixed_hours` (default) or `percent`. Workday hours range from 1 to 24 in half-hour steps. Seed velocity is nullable (0–1000). `planning_style` is `distributed` (default) or `owner`. `daily_standup_minutes` defaults to 15 and allows 0–120 in 15-minute steps. `velocity_rolling_window` defaults to four and allows 1–12. |
| `overhead_deductions` | Non-null `member_id`, `team_id`, `iteration_id`, and `category_id` form a unique tuple. `deducted_hours` is non-null double precision checked to 0–744 in 0.25-hour increments. `source` is non-null text checked against `pi_plan` (default, written by F004) and `sprint_adjusted` (reserved for F013). |
| `team_pi_velocity_overrides` | Non-null `team_id` and `pi_id` form a unique tuple. `velocity` is non-null double precision checked to 0–1000, in SP per development day. An absent row permits fallback. A stored zero is a valid override. |

Capacity records use shared audit columns and `ON DELETE RESTRICT` foreign keys to the named parent tables. The application validates Team and ART scope, membership, and category eligibility. Stored deduction hours stay fixed when the Team workday changes and are subtracted after FTE. The Team overhead defaults store independent nullable `fixed_hours_value` and `percent_value` per Team and category. `team_pi_capacity_reviews` stores a unique Team/PI/`post_fte_general_work` flag with nullable `dismissed_at`. The planner derives day equivalents from the current workday.

`TeamPiCapacityView` is a derived read model with Team/PI context, Team settings, per-Member and per-Iteration breakdowns, excluded Members, development-capacity and forecast totals, resolved velocity sources, category budgets, overhead summaries, and warnings. It combines the working plan with organization, availability, and the explicit PI allocation. It has no backing table.

## F005 operational calendar tables

The six new tables use the shared audit columns. Dates use inclusive ISO calendar dates. Durations on overtime, ceremonies, and meetings are integer minutes from 15 to 1440 in 15-minute increments.

| Table | Columns and constraints |
| --- | --- |
| `holidays` | F005 adds nullable `overrides_library_key`. Only a `manual` row can carry a nonblank stable library identity. At most one manual override targets a given key per Location. |
| `holiday_suppressions` | `location_id`, `library_source_key`, `original_date`, and `original_name`. Unique by Location and library key. Restoring removes the suppression. |
| `planned_overtime` | Unique by `member_id`, `date`, and `kind` (`planned` or `actual`). Stores integer minutes and an optional note. API edits address the row ID and preserve Member and kind. New or changed durations are 60–1440 minutes in 15-minute increments. The storage floor remains 15 for legacy rows. |
| `sprint_ceremonies` | `team_id`, `iteration_id`, `is_recurring_daily` (default false), nullable `date`, `name`, and `duration_minutes`. A Daily has no date and is unique per Team and Iteration. Other ceremonies require a date within the Team Sprint window. |
| `meetings` | `team_id`, `date`, `name`, `duration_minutes`, and `whole_team` (default true). Named-attendee meetings use the join table. |
| `meeting_attendees` | `meeting_id` and `member_id` form a unique pair. Deleting a meeting cascades to its attendee rows. Other F005 parent references restrict deletion. |
| `milestones` | `team_id`, `date`, `name`, and `scope` (currently `team` only). Milestones have no capacity effect. |

For a calendar window, the service loads holidays whose effective date or referenced source date lies in the window and loads suppressions by original date. Resolution precedes assignment and date filtering. Annual Holiday Management can filter its read by ART while keeping overrides and suppressions shared by Location.

`TeamSprintCalendarView` is the API contract name for the read model returned by `getTeamSprintCalendar`. The shared capacity engine derives its date window, ISO week spans, Member-day availability and development hours, holiday loss, Sprint totals, post-FTE overhead reconciliation, and optional commitment comparisons. The calendar service adds source records, catalog data, and read-only context. The view has no backing table.

## F021 member preferences

[`member_preferences`](../../src/persistence/schema/preferences.ts) has the shared ID and audit columns. Migration [`0007_preferences.sql`](../../src/persistence/migrations/0007_preferences.sql) adds the table. Profile edits reuse `members.full_name`, `nickname`, `initials`, and `avatar_color`.

| Column | Storage and constraints |
| --- | --- |
| `member_id` | Required unique Member reference. `ON DELETE CASCADE`. |
| `home_time_zone` | Required nonblank text. The service initializes it from the detected IANA zone or `UTC`. |
| `additional_time_zones` | Required JSONB array of at most two items. Defaults to `[]`. The service validates supported IANA zones and requires all clock zones to be distinct. |
| `week_starts_on` | Required text restricted to `monday` or `sunday`. Defaults to `monday`. |
| `startup_screen` | Required nonblank text. Defaults to `capacity`. Writes accept `capacity` and `calendar`. Existing unsupported values resolve to Capacity Planner. |
| `default_team_id` | Nullable indexed Team reference with `ON DELETE SET NULL`. The service checks that both the selected Team and its ART are active and derives the ART from the Team. |

## F006 Project & Feature Registry

[Registry schema](../../src/persistence/schema/registry.ts) and [migration `0008_project_feature_registry.sql`](../../src/persistence/migrations/0008_project_feature_registry.sql) add these tables in 0.8.0. Each table has audit timestamps and actors.

| Table | Fields and rules |
| --- | --- |
| `projects` | Shared ID, ART (`train_id`), name, optional description, and six-digit hex colour. Trimmed names are case-insensitively unique within an ART. The ART foreign key restricts deletion. |
| `feature_key_sequences` | ART primary key, nonnegative `last_number` counter defaulting to zero. The row survives Feature deletion and cascades when the ART is deleted. |
| `features` | Shared ID, ART, Project, owning Team, PI, key, name, optional description and ISO target date, and one of 16 colour tokens. Trimmed keys are case-insensitively unique within the ART. Foreign keys restrict parent deletion. The service enforces same-ART assignments and checks calendar dates. |
| `feature_estimate_revisions` | Shared ID, Feature reference, positive revision number unique within the Feature, positive `numeric(10,2)` value, unit (`days`, `weeks`, or `sp`), and optional note. Feature deletion cascades to its revisions. The service appends revisions and derives the Current High-Level Estimate from the highest revision number. |

Only the latest estimate revision can be edited. An edit preserves `revision_number`, `created_at`, and `created_by`. When `updated_at` differs from `created_at`, the read model exposes `updated_at` and `updated_by` as `editedAt` and `editedBy`. Both are `null` when the timestamps are equal. Earlier revisions are read-only.

## F007 work-item management

| Table or field | Stored data and constraints |
| --- | --- |
| `work_items` | Shared ID/audit columns and unique `WI-N` key. Required ART, Team, Project, Category, title, and type. Optional Feature, Owner, PI, Sprint, Milestone, and target date. Sprint requires PI. Owner is optional. Sizing takes 0, 1, 2, 3, 5, 8, 13, 20, or null. Commitment designation is committed, stretch, or unplanned. |
| `work_items` content and lifecycle | Story statement and Bug report fields are mutually exclusive by type. Both types share description and blocking fields. Active items require a State and have empty removal fields. Removed items require a nonblank reason and a null State. A nonnegative mutation version protects confirmation previews. Duplicate provenance is a boolean. The optional related source link uses `ON DELETE SET NULL`. |
| `work_item_key_sequences` | Singleton `global` scope with a nonnegative counter. Creation increments it atomically. Migration initializes it to zero. |
| `workflow_states` | Shared unique slug, name, colour, waiting/active/done type, and system-seed flag. |
| `workflows`, `workflow_state_order` | ART-owned Delivery and Bug workflows with target State and ordered State membership. State membership and positions are unique within each workflow. |
| `categories.workflow_id` | Restrictive workflow foreign key. Development categories require a workflow after backfill. Overhead categories have a null reference. |
| `work_item_checklist_templates` | Team, layout, list type (DoR or DoD), position, and text. |
| `work_item_checklist_items` | Work item, list type (AC, DoR, or DoD), position, text, template origin, and Not done / Done / N/A status. |
| `work_item_repro_steps`, `work_item_comments` | Ordered nonblank Bug repro steps and nonblank discussion entries with author and timestamps. |
| `tags`, `work_item_tags` | App-wide unique normalized Tag names and a composite work-item/Tag association. The Tag reference restricts deletion while attached. |
| `work_item_state_changes` | Append-only State transitions with actor and time. Flags distinguish Removed from workflow States. |
| `work_item_team_changes` | Append-only Team, ART, and Project transfers with actor and time. Historical parent references restrict deletion. The cleared Feature is retained as snapshot text. |
| `work_item_history_events` | Append-only event type, JSON payload, actor, and time. Type conversion payloads contain immutable snapshots of dropped data. |

Migration `0009` seeds the ten shared States and both workflows for existing ARTs. ART creation seeds both workflows for new ARTs, and category creation resolves Feature and Standard to Delivery and Maintenance Bugs to Bug. Owned checklist, repro, comment, history, and Tag-link rows cascade on permanent work-item deletion. The [F007 data model](../../specs/007-work-item-management/data-model.md) details field-level constraints and service validation.

## F008 Team Backlog

| Field or index | Storage and invariants |
| --- | --- |
| `work_items.backlog_rank` | `integer NOT NULL`, one persisted ordering spanning all items owned by a Team. Settled ranks are positive, normally spaced by 1024. Migration backfills by `created_at`, numeric `WI-N` key suffix, then `id` within each Team. |
| `work_items_team_backlog_rank_unique` | Unique B-tree index on `(team_id, backlog_rank)`, including Removed rows. Enforces one unique rank per Team. |
| `work_items_team_active_rank_idx` | B-tree index on `(team_id, is_removed, backlog_rank)` for active list reads. |

`rebalanceTeamBacklogRanks` in the [work-item store](../../src/application/work-items/work-item-store.ts) uses a Team-locked transaction with two raw SQL updates: assign distinct negative positions, then multiply by -1024 to restore positive gaps. No positive `CHECK` is imposed so the transient negative values are valid within that transaction. Existing item audit fields and `mutation_version` are preserved during rebalancing. Anchored moves validate the moved item and anchor mutation versions before computing rank. Creation, duplication, restoration, transfers, menu section moves, and modal/page Sprint changes allocate a bottom rank.

Sprint assignment continues to use `sprint_id` and `pi_id`. A changed Sprint resets Stretch (`commitment_type = committed`, `stretch_reason = NULL`) when applicable and records the planning change in existing History. Ended-Sprint sections, the Team-scoped started-Sprint guard, section counts, and flags are derived. Carry-over metadata is a read-model contract for F015 and introduces no persisted columns. See the [F008 data model](../../specs/008-team-backlog/data-model.md) and [ADR 0010](decisions/0010-team-backlog.md).

## F009 Team PI board and allocation

| Table | Identity and persisted values |
| --- | --- |
| `board_instances` | Unique by `view_type`, `team_id`, and `pi_id`. Both `team_pi_stories` and `team_pi_features` require a Team. |
| `board_placements` | One row per board instance, subject type and subject ID. Subjects are `work_item`, `buffer`, or `feature`. Stores `visual_lane_key`, Sprint-relative `x_px` (−232 to 1000) and nonnegative lane-relative `y_px`. The service validates board bounds and computes Feature spans. |
| `board_lane_layouts` | Unique by board instance and `lane_key`. Saved `height_px` ranges from 120 to 10000. Content may require a taller lane. |
| `buffers` | Internal ID, train, Team, iteration, category, optional holder member (`Unassigned` when null), title, optional note, `size_sp` (1–1000), status (`reserved` or `released`), and `mutation_version`. No work-item key or `project_id`. The placement alone identifies a presentation lane, including fallback `__team_buffers__`. |
| `feature_comments` | Feature ID, nonblank body up to 4000 characters, and creation/update audit fields. |
| `feature_history_events` | Feature ID, event type, summary, `payload_json`, `recorded_at`, and `recorded_by`. Events cover creation and changes to target date, Project, PI, Team, or details. |

Feature comments and history cascade on Feature deletion. Planned SP, Feature status, and horizontal spans are derived. See [ADR 0011](decisions/0011-team-pi-board-allocation.md).

## F010 Dependencies and delivery flow

| Table | Identity and persisted values |
| --- | --- |
| `work_item_dependencies` | Internal ID, `from_work_item_id` (predecessor) and `to_work_item_id` (successor), optional `name` (up to 160 characters), and optional `note` (up to 2000). The pair is unique, and a self-link is rejected. Both foreign keys cascade on work-item deletion. |
| `external_dependencies` | Internal ID, `train_id` (ART scope, `ON DELETE RESTRICT`), `title` (up to 160), `provider` (up to 120), optional `contact`, optional `expected_date` (`YYYY-MM-DD`), optional `landing_sprint_id` (`ON DELETE RESTRICT`), `status` (`upcoming` or `arrived`), optional `note`, and `mutation_version`. F011 adds `direction` (`predecessor` for incoming or `successor` for outgoing), `landing_sprint_manual` (true when the Sprint was set explicitly: by a tracker drag, by a create request that names a Landing Sprint, or before migration 0015; false when the Sprint is derived; setting or clearing the expected date resets it to false), and `last_arrived_at` (null for arrivals before migration 0015). Outgoing records must be `upcoming`. No work-item key, points, Project, Feature, or rank. |
| `work_item_external_dependencies` | Composite key of external dependency and consuming work item. Both foreign keys cascade on deletion. |

`board_placements.subject_type` also accepts `external_dependency` (a tracker) and `cross_team_mirror` (another Team's predecessor, keyed by the source work item ID). Both use lane key `__external_dependencies__`. Mirror rows are written only by board materialization. Timing, classification, line routes, and plan checks are derived. Links to Removed items are kept and still count in cycle checks. See [ADR 0012](decisions/0012-dependencies-delivery-flow.md).

## F011 Team PI brief

| Table | Identity and persisted values |
| --- | --- |
| `pi_objectives` | Internal ID, Team, PI, `text` (up to 280 characters), `commitment` (`committed` or `uncommitted`), `bv_planned` (1–10), `sort_order`, and `mutation_version`. `bv_actual` (0–10) and `scored_by` are reserved for F012 and stay null. |
| `pi_objective_features` | Composite key of objective and Feature. Both foreign keys cascade on deletion. |
| `confidence_votes` | Internal ID, Team, PI, `step`, `count_1` to `count_5`, `is_current`, and `recorded_at`. One current tally per Team, PI, and step; replaced tallies stay as history. No actor columns. |
| `vote_comments` | Internal ID, Team, PI, `step`, optional `score` (1–5), `text` (up to 1000), and `created_at`. No actor columns. |
| `risk_key_counters` | Composite key of Team and PI with `next_number`. Rows cascade when the Team or PI is deleted. |
| `risks` | Internal ID, `scope_type` (`team`; `art` is reserved), ART, Team, PI, `risk_key` (`R-NN`, unique per Team and PI), `title` (up to 200), optional `description` and `plan_text` (up to 4000 each), `roam_status` (`unroamed`, `resolved`, `owned`, `accepted`, or `mitigated`), optional owner, optional `due_sprint_id` or `due_date` (never both), optional `outcome` (`avoided` or `happened`), optional `outcome_note` (up to 500), and `mutation_version`. Deleting the owner clears the field. |
| `risk_links` | Internal ID, risk, `target_type` (`feature`, `work_item`, `internal_dependency`, `external_dependency`, or `iteration`), and `target_id`. Unique per risk and target. `target_id` has no foreign key; services remove invalid links. |
| `risk_history_events` | Internal ID, risk, `event_type`, `summary`, optional `payload_json`, and creation audit fields. |

F011 writes `step` as `draft`; `final` is reserved for F012. Objectives, votes, comments, and risks restrict deletion of their Team and PI; risks also restrict deletion of their ART and due Sprint. Risk links and history cascade when the risk is deleted. Vote averages, value totals, Feature spans, capacity, and dependency statuses are derived. See [ADR 0013](decisions/0013-team-pi-brief.md).

## Migration structures

- `src/persistence/migrations/0000_foundation_init.sql`: initial table and constraints.
- `src/persistence/migrations/0001_organization_cadence.sql` and `meta/0001_snapshot.json`: F002 tables, checks, foreign keys, indexes, and updated generation snapshot.
- `src/persistence/migrations/0002_work_categories_allocation.sql` and `meta/0002_snapshot.json`: F003 tables, checks, foreign keys, indexes, and generation snapshot.
- `src/persistence/migrations/0003_capacity_engine_planner.sql` and `meta/0003_snapshot.json`: F004 tables, Team capacity columns, legacy workday normalization, checks, foreign keys, indexes, and generation snapshot.
- `src/persistence/migrations/0004_team_calendar_availability.sql` and `meta/0004_snapshot.json`: F005 calendar tables and holiday override links, with existing absence rows and legacy `extra_hours` preserved.
- `src/persistence/migrations/0005_settings_m0_alignment.sql` and `meta/0005_snapshot.json`: Team configuration, defaults and review tables, PI allocation backfill, Training colour update, and overtime kind. Upgrade review seeding records `f020.capacity_review_seed` in `app_metadata`.
- `src/persistence/migrations/0006_sprint_archive.sql`: Adds Sprint archival status, defaulting existing rows to `active`.
- `src/persistence/migrations/0007_preferences.sql`: Adds Member preferences. Existing clusters start unlinked.
- `src/persistence/migrations/0008_project_feature_registry.sql`: Adds the four F006 registry tables and their constraints.
- `src/persistence/migrations/0009_work_item_management.sql` and `meta/0009_snapshot.json`: Adds the fourteen F007 tables, seeds canonical workflow data and the global counter, and backfills development-category workflow references.
- `src/persistence/migrations/0010_allow_unassigned_sprint_work_items.sql` and `meta/0010_snapshot.json`: Keeps the Sprint-to-PI constraint and allows a scheduled work item without an Owner.
- `src/persistence/migrations/0011_team_backlog_ranking.sql` and `meta/0011_snapshot.json`: Adds and deterministically backfills Team-scoped ranks, sets `NOT NULL`, and creates the Team/rank uniqueness and active-read indexes. Existing work-item IDs, fields, versions, and audit history are preserved.
- [Migration 0012](../../src/persistence/migrations/0012_team_pi_board_allocation.sql) and `meta/0012_snapshot.json` add the six F009 tables without rewriting existing items.
- [Migration 0013](../../src/persistence/migrations/0013_optional_buffer_holder.sql) and `meta/0013_snapshot.json` make `buffers.holder_member_id` nullable so Buffers can be unassigned while keeping the `ON DELETE RESTRICT` foreign key when a holder is assigned.
- [Migration 0014](../../src/persistence/migrations/0014_dependencies_delivery_flow.sql) and `meta/0014_snapshot.json` add the three F010 tables and widen the `board_placements` subject check without rewriting existing rows.
- [Migration 0015](../../src/persistence/migrations/0015_team_pi_brief.sql) and `meta/0015_snapshot.json` add the eight F011 tables and three `external_dependencies` columns. Existing records become incoming, and existing Landing Sprints are marked manual.
- `meta/_journal.json`: Drizzle migration tags and `when` timestamps; keep ordering metadata intact.
- `meta/0000_snapshot.json`: generation baseline, required for future schema diffs.
- `drizzle.__drizzle_migrations`: Drizzle-managed application history. Health reads applied rows/count and maps the latest `created_at` timestamp to the journal tag. Do not infer current migration state from the initial foundation record.

Schema changes require reviewed generated SQL and metadata, plus fresh and upgrade tests. Commitment and reporting tables belong to later features.

## Database-adjacent files

| Structure                                     | Fields, units, and purpose                                                                                                                                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<parent(dir)>/<basename(dir)>.azusa-lock`    | Sentinel derived from the canonical database path (shared across symlinks/junctions, including missing database leaves) and passed to `proper-lockfile`; not an authoritative application record.                                                                                                                                   |
| `<sentinel>.lock/`                            | Empty library-managed lock directory, heartbeat via filesystem modification time. Stale threshold 10000 ms, heartbeat 2000 ms, grace wait 2100 ms. Never put metadata inside it.                                          |
| `<dir>.azusa-owner.json`                      | Optional non-authoritative `pid` (process number), `processType` (`server`, `cli:migrate`, `cli:backup`, `cli:restore`), `acquiredAt` ISO instant. Best-effort write/removal; may remain stale after a crash.             |
| `<dbDir>/PG_VERSION`                          | PGlite/PostgreSQL cluster version text; existing values must contain a numeric version.                                                                                                                                   |
| `<dbDir>/.azusa-last-healthy.json`            | `verifiedAt` ISO instant and `appVersion`; written after successful migration/seed and during verified restore. Removed before migration; absence suppresses startup snapshot/pruning for an existing unverified cluster. |
| `<parent(dbDir)>/.azusa-promote-journal.json` | `activeDbDir`, `replacedDir`, `stagingDir` absolute paths; `startedAt` ISO instant. Describes recoverable active replacement; recovery validates paths and clusters before choosing the valid active/predecessor.         |
| `.restore-tmp-<uuid>/`                        | Staged restore beside target; verified before promotion, cleaned on handled failure.                                                                                                                                      |
| `db-replaced-<timestamp>-<uuid>/`             | Preserved predecessor after successful active replacement; no automatic retention.                                                                                                                                        |

## Backup manifest and directories

Backups live under `AZUSA_BACKUP_DIR` (default `.azusa/data/backups`). New automatic IDs use `backup-YYYYMMDD-HHMM-auto` in server-local time and optionally include a collision suffix before `-auto`. Manual IDs retain their UTC stamp and `-manual` suffix. Legacy `-startup` snapshots use the server-local date of manifest `createdAt` for same-day deduplication. An incomplete copy uses `.tmp-<backupId>`; a completed directory contains the cluster and `manifest.json`. Incomplete/invalid entries do not appear as completed backup summaries.

| Manifest field | Type/unit                                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------------------------------- |
| `backupId`     | Nonempty string matching directory ID                                                                             |
| `trigger`      | `auto`, legacy `startup`, or `manual`                                                                                             |
| `createdAt`    | ISO datetime instant                                                                                              |
| `sourceDbDir`  | Nonempty canonical absolute source path                                                                           |
| `actor`        | Nonempty resolved audit actor                                                                                     |
| `pgVersion`    | Cluster version string, checked against copied `PG_VERSION` during restore                                        |
| `fileCount`    | Nonnegative integer; cluster files excluding `manifest.json`                                                      |
| `totalBytes`   | Nonnegative byte count, sum of file sizes                                                                         |
| `files[]`      | Per-file `relativePath` (forward-slash normalized), `sizeBytes` (nonnegative bytes), `sha256` (64 hex characters) |

Automatic snapshots run daily and before pending migrations for a verified cluster. An unverified marker check precedes migration detection. Retention keeps the ten newest automatic snapshots (including legacy `-startup`) by manifest time and preserves all manual backups. Health counts automatic snapshots and reports the current startup decision in `backup.startupBackupTrigger`. When a snapshot exists, `backup.lastBackupTrigger` describes that snapshot. See the [runbook](../operations/database-and-recovery.md).
