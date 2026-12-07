# Feature Specification: Settings Consolidation & M0 Alignment

**Feature Branch**: `020-settings-m0-alignment`  
**Created**: 2026-12-03  
**Updated**: 2026-12-04 (Review Pass 4 — `[OP 2026-12-04]` hard-delete cleanup of generated & editable config rows across `deleteCategory`/`deleteTeam`/`deletePi` with delete-modal confirmation and post-delete drift flagging; green-gate `fixed_days → fixed_hours` phase sequencing & complete regression suite mapping)  
**Status**: Ready for Re-Review  
**Input**: `docs/features/020-settings-m0-alignment.md` (v0.1, 2026-12-03)  
**Design Reference**: `docs/handoffs/azusa-handoff-v3.zip` (`AZUSA_HANDOFF_UPDATE_v3.md` §§0–15; `prototype/Settings.dc.html` [Board 7], `prototype/SettingsPeopleDialogs.dc.html` [7.1], `prototype/SettingsDialogs.dc.html` [7.2], `prototype/SettingsLocDialogs.dc.html` [7.3], `prototype/SettingsCatDialogs.dc.html` [7.4], `prototype/SettingsDataDialogs.dc.html` [7.8], `prototype/CapacityDialogs.dc.html` [3.1], `prototype/Capacity.dc.html` [3 — Normalized Velocity tile], `prototype/PreferencesDialogs.dc.html` [9.1], `prototype/Icons.dc.html` [8]; `icons/icons.json` & `icons/svg/` [47 icons]; matching `screenshots/05`, `09`, `20`–`24`, `28`, `30`, `31`)

---

## Clarifications

### Handoff v3.1 UI follow-up

- A nonzero allocation for a new Development category or a change to an active default must leave the active ART total at 100%. New Development categories can start at 0%. Use the bulk ART defaults editor to rebalance several categories together. F003 D-2 lifecycle exceptions and existing PI snapshots still apply.
- Defer the v3.1 Calendar event-dialog expansion, including note fields and ceremony attendees. F020 retains the event capabilities in its feature brief.

- Use [Handoff v3.1](../../docs/handoffs/azusa-handoff-v3.1.zip) for the Settings menus, dialogs, and Team Calendar styling. The Dev hours summary uses `Dev`, `vs PI`, and `vs Sprint`. This supersedes the separate Overhead column in D9. An unavailable commitment comparison displays an em dash.
- Show the annual Holidays grid across active Locations. Restore suppressed days from their original month and Location, without counting them as effective holidays.
- Store Sprint archive status in migration `0006_sprint_archive.sql`. Archived Sprints remain available for historical inspection, and the active Settings list hides them until Show archived is enabled.

### Session 2026-12-03

- **Q1 (Future Settings sections & Profile menu `Preferences` item — Brief §4.6, §6, §8.1)**: *How should future Settings sections (`Workflows`, `Flags and thresholds`, `Work item templates`, `Iteration board`, `Tags`) and the Profile menu's `Preferences` item (owned by F021) appear in F020?*  
  → **A1**: Render them as **disabled navigation/menu items** with a brief availability note (e.g., owning feature label), keeping the full v3 four-group Settings navigation structure and v3 Profile menu visible and consistent without prematurely implementing out-of-scope features.

- **Q2 (Post-FTE capacity formula: F005 ceremonies/meetings & overhead percentage base — Brief §4.3, §5.2, §8.2)**: *In the updated post-FTE capacity formula `max(0, (Gross - Leave) × FTE - Training - General Work) + Planned Overtime`, how should F005 ceremonies/meetings interact with General Work, and what is the base for `% of available capacity` overhead defaults?*  
  → **A2**:
  1. Treat F005 ceremonies and meetings as **covered by General Work** — do **not** separately double-deduct `sprint_ceremonies` / `meetings` alongside `General Work` in capacity calculations (`/capacity` or `/calendar` Dev Hours). (`SprintCeremony` and `Meeting` records remain preserved and operational on `/calendar` for calendar visibility, date-header highlighting, and attendance tracking. Note: v3 §9.1's `Add meeting` copy *"shows whose hours it takes"* is out of F020 scope and deferred to the next feature touching meetings.)
  2. Apply Member FTE **before** overhead deductions (`Training` and `General Work`), superseding F004/F005's pre-FTE overhead order:
     `Net Dev Hours = max(0, (Gross Hours − Leave Hours) × FTE − Training Hours − General Work Hours) + Planned Overtime Hours`.
  3. Compute `% of available capacity` overhead defaults against **post-FTE available hours** (`(Gross Hours − Leave Hours) × FTE`), snapping resolved PI deduction hours to `0.25`-hour (`15`-minute) increments and persisting PI-specific deductions in hours.

- **Q3 (Default planning style & scope of Team defaults — Brief §5.1, §5.2, §5.4, §8.3, §8.4)**: *What should be the default planning style for newly created/migrated Teams, and when should changes to Team allocation and overhead defaults take effect?*  
  → **A3**:
  1. Default planning style for newly created and migrated Teams is **`distributed`** (`Distributed` model). Changing a Team's planning style applies from the **next Sprint**; each Sprint retains the planning style it started with (snapshotted when Sprint Commitments arrive in F013).
  2. Changing Team allocation defaults or Team overhead deduction defaults affects **only newly created PIs / future bulk-apply actions** — it MUST NEVER silently mutate existing PI allocations (`team_category_allocations`), existing per-Member PI deductions (`overhead_deductions`), or historical commitments.

- **Q4 (Multi-day Day off expansion across weekends, holidays & overlaps — Brief §4.4, §8.5)**: *How should a multi-day Day off range (`From`..`To`) in the unified Day Entry dialog expand into dated `absences` records across weekends, holidays, and existing absences?*  
  → **A4**: Expand `[From .. To]` into **one `absences` row per assigned Mon–Fri working weekday**, automatically **skipping weekends and full-day Location holidays**. If any target working weekday in the range already has an overlapping active capacity-affecting absence (or if zero eligible assigned weekdays exist in the range), **reject the entire range atomically** (`409 CONFLICT` for overlap; `400 VALIDATION_ERROR` for empty/invalid range) so no partial range is written.

- **Q5 (Startup integrity failure read-only mode — Brief §4.9, §8.6)**: *Should a startup database integrity failure force Azusa into read-only mode in F020?*  
  → **A5**: **Defer read-only startup mode.** Keep F001's existing startup and health failure behavior, and render the **"Problem found"** state (red status block + Issue row + remediation steps) in **Settings → Backup and data** whenever the health service reports a problem.

### Session 2026-12-03 (Review Pass 1 — Operator Decisions `[OP 2026-12-03]` & Refinements)

- **R1 (`[OP 2026-12-03]` — Editable per-PI Team Allocation Matrix on `/capacity`)**: Because `/organization` redirects to Settings, make `/capacity`'s `TeamAllocationMatrix` **editable**, reusing `PUT /api/categories/allocations`, and move the F003 drift notice with it. `Settings → Team settings → Planning and capacity` holds **only** Team allocation defaults (`team_category_defaults`).
- **R2 (`[OP 2026-12-03]` — Explicit PI-Creation Copy Boundary & No Live Inheritance)**:
  - **At PI creation (`createPi`)**: Atomically write explicit `team_category_allocations` rows for each active Team in the ART × each active development category in the ART from `team_category_defaults` falling back to `categories.default_pct` (`INSERT ... ON CONFLICT DO NOTHING` — idempotent on retry). Likewise, when a new Team is created (`createTeam`), copy its effective defaults into active non-closed PIs (`lifecycle_status != 'closed'`, `record_status = 'active'`) in the same ART.
  - **Migration `0005`**: Backfills explicit `team_category_allocations` rows for all existing `(team, pi, active_development_category)` pairs using current effective values (`team_override ?? art_default`), filling **only missing categories** on partially configured pairs (`ON CONFLICT DO NOTHING`).
  - **No live inheritance & zero writes on `GET`**: After creation/migration, PI allocations are self-contained explicit rows; `GET` endpoints never mutate data. If an intentionally empty or unseeded pair has zero rows, `GET` returns stored rows as-is with `isConfigured: false` (`0%` total) so the operator can explicitly save or initialize on `/capacity`.
  - **Drifted defaults at PI creation**: If Team or ART defaults have drifted from 100%, `createPi` copies the raw effective values verbatim (never blocking PI creation or silently renormalizing) and flags `isValid: false` / `hasDrift: true` on `/capacity` for operator resolution.
  - **`overridePct: null` on PI save (`PUT /api/categories/allocations`)**: Because PI rows are now explicit snapshots (no live inheritance), passing `overridePct: null` resolves to the category's current Team default (or ART default if no Team default exists) and stores that resolved integer in `team_category_allocations.override_pct`. `DELETE /api/categories/allocations` ("Reset to Team defaults") overwrites the PI's explicit rows with the Team's current defaults rather than deleting rows to live-inherit.
  - **Categories added/reactivated/kind-changed after PI creation**: `createCategory`, reactivating an archived development category, or changing a category's `kind` to `'development'` does **not** auto-insert rows into existing `team_category_allocations` (preserving existing PIs' 100% totals). On `GET /api/categories/allocations`, any active development category missing a row for `(teamId, piId)` is displayed with **`overridePct: 0`, `effectivePct: 0`, and `source: 'unallocated_in_pi'`** (`"Added after PI created"`), so submitting the editable matrix unchanged to `PUT /api/categories/allocations` preserves the `0%` value and passes the 100% check cleanly (while letting the operator reallocate explicitly).
  - **Hard-delete cleanup of config rows (`[OP 2026-12-04]` — `deleteCategory`, `deleteTeam`, `deletePi`)**: Allow hard delete when the only references are generated **or editable** configuration rows (`team_category_allocations` — whether auto-copied or operator-saved — `team_category_defaults`, `team_overhead_defaults`, and `team_pi_capacity_reviews`):
    1. Remove those dependent config rows atomically inside the delete transaction across `deleteCategory`, `deleteTeam`, and `deletePi`.
    2. When `deleteCategory` removes rows from remaining PIs (or Team defaults), flag affected PI allocations as invalid/drifted (`isValid: false`, `hasDrift: true`) when their total no longer equals `100%`; **never** redistribute percentages automatically.
    3. Keep all `409 CONFLICT` guards for real historical or operational references: `overhead_deductions`, `member_team_assignments`, `team_pi_velocity_overrides`, `iterations`, `sprint_ceremonies`, `meetings`, `milestones`, `planned_overtime`, `absences`, `holidays`, `holiday_suppressions`, and (later) work items and commitments.
    4. Require explicit confirmation in the Team, PI, and Category delete modals displaying the affected PI allocations and Team defaults that will be discarded.
    5. Leave the existing F003 category kind-immutability guard untouched (cleanup does not permit switching a category between `development` and `overhead`).
  - **Overhead defaults**: Never auto-written on PI creation or `GET`; `team_overhead_defaults` prefill `/capacity`'s existing bulk-apply dialog (`POST /api/capacity/overhead-deductions/bulk`), which remains the sole path resolving defaults into `overhead_deductions` hours.
- **R3 (`[OP 2026-12-03]` — Single Team-Level Overhead Mode)**: Reuse `teams.deduction_mode`, migrating `fixed_days` → `fixed_hours` (`CHECK IN ('fixed_hours', 'percent')`, default `'fixed_hours'`), with **one** mode per Team matching `Settings.dc.html:732-736`. Drop `team_overhead_defaults.mode`; instead store **separate** `fixed_hours_value` and `percent_value` columns per `(team_id, category_id)` so switching `teams.deduction_mode` never silently reinterprets stored hours as percentages (or vice versa) and never mutates existing `overhead_deductions`.
- **R4 (`[OP 2026-12-03]` — Accepted Upgrade Recalculation & Pre-0005 Review Flag)**: Accept the post-FTE capacity recalculation on upgrade (`0004 → 0005`): keep stored `overhead_deductions.deducted_hours` unscaled; PI capacity and Forecast SP may change for Members with `FTE < 1.0` or where ceremonies/meetings were previously deducted. Persist a `team_pi_capacity_reviews` flag (`review_kind = 'post_fte_general_work'`, `dismissed_at = NULL`) during migration `0005` **only** for existing Team × PI pairs that have **any** `sprint_ceremonies` row (**including recurring Daily stand-ups**, which the old engine deducted) OR any `meetings` row falling within that Team's **Team-shifted** Iteration windows (`computeTeamIterationSchedule`) recorded **before migration 0005** (new PIs never get it; informational only with zero effect on calculations). On `/capacity`, display an amber notice (`D8`) with a `"Reviewed"` action (`POST /api/capacity/review-acknowledge`) that persistently sets `dismissed_at = now()` per Team × PI. Supersede F004's pre-FTE display in `MemberCapacityTable` and `BreakdownPopover`, and supersede F004 Deviation `D5` (Team capacity controls move to Settings).
- **R5 (Overtime Edit Identity & Server-Side `kind` Enforcement)**:
  - "Today" is the server-local ISO date from `getServerTodayIsoDate()`.
  - Editing an existing overtime entry targets it by `id` (`PATCH /api/calendar/overtime/[id]`) and **preserves its original `memberId` and `kind`** — editing a past `planned` entry never overwrites or writes an `actual` entry.
  - Server domain rules (Constitution Principle III): `kind = 'actual'` MUST have `date < today` (`400 VALIDATION_ERROR` otherwise); creating new `kind = 'planned'` overtime requires `date >= today` (`400 VALIDATION_ERROR` for past dates — use `actual`). On `PATCH /api/calendar/overtime/[id]`, if `date` is changed, `actual` requires `newDate < today`, `planned` requires `newDate >= today` (`400`), and `(memberId, newDate, kind)` must not collide (`409`); if `date` is omitted, in-place note/duration edits on existing past `planned` entries are allowed. The `durationMinutes >= 60` minimum is enforced on `PATCH` **only when `durationMinutes` is supplied**, so note-only edits on legacy F005 rows `< 60` min still work.
- **R6 (`/calendar` Daily-Cell Semantics, Sprint Summary & Team-Row Sum)**: Under `A2`, daily `Dev h` cells on `/calendar` show `availableDayMinutes(d) × fteFactor / 60 + plannedOvertimeMinutes(d) / 60` (ceremonies and meetings are covered by Sprint-level General Work and not subtracted from daily cells). Remove `'events_exceed_day'` and `'events_exceed_sprint'` warnings from `engine.ts` (retaining `'over_deducted'` when `overheadMinutes > postFteAvailableMinutes`). Because daily cells do not distribute Sprint-level overhead, `/calendar` `Dev hours` shows **`Dev`**, **`vs PI`**, and **`vs Sprint`**, with unscaled Sprint overhead hours (`sprintOverheadHours = overheadMinutes / 60`) in the `Dev` tooltip (`D9`):
  - **Member row**: `Member Sprint Dev h = max(0, (Σ daily post-FTE availability) − Overhead) + Σ Planned OT` (tooltip explains unscaled Sprint overhead deducted after FTE).
  - **Team row**: `Team Sprint Dev h = Σ Member Sprint Dev h` (each Member clamped to `0` individually before summing; tooltip states per-Member clamping and notes when `teamHasClampedMember` is true), matching `/capacity` bit-for-bit.
- **R7 (Velocity Window, Seed Fallback & `daily_standup_minutes` Consumer)**:
  - Wire `teams.velocity_rolling_window` (default `4`, `1..12`) into `resolveNormalizedVelocity()` (renaming `'rolling_4_sprint'` → `'rolling_window'` across `types.ts`, `BreakdownPopover.tsx`, and tests). Per Handoff v3 §4, prefer `seedValue` (`manual_seed`) until `completedSprints.length >= windowSize`; once `completedSprints.length >= windowSize` and `totalActualDevDays > 0`, use `rolling_window`. If `seedValue == null` and `0 < completedSprints.length < windowSize`, fall back to `rolling_partial`.
  - `teams.daily_standup_minutes` (integer `0..120`, **`15`-minute steps** aligned with `CreateCeremonySchema`) prefills the default duration when creating a new recurring Daily stand-up ceremony (`is_recurring_daily = true`) on `/calendar` (if set to `0`, no auto-prefill is applied and manual ceremony creation defaults to `15` min).
- **R8 (`[OP 2026-12-03]` Approved — Training Recolour Scope & `MemberCapacityTable` Label Check)**: Migration `0005` updates `categories.color` from `#5C7A1F` to `#00B0F0` where `lower(trim(name)) = 'training' AND upper(color) = '#5C7A1F'` (operator-approved broader match covering any Training row still on `#5C7A1F`, user-created included; custom colours are preserved). Update `MemberCapacityTable.tsx` to detect default Training using `#00b0f0` instead of `#5c7a1f`.
- **Pre-resolved Context (Brief §8.7 — Actual overtime & velocity)**: Whether **actual overtime** feeds finalized actual development days and normalized velocity remains open in Handoff v3 and is **explicitly deferred** to F015 / F016. In F020, actual overtime is persisted as a **record only** with `0` capacity impact.

---

## Problem Statement

M0 (`F001`–`F005`, v0.5.1) established Azusa's local foundation, organization and cadence management (`/organization`), work categories, capacity engine and planner (`/capacity`), and team calendar with provisional holiday management (`/calendar` and `/calendar/holidays`). Because M0 shipped while Handoff v3 was still being finalized, configuration is scattered across standalone pages, the application shell still uses the pre-v3 profile menu and 42-icon set, Team-level defaults are conflated with PI-specific records, the capacity formula deducts overhead before FTE and double-counts ceremonies against General Work, and Team Calendar lacks the unified Day Entry dialog with multi-day leave and planned/actual overtime.

F020 consolidates all M0 configuration into the canonical v3 `/settings` experience, preserves per-PI allocation editing directly on `/capacity`, reconciles the affected M0 domain models and capacity calculation semantics without rebuilding completed M0 engines, updates the application shell (profile menu, About dialog, 47-icon Kumiko set, Backup and data), and prepares the codebase cleanly for F021 (Preferences) and M1 (`F006`+).

---

## Scope

### In Scope

1. **Unified Settings Shell (`/settings`)**:
   - Dedicated `/settings` route accessible from the profile menu, structured per Prototype v3 Board 7: independently scrollable left navigation with four groups separated by thin rules, active item highlighted in `#F2A65A` with bold ink text, and a full-width card main content area.
   - Full four-group navigation hierarchy (`A1`):
     - **Organization**: `ARTs and teams` (active) · `Iterations` (active) · `Locations and holidays` (active)
     - **ART settings**: `Work categories` (active) · `Workflows` (disabled — F014) · `Flags and thresholds` (disabled — F014/F016)
     - **Team settings**: `Planning and capacity` (active) · `Work item templates` (disabled — F007) · `Iteration board` (disabled — F014)
     - **App settings**: `Tags` (disabled — F007) · `Backup and data` (active)
   - Scope selectors rendered on their own row beneath the section title: ART picker for ART settings; `ART › [Team ▾]` breadcrumb for Team settings (ART text derived from the selected Team; Teams grouped by ART); no scope picker for Organization or App settings.
   - Generic, context-free wording (e.g., `"Applies from the next Sprint"`).
   - Shared v3 visual/interaction conventions: modals for all mutations, `⋯` row menus, `#F3F3F5` setting tiles, grey info (`ⓘ`), amber warning (`#FDF3E1`), and red problem (`#FDECEA`) boxes, primary `+ X` buttons white on ink.
   - Modular per-section component architecture reusing existing F001–F005 domain services.

2. **Organization & Holiday Management Migration (`F002`, `F005`)**:
   - Move existing `/organization` functionality into **Settings → Organization → ARTs and teams** (Board 7.1), **Iterations** (Board 7.2), and **Locations and holidays** (Board 7.3, combining F002 Locations with F005 Holiday Management).
   - Preserve all existing domain services, soft-archive/delete guards, holiday refresh/override/suppression rules, and historical records.
   - Redirect `/organization` → `/settings/organization/arts-and-teams` and `/calendar/holidays` → `/settings/organization/locations-and-holidays`. Update Team Calendar's Holidays card link to point directly to `/settings/organization/locations-and-holidays`.

3. **Work Categories v3 Alignment (`F003`)**:
   - Move Work Categories management into **Settings → ART settings → Work categories** (Board 7.4).
   - Update default Training colour to `#00B0F0` (`R8`), render colour swatches as `8px` rounded squares with custom-colour native picker last, remove the separate hex text input row, omit `workflow_id` (`D4`), and preserve development/overhead semantics and 100% validation.

4. **Planning & Capacity Settings, Team Defaults, Editable `/capacity` Allocations & Post-FTE Semantics (`F004`, `F005`)**:
   - Create **Settings → Team settings → Planning and capacity** (Board 7) with four full-width cards:
     - **Planning style**: `Owner` vs. `Distributed` (default `Distributed` per `A3`), generic `"Applies from the next Sprint"` note.
     - **Capacity and velocity**: Workday hours (default `8.0` h), Daily stand-up (default `15` min, `0..120` in `15`-min steps, prefilling recurring Daily stand-up duration on `/calendar` per `R7`), Velocity rolling window (default `4` Sprints, `1..12`, wired into `resolveNormalizedVelocity` per `R7`), Seed velocity (used until rolling window fills per `R7`).
     - **Overhead deduction defaults** (`D7` wording): Single Team-level mode switch (`teams.deduction_mode`: `fixed_hours` | `percent`, migrated from `fixed_days` → `fixed_hours` per `R3`), with per-overhead-category values stored in separate `fixed_hours_value` and `percent_value` columns so switching mode never silently reinterprets values or alters existing `overhead_deductions`. Defaults prefill `/capacity`'s bulk-apply dialog (`POST /api/capacity/overhead-deductions/bulk`), where `%` resolves against post-FTE available hours `(Gross − Leave) × FTE` in `0.25 h` steps (`A2`, `R2`, `R3`).
     - **Team allocation defaults**: Table displaying Category, ART default, Team override (may inherit ART default), Effective %, and Development total (must equal 100%). Stored in `team_category_defaults`, copied into explicit `team_category_allocations` at PI creation (`R2`); never mutates existing PI allocations (`A3`).
   - **Capacity Planner (`/capacity`) updates (`R1`, `R4`)**:
     - Make `TeamAllocationMatrix` **editable** on `/capacity`, reusing `PUT /api/categories/allocations` (and `DELETE /api/categories/allocations` reset to Team defaults) and displaying the F003 drift notice (`R1`).
     - Keep Team capacity settings in Settings → Planning and capacity (superseding F004 `D5`). The Capacity Planner header provides the Day off action when available.
     - Align the Normalized Velocity tile with v3 (`✎` override, `↺` reset using Kumiko `refresh`, amber styling when overridden, source tooltip; precedence `Sprint override → PI override → Rolling velocity → Team seed`).
     - Update `MemberCapacityTable` (including `#00b0f0` Training detection per `R8`) and `BreakdownPopover` to the post-FTE formula (`R4`), and display an amber advisory banner on PIs that have F005 ceremonies/meetings so operators can review General Work coverage (`R4`).
   - **Authoritative Capacity Calculation Semantics (`A2`, `R6`)**:
     - `Net Dev Hours = max(0, (Gross Hours − Leave Hours) × FTE − Training Hours − General Work Hours) + Planned Overtime Hours`.
     - F005 ceremonies/meetings are covered by General Work (not separately deducted in `/capacity` or `/calendar` daily `Dev h` cells; `'events_exceed_day'` / `'events_exceed_sprint'` warnings removed per `R6`).
     - Actual overtime is excluded from capacity (`0` impact).

5. **Unified Day Entry Dialog & Planned/Actual Overtime (`F005`)**:
   - Deliver one reusable **Day Entry** modal (`Add entry` / `Edit entry`, Prototype Board 3.1) shared by `/calendar` (Member × Day cell) and `/capacity` (`+ Day off`), structured for F013 reuse.
   - `Add entry` shows segmented switch `Day off | Overtime`:
     - **Day off**: `From` / `To` dates (atomic multi-day expansion across assigned Mon–Fri working weekdays skipping weekends and full-day Location holidays; `409 CONFLICT` on any overlap; `AM`/`PM` portion applies uniformly across expanded weekdays per `A4`), dynamic `Type` from `absence_types`, side-by-side `Portion` (`Full day` / `AM` / `PM`) and `Kind` (`Planned` / `Unplanned`), universally visible `Note` (shown in Team Calendar tooltip).
     - **Overtime**: `Date`, `Hours` (`>= 1.0 h` / `60` min in `0.25 h` / `15`-min increments), `kind` (`planned` | `actual`) enforced server-side (`actual` requires `date < today`; new `planned` requires `date >= today` per `R5`).
   - `Edit entry` operates on a single entry (`D6`):
     - Single-day absence edit (`Date`, `Type`, `Portion`, `Kind`, `Note`), `Cancel leave` (`status = 'cancelled'`, preserving history), and `Delete` (mistakes only, `DELETE /api/calendar/absences/[id]`, with grey explainer box).
     - Single overtime edit by `id` (`PATCH /api/calendar/overtime/[id]`), preserving original `memberId` and `kind` (never overwriting `actual` when editing past `planned` per `R5`), with clear inline message if a legacy `< 60` min F005 row is opened.

6. **Profile Menu & About Dialog (`F001`)**:
   - Update header `ProfileMenu` (Board 9.1): text-only items (`Preferences` disabled with `"Available in F021"` per `A1`/`D2`, `Settings`, `About`, divider, `Sign out` disabled with `"Available when Azusa supports multiple users"`), no icons/underlines, `#FCEFE2` current-page highlight.
   - Implement `AboutDialog` (`480px`, Board 9.1): Azusa logo, live `APP_VERSION` (`0.6.0`), live build identifier (`D3`), `"SAFe planning for Scrum Masters"`, copyable DB path, last backup timestamp with link to `/settings/app/backup-and-data`, and `Close`.

7. **Canonical 47-Icon Kumiko Set (`F001`)**:
   - Synchronize `src/ui/icons/` with `icons/icons.json` and `icons/svg/` (47 icons, 5 new icons, corrected geometry, stroke-width scaling: `>=16px → 1.75`, `13–15px → 2.2`, `<=12px → 2.6`).

8. **Backup and Data Settings & Startup Backup Rules (`F001`)**:
   - Create **Settings → App settings → Backup and data** (Board 7 & 7.8): Database card (`Healthy` green / `Problem found` red + Issue & next steps via `readHealth()` without 503-blocking on DB failure per `A5`), Backups card sorted by `createdAt` descending (`Automatic` / `Manual`), and Back up or restore card displaying exact CLI commands from `docs/operations/database-and-recovery.md` (no graphical restore).
   - Startup automatic backup: check once before migrations; take `backup-YYYYMMDD-HHMM-auto` if no automatic snapshot exists for today's local date (parsed from filename for `-auto`, or derived from `manifest.createdAt` in local time for legacy `-startup`) OR a migration is pending (when `.azusa-last-healthy.json` is valid and `latestMigrationTag` is missing/outdated; missing/invalid marker retains `skipped_unverified` precedence); keep newest 10 automatic snapshots; preserve all manual snapshots and `db-replaced-…` recovery.

9. **Persistence, Verification & Living Documentation**:
   - Migration `0005_settings_m0_alignment.sql` (`APP_VERSION = '0.6.0'`), upgrade/backup/golden/API/visual/E2E/`@axe-core/playwright` tests, and living documentation + ADRs `0004` & `0005`.

### Non-Goals (Out of Scope)

1. **Future Settings Sections**: `Workflows` (F014), `Flags and thresholds` (F014/F016), `Work item templates` (F007), `Iteration board` (F014), and `Tags` (F007) — disabled nav entries only (`A1`).
2. **Category-to-Workflow Association (`workflow_id`)**: Belongs to F014 (`D4`).
3. **Preferences Page (`F021`)**: Keep `Preferences` disabled in Profile menu (`A1`, `D2`).
4. **Read-Only Startup Mode on Integrity Failure (`A5`, `D5`)**: Deferred.
5. **Actual Overtime in Velocity / Actuals (`Brief §8.7`)**: Deferred to F015/F016.
6. **Multi-Day Absence Grouping (`group_id`)**: Edit entry operates per single day (`D6`).
7. **Graphical Backup or Restore Execution**: CLI-only with Azusa stopped.
8. **Meeting Dialog Copy Reconciliation**: v3 §9.1's Add meeting copy (*"shows whose hours it takes"*) is out of F020 scope under `A2`.
9. **Future Milestones & Multi-User Auth**: No F006–F019 features, broad `/capacity` layout redesign, authentication, or RBAC enforcement.

---

## Visual & Interaction Target (Constitution Principle II)

Approved targets in `docs/handoffs/azusa-handoff-v3.zip`: `Settings.dc.html` (`20`), `SettingsPeopleDialogs.dc.html` (`21`), `SettingsDialogs.dc.html` (`22`), `SettingsLocDialogs.dc.html` (`23`), `SettingsCatDialogs.dc.html` (`24`), `SettingsDataDialogs.dc.html` (`28`), `CapacityDialogs.dc.html` (`09`), `Capacity.dc.html` (`05`), `PreferencesDialogs.dc.html` (`30`), `Icons.dc.html` (`31`), `icons/icons.json`, `icons/svg/`. Fidelity guaranteed at `1440px`; `1024px` and `768px` adapt cleanly under Principle VII.

### Intentional, Justified Deviations from Prototype v3 in F020

| Area | Prototype v3 Reference | F020 Specified Behavior | Justification & Acceptance |
|---|---|---|---|
| **D1 — Disabled future Settings sections** | `Settings.dc.html` renders all 11 sections interactive. | 5 unshipped sections (`Workflows`, `Flags and thresholds`, `Work item templates`, `Iteration board`, `Tags`) render disabled with availability notes (`A1`). | Prevents premature F007/F014/F016 implementation while preserving v3 nav (`A1`, accepted `2026-12-03`). |
| **D2 — Disabled `Preferences` in Profile menu** | `PreferencesDialogs.dc.html` links `Preferences`. | `Preferences` renders disabled with `"Available in F021"` (`A1`). | Scopes F020 cleanly before F021 (`A1`, accepted `2026-12-03`). |
| **D3 — Live About metadata** | `PreferencesDialogs.dc.html` hardcodes `0.3.0`, `Build 2026.12.02`, `~/Azusa/azusa.db`. | Displays live `APP_VERSION` (`0.6.0`), build ID, resolved DB path, and live last backup. | Required by Brief §4.7 and Handoff v3 §15. |
| **D4 — No `workflow_id` picker in Work Categories** | `SettingsCatDialogs.dc.html` includes workflow selector. | Omits workflow selector until F014. | Brief §4.2 assigns `workflow_id` to F014. |
| **D5 — Deferred read-only startup mode** | Handoff v3 §12 proposes read-only boot on integrity failure. | Keeps F001 startup error handling and renders `"Problem found"` card when health reports an issue (`A5`). | Operator decision (`A5`, accepted `2026-12-03`). |
| **D6 — Single-day Edit entry for absences** | `CapacityDialogs.dc.html:19` shows `From`/`To` in `Edit entry`. | `Edit entry` edits the single selected `absences` row (single `Date` field; `Cancel leave` and `Delete` act on that day). Multi-day `From`/`To` applies to `Add entry`. | Existing F002/F005 `absences` table stores per-day rows with no `group_id` (`R5`, Review Pass 1). |
| **D7 — "Overhead deduction defaults" wording** | `Settings.dc.html:122` uses `"Overhead reserve defaults"` / `"reserve"`. | Uses `"Overhead deduction defaults"` / `"deduction"` at `1440px`. | Aligns with F004 operator decision & Brief §4.3 that overhead is a guaranteed deduction, not a discretionary reserve. |
| **D8 — Pre-0005 General Work review notice on `/capacity`** | `Capacity.dc.html` has no upgrade review banner. | Displays a dismissible amber advisory banner (`"Reviewed"` action) on `/capacity` **only** for pre-0005 Team × PI pairs that had any ceremony (including Daily stand-ups) or meeting in their Team-shifted PI window before migration `0005`. | Operator decision (`[OP 2026-12-03]`, `R4`) to flag upgraded PIs needing General Work review without affecting new PIs or calculations. |
| **D9 — Sprint summary on `/calendar`** | Handoff v3.1 uses `Dev`, `vs PI`, and `vs Sprint`. | Uses all three prototype columns. The `Dev` tooltip retains the unscaled Sprint overhead and the Member/Team reconciliation. | The v3.1 follow-up supersedes the separate Overhead column. |
| **D10 — Database status in Settings** | F001 CF2/D4 placed the Foundation Status Card and its diagnostic action on placeholder routes. | Placeholder routes omit the card and diagnostic button. Settings → Backup and data shows database status. `POST /api/health/check` remains available as an API-only operation. | Operator feedback moved status out of placeholders after Settings introduced a dedicated database page. |

---

## User Behavior

### User Story 1 — Settings Shell, Profile Menu, About Dialog & 47-Icon Kumiko Set (Priority: P1)

As a Scrum Master, I want to open Settings and About from the updated v3 profile menu, navigate the four-group Settings sidebar with clear scope selectors, and see the refreshed 47-icon Kumiko set consistently across Azusa, so all configuration and application metadata live in one predictable shell.

**Why this priority**: Foundation for every other F020 workflow (`AC01`, `AC12`, `AC13`).

**Independent Test**: From any screen at `1440px`: (1) click the profile avatar and verify text-only items (`Preferences` disabled with note, `Settings`, `About`, divider, `Sign out` disabled with `"Available when Azusa supports multiple users"`), zero icons/underlines; (2) click `About` and verify `480px` dialog shows Azusa logo, live `0.6.0` version, build ID, `"SAFe planning for Scrum Masters"`, copyable DB path, last backup with link to `/settings/app/backup-and-data`, and `Close`; (3) open `/settings`, verify `#FCEFE2` active highlight in profile menu, scrollable 4-group nav with `#F2A65A` active highlight and 5 disabled future sections; (4) verify scope selectors (ART picker in ART settings, `ART › [Team ▾]` breadcrumb grouped by ART in Team settings, none in Organization/App); (5) verify 47 Kumiko icons render with stroke widths `1.75` (`>=16px`), `2.2` (`13–15px`), and `2.6` (`<=12px`).

**Acceptance Scenarios**:
1. **Given** any screen, **When** opening the profile menu, **Then** text-only items render with `#FCEFE2` on the current page and disabled notes on `Preferences` and `Sign out`.
2. **Given** `About` is clicked, **Then** live metadata (`0.6.0`, build ID, DB path with working Copy, Last backup link) displays without hardcoded sample values.
3. **Given** `/settings`, **When** switching groups, **Then** active M0 sections load with appropriate scope pickers and future sections remain disabled (`A1`).

---

### User Story 2 — Organization & Holiday Management Migration + Legacy Route Redirects (Priority: P1)

As a Scrum Master, I want to manage ARTs, Teams, Members, PIs, Iterations, Locations, and annual public/company holidays inside **Settings → Organization**, with `/organization` and `/calendar/holidays` redirecting seamlessly, so I have one home for organizational and holiday configuration without losing any capability or data.

**Why this priority**: Migrates F002/F005 configuration while preserving all CRUD, assignment history, and holiday refresh/override/suppression invariants (`AC02`, `AC03`, `AC11`, `AC15`).

**Independent Test**: (1) Visit `/organization` → redirects to `/settings/organization/arts-and-teams`; visit `/calendar/holidays` → redirects to `/settings/organization/locations-and-holidays`; (2) create/edit/archive an ART, Team, Member (with FTE/Location/dated transfer), PI (verifying explicit `team_category_allocations` are copied for active Teams per `R2`), and Sprint with `±1` offset via v3 modals and `⋯` menus, reload, and verify persistence; (3) in `Locations and holidays`, manage Locations, add a company holiday, edit a library holiday (`manual` override), suppress a library holiday, run `Refresh from public calendars`, and verify overrides/suppressions/company holidays survive; (4) confirm Team Calendar's Holidays card link opens `/settings/organization/locations-and-holidays`.

**Acceptance Scenarios**:
1. **Given** legacy URL `/organization` or `/calendar/holidays`, **When** visited, **Then** it redirects to the corresponding Settings → Organization section.
2. **Given** `createPi` in Settings → Iterations, **When** a new PI is created, **Then** explicit `team_category_allocations` rows are written atomically for each active Team from Team defaults (falling back to ART defaults) (`R2`).
3. **Given** Locations and holidays, **When** refreshing public calendars, **Then** existing F005 override/suppression/company preservation rules remain intact.

---

### User Story 3 — Work Categories v3 Alignment in Settings (Priority: P1)

As a Scrum Master, I want to manage ART Work Categories inside **Settings → ART settings → Work categories** using `8px` rounded-square colour swatches, a custom native colour picker, and the updated `#00B0F0` Training colour, so category configuration matches v3 cleanly.

**Why this priority**: Consolidates F003 category catalog into Settings (`AC04`).

**Independent Test**: Open `/settings/art/work-categories`, select an ART: (1) verify default Training uses `#00B0F0` (and displays `TR` correctly on `/capacity`'s `MemberCapacityTable` per `R8`); (2) open Create/Edit category modal, verify `8px` rounded-square swatches, custom-colour tile last opening native colour picker, no hex text input row, and no `workflow_id` field; (3) save a custom colour, reload, and verify persistence; (4) verify development/overhead distinction, `maintenance_bugs` uniqueness, and 100% validation.

**Acceptance Scenarios**:
1. **Given** Work categories in Settings, **When** inspecting seeded Training, **Then** colour is `#00B0F0` and development/overhead categories remain distinct.
2. **Given** the Category modal, **When** picking a colour, **Then** swatches are `8px` rounded squares, the last tile opens the native colour picker, and no hex input row exists.

---

### User Story 4 — Planning & Capacity Settings, Team Defaults, Editable `/capacity` Allocations & Post-FTE Semantics (Priority: P1)

As a Scrum Master, I want to configure Team defaults under **Settings → Team settings → Planning and capacity**, edit per-PI allocations directly on `/capacity`, use the v3 Normalized Velocity override tile, and rely on the updated post-FTE capacity formula, so Team defaults and PI plans stay cleanly separated and accurate.

**Why this priority**: Reconciles F004/F005 domain models, preserves per-PI allocation editing, and applies the approved post-FTE formula (`AC05`–`AC08`, `A2`, `A3`, `R1`–`R4`, `R6`–`R7`).

**Independent Test**: (1) Open `/settings/team/planning-and-capacity` and pick a Team via `ART › [Team ▾]`: verify `Planning style` defaults to `Distributed` (`A3`), generic `"Applies from the next Sprint"` copy, `Workday hours` (`8.0`), `Daily stand-up` (`15` min, `15`-min steps — verify `5` min is rejected, `0` disables auto-prefill falling back to `15` min on manual add, and creating a new Daily stand-up on `/calendar` prefills this duration per `R7`), `Velocity rolling window` (`4`, `1..12`), and `Seed velocity`; (2) verify **one** Team-level overhead mode switch (`Fixed hours` | `% of available capacity`, `R3`) with `"Overhead deduction defaults"` heading (`D7`): set hours, switch to `%`, set `%`, switch back to `Fixed hours` and verify stored hours were NOT overwritten or reinterpreted (`R3`), and verify existing `overhead_deductions` remain unchanged; (3) edit Team allocation defaults (enforcing 100% total) and verify an **existing** PI's `team_category_allocations` are completely unchanged (`R2`), while creating a **new** PI copies the updated Team defaults; (4) on `/capacity`, verify the header shows only the Day off action and Team capacity controls are in Settings (`R4`), verify `TeamAllocationMatrix` is **editable** via `PUT /api/categories/allocations` with drift notice (`R1`), verify bulk-apply dialog prefills from Team overhead defaults (`R2`) and resolves `%` against `(Gross − Leave) × FTE` (`A2`, `R3`), verify Normalized Velocity tile supports `✎` / `↺` / amber / source tooltip, and verify an existing PI with F005 ceremonies/meetings shows the amber General Work review notice (`R4`); (5) verify a `0.5` FTE Member with `80 h` gross, `8 h` leave, `4 h` Training, `6 h` General Work, `2 h` F005 ceremony, and `2 h` planned overtime yields `max(0, (80 − 8) × 0.5 − 4 − 6) + 2 = 28.0 h` on both `/capacity` and `/calendar` (`A2`, `R6`).

**Acceptance Scenarios**:
1. **Given** a Team in Settings → Planning and capacity, **When** switching `deduction_mode` between `fixed_hours` and `percent`, **Then** stored hours and percentage values remain independent without reinterpretation and existing `overhead_deductions` do not change (`R3`).
2. **Given** modified Team allocation defaults, **When** inspecting an existing PI on `/capacity`, **Then** its explicit `team_category_allocations` are unchanged and remain directly editable on `/capacity` (`R1`, `R2`); when creating a new PI, it copies the Team defaults (`R2`).
3. **Given** a `0.5` FTE Member with overhead deductions, F005 ceremonies, and planned overtime, **When** capacity is computed, **Then** `Net Dev Hours = max(0, (Gross − Leave) × FTE − Training − General Work) + Planned Overtime` without double-deducting ceremonies (`A2`, `R6`).
4. **Given** a Sprint with both overhead deductions (`Training` + `General Work`) and `planned` overtime, **When** viewing `/calendar` `Dev hours`, **Then** daily cells display `day × FTE + planned OT`, the `Dev` tooltip includes Sprint overhead in hours, and the reconciled Sprint `Dev` matches `/capacity` bit-for-bit (`R6`, `D9`).
5. **Given** completed Sprint history shorter than `velocity_rolling_window`, **When** `seedValue` is set, **Then** `resolveNormalizedVelocity` returns `manual_seed` until the window fills (`R7`).

---

### User Story 5 — Unified Day Entry Dialog & Planned/Actual Overtime (Priority: P1)

As a Scrum Master, I want one reusable Day Entry dialog on `/calendar` and `/capacity` to log single- or multi-day Days Off and Planned or Actual Overtime, with absence notes visible to everyone and safe edit semantics, so leave and overtime recording is consistent and preserves historical accuracy.

**Why this priority**: Aligns F005 with Board 3.1 and enforces overtime `kind` invariants (`AC09`, `AC10`, `A4`, `R5`, `D6`).

**Independent Test**: (1) On `/calendar`, click a cell → `Add entry` opens with `Day off | Overtime`; (2) submit multi-day `Day off` (`From` Friday to `To` Tuesday across weekend + full-day Location holiday, testing both `Full day` and `AM` portion), reload, and verify `absences` rows created only on eligible assigned weekdays (`A4`); (3) submit overlapping multi-day `Day off` and verify atomic `409 CONFLICT` with zero partial writes (`A4`); (4) add a note and verify public tooltip visibility; (5) click an existing absence → `Edit entry` edits that single day (`D6`), `Cancel leave` sets `status = 'cancelled'`, and `Delete` hard-deletes mistakes; (6) log `Actual` overtime on a past date (`0` capacity impact) and `Planned` overtime on a current/future date (`min 1.0 h`, `0.25 h` steps, post-FTE addition), verify server rejects `actual` on future date and new `planned` on past date (`400`), and verify editing a past `planned` overtime entry by `id` updates that `planned` row without overwriting any `actual` row (`R5`); (7) on `/capacity`, click `+ Day off` and verify it opens the same `DayEntryModal`.

**Acceptance Scenarios**:
1. **Given** multi-day `Day off` `[From .. To]`, **When** submitted, **Then** one `absences` row per eligible assigned weekday is created (skipping weekends and full-day holidays; `AM`/`PM` applied uniformly), or the entire range fails atomically (`409`) on overlap (`A4`).
2. **Given** an existing past `planned` overtime row, **When** edited via `Edit entry` (`PATCH /api/calendar/overtime/[id]`), **Then** its original `memberId` and `kind = 'planned'` are preserved without touching any `actual` row on that date (`R5`).
3. **Given** a legacy F005 overtime row with `< 60` min opened in `Edit entry`, **When** attempting to save `< 60` min, **Then** an inline validation message explains the `1.0 h` minimum.

---

### User Story 6 — Backup and Data Settings & Startup Snapshot Alignment (Priority: P2)

As an operator, I want to inspect database health, schema version, and Automatic/Manual snapshots in **Settings → App settings → Backup and data**, and rely on once-per-local-day (or pre-migration) automatic startup backups keeping the newest 10 automatic snapshots, so local data safety is transparent and restarts never evict older daily backups.

**Why this priority**: Surfaces F001 backup/health in Settings and aligns snapshot lifecycle with v3 (`AC14`, `A5`).

**Independent Test**: (1) Open `/settings/app/backup-and-data` and verify Database card (`Healthy`, DB location, schema `0006_sprint_archive`, last checked), Backups table sorted by `createdAt` descending (`Automatic`/`Manual`), and Back up or restore card with exact CLI commands from `docs/operations/database-and-recovery.md` (including `--force-overwrite-active`) and zero graphical restore buttons; (2) verify when `readHealth()` reports a problem, `GET /api/settings/backup-data` returns `200` with `status: 'problem_found'` and the red `Problem found` card renders (`A5`); (3) verify same-day restart skips duplicate automatic snapshot (using local date from `-auto` filename or `manifest.createdAt` for legacy `-startup`), pending migration on a valid healthy marker triggers a pre-migration snapshot, missing/invalid marker preserves `skipped_unverified`, and pruning keeps 10 newest automatic + all manual snapshots.

**Acceptance Scenarios**:
1. **Given** a healthy or unhealthy database, **When** `/settings/app/backup-and-data` loads, **Then** `GET /api/settings/backup-data` returns `200` with `Healthy` or `Problem found` (+ issue/next steps) and snapshots sorted by `createdAt` desc (`A5`).
2. **Given** a legacy `-startup` snapshot taken near midnight UTC, **When** the daily check runs, **Then** its local date is derived from `manifest.createdAt` so it is never misclassified.

---

### User Story 7 — Persistence, Upgrade Migration, Backup/Restore, Visual Fidelity & Living Docs (Priority: P2)

As an operator, I want F020's schema changes to migrate cleanly from `0004_team_calendar_availability` (v0.5.1), preserve all M0 data, pass `db:backup`/`db:restore` round-trips, match Prototype v3 at `1440px` (while staying accessible at `1024px` and `768px`), and keep all repository documentation synchronized.

**Why this priority**: Enforces Constitution Principles II, III, IV, V, VI, and VII (`AC15`, `AC16`).

**Independent Test**: Run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, and `npm run test:e2e` (including `@axe-core/playwright` across `1440px`, `1024px`, `768px`), and verify all affected living docs (`README.md`, `docs/REPO_MAP.md`, `docs/feature-roadmap.md`, `docs/architecture/{overview,domain-model,data-dictionary}.md`, ADRs `0004` & `0005`, `docs/operations/database-and-recovery.md`, `CHANGELOG.md`) are updated.

**Acceptance Scenarios**:
1. **Given** a v0.5.1 database (`0004`) populated with F001–F005 records (including partially configured PI allocations, `fixed_days` deduction mode, `< 60` min overtime, default `#5C7A1F` Training and custom-coloured Training), **When** migration `0005_settings_m0_alignment.sql` runs, **Then** all records survive intact, missing PI allocations backfill cleanly, `fixed_days → fixed_hours`, default Training updates to `#00B0F0` while custom colours remain unchanged, and `APP_VERSION` advances to `0.6.0`.

---

## Acceptance Criteria

### Functional Requirements

- **FR-001** *(AC01, A1, D1)*: `/settings` MUST provide the v3 four-group left navigation (independently scrollable, `#F2A65A` active highlight), scope selectors (`ART` picker; derived `ART › [Team ▾]` breadcrumb grouped by ART; none for Organization/App), generic wording, modal-driven mutations, `⋯` row menus, `#F3F3F5` tiles, and disabled entries with availability notes for future sections.
- **FR-002** *(AC02, AC03, AC11)*: `/organization` and `/calendar/holidays` capabilities MUST relocate into `Settings → Organization` (`ARTs and teams`, `Iterations`, `Locations and holidays`), reusing existing F002/F005 services and redirecting legacy routes cleanly.
- **FR-003** *(AC04, D4, R8)*: `Settings → ART settings → Work categories` MUST render `8px` rounded-square swatches with custom-colour native picker last, omit the hex input row and `workflow_id`, update default Training colour to `#00B0F0` (and update `MemberCapacityTable.tsx` Training detection), and preserve 100% validation.
- **FR-004** *(AC05, AC08, A3, R3, R7, D7)*: `Settings → Team settings → Planning and capacity` MUST persist Team `planning_style` (default `'distributed'`), `hours_per_day` (default `8.0`), `daily_standup_minutes` (default `15`, `0..120` in `15`-min steps, prefilling `/calendar` Daily stand-up duration; `0` falls back to `15` min on manual add), `velocity_rolling_window` (default `4`, `1..12`, wired into `resolveNormalizedVelocity` with seed fallback until window fills), `seed_normalized_velocity`, single Team-level `deduction_mode` (`'fixed_hours' | 'percent'`), `team_overhead_defaults` (separate `fixed_hours_value` and `percent_value` columns per overhead category, headed `"Overhead deduction defaults"`), and `team_category_defaults` (100% total across active development categories).
- **FR-005** *(AC08, A3, R1, R2, R4)*: Team defaults MUST remain strictly separate from PI-specific `team_category_allocations` and `overhead_deductions`. `createPi()` (and `createTeam()` for active non-closed PIs) MUST copy effective defaults into explicit `team_category_allocations` idempotently (`ON CONFLICT DO NOTHING`) with zero live inheritance and zero writes on `GET`. Per-PI allocations MUST be editable directly on `/capacity` (`TeamAllocationMatrix` reusing `PUT/DELETE /api/categories/allocations` with drift notice). Team capacity settings controls MUST live in Settings → Planning and capacity (superseding F004 `D5`). `team_overhead_defaults` MUST prefill `/capacity`'s bulk-apply dialog (`POST /api/capacity/overhead-deductions/bulk`), which remains the sole path resolving defaults into `overhead_deductions` hours.
- **FR-006** *(AC06)*: `/capacity` MUST align the Normalized Velocity tile with v3 (`✎`, `↺` refresh icon, amber overridden treatment, source tooltip) preserving `Sprint override → PI override → Rolling velocity → Team seed`.
- **FR-007** *(AC07, A2, R4, R6, D8, D9)*: `src/domain/capacity/engine.ts` MUST compute `Net Dev Hours = max(0, (Gross Hours − Leave Hours) × FTE − Training Hours − General Work Hours) + Planned Overtime Hours`: ceremonies/meetings are covered by General Work (not separately deducted on `/capacity` or `/calendar` daily cells; `'events_exceed_day'` / `'events_exceed_sprint'` warnings removed), `%` overhead resolves against `(Gross − Leave) × FTE` in `0.25 h` steps, actual overtime has `0` impact, `/calendar` `Dev hours` shows `Dev`, `vs PI`, and `vs Sprint` and retains unscaled Sprint overhead in the Member/Team reconciliation tooltips (`D9`), `/capacity` displays a persistently dismissible (`"Reviewed"`) amber notice **only** for pre-0005 Team × PI pairs with any ceremony (including Daily stand-ups) or meeting in their Team-shifted PI window before migration `0005` (`D8`), and `MemberCapacityTable` + `BreakdownPopover` reflect post-FTE overhead.
- **FR-008** *(AC09, AC10, A4, R5, D6)*: One reusable `DayEntryModal` (`Day off | Overtime`) MUST be shared by `/calendar` and `/capacity` (`+ Day off`) and structured for F013 reuse: multi-day `Day off` expands atomically across assigned Mon–Fri weekdays skipping weekends and full-day Location holidays (`409` on overlap; `AM`/`PM` uniform across range), single-day `Edit entry` supports `Cancel leave` and `Delete`, absence notes are universally visible; `Overtime` enforces `>= 60` min in `15`-min increments, server-enforced `kind` (`actual` requires `date < today`; new `planned` requires `date >= today`), and edit-by-`id` (`PATCH /api/calendar/overtime/[id]`) preserving original `memberId` and `kind`.
- **FR-009** *(AC12, A1, D2, D3)*: Header `ProfileMenu` MUST render text-only items (`Preferences` disabled with F021 note, `Settings`, `About`, divider, `Sign out` disabled with multi-user note), `#FCEFE2` active highlight, and open the `480px` `AboutDialog` with live `APP_VERSION`, build ID, copyable DB path, and link to `/settings/app/backup-and-data`.
- **FR-010** *(AC13)*: Icon system MUST synchronize with the canonical 47-icon v3 Kumiko set (`icons/icons.json`) with size-based stroke-width scaling (`1.75` / `2.2` / `2.6`).
- **FR-011** *(AC14, A5, D5)*: `/settings/app/backup-and-data` MUST render Database (`Healthy` / `Problem found` via `GET /api/settings/backup-data` returning `200` on structured health errors without `organizationDb()` `503`), Backups sorted by `createdAt` desc (`Automatic` / `Manual`), and CLI-only Back up or restore card using exact commands from `docs/operations/database-and-recovery.md`. Startup automatic backup MUST check once before migrations, derive local date from `-auto` filename or `manifest.createdAt` for legacy `-startup`, preserve `skipped_unverified` precedence on missing/invalid healthy marker, trigger on pending migration when healthy marker is valid, keep newest 10 automatic + all manual snapshots, and preserve `db-replaced-…` recovery.
- **FR-012** *(AC15, AC16)*: Migration `0005_settings_m0_alignment.sql` MUST upgrade cleanly from `0004` (`APP_VERSION = '0.6.0'`), backfill missing PI allocations, migrate `fixed_days → fixed_hours`, preserve all M0 records, pass `db:backup`/`db:restore` round-trips, enforce strict Zod validation, and update all affected living documentation and ADRs `0004` & `0005`.

### Measurable Success Criteria

- **SC-001**: 100% of unit, updated golden capacity-engine (with before/after documentation), velocity rolling-window/seed, multi-day absence expansion, overtime `kind`/date-rule, startup backup (daily, midnight legacy `-startup`, pending-migration, `skipped_unverified`, `createdAt` sort, 10-auto retention), and API route contract tests pass in Vitest.
- **SC-002**: Upgrade migration `0004 → 0005` preserves 100% of seeded M0 records and CLI `db:backup` → `db:restore` round-trips 100% of F020 records.
- **SC-003**: Playwright E2E workflows covering `/settings`, redirects, editable `/capacity` allocations, velocity override, `+ Day off`, `/calendar` unified `DayEntryModal`, and Backup & data pass with reload persistence.
- **SC-004**: Updated screens match the scoped v3 and v3.1 prototypes at `1440px` (with deviations `D1`–`D10`) and pass visual geometry + `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px`.
- **SC-005**: All quality gates (`lint`, `format:check`, `typecheck`, `test:run`, `build`, `test:visual`, `test:e2e`) exit `0`, and all living docs + ADRs `0004` & `0005` are updated.

---

## Edge Cases

- **Multi-day Day off spanning only weekends/holidays (`A4`)**: Yields zero eligible weekdays → rejected with `400 VALIDATION_ERROR`, zero rows created.
- **Multi-day Day off with partial overlap (`A4`)**: Rejects entire range atomically (`409 CONFLICT` naming conflicting date(s)), zero rows created.
- **Multi-day Day off with `AM` or `PM` portion**: Applies `AM` or `PM` uniformly to every expanded working weekday in `[From .. To]`.
- **Existing `planned_overtime` rows `< 60` min from F005**: Migration `0005` preserves them untouched (`CHECK >= 15`); when opened in `Edit entry`, UI shows a clear inline message explaining that saving requires at least `1.0 h` (or the user may delete the entry).
- **Editing past `planned` overtime (`R5`)**: Targets row by `id` (`PATCH /api/calendar/overtime/[id]`), keeping `kind = 'planned'` without touching any `actual` row on that date.
- **Switching `teams.deduction_mode` (`R3`)**: `fixed_hours_value` and `percent_value` are stored separately, so toggling `fixed_hours ↔ percent` never silently reinterprets stored numbers or mutates existing `overhead_deductions`.
- **Partially configured PI on migration `0005` (`R2`)**: Backfills only missing active development categories (`ON CONFLICT DO NOTHING`), preserving every existing explicit `override_pct`.
- **Drifted defaults when creating a new PI (`R2`)**: Copies raw effective percentages verbatim without blocking PI creation and surfaces the drift notice on `/capacity`.
- **Legacy `-startup` snapshot near UTC midnight**: Local date is derived from `manifest.createdAt` (not the UTC filename stamp) so daily check is accurate across all timezones.
- **Missing/invalid `.azusa-last-healthy.json` with pending migration**: `skipped_unverified` wins — never snapshots an unverified cluster over healthy backups.
- **Archived ART/Team in Settings**: Archived Teams are read-only; active Teams are grouped by ART in the Team scope selector.

---

## Data Considerations

### 1. Persistence Conventions & Constitution Principle III
- Local PGlite managed by Drizzle ORM (`0005_settings_m0_alignment.sql` + journal & snapshot), `auditColumns()`, `ON DELETE RESTRICT`.
- Team defaults (`team_category_defaults`, `team_overhead_defaults`, `teams.planning_style`, `teams.deduction_mode`) are strictly separated from PI-specific planning rows (`team_category_allocations`, `overhead_deductions`).
- Zero `PlanVersion`, `PICommitment`, `SprintCommitment`, or `Actuals` tables created in F020.

### 2. Schema Additions & Reconciliations

| Conceptual Entity | Table & Key Fields | Key Invariants |
|---|---|---|
| **Team (`teams` — extended)** | Adds `planning_style` (`'owner' \| 'distributed'`, default `'distributed'`), `daily_standup_minutes` (integer `0..120`, `% 15 = 0`, default `15`), `velocity_rolling_window` (integer `1..12`, default `4`). Migrates `deduction_mode` `'fixed_days'` → `'fixed_hours'` (`CHECK IN ('fixed_hours', 'percent')`, default `'fixed_hours'`). | Single overhead mode per Team (`R3`). `planning_style` applies to subsequent Sprints. |
| **Team PI Capacity Reviews (`team_pi_capacity_reviews`, new)** | `id`, `team_id`, `pi_id`, `review_kind` (`'post_fte_general_work'`), nullable `dismissed_at`, audit columns. Unique `(team_id, pi_id, review_kind)`. | Populated by migration `0005` **only** for pre-0005 Team × PI pairs with any ceremony (including Daily stand-ups) or meeting in their Team-shifted PI window (`R4`, `D8`). New PIs never get rows; informational only; cleaned up inside `deletePi`/`deleteTeam`. |
| **Team Allocation Defaults (`team_category_defaults`, new)** | `id`, `team_id`, `category_id`, `override_pct` (integer `0..100`), audit columns. Unique `(team_id, category_id)`. | Sparse overrides (absent inherits ART default); effective active dev total MUST equal `100%`. Copied into `team_category_allocations` at PI creation (`R2`). |
| **Team Overhead Deduction Defaults (`team_overhead_defaults`, new)** | `id`, `team_id`, `category_id`, nullable `fixed_hours_value` (`0..744`, `0.25` steps), nullable `percent_value` (`0..100`), audit columns. Unique `(team_id, category_id)`. | No per-category `mode` column (`R3` — uses `teams.deduction_mode`). Separate hour/% columns prevent silent reinterpretation. Prefills `/capacity` bulk-apply dialog (`R2`). |
| **PI Allocations (`team_category_allocations` — F003 backfill)** | Existing table; migration `0005` backfills missing active dev categories for all existing `(team, pi)` pairs (`ON CONFLICT DO NOTHING`). | Explicit snapshot rows after PI creation/migration; zero live inheritance (`R2`). |
| **Overtime (`planned_overtime` — extended)** | Adds `kind` (`'planned' \| 'actual'`, default `'planned'`); unique index replaced with `(member_id, date, kind)`. | SQL `CHECK >= 15` preserved for legacy upgrade safety; API enforces `>= 60` min (`% 15 = 0`), `actual` requires `date < today`, new `planned` requires `date >= today` (`R5`). |
| **Categories (`categories` — conditional recolour)** | Migration updates `color = '#00B0F0'` where `lower(trim(name)) = 'training' AND upper(color) = '#5C7A1F'` (`R8`). | Custom colours preserved; no `workflow_id` (`D4`). |
| **Backup Snapshots (filesystem)** | New automatic snapshots use `backup-YYYYMMDD-HHMM-auto` (local date); legacy `backup-*-startup` uses `manifest.createdAt` for local date; Backups list sorted by `createdAt` desc. | Newest 10 automatic retained; all manual retained; `skipped_unverified` wins over `migrationPending` on missing/invalid healthy marker. |
