# Physical Data Model: Plan Versioning and PI Commitment (F012)

**Branch**: `012-plan-versioning-pi-commitment` | **Date**: 2027-01-02 | **Spec**: [spec.md](./spec.md)  
**Migration**: `src/persistence/migrations/0016_plan_versioning_pi_commitment.sql` (`APP_VERSION = '0.15.0'`)

---

## 1. Existing Table Extensions (Additive)

### 1.1 `pis` (`src/persistence/schema/organization.ts`)

Add four nullable lifecycle audit columns to `pis`. Existing pre-`0016` rows keep `NULL` values.

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `started_at` | `timestamptz` | Nullable | Action timestamp recorded by ART-level **Start PI**. |
| `started_by` | `text` | Nullable | Actor name or ID recorded at Start PI. |
| `closed_at` | `timestamptz` | Nullable | Closure timestamp populated by closed-PI fixtures and future Close PI. |
| `closed_by` | `text` | Nullable | Actor name or ID recorded at PI closure. |

**Check constraints (exact names shared with Drizzle schema and `T006`)**:
- `pis_started_by_valid`: `started_by IS NULL OR length(trim(started_by)) > 0`
- `pis_closed_by_valid`: `closed_by IS NULL OR length(trim(closed_by)) > 0`
- `pis_started_lifecycle_valid`: `started_at IS NULL OR lifecycle_status IN ('in_progress', 'closed')`. This constraint permits legacy pre-`0016` rows with `started_at IS NULL`. It prevents a `planning` PI from holding `started_at`.
- `pis_closed_lifecycle_valid`: `closed_at IS NULL OR lifecycle_status = 'closed'`. This constraint permits legacy pre-`0016` rows with `closed_at IS NULL`. It prevents a non-closed PI from holding `closed_at`.
- Application rule: every new **Start PI** write always sets non-null `started_at` and `started_by`.

**Partial unique index**:
- `pis_train_single_in_progress_unique`: `UNIQUE (train_id) WHERE lifecycle_status = 'in_progress' AND record_status = 'active'`. This index enforces at most one active running PI per ART (`FR-009`).

### 1.2 `vote_comments` (`src/persistence/schema/pi-brief.ts`)

Keep strict anonymity (zero actor or author columns, `SR-004`). Add two concurrency columns for comment editing and deletion on unlocked steps (`FR-008`):

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Last edit timestamp without actor attribution. |
| `mutation_version` | `integer` | `NOT NULL DEFAULT 1 CHECK (mutation_version >= 1)` | Optimistic concurrency token for comment edits and deletes. |

---

## 2. New Core Persistence Schema (`src/persistence/schema/plan-versions.ts`)

Export all new tables from `src/persistence/schema/index.ts`.

### 2.1 `plan_version_counters`

This table guarantees monotonic, non-reused version numbers (`v1`, `v2`, …) per Team and PI even after tombstone deletion (`FR-003`).

| Column | Type | Constraints |
|---|---|---|
| `team_id` | `text` | `NOT NULL REFERENCES teams(id) ON DELETE CASCADE` |
| `pi_id` | `text` | `NOT NULL REFERENCES pis(id) ON DELETE CASCADE` |
| `next_number` | `integer` | `NOT NULL DEFAULT 1 CHECK (next_number >= 1)` |

- **Primary key**: `(team_id, pi_id)`.

### 2.2 `plan_versions`

This table stores one metadata row for every Draft snapshot, Final snapshot, saved `vN` snapshot, and closed-PI (`pi_close`) read-model snapshot.

| Column | Type | Constraints |
|---|---|---|
| `id` | `text` | `PRIMARY KEY` (UUIDv4) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `created_by` | `text` | `NOT NULL` |
| `updated_by` | `text` | `NOT NULL` |
| `train_id` | `text` | `NOT NULL REFERENCES trains(id) ON DELETE RESTRICT` |
| `team_id` | `text` | `NOT NULL REFERENCES teams(id) ON DELETE RESTRICT` |
| `pi_id` | `text` | `NOT NULL REFERENCES pis(id) ON DELETE RESTRICT` |
| `version_kind` | `text` | `NOT NULL CHECK (version_kind IN ('draft', 'final', 'saved', 'pi_close'))` |
| `version_number` | `integer` | Nullable; see `plan_versions_number_valid` below |
| `note` | `text` | Nullable; `CHECK (note IS NULL OR length(note) <= 40)` |
| `captured_at` | `timestamptz` | `NOT NULL DEFAULT now()` (updated to `now()` on `Save to vN` replacement) |
| `is_sealed` | `boolean` | `NOT NULL DEFAULT false` (set to `true` at end of capture for `draft`, `final`, and `pi_close`) |
| `deleted_at` | `timestamptz` | Nullable; see `plan_versions_tombstone_valid` below |
| `deleted_by` | `text` | Nullable |
| `snapshot_revision` | `integer` | `NOT NULL DEFAULT 1 CHECK (snapshot_revision >= 1)` |
| `mutation_version` | `integer` | `NOT NULL DEFAULT 1 CHECK (mutation_version >= 1)` |

**Check constraints**:
- `plan_versions_number_valid`: `(version_kind = 'saved' AND version_number IS NOT NULL AND version_number >= 1) OR (version_kind <> 'saved' AND version_number IS NULL)`. This constraint explicitly rejects `NULL` for `saved` versions in SQL three-valued logic.
- `plan_versions_tombstone_valid`: `deleted_at IS NULL OR (version_kind = 'saved' AND deleted_by IS NOT NULL AND length(trim(deleted_by)) > 0)`. This constraint forbids tombstoning `draft`, `final`, or `pi_close`.
- `plan_versions_sealed_saved_valid`: `NOT (version_kind = 'saved' AND is_sealed = true)`. Only `draft`, `final`, and `pi_close` rows seal permanently.

**Indexes and uniqueness**:
- `plan_versions_team_pi_number_unique`: `UNIQUE (team_id, pi_id, version_number) WHERE version_number IS NOT NULL`. This index includes tombstoned rows so Azusa never reuses deleted numbers.
- `plan_versions_team_pi_singleton_kind_unique`: `UNIQUE (team_id, pi_id, version_kind) WHERE version_kind IN ('draft', 'final', 'pi_close') AND deleted_at IS NULL`.
- `plan_versions_team_pi_captured_idx`: `(team_id, pi_id, captured_at DESC, id DESC)`.

### 2.3 `team_pi_plan_bases`

This table tracks the current live plan base version and Undo state per Team and PI (`FR-002`, `FR-005`, `D-1`).

| Column | Type | Constraints |
|---|---|---|
| `team_id` | `text` | `NOT NULL REFERENCES teams(id) ON DELETE CASCADE` |
| `pi_id` | `text` | `NOT NULL REFERENCES pis(id) ON DELETE CASCADE` |
| `base_plan_version_id` | `text` | Nullable `REFERENCES plan_versions(id) ON DELETE RESTRICT` |
| `last_restore_safety_version_id` | `text` | Nullable `REFERENCES plan_versions(id) ON DELETE SET NULL` |
| `last_restore_source_version_id` | `text` | Nullable `REFERENCES plan_versions(id) ON DELETE SET NULL` |
| `last_restore_previous_base_version_id` | `text` | Nullable `REFERENCES plan_versions(id) ON DELETE SET NULL` |
| `last_restore_deleted_buffer_ids_json` | `text` | Nullable JSON array of Buffer UUIDs deleted by the last Restore |
| `last_restore_post_fingerprint` | `text` | Nullable SHA-256 fingerprint over all restorable live work items, Buffers, placements, and lane heights |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_by` | `text` | `NOT NULL` |

- **Primary key**: `(team_id, pi_id)`.
- Undo clears all five `last_restore_*` columns atomically so a second Undo returns `409 CONFLICT`.

### 2.4 `plan_locks`

This table stores permanent, irreversible Draft and Final locks per Team and PI (`FR-007`).

| Column | Type | Constraints |
|---|---|---|
| `id` | `text` | `PRIMARY KEY` |
| `team_id` | `text` | `NOT NULL REFERENCES teams(id) ON DELETE RESTRICT` |
| `pi_id` | `text` | `NOT NULL REFERENCES pis(id) ON DELETE RESTRICT` |
| `step` | `text` | `NOT NULL CHECK (step IN ('draft', 'final'))` |
| `plan_version_id` | `text` | `NOT NULL UNIQUE REFERENCES plan_versions(id) ON DELETE RESTRICT` |
| `lock_origin` | `text` | `NOT NULL CHECK (lock_origin IN ('brief_manual', 'start_pi_auto'))` |
| `locked_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `locked_by` | `text` | `NOT NULL` |

- **Unique index**: `plan_locks_team_pi_step_unique` on `(team_id, pi_id, step)`.

### 2.5 `pi_commitments`

This table stores the immutable official PI Commitment per participating Team. Only ART-level **Start PI** creates these rows (`FR-009`).

| Column | Type | Constraints |
|---|---|---|
| `id` | `text` | `PRIMARY KEY` |
| `train_id` | `text` | `NOT NULL REFERENCES trains(id) ON DELETE RESTRICT` |
| `train_name` | `text` | `NOT NULL CHECK (length(trim(train_name)) > 0)` (captured at Start PI) |
| `team_id` | `text` | `NOT NULL REFERENCES teams(id) ON DELETE RESTRICT` |
| `team_name` | `text` | `NOT NULL CHECK (length(trim(team_name)) > 0)` (captured at Start PI) |
| `pi_id` | `text` | `NOT NULL REFERENCES pis(id) ON DELETE RESTRICT` |
| `pi_name` | `text` | `NOT NULL CHECK (length(trim(pi_name)) > 0)` (captured at Start PI) |
| `plan_version_id` | `text` | `NOT NULL UNIQUE REFERENCES plan_versions(id) ON DELETE RESTRICT` |
| `committed_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `committed_by` | `text` | `NOT NULL` |

- **Check constraints**: `pi_commitments_train_name_valid`, `pi_commitments_team_name_valid`, `pi_commitments_pi_name_valid` (each checks `length(trim(...)) > 0`).
- **Immutability**: `prevent_immutable_record_mutation()` protects captured `train_name`, `team_name`, and `pi_name` historical metadata. Later renames never alter historical labels, while stable IDs resolve relationships and reports.
- **Unique index**: `pi_commitments_team_pi_unique` on `(team_id, pi_id)`.
- **Index**: `pi_commitments_train_pi_idx` on `(train_id, pi_id)`.

---

## 3. Normalized Queryable Snapshot Child Tables and Carry-Over Decisions

All 13 child tables carry `plan_version_id text NOT NULL REFERENCES plan_versions(id) ON DELETE CASCADE`. They hold zero foreign keys to live mutable planning entities (`FR-001`, `FR-004`).

| Table | Key Columns | Captured Columns | Primary Query Purpose |
|---|---|---|---|
| `plan_version_sprints` | `(plan_version_id, iteration_id)` | `sprint_name`, `sprint_kind`, `sort_order`, `scheduled_start_date`, `scheduled_end_date`, `team_dev_days_raw`, `team_dev_days_display`, `velocity_used`, `velocity_source`, `forecast_sp_display`, `committed_sp`, `buffer_sp`, `stretch_sp`, `planned_sp`, `load_pct`, `load_band`, `capacity_detail_json` | Compare Capacity tab, Planning Summary, historical board Sprint headers, historical Brief Capacity card |
| `plan_version_capacity_meta` | `(plan_version_id)` | `pi_dev_days_raw`, `pi_forecast_sp_display`, `pi_planned_sp`, `velocity_value`, `velocity_source`, `velocity_label`, `development_categories_json`, `raw_capacity_json` | Historical Brief Capacity `Development` and `Raw` tabs |
| `plan_version_features` | `(plan_version_id, feature_id)` | `feature_key`, `name`, `project_id`, `project_name`, `project_color`, `color_token`, `rollup_status`, `total_sp`, `span_start_index`, `span_end_index`, `high_level_estimate_text` | Historical board Features view, historical Brief Features card, Changes since draft, PI Results Features baseline |
| `plan_version_work_items` | `(plan_version_id, work_item_id)` + index on `(work_item_id)` | `work_item_key`, `item_type`, `title`, `project_id`, `project_name`, `project_color`, `feature_id`, `feature_key`, `feature_name`, `feature_color_token`, `category_id`, `category_name`, `category_short_label`, `category_color`, `sprint_id`, `sprint_name`, `size_sp`, `commitment_type`, `stretch_reason`, `state_id`, `state_name`, `state_type`, `state_slug`, `owner_id`, `owner_name`, `owner_initials`, `owner_avatar_color`, `is_blocked`, `blocked_reason`, `is_removed`, `removed_reason`, `detail_snapshot_json` | Historical board cards, read-only item dialog, Compare Work items tab, Restore source, Work Item Commitment trail |
| `plan_version_buffers` | `(plan_version_id, buffer_id)` | `iteration_id`, `category_id`, `category_name`, `category_color`, `holder_member_id`, `holder_name`, `holder_initials`, `holder_avatar_color`, `size_sp`, `title`, `note`, `status`, `visual_lane_key` | Historical board Buffer cards, Restore and Undo Buffer reconciliation |
| `plan_version_placements` | `(plan_version_id, view_type, subject_type, subject_id)` | `visual_lane_key`, `x_px`, `y_px` | Historical board exact card, mirror, tracker, and Feature bar positions |
| `plan_version_lane_layouts` | `(plan_version_id, view_type, lane_key)` | `height_px` | Historical board exact lane heights |
| `plan_version_dependencies` | `(plan_version_id, snapshot_dep_key)` | `dependency_kind`, `source_dependency_id`, `external_dependency_id`, `direction`, `display_name`, `is_cross_team`, `from_work_item_id`, `from_work_item_key`, `from_work_item_title`, `from_team_id`, `from_team_name`, `from_sprint_id`, `from_sprint_name`, `to_work_item_id`, `to_work_item_key`, `to_work_item_title`, `to_team_id`, `to_team_name`, `to_sprint_id`, `to_sprint_name`, `external_title`, `external_provider`, `external_contact`, `external_direction`, `external_status`, `expected_date`, `landing_sprint_id`, `landing_sprint_name`, `timing_status`, `calendar_status_json`, `predecessor_is_done`, `linked_work_item_id`, `linked_work_item_key`, `linked_work_item_title`, `linked_work_item_sprint_id`, `linked_work_item_sprint_name` | Historical board lines and trackers, historical Brief Dependencies, Compare Dependencies tab, Changes since draft, read-only dialogs |
| `plan_version_objectives` | `(plan_version_id, objective_id)` | `text`, `commitment`, `bv_planned`, `bv_actual_at_close` (nullable, populated for `pi_close`), `sort_order`, `linked_features_json` | Historical Brief Objectives, Compare Objectives tab, Changes since draft, PI Results Final baseline |
| `plan_version_risks` | `(plan_version_id, risk_id)` | `risk_key`, `title`, `description`, `roam_status`, `owner_member_id`, `owner_name`, `due_sprint_id`, `due_sprint_name`, `due_date`, `plan_text`, `outcome`, `outcome_note`, `raised_at`, `raised_by`, `linked_items_json`, `history_json` | Historical Brief Risks, Compare Risks tab, Changes since draft, read-only risk dialogs |
| `plan_version_votes` | `(plan_version_id, step)` | `count_1`..`count_5`, `recorded_at`, `history_count` (strictly anonymous — zero actor columns) | Historical Brief Confidence vote card |
| `plan_version_vote_comments` | `(plan_version_id, comment_id)` | `step`, `score`, `text`, `created_at` (strictly anonymous — zero actor columns) | Historical Brief Confidence vote comments |
| `plan_version_milestones` | `(plan_version_id, milestone_id)` | `name`, `milestone_date`, `iteration_id` | Captured Team milestones for snapshot completeness (`FR-001`) |

### 3.1 `pi_carry_over_decisions` (Normalized Read-Model Contract)

This table stores carry-over decisions for unfinished work items per Team and PI. It does not duplicate work item fields or destination names (`FR-011`, `FR-012`). Absence of a row means `Not decided` (Brief §11.2).

| Column | Type | Constraints |
|---|---|---|
| `id` | `text` | `PRIMARY KEY` |
| `team_id` | `text` | `NOT NULL REFERENCES teams(id) ON DELETE RESTRICT` |
| `pi_id` | `text` | `NOT NULL REFERENCES pis(id) ON DELETE RESTRICT` |
| `work_item_id` | `text` | `NOT NULL` (no cascade FK so closed records survive hard deletes) |
| `decision` | `text` | `NOT NULL CHECK (decision IN ('next_pi', 'backlog', 'remove'))` |
| `destination_pi_id` | `text` | Nullable `REFERENCES pis(id) ON DELETE RESTRICT` |
| `destination_iteration_id` | `text` | Nullable `REFERENCES iterations(id) ON DELETE RESTRICT` |
| `decided_at` | `timestamptz` | Nullable |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

- **Unique index**: `pi_carry_over_decisions_team_pi_item_unique` on `(team_id, pi_id, work_item_id)`.
- **Check constraint**: `pi_carry_over_decisions_dest_valid`: `(decision = 'next_pi') OR (destination_pi_id IS NULL AND destination_iteration_id IS NULL)`.
- Queries read presentation fields (`work_item_key`, `title`, `feature_key`, `size_sp`, `is_blocked`, `blocked_reason`) from `plan_version_work_items` on closed PIs or live `work_items` on open PIs. Queries join `pis` and `iterations` to read destination names.

---

## 4. Database-Level Immutability Triggers (`SR-004`)

Migration `0016_plan_versioning_pi_commitment.sql` installs three PL/pgSQL trigger functions to protect sealed snapshots, locks, and commitments against direct SQL mutation or deletion:

1. **`prevent_immutable_record_mutation()`**:
   - Attaches `BEFORE UPDATE OR DELETE ON plan_locks` and `BEFORE UPDATE OR DELETE ON pi_commitments`.
   - Raises an exception unconditionally.
2. **`guard_plan_version_mutation()`**:
   - Attaches `BEFORE UPDATE OR DELETE ON plan_versions`.
   - Rejects every hard `DELETE` statement on `plan_versions`. Permits only tombstone updates on `saved` rows.
   - Rejects flipping `is_sealed` from `true` back to `false`.
   - When `OLD.is_sealed = true`:
     - If `OLD.version_kind = 'pi_close'`, rejects every `UPDATE`.
     - If `OLD.version_kind IN ('draft', 'final')`, permits updating ONLY `note`, `updated_at`, `updated_by`, and `mutation_version`. It rejects changes to any other column, including `version_kind`, `version_number`, `captured_at`, `deleted_at`, `snapshot_revision`, `train_id`, `team_id`, and `pi_id`.
3. **`guard_sealed_snapshot_children()`**:
   - Attaches `BEFORE INSERT OR UPDATE OR DELETE` on all 13 `plan_version_*` child tables.
   - On `INSERT`, checks `NEW.plan_version_id`. On `DELETE`, checks `OLD.plan_version_id`.
   - On `UPDATE`, checks both `OLD.plan_version_id` and `NEW.plan_version_id`.
   - Raises an exception if any checked `plan_versions` row has `is_sealed = true`.
   - This prevents moving a child row from a sealed snapshot into an unsealed version.
   - Inside `capturePlanVersionInTx`, child rows insert while `is_sealed = false`. The final statement in the same transaction sets `is_sealed = true` for `draft`, `final`, and `pi_close` rows.

Direct SQL mutation tests in `tests/integration/plan-versions-migration-backup.test.ts` (`T009`) target sealed snapshot child rows, sealed `plan_versions`, `plan_locks`, and `pi_commitments`. They run raw `INSERT`, `UPDATE`, and `DELETE` statements and check that PostgreSQL rejects every prohibited statement.

---

## 5. State Transitions, Reference Guards, and Recovery

1. **Brief step and lock transitions**:
   - `draft_open` → `draft_locked` via manual Draft lock. Irreversible.
   - `draft_locked` → `final_locked` via manual Final lock. Irreversible.
   - `draft_open` → `final_locked` via **Start PI** (`lock_origin = 'start_pi_auto'`). Draft stays uncaptured (`"Draft not captured"`). The API rejects later Draft locks and Draft votes (`409`).
   - `PI results` unlocks when `final_locked` holds and `today >= resultsOpenDate`. The `resultsOpenDate` is the scheduled start of the PI's `ip` Sprint. When no `ip` Sprint exists, it uses the final active Sprint.
2. **ART PI lifecycle transitions**:
   - `planning` → `in_progress` via atomic **Start PI** only, with zero other active `in_progress` PIs in that ART.
   - `in_progress` → `closed`: populated by closed-PI fixtures in F012; Close PI ships after F015.
3. **Reference guards (`guardPlanVersionReferences`)**:
   - Block deleting an ART, Team, PI, or Sprint referenced by `plan_versions`, `plan_locks`, `pi_commitments`, or `pi_carry_over_decisions` (`destination_pi_id`, `destination_iteration_id`, `pi_id`, `team_id`).
   - `plan_version_counters` and `team_pi_plan_bases` cascade on Team or PI delete once no `plan_versions` remain.
4. **Upgrade and Recovery (`0015 → 0016`)**:
   - Migration `0016_plan_versioning_pi_commitment.sql` is 100% additive with zero `DROP` statements.
   - Existing `0015` databases upgrade cleanly and round-trip through `db:backup` and `db:restore`.
