# Changelog

Application release history is independent of Azusa's internal PI Plan Versioning.

## [0.14.0] - 2026-12-28

### Added

- **Team PI brief** (`/pi-brief`) shows the selected Team's current PI plan on one page of six cards:
  - **PI objectives** are committed or uncommitted, carry planned business value, and link to any number of Features. The card totals planned value for each group.
  - **Confidence vote** records anonymous tallies from 1 to 5, keeps replaced tallies as history, and accepts anonymous comments.
  - **Features this PI** shows status, planned SP, and a span across the PI's actual Sprints.
  - **Capacity** switches between **Development** (planned points against forecast and category budgets, including archived categories that still hold planned work), **Raw** (use of FTE-adjusted member-days, or Available capacity when there is no forecast), and **Sprints** (Committed and Buffer points together, with Stretch hatched).
  - **Dependencies** lists cross-Team and external dependencies in both directions. Sprint timing and expected dates are evaluated separately, and completed predecessors show a `Done` cue.
  - **Risks** records Team risks with ROAM status, owner, due Sprint or date, plan, linked items, outcome, and history. Only a title is required. Keys such as `R-01` are never reused, and **Delete risk** asks for confirmation.
- Feature pages list linked PI objectives and directly linked risks under **Linked**.
- External dependencies can be outgoing, for parties that wait on your work.
- Migration `0015_team_pi_brief.sql` adds the PI brief tables, and the direction, manual placement, and last arrival fields for external dependencies. Existing Landing Sprints are kept as manual placements. `npm run db:seed` includes sample brief data.

### Changed

- **Add**, **Edit**, and **Delete dependency** use the same dialogs on work items, Feature pages, the Team PI board, and the brief. Dependency names, lines, and trackers open the edit dialog. Internal dependencies can have an optional Display name.
- An external dependency's Landing Sprint now follows its expected date. A date between two Sprints of the same PI uses the earlier Sprint. Without a date, it follows the earliest linked Sprint for incoming dependencies and the latest for outgoing ones. Dragging a tracker sets the Sprint manually until the expected date changes.
- Swapping an external dependency's direction applies to every linked work item and resets its status to Upcoming.
- The Team PI board has one **+ New** menu for work items, Buffers, and dependencies. It replaces **+ Work item** and **+ Buffer**.
- Moving or deleting Features, work items, and dependencies removes PI objective and risk links that no longer apply. Confirmations list the affected objectives and risks. Changing a work item's PI removes its risk links; moving it between Sprints of the same PI keeps them.
- ARTs, Teams, and PIs with PI brief records cannot be deleted. Neither can Sprints used by a risk.
- The Glossary links directly to the Team PI brief.

### Fixed

- Dependency lists sort work item keys numerically, so `WI-94` comes before `WI-102`.

## [0.13.0] - 2026-12-24

### Added

- **Dependencies** link Stories and Bugs as predecessor and successor across Features, Projects, Teams, and ARTs. Duplicate and circular links are rejected, including cycles through Removed items. A Stretch item depends as a whole on its single Sprint. Timing compares Sprint start dates within an ART and Team calendar dates across ARTs.
- **External dependencies** record deliverables from outside Azusa for one ART. Linked items in that ART can reuse a record, and it stays linked when an item moves to another ART. Expected date and Landing Sprint are edited independently. **Mark arrived** clears lateness. Unlinking keeps the record, and **Delete** requires confirmation that lists the affected items.
- Work item pages and modals show Predecessors, Successors, and External dependencies, with **Add dependency**, edit, and unlink. **Duplicate** can copy dependencies (off by default). Feature pages list every child dependency under **Linked → Dependencies** with a timing pill.
- **Team PI board** (`Stories` view) draws dependency lines and offers **Lines** (All, Selected card, None), a Legend **Lines** row, and a **+ Work item** menu that adds a Work item or an External dependency. Drawing between card anchors at 75% zoom or more creates a link after confirmation. A resizable **External dependencies** lane shows locked mirrors of other Teams' predecessors and draggable trackers that move by Sprint. **Plan checks** add `Order` and `Cross-team` issues with a locate button for each card.
- Migration `0014_dependencies_delivery_flow.sql` adds internal dependencies, external dependencies, and their links, and extends board placements to trackers and mirrors. `npm run db:seed` includes sample dependencies.

### Changed

- Buffers can only be placed in Project or Team buffer lanes, never in the External dependencies lane.

## [0.12.0] - 2026-12-20

### Added

- **Team PI board** (`/`) uses a bounded `@xyflow/react` canvas with freehand Stories and Bugs, a Features view derived from scheduled children, and resizable Project lanes. Each view saves its own card positions and lane heights. Plan checks identify Sprints with high or low load.
- **Buffers** reserve Sprint points for a development category with an optional Team member holder (`Unassigned` allowed). They count toward planned load and stay outside formal commitments.
- **Feature pages** (`/features/[id]`) show status and progress from child work items, discussion, estimate revisions, and history. Project moves preview affected items and placement resets. PI changes warn about mismatches and leave child Sprints intact.
- Migrations `0012_team_pi_board_allocation.sql` and `0013_optional_buffer_holder.sql` add board instances, placements, lane layouts, Buffers (with optional `holder_member_id`), Feature comments, and Feature history.

### Changed

- Confirmed board drops extend F008's `applySprintChangeInTx` to save scheduling, Stretch designation, history, and placement atomically. Layout-only drags preserve backlog rank.
- **Capacity planner** (`/capacity`) follows v5.0 Board 3 with live Planned SP, category budgets, Sprint load, and a Team deduction mode switch for future bulk actions.
- Updated the Kumiko workflow status icons and commitment seal to v5.0. The Glossary now links directly to the Team PI board.

## [0.11.0] - 2026-12-18

### Added

- **Team Backlog** (`/backlog`) groups ranked Stories and Bugs by selected Team and PI into temporary Ended Sprint, Current Sprint, Upcoming Sprint, and unscheduled Backlog sections. Section totals reflect current estimates, and rows show applicable Blocked, Aging, Missed target, and Stretch indicators.
- Team Backlog shows complete sections without a filter bar. Search through Work items (`/work-items`), or use API filters. Select a linked Feature to open its details. Drag-and-drop with `@dnd-kit`, keyboard reordering, and Move up / Move down or section destinations in the move menu support ranking and scheduling.
- Migration `0011_team_backlog_ranking.sql` adds deterministically backfilled, gap-spaced Team-scoped `backlog_rank` with a unique Team/rank index and transactional rebalancing.
- The Glossary links to `/backlog` and scrolls the term list to the selected entry.

### Changed

- Backlog columns scale on wide screens. Move destinations show dates, and successful moves display a toast. Sprint Board and Plan Sprint controls remain disabled.
- Full-page work items link to Team Backlog without an extra breadcrumb. Updated action menus include disabled Follow. Tag entry uses compact confirm and cancel controls, and category tooltips dismiss on pointer exit.
- Sprint changes through the Backlog and shared Work Item views use one operation. Changing or clearing a Sprint resets Stretch to Committed, clears its reason, and records the change in History. Same-Sprint reorders preserve Stretch. Clearing Sprint from the Backlog preserves PI.
- New, duplicated, restored, transferred, menu-moved, and modal/page-rescheduled items append at the destination's bottom. Anchored moves validate item and anchor versions and refetch authoritative order after conflicts or deleted anchors.
- Ended Sprints remain visible while they contain unfinished active work and cannot receive incoming work. Closed items must be reopened before changing Sprint. A Team-scoped started-Sprint guard reserves mid-Sprint replanning for F013 when lifecycle state becomes available.
- Shared creation and detail modals refresh Backlog immediately after saving and use the same viewer timezone for scheduling decisions.

The operator accepted F008 on 2026-12-19. See the [verification record](specs/008-team-backlog/tasks.md).

## [0.10.0] - 2026-12-14

### Added

- **Work Item Management** with Story and Bug creation from Projects & features, a searchable `/work-items` lookup, and shared detail views in a modal and at `/work-items/[id]`. Items have stable `WI-N` keys and Full Story, Light Story, or Bug layouts.
- Planning and ownership fields, workflow transitions, checklists, Bug repro steps, Tags, discussion, and history. Work-item actions include Close, Reopen, Remove, Restore, Move to another team, Change type, and Duplicate with Undo.
- **Settings → Work item templates** for Team checklist defaults and **Settings → Tags** for app-wide Tags.
- Migration `0009_work_item_management.sql` adds work-item storage and seeds the canonical states and ART-level workflows. Database backups capture work items, their history, and their key sequence.
- `npm run db:seed` fills a new throwaway database with mock organization, planning, and work-item data.

### Changed

- Migration `0010_allow_unassigned_sprint_work_items.sql` lets Stories and Bugs be scheduled into a Sprint before an Owner is assigned.
- Closed work items are read-only until reopened.
- Duplicated checklist items start at Not done. Target date edits save on blur or Enter, and Escape cancels the edit.

The operator accepted F007 on 2026-12-16. See the [verification record](specs/007-work-item-management/tasks.md).

## [0.9.0] - 2026-12-13

### Added

- **Profile → Glossary** (`/glossary`) with 311 canonical terms, 23 aliases, 13 local KaTeX formulas, filters, older-name search, and shareable term links.
- Reusable `<GlossaryTerm>` cards on `/projects` and `/capacity`. A shared destination registry links to implemented screens and marks planned destinations **Future**.

## [0.8.0] - 2026-12-11

### Added

- **PI → Projects & features** (`/projects`) with the dedicated Kumiko `projects` icon, an independent ART switcher in the header, and a sortable Features table. The workspace and dialogs follow v3.2 Boards 4f and 4f.1, with inline autosave in Feature details.
- Per-ART automatic Feature keys, a next-key preview, and 16 Project colour presets drawn from the shared Feature palette, with a custom hex option.
- High-Level Estimate History with audit details and editing for the latest revision. Adding another revision makes the previous one read-only.
- Migration `0008_project_feature_registry.sql` and registry API routes. A Project that still has Features offers to move them all to another Project in the same ART before deletion.

### Fixed

- Dialogs and action menus now return keyboard focus to the control that opened them.
- About now reads the build ID from the configured Next.js build directory.

## [0.7.0] - 2026-12-09

The operator accepted F021 on 2026-12-11. See the [Phase 07 verification record](specs/021-preferences/tasks.md#phase-07-verification).

### Added

- Preferences in the profile menu, with explicit local Member linking, profile autosave, and unlink recovery that preserves each Member’s preferences.
- Searchable time-zone pickers for a home clock and up to two additional clocks, with a live preview and Today widget integration. The Monday/Sunday week-start preference autosaves for future calendar layouts. ISO week numbering stays Monday-based.
- A per-tab launch preference for Capacity Planner or Team Calendar and an optional default Team. Explicit Team selections take precedence.
- Migration `0007_preferences.sql` adds per-Member preferences. Existing Member records supply profile identity, and the local operator binding is chosen explicitly after upgrade.

## [0.6.0] - 2026-12-05

The operator accepted F020 on 2026-12-07 at PR #10 head `feb65b2`. See the [Phase 08 verification record](specs/020-settings-m0-alignment/tasks.md).

### Added

- Consolidated Settings, a live About dialog, the 47-icon Kumiko set, and a Backup and data page with recovery commands.
- Shared Day Entry for multi-day leave and planned or actual overtime, plus editable per-PI allocations in Capacity Planner.
- Migration `0006_sprint_archive.sql` adds Sprint archiving and reactivation. Archived Sprints retain their history and are excluded from active pickers and PI capacity.

### Changed

- `/organization` redirects to **Settings → ARTs and teams**, and `/calendar/holidays` redirects to **Settings → Locations and holidays**.
- The default Training colour is now `#00B0F0`. Migration `0005` updates Training categories still using the legacy `#5C7A1F` colour.
- Migration `0005` adds Team defaults, snapshots PI allocations, and preserves stored overhead hours and existing records. New overtime records distinguish planned and actual entries.
- F020 R4 accepts capacity recalculation on upgrade. The engine applies FTE before subtracting unscaled overhead, clamps each Member before summing, and adds planned overtime after the clamp. Ceremonies, meetings, and actual overtime stay visible. Forecasts may change for part-time Members and for PIs with ceremonies or meetings. Affected pre-upgrade Team/PI pairs show a General Work review notice.
- Verified clusters receive daily and pre-migration `-auto` backups. Retention includes legacy `-startup` snapshots and keeps manual snapshots separately.
- Aligned Settings and Team Calendar with the v3.1 handoff. Calendar Dev hours shows **Dev**, **vs PI**, and **vs Sprint**, with overhead in the Dev tooltip. Development category dialogs show the ART capacity allocation and enforce the existing 100% total when it changes.
- Database status is available in **Settings → Backup and data**. Placeholder pages omit the Foundation Status Card, and recording diagnostic checks remains available through the health API.

## [0.5.1] - 2026-12-01

### Changed

- Upgraded to Next.js 16.4.6 and its native flat ESLint preset. Development, production builds, and Playwright use Webpack to preserve the tested shell and browser behavior. See [ADR 0001](docs/architecture/decisions/0001-local-first-nextjs-pglite-foundation.md#nextjs-16-upgrade-051).

### Security

- Updated Next.js's nested PostCSS to 8.5.23 and ESLint's cross-spawn to 7.1.2 to address their Dependabot alerts.

## [0.5.0] - 2026-11-30

The operator accepted F005 on 2026-12-01 at PR #8 head `059a633`. See the [Phase 07 verification record](specs/005-team-calendar-availability/tasks.md).

### Added

- F005 Team Calendar at `/calendar` shows Sprint availability and development hours, and supports dated absences, planned overtime, ceremonies, meetings, and milestones.
- Provisional Holiday Management at `/calendar/holidays` shows the selected ART's Locations and overlapping PIs, and supports company holidays, public holiday refresh, overrides, and suppressions. Holiday records are shared by Location.

### Changed

- Team Calendar and Capacity Planner use the same capacity calculations. Ceremonies and attended meetings deduct clock time after FTE scaling, and planned overtime adds clock time after deductions. With no ceremonies, meetings, or planned overtime, `/capacity` numbers are unchanged at upgrade. Logging applicable ceremonies or meetings reduces development capacity and can lower forecast SP.
- Migration `0004_team_calendar_availability.sql` adds calendar tables and holiday override links. Planned overtime uses integer minutes in its own table. `absences.extra_hours` is deprecated and legacy values are preserved.

## [0.4.0] - 2026-11-27

The operator accepted F004 on 2026-11-27 at PR #7 head `79d9472`. See the [Phase 07 verification record](specs/004-capacity-engine-planner/tasks.md).

### Added

- F004 Capacity Planner at `/capacity` shows Team and Sprint development capacity, forecast SP, category budgets, and per-Member calculation breakdowns. It supports bulk and individual overhead edits, workday settings, and Team and Team/PI velocity inputs.
- A shared capacity engine calculates development days from dated assignments, holidays, absences, overhead deductions, and FTE. Team-scoped overhead deductions persist as fixed hours in 0.25-hour increments.

### Changed

- Only Members with the `Team member` role contribute to development capacity. `Admin` and `RTE` now also show the **Excluded from dev capacity** badge on `/organization`.
- `teams.hours_per_day` now accepts 1.0–24.0 hours in 0.5-hour increments. Migration `0003_capacity_engine_planner.sql` rounds legacy values to the nearest supported half-hour and clamps values below 1.0.

## [0.3.0] - 2026-11-25

F003 operator UAT acceptance was confirmed on 2026-11-25 and recorded in the F003 Phase 07 task notes.

### Added

- **Categories & Allocation** under Organization. Manage ART development and overhead categories, reorder them by kind, and apply an optional sample catalog.
- Edit ART default percentages and Team/PI overrides with live totals, explicit inheritance and zero-percent states, and drift warnings for current and future PIs.
- Additive migration `0002_work_categories_allocation.sql` and CLI backup and restore coverage for categories and overrides.

### Changed

- ART, Team, and PI deletion conflicts explain when categories or allocations prevent deletion.

## [0.2.0] - 2026-11-24

F002 operator UAT acceptance was confirmed on 2026-11-24 and recorded in the F002 Phase 08 task notes.

### Added

- Organization workspace and local APIs for ARTs, Teams, Members, PIs, Iterations, and Locations, with read-only holiday inspection.
- Dated Team membership with future moves, same-day corrections, and pending-move cancellation.
- Team and PI header selection and Today widget Sprint resolution using Team workday offsets.
- Migration `0001_organization_cadence.sql` and idempotent offline Location, holiday, and Absence Type seeding.

### Changed

- Synchronized migration and restore marker versions with application release metadata. Existing foundation initialization records are preserved.

## [0.1.0] - 2026-11-20

F001 operator UAT completion was confirmed on 2026-11-23 and recorded in the F001 Phase 08 task notes.

### Added

- Local Next.js 15 / React 19 runtime with strict TypeScript, loopback serving on `127.0.0.1`, local fonts, disabled telemetry, and no cloud runtime dependency.
- Embedded PGlite and Drizzle ORM, explicit SQL migrations with generation metadata, UUIDv4/UTC/audit columns, and infrastructure-only `app_metadata` using the `local:sm` actor convention.
- Cross-process `proper-lockfile` ownership and heartbeat grace waits, structured health/diagnostic APIs, restart durability, and visible error diagnostics.
- SHA-256-verified pre-migration startup snapshots with deferred ten-snapshot retention; manual CLI backup; staged sibling restore; journaled active promotion with rollback and preserved `db-replaced-<timestamp>-<uuid>` directories.
- Handoff v2 design tokens, local `@fontsource` typography, all 42 Kumiko icons, nine route placeholders, viewer-local date/week/time, search interaction, and profile dropdown.
- Unit/integration, visual, E2E, accessibility, lint, formatting, typecheck, build, and documentation gates.
- Repository map, architecture, Data Model v0.6 conceptual blueprint, physical data dictionary, ADR, and recovery runbook aligned with Roadmap v0.2.

### Scope

Business-domain tables, operational planning screens, authentication/RBAC, and search results remain owned by later features. Navigation placeholders do not imply delivered business functionality.
