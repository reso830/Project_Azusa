# Tasks: Settings Consolidation & M0 Alignment (F020)

**Branch**: `020-settings-m0-alignment` | **Date**: 2026-12-04 (Review Pass 7)  
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Data Model**: [data-model.md](./data-model.md) · **Contracts**: [contracts/api.md](./contracts/api.md)

## Conventions

- **Status legend**: `[x]` done · `[ ]` pending · `[~]` skipped
- **Parallel marker**: `[P]` indicates tasks touching distinct files with no shared edits that can run in parallel within the same phase
- **Phase dependencies**: `01 → 02 → 03 → 04 → 05 → 06 → 07 → 08` (every phase is additive and leaves the test suite, typecheck, and linter green)
- **Verification commands**: `npm run test:run` · `npm run lint` · `npm run format:check` · `npm run typecheck` · `npm run build` · `npm run test:visual` · `npm run test:e2e`

## Phase Summary

| Phase | Focus | Task IDs | User Stories |
|---|---|---|---|
| **Phase 01** | Pure Domain Rules, Post-FTE Engine, Velocity Window, Absence Range & Unit Tests | `T001–T004` | `US1, US3, US4, US5` |
| **Phase 02** | Drizzle Schema, Migration `0005` Backfill, Startup Backup Alignment & Migration Tests | `T005–T007` | `US4, US5, US6, US7` |
| **Phase 03** | Settings, PI-Copy, Bulk-Apply & Calendar Services, Delete Guards & Persistence Tests | `T008–T011` | `US2, US4, US5, US6, US7` |
| **Phase 04** | Local HTTP API Route Handlers (`/api/about`, `/api/settings/*`, `/api/calendar/*`) & Route Tests | `T012–T014` | `US1, US4, US5, US6` |
| **Phase 05** | 47-Icon Kumiko Sync, v3 Profile Menu & About, Settings Shell, Active Sections & Redirects | `T015–T024` | `US1, US2, US3, US4, US6` |
| **Phase 06** | Shared Day Entry Modal, Editable `/capacity` Allocations & Alignment, `/calendar` Alignment, Visual & E2E Suites | `T025–T031` | `US4, US5, US7` |
| **Phase 07** | Release Prep (Version Sync `0.6.0`, Living Documentation & ADRs `0004` / `0005`) | `T032–T036` | `US7` |
| **Phase 08** | Browser Smoke Test (Real-Browser Verification of Merge State) | `T037–T043` | `US1, US2, US3, US4, US5, US6, US7` |

---

## Phase 01: Pure Domain Rules, Post-FTE Engine, Velocity Window, Absence Range & Unit Tests

**Purpose**: Establish pure TypeScript domain contracts for Settings navigation and Team defaults (single Team `deduction_mode` with separate hour/% values per `R3`), multi-day absence range expansion (`A4`), overtime `kind` + `min 60` + edit-by-`id` schemas (`R5`), Training `#00B0F0`, and update `src/domain/capacity/` to the post-FTE formula (`A2`, `R6`) and `velocity_rolling_window` + seed fallback (`R7`), verified deterministically with Vitest.

- [x] **T001** `[P]` `[US1, US3, US4]` Create Settings navigation/defaults domain module and update Training sample colour
  - **Target files/components**: `src/domain/settings/nav.ts`, `src/domain/settings/schemas.ts`, `src/domain/categories/sample-catalog.ts`
  - **Expected behavior**:
    - `nav.ts`: Export `SETTINGS_NAV_GROUPS` matching Board 7's four groups with canonical routes for the 6 active M0 sections and `disabled: true` + availability notes for the 5 future sections (`A1`, `D1`).
    - `schemas.ts`: Define `.strict()` Zod v4 schemas for `UpdateTeamDefaultsSchema` (`planningStyle`, `hoursPerDay`, `dailyStandupMinutes` `0..120` step `15`, `velocityRollingWindow` `1..12`, `seedNormalizedVelocity`, single `deductionMode: 'fixed_hours' | 'percent'` per `R3`, `overheadDefaults[]` with separate nullable `fixedHoursValue` and `percentValue`, `allocationOverrides[]`), plus pure `resolveTeamAllocationDefaultsView()`.
    - `sample-catalog.ts`: Update default `Training` colour from `#5C7A1F` to `#00B0F0` (`AC04`).
  - **Constraints**: Pure TypeScript + `zod` only; zero DB/React/Next.js imports; no `workflow_id` (`D4`).
  - **Validation/test location**: `tests/unit/settings-domain.test.ts` (`T004`).
  - **Out-of-scope files/components**: Persistence (`Phase 02`), UI (`Phase 05`).

- [x] **T002** `[P]` `[US5]` Add pure multi-day Day off range expansion and update calendar Zod schemas for range & Planned/Actual overtime
  - **Target files/components**: `src/domain/calendar/absence-range.ts`, `src/domain/calendar/schemas.ts`
  - **Expected behavior**:
    - `absence-range.ts`: Export pure `expandMultiDayAbsenceRange({ fromDate, toDate, assignments, effectiveHolidays })` returning eligible assigned Mon–Fri working weekdays within `[fromDate .. toDate]`, skipping weekends and full-day Location holidays (`A4`).
    - `schemas.ts`: Add `CreateCalendarAbsenceInputSchema` for single-day `{ date }` and multi-day `{ fromDate, toDate }` (`fromDate <= toDate`). Retain the single-day `CreateCalendarAbsenceSchema` for the existing service and route until their scheduled switch. Add `UpsertOvertimeSchema` (`durationMinutes` `60..1440` `% 15 === 0`, `kind?: 'planned' | 'actual'`), `UpdateOvertimeByIdSchema` (`date?`, `durationMinutes?` [validated `>= 60` only when supplied], `note?` — cannot change `memberId` or `kind` per `R5`), and `DeleteOvertimeQuerySchema` (`memberId`, `date`, `kind?`).
  - **Constraints**: Pure TypeScript + `zod` only; zero hardcoded `AbsenceType.code`; reject unknown keys and actor IDs.
  - **Validation/test location**: `tests/unit/calendar-domain.test.ts` (`T004`).
  - **Out-of-scope files/components**: Calendar service (`Phase 03`), API routes (`Phase 04`).

- [x] **T003** `[US4, US5]` Update pure capacity engine (`A2`, `R6`), velocity rolling window (`R7`), and immediate UI type consumers (keeping `DeductionMode` cutover atomic in `Phase 02` `T005`)
  - **Target files/components**: `src/domain/capacity/types.ts`, `src/domain/capacity/engine.ts`, `src/domain/capacity/velocity.ts`, `src/ui/calendar/CalendarGrid.tsx` (`:19-20, 468`), `src/ui/capacity/BreakdownPopover.tsx` (`:19-23, 53`), `src/ui/capacity/MemberCapacityTable.tsx` (`:24-30`)
  - **Expected behavior**:
    - `types.ts`: Rename `VelocitySource` `'rolling_4_sprint'` → `'rolling_window'` (`src/domain/capacity/types.ts:14`); add optional `kind?: 'planned' | 'actual'` on overtime entries (treating omitted `kind` as `'planned'` so existing F005 rows without `kind` still count at the Phase 01 gate before `0005` adds the `NOT NULL DEFAULT 'planned'` column); remove `'events_exceed_day'` / `'events_exceed_sprint'` warning codes (`R6`); add `needsGeneralWorkReview?: boolean` on `TeamPiCapacityView` (populated from `team_pi_capacity_reviews` in `capacity-service.ts`, NOT from live ceremonies per `R4`/`D8`). *(Leave `DeductionMode` `'fixed_days' | 'percent'` intact in Phase 01 so Phase 01 stays 100% green before the atomic `fixed_days → fixed_hours` cutover in Phase 02 `T005`.)*
    - `CalendarGrid.tsx`, `BreakdownPopover.tsx`, `MemberCapacityTable.tsx` (type-compatibility update only): Update `'rolling_4_sprint'` → `'rolling_window'` and remove stale `'events_exceed_day'` / `'events_exceed_sprint'` switch/label references so `npm run typecheck` stays green at the end of Phase 01.
    - `engine.ts`:
      1. Compute `postFteAvailableMinutes = availability.availableMinutes * member.fteFactor`; `afterOverheadMinutes = postFteAvailableMinutes - overheadMinutes` (emit `'over_deducted'` if negative); `devMinutesRaw = Math.max(0, afterOverheadMinutes) + plannedOvertimeMinutes` (`A2`).
      2. Daily calendar `Dev h` cell = `availableDayMinutes * fteFactor / 60 + plannedOvertimeMinutes / 60` (`R6`); Member `Overhead` summary exposes **unscaled** `sprintOverheadHours = overheadMinutes / 60` (retiring FTE-scaled `sprintOverheadPostFteHours` from display), and `teamSprintDevHours = Σ member.sprintDevHours` (clamped per Member before summing, `D9`); ceremonies/meetings remain visible in cell metadata without reducing capacity (`A2`).
      3. Filter overtime by `(entry.kind ?? 'planned') === 'planned'` for capacity so omitted `kind` defaults to `'planned'` in Phase 01 and `kind === 'actual'` has `0` capacity impact.
      4. Update `'percent'` branch of `computeBulkOverheadDeductionHours()` to resolve against post-FTE available hours `((availableMinutes * fteFactor) / 60) * value / 100` snapped to `0.25 h` (`A2`).
    - `velocity.ts`: Add `windowSize = 4` parameter to `resolveNormalizedVelocity()`; prefer `seedValue` (`manual_seed`) while `completedSprints.length < windowSize`; use rolling window (`rolling_window`) once `completedSprints.length >= windowSize` and `totalActualDevDays > 0` (falling back to `rolling_partial` only when `seedValue == null` and `0 < completedSprints.length < windowSize`) (`R7`).
  - **Constraints**: Domain files remain pure TypeScript with zero DB/React/Next.js imports; `npm run typecheck` and `npm run test:run` exit `0` at end of Phase 01.
  - **Validation/test location**: `tests/unit/capacity-engine.test.ts`, `tests/unit/capacity-golden.test.ts`, `tests/integration/calendar-persistence.test.ts`, and `tests/integration/capacity-persistence.test.ts` (`T004`).
  - **Out-of-scope files/components**: `fixed_days → fixed_hours` rename (`Phase 02` `T005`), full UI visual alignment (`Phase 06`).

- [x] **T004** `[US1, US3, US4, US5]` Add and update pure Vitest unit & golden tests + align existing capacity/calendar persistence formula assertions for Phase 01 green gate
  - **Target files/components**: `tests/unit/settings-domain.test.ts` (create), `tests/support/capacity-golden-fixture.ts` (update post-FTE expectations), `tests/unit/capacity-engine.test.ts` (update), `tests/unit/capacity-golden.test.ts` (update), `tests/unit/calendar-domain.test.ts` (update), `tests/integration/calendar-persistence.test.ts` (update post-FTE Dev h & removed event-deduction assertions), `tests/integration/capacity-persistence.test.ts` (update post-FTE expectations)
  - **Expected behavior**:
    - `settings-domain.test.ts`: Verify `SETTINGS_NAV_GROUPS`, `UpdateTeamDefaultsSchema` (single `deductionMode`, separate hour/% values, `15`-min stand-up steps rejecting `5`-min and accepting `0`/`15`/`30`, `1..12` velocity window), and `resolveTeamAllocationDefaultsView()`.
    - `capacity-engine.test.ts` & `capacity-golden.test.ts`: Update golden fixtures with documented before/after expectations for post-FTE overhead (`R4`) and `'rolling_window'` rename (`capacity-engine.test.ts:472`); test `0.5` FTE Member with `Gross`, `Leave`, `TR`, `GW`, F005 ceremonies/meetings (asserting zero double-deduction and zero `events_exceed_*` warnings per `A2`/`R6`), `planned` (including omitted `kind` fallback for Phase 01 existing rows) vs. `actual` overtime, **a golden Sprint for a `< 1.0` FTE Member combining overhead (`Training` + `General Work`) and `planned` overtime asserting daily cells (`day × FTE + planned OT`), unscaled `sprintOverheadHours`, and reconciled Member `Dev h` match `/capacity` bit-for-bit**, **a two-Member Team golden case (Member A: `8 h` post-FTE, `12 h` overhead → `0 h`; Member B: `8 h` post-FTE, `0 h` overhead → `8 h`) asserting `teamSprintDevHours === 8.0` (not `4.0`) and `teamHasClampedMember === true` (`R6`, `D9`)**, post-FTE `%` bulk helper, and `resolveNormalizedVelocity()` with custom `windowSize` + seed preference until window fills (`R7`).
    - `calendar-domain.test.ts`: Verify `expandMultiDayAbsenceRange()` (weekends, full-day holidays, half-day holidays, unassigned days, empty range, uniform `AM`/`PM`) and overtime schemas (`< 60` rejected, `UpdateOvertimeByIdSchema` rejects `kind`/`memberId`).
  - **Constraints**: Unit tests remain zero-DB/network; `calendar-persistence.test.ts` and `capacity-persistence.test.ts` assert existing planned overtime (without `kind`) still contributes to capacity at the Phase 01 gate.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, and `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Other integration suites (`Phase 02`–`03`: migration, backup, Settings/Organization/Category persistence, and HTTP route suites).

**Phase 01 verification** — `npm run lint` and `npm run typecheck` passed. `npm run test:run` passed all 206 tests in 35 files. The untracked F021 draft was set aside for the documentation index check and restored afterward.

---

## Phase 02: Drizzle Schema, Migration `0005` Backfill, Startup Backup Alignment & Migration Tests

**Purpose**: Extend `teams` (including `fixed_days → fixed_hours` migration) and `planned_overtime` (`kind`), add `team_category_defaults` and `team_overhead_defaults` (separate `fixed_hours_value` and `percent_value` columns per `R3`), backfill missing explicit `team_category_allocations` rows (`R2`), conditionally recolour default `#5C7A1F` Training to `#00B0F0` (`R8`), align startup automatic backup rules (local date, legacy `-startup` `manifest.createdAt` midnight handling, `skipped_unverified` precedence, `createdAt` sorting, 10-auto retention), and verify `0004 → 0005` upgrade and CLI backup/restore.

- [x] **T005** `[US4, US5, US7]` Extend Drizzle schemas, commit migration `0005_settings_m0_alignment.sql`, wire crash-safe `migrate.ts` review seed, and perform atomic `fixed_days → fixed_hours` cutover
  - **Target files/components**: `src/persistence/schema/organization.ts`, `src/persistence/schema/capacity.ts`, `src/persistence/schema/calendar.ts`, `src/persistence/schema/index.ts`, `src/persistence/migrations/0005_settings_m0_alignment.sql`, `src/persistence/migrations/meta/_journal.json`, `src/persistence/migrations/meta/0005_snapshot.json`, `src/persistence/migrate.ts`, `src/domain/health/schemas.ts`, `src/domain/capacity/{types.ts,schemas.ts,engine.ts}`, `src/application/capacity/capacity-service.ts`, `src/ui/capacity/CapacityPlannerWorkspace.tsx` (`:207, 222`), `src/ui/capacity/MemberCapacityTable.tsx` (`:158`)
  - **Expected behavior**:
    - `organization.ts`: Add `planningStyle` (`'distributed'`), `dailyStandupMinutes` (`15`, `% 15 = 0`), `velocityRollingWindow` (`4`, `1..12`), and update `deductionMode` check/default to `'fixed_hours' | 'percent'` (`R3`).
    - `capacity.ts`: Add `teamCategoryDefaults` (`team_category_defaults`), `teamOverheadDefaults` (`team_overhead_defaults` with nullable `fixed_hours_value` and `percent_value`, NO per-category `mode` column per `R3`), and `teamPiCapacityReviews` (`team_pi_capacity_reviews` with `review_kind = 'post_fte_general_work'` and nullable `dismissed_at` per `R4`/`D8`) with `auditColumns()` and `ON DELETE RESTRICT`.
    - `calendar.ts`: Add `kind` (`'planned' | 'actual'`, default `'planned'`) on `plannedOvertime` and replace unique index with `(member_id, date, kind)` while preserving SQL `duration_minutes >= 15` check.
    - `0005_settings_m0_alignment.sql`: Migrate `teams.deduction_mode` `fixed_days → fixed_hours`; backfill missing active development `team_category_allocations` rows using `COALESCE(tcd.override_pct, c.default_pct)` and `gen_random_uuid()::text` (`ON CONFLICT DO NOTHING`, preserving existing explicit rows and leaving `overhead_deductions.deducted_hours` unscaled per `R2`/`R4`); run `UPDATE categories SET color = '#00B0F0' WHERE lower(trim(name)) = 'training' AND upper(color) = '#5C7A1F';` (`R8`); update `_journal.json` and `0005_snapshot.json`.
    - `domain/health/schemas.ts`: Add `f020.capacity_review_seed` (`{ seededAt: iso datetime, seededCount: nonnegative int }`) to `AppMetadataEntrySchema` so `db:restore` validates every `app_metadata` row cleanly after upgrade.
    - `migrate.ts`: Add crash-safe post-SQL TypeScript step guarded by `to_regclass('public.team_pi_capacity_reviews') IS NOT NULL` (matching `seedReferenceData` at `migrate.ts:47-50` so older-migration fixtures keep working), checking `app_metadata` for `f020.capacity_review_seed`; whenever the table exists and the key is missing, run one transaction seeding `team_pi_capacity_reviews` (`dismissed_at = NULL`, `ON CONFLICT DO NOTHING`) for pre-0005 Team × PI pairs having **any** `sprint_ceremonies` row (including Daily stand-ups) OR any `meetings` row in their **Team-shifted** Iteration windows (`computeTeamIterationSchedule()`), and writing `f020.capacity_review_seed` in the same transaction (`R4`/`D8`).
    - **Atomic `fixed_days → fixed_hours` cutover**: Switch `DeductionMode`, `BulkApplyOverheadDeductionsSchema`, `computeBulkOverheadDeductionHours()`, `bulkApplyOverheadDeductions`, `CapacityPlannerWorkspace.tsx:207, 222`, and `MemberCapacityTable.tsx:158` from `'fixed_days'` to `'fixed_hours'` in one green phase. Require an explicit Member FTE for percentage deductions so Phase 02 compiles and passes `npm run test:run`, `npm run lint`, and `npm run typecheck` cleanly.
    - **Authorized Phase 02 compatibility**: The existing Calendar upsert writes `kind = 'planned'` and uses `(memberId, date, kind)`. The existing planned delete also filters on `kind = 'planned'`. T009/T013 retain the other Calendar behavior changes.
  - **Constraints**: Never modify `0000`–`0004` migrations; zero commitment/actuals tables; no `categories.workflow_id`.
  - **Validation/test location**: `tests/integration/settings-migration-backup.test.ts` and updated capacity suites (`T007`). *(Note: Playwright browser specs `tests/e2e/capacity-planner.spec.ts` and `tests/visual/capacity-planner.spec.ts` run in Phase 06 `T029` and are not part of the Phase 02 unit/integration gate.)*
  - **Out-of-scope files/components**: `APP_VERSION` bump (`Phase 07`).

- [x] **T006** `[US6]` Align automatic startup backup rules, midnight legacy `-startup` handling, `skipped_unverified` precedence & `createdAt` sorting
  - **Target files/components**: `src/persistence/backup.ts`, `src/persistence/client.ts`, `src/persistence/migrate.ts`, `src/domain/health/schemas.ts`
  - **Expected behavior**:
    - `migrate.ts`: Persist `latestMigrationTag` in `<dbDir>/.azusa-last-healthy.json`.
    - `domain/health/schemas.ts`: Accept `trigger: 'auto' | 'startup' | 'manual'` on `BackupManifestSchema` AND extend `HealthResponseSchema.backup.lastBackupTrigger` (`src/domain/health/schemas.ts:90-92`) to `'auto' | 'startup' | 'manual' | 'skipped_cold_start' | 'skipped_unverified' | 'skipped_daily_exists'` (nullable) so `readHealth()` / `GET /api/health` parses both `-auto` backups and `skipped_daily_exists` same-day restarts cleanly.
    - `backup.ts` & `client.ts`:
      - Name new automatic snapshots `backup-YYYYMMDD-HHMM-auto` (server-local date/time + collision suffix).
      - Preserve `skipped_unverified` precedence: if an existing cluster has a missing/invalid `.azusa-last-healthy.json`, skip snapshot and pruning even when a migration is pending.
      - When `.azusa-last-healthy.json` is valid, set `migrationPending = !marker.latestMigrationTag || marker.latestMigrationTag !== latestJournalTag`.
      - Derive local `YYYYMMDD` from filename for `-auto` snapshots and from `manifest.createdAt` (converted to server-local date) for legacy `-startup` snapshots so near-midnight UTC snapshots are never misclassified.
      - Take a verified automatic snapshot iff no automatic snapshot exists for today's local date OR `migrationPending` is true (else `skipped_daily_exists`).
      - Sort `listCompletedBackups()` and retention pruning by `manifest.createdAt` descending (tie-break `backupId` desc), keeping newest 10 automatic (`-auto` + `-startup`) and all manual snapshots.
  - **Constraints**: Keep F001 startup error handling (no read-only mode per `A5`).
  - **Validation/test location**: `tests/integration/settings-migration-backup.test.ts` and `tests/integration/backup-restore.test.ts` (`T007`).
  - **Out-of-scope files/components**: Backup and data UI (`Phase 05`).

- [x] **T007** `[US6, US7]` Add migration, constraint, startup backup & CLI backup/restore integration tests + update capacity suites for `fixed_days → fixed_hours`
  - **Target files/components**: `tests/integration/settings-migration-backup.test.ts` (create), `tests/integration/backup-restore.test.ts` (update), `tests/support/capacity-golden-fixture.ts` (update `fixed_days → fixed_hours`), `tests/unit/capacity-engine.test.ts` (update `fixed_days → fixed_hours`), `tests/integration/capacity-migration-backup.test.ts` (update `fixed_days → fixed_hours`), `tests/integration/capacity-persistence.test.ts` (update `fixed_days → fixed_hours`), `tests/integration/capacity-routes.test.ts` (update `fixed_days → fixed_hours`)
  - **Expected behavior**:
    - Verify `0004 → 0005` upgrade: `fixed_days → fixed_hours`, `overhead_deductions.deducted_hours` unscaled, partially configured PI backfills only missing categories (`ON CONFLICT DO NOTHING`), `team_pi_capacity_reviews` seeded **only** for pre-0005 Team × PI pairs with **any** ceremony (including a PI with **only** a recurring Daily stand-up) or a meeting on a **Team-shifted (`sprint_offset_workdays = -1` / `+1`) boundary day outside the canonical PI dates** (and NOT for a PI with zero ceremonies/meetings), **interrupted-upgrade recovery (commit `0005` SQL without running post-SQL seed, restart `runMigrations()`, and assert `team_pi_capacity_reviews` is seeded once and `f020.capacity_review_seed` is written; second restart is a no-op)**, legacy `30`-min `planned_overtime` preserved with `kind = 'planned'`, Training `#5C7A1F` (including a user-created Training row with `#5C7A1F` per `R8`) updates to `#00B0F0` while custom-coloured Training `#123456` stays untouched.
    - Verify SQL `CHECK`/`UNIQUE`/`ON DELETE RESTRICT` on `teams`, `team_category_defaults`, `team_overhead_defaults`, and `planned_overtime`.
    - Verify startup backup: same-day skip, legacy `-startup` near UTC midnight classified by local `manifest.createdAt`, pending-migration snapshot on valid marker, `skipped_unverified` winning on missing/invalid marker even with pending migration, `createdAt` descending sort when two `-auto` snapshots occur in the same minute, 10-automatic retention + manual preservation, **`GET /api/health` (`readHealth()`) returning `200` / `healthy` both after an automatic `-auto` backup AND after a same-day restart (`skipped_daily_exists` / `'auto'`)**, and CLI `db:backup` → `db:restore` round-trip (validating UUIDv4 IDs on backfilled rows AND asserting `app_metadata['f020.capacity_review_seed']` passes `AppMetadataEntrySchema` restore validation and survives intact).
    - **Authorized regression updates**: Assert the new Calendar unique index and automatic startup trigger, preserve the exact Calendar and Organization migration comparisons with the expected `0005` additions, and assert the new restore counts in `backup-recovery.test.ts`, `backup-restore.test.ts`, and `foundation-smoke.spec.ts`.
  - **Constraints**: Isolated temp directories cleaned up on teardown.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, and `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: UI components.

**Phase 02 verification** — `npm run lint` and `npm run typecheck` passed. `npm run test:run` passed 209 tests in 36 files. The untracked F021 draft was set aside for the documentation index check and restored afterward. The Foundation Playwright assertion was updated for the new metadata count and will run with the scheduled browser verification.

**T007 review follow-up** — The integration suite asserts the remaining named CHECK constraints, both defaults uniqueness constraints, and DELETE RESTRICT for both Team and Category references in each defaults table. Backup tests cover two `-auto` snapshots in one minute and a legacy `-startup` snapshot whose local day differs from its UTC day, with Los Angeles fixed in the test. The focused suite passed from a UTC runner. The Capacity Playwright fixtures and labels are still scheduled under T029.

---

## Phase 03: Settings, PI-Copy, Bulk-Apply & Calendar Services, Delete Guards & Persistence Tests

**Purpose**: Implement `team-defaults-service.ts` and `backup-data-service.ts`, wire explicit PI-creation allocation copy (`R2`), update `bulkApplyOverheadDeductions` (`R3`) and `calendar-service.ts` (multi-day atomic absence create with warnings, hard delete, edit-by-`id` overtime & server `kind`/date rules per `R5`), update delete guards, and verify against real PGlite.

- [x] **T008** `[P]` `[US1, US4, US6]` Implement `src/application/settings/team-defaults-service.ts` and `src/application/settings/backup-data-service.ts`
  - **Target files/components**: `src/application/settings/team-defaults-service.ts`, `src/application/settings/backup-data-service.ts`
  - **Expected behavior**:
    - `team-defaults-service.ts`: `getTeamDefaults(db, teamId)` (zero writes) and transactional `updateTeamDefaults(db, input, opts)` updating `teams` (`planningStyle`, `hoursPerDay`, `dailyStandupMinutes`, `velocityRollingWindow`, `seedNormalizedVelocity`, `deductionMode`), `team_category_defaults` (100% active dev validation), and `team_overhead_defaults` (separate `fixedHoursValue` / `percentValue`, preserving other mode's values on mode switch per `R3`), without touching `team_category_allocations` or `overhead_deductions` (`A3`).
    - `backup-data-service.ts`: `getBackupAndDataView()` calling `readHealth()` + `listCompletedBackups()` directly (never `organizationDb()`) returning `healthy` or `problem_found` (+ issue/nextSteps per `A5`) and exact CLI commands from `docs/operations/database-and-recovery.md` (`backup`, `verifyRestore`, `activeRestore`), plus `getAboutMetadata()`.
  - **Constraints**: Zero HTTP/React imports.
  - **Validation/test location**: `tests/integration/settings-persistence.test.ts` (`T011`).
  - **Out-of-scope files/components**: Route handlers (`Phase 04`).

- [x] **T009** `[P]` `[US5]` Extend `src/application/calendar/calendar-service.ts` for atomic multi-day absence creation, hard delete, and ID-based Planned/Actual overtime
  - **Target files/components**: `src/application/calendar/calendar-service.ts`
  - **Expected behavior**:
    - Extend `createCalendarAbsence` using `CreateCalendarAbsenceInputSchema`: single-day `{ date }` or multi-day `{ fromDate, toDate }` inside one transaction using `expandMultiDayAbsenceRange()` (`A4`), rejecting empty range (`400`) and overlapping range atomically (`409` naming conflicting date(s)), returning `{ absence, absences, warnings: string[], warningDetails }` where `overlaps_planned_overtime` checks **only** `planned_overtime.kind = 'planned'` (never `actual`).
    - Add `deleteCalendarAbsence(db, id, opts)` for mistake deletion.
    - Update `upsertOvertime` using `getServerTodayIsoDate()` (`actual => date < today`, new `planned => date >= today`, `durationMinutes >= 60`, `warnings: []` for `actual`), add `updateOvertimeById(db, id, input, opts)` (preserving `memberId` and `kind`; if `date` changes, enforcing `actual => newDate < today`, `planned => newDate >= today`, and `409` on `(memberId, newDate, kind)` collision; validating `durationMinutes >= 60` **only when `durationMinutes` is supplied** so note-only edits on legacy `< 60` min rows succeed per `R5`), and add `deleteOvertimeById(db, id, opts)`.
    - Expose `note` unconditionally in `TeamSprintCalendarView`.
  - **Constraints**: Preserve all F005 cancel-only and reactivation rules.
  - **Validation/test location**: `tests/integration/settings-persistence.test.ts` and `tests/integration/calendar-persistence.test.ts` (`T011`).
  - **Out-of-scope files/components**: Holiday management service (reused unchanged).

- [x] **T010** `[US2, US4, US7]` Wire PI-creation allocation copy (`R2`), `[OP 2026-12-04]` `409 CONFIRMATION_REQUIRED` + confirmed atomic config cleanup in `deleteCategory`/`deleteTeam`/`deletePi`, bulk overhead prefill (`R3`) & `team-settings` delegate
  - **Target files/components**: `src/application/organization/errors.ts`, `src/application/organization/cadence-service.ts`, `src/application/organization/organization-service.ts`, `src/application/categories/category-service.ts`, `src/application/capacity/capacity-service.ts`, `src/app/api/categories/[id]/route.ts`, `src/app/api/organization/teams/[id]/route.ts`, `src/app/api/organization/pis/[id]/route.ts`
  - **Expected behavior**:
    - `errors.ts`: Add `'CONFIRMATION_REQUIRED'` (HTTP `409`) to `OrganizationError`'s code union while keeping `details: readonly unknown[]` unchanged.
    - `cadence-service.ts` (`createPi`, `deletePi`), `organization-service.ts` (`createTeam`, `deleteTeam`), & `category-service.ts` (`deleteCategory`, `getTeamPiAllocation`, `saveTeamPiAllocation`, `resetTeamPiAllocation`):
      - `createPi` and `createTeam` atomically copy effective Team/ART development defaults into `team_category_allocations` (`ON CONFLICT DO NOTHING`, copying raw drifted defaults verbatim without blocking per `R2`).
      - Per `[OP 2026-12-04]` & `contracts/api.md` §3, `deleteCategory`, `deleteTeam`, and `deletePi` keep all real historical/operational `409` guards (`overhead_deductions`, `member_team_assignments`, `team_pi_velocity_overrides`, `iterations`, `sprint_ceremonies`, `meetings`, `milestones`). If dependent generated or editable config rows (`team_category_allocations`, `team_category_defaults`, `team_overhead_defaults`, `team_pi_capacity_reviews`) exist and `confirm !== true`, throw `OrganizationError('CONFIRMATION_REQUIRED', ...)` (`409`) with array-shaped `details: [{ affectedPiAllocations, affectedTeamDefaults }]`; with `confirm === true` (via `?confirm=true` on the three DELETE routes) or zero dependent config rows, recompute and atomically delete dependent config rows inside the delete transaction. Affected remaining PIs whose total ≠ 100% after `deleteCategory` surface `isValid: false, hasDrift: true` (never auto-redistributing percentages). Existing F003 category kind-immutability guard stays unchanged.
      - `getTeamPiAllocation` reads explicit `team_category_allocations` rows with zero live inheritance and zero writes (returning any active development category added/reactivated/kind-changed after PI creation as **`overridePct: 0, effectivePct: 0, source: 'unallocated_in_pi'`** per `R2`); `saveTeamPiAllocation` resolves `overridePct: null` to Team/ART default and persists the integer; `resetTeamPiAllocation` overwrites PI rows with Team/ART defaults (`R2`).
    - `capacity-service.ts`: Load `team_pi_capacity_reviews` (`needsGeneralWorkReview`) and add `acknowledgeGeneralWorkReview(db, { teamId, piId })` (`200` no-op with `{ acknowledged: false, dismissedAt: null }` and zero insert when no row exists; preserves original `dismissedAt` on repeat calls per `R4`, `D8`); expose Team overhead defaults in `TeamPiCapacityView` to prefill `/capacity`'s bulk-apply dialog (`R2`); delegate `updateTeamCapacitySettings` to `updateTeamDefaults()`; pass `team.velocityRollingWindow` and `kind`-tagged overtime to the engine.
  - **Constraints**: Never write during `GET`; never mutate existing `overhead_deductions` when Team defaults change.
  - **Validation/test location**: `tests/integration/settings-persistence.test.ts`, `tests/integration/capacity-persistence.test.ts`, `tests/integration/categories-persistence.test.ts`, `tests/integration/categories-routes.test.ts`, `tests/integration/organization-persistence.test.ts`, `tests/integration/organization-routes.test.ts` (`T011`).
  - **Out-of-scope files/components**: UI components (`Phase 05`–`06`).

- [x] **T011** `[US2, US4, US5, US6, US7]` Add real-PGlite persistence integration tests & update F002–F005 persistence + category/org route suites for Phase 03 green gate
  - **Target files/components**: `tests/integration/settings-persistence.test.ts` (create), `tests/integration/capacity-persistence.test.ts` (update), `tests/integration/calendar-persistence.test.ts` (update), `tests/integration/categories-persistence.test.ts` (update), `tests/integration/categories-routes.test.ts` (update for `R2` explicit PI rows & `409 CONFIRMATION_REQUIRED` / `?confirm=true`), `tests/integration/organization-persistence.test.ts` (update), `tests/integration/organization-routes.test.ts` (update for `409 CONFIRMATION_REQUIRED` / `?confirm=true` on `deleteTeam`/`deletePi`)
  - **Expected behavior**:
    - Verify `createPi` & `createTeam` idempotent allocation copy (including drifted defaults, intentionally empty pairs with zero `GET` writes, **development category created/reactivated/kind-changed after PI creation returning `overridePct: 0, effectivePct: 0, source: 'unallocated_in_pi'` and round-tripping unchanged through `saveTeamPiAllocation` with `200`**, `overridePct: null` save resolution, and `resetTeamPiAllocation` overwriting with Team defaults per `R2`).
    - Verify `updateTeamDefaults` mode switch (`fixed_hours ↔ percent`) preserves separate hour/% values and leaves existing `overhead_deductions` untouched (`R3`), rejects `dailyStandupMinutes = 5` (`400`) and accepts `0`/`15`, verify `bulkApplyOverheadDeductions` regression in both `fixed_hours` and post-FTE `percent` modes returning `{ teamId, piId, mode, appliedCount, clearedCount }`, and verify `acknowledgeGeneralWorkReview` (first call sets `dismissedAt`; repeat call returns **original** `dismissedAt`; valid pair with **no** review row returns `{ acknowledged: false, dismissedAt: null }` with zero row inserted per `R4`).
    - Verify multi-day `createCalendarAbsence` (weekends/holidays skipped, `AM` uniform, atomic `409` overlap rollback, `warnings: string[]` + `warningDetails` filtering strictly to `kind = 'planned'` and NOT warning on `actual` overtime), `deleteCalendarAbsence`, overtime `actual`/`planned` date rules (`getServerTodayIsoDate()`), and `updateOvertimeById` (in-place note-only edit on legacy `< 60` min row succeeds; moving `planned` to past date returns `400`; editing past `planned` entry preserves `kind = 'planned'` without touching `actual` per `R5`).
    - Verify `getBackupAndDataView` (`Healthy` & `Problem found`), `getAboutMetadata`, and **`[OP 2026-12-04]` delete & confirmation contract**:
      1. Unconfirmed `DELETE` on Category, Team, or PI with dependent config rows returns `409 CONFIRMATION_REQUIRED` with array `details: [{ affectedPiAllocations, affectedTeamDefaults }]`, and existing `400`/`404`/`409` error envelopes remain unchanged.
      2. Confirmed `DELETE ?confirm=true` on Category, Team, or PI with **only auto-copied** rows succeeds cleanly.
      3. Confirmed `DELETE ?confirm=true` on Category, Team, or PI with **operator-saved** PI allocations and Team defaults succeeds cleanly (atomically deleting dependent config rows).
      4. Protected Category, Team, and PI with real historical/operational references (`overhead_deductions`, `member_team_assignments`, `team_pi_velocity_overrides`, `iterations`, `sprint_ceremonies`, `meetings`, `milestones`) still return `409 CONFLICT` even with `?confirm=true`.
      5. After `deleteCategory`, remaining PIs whose total ≠ 100% are flagged `isValid: false, hasDrift: true` with zero automatic percentage redistribution.
  - **Constraints**: Isolated temp PGlite DBs cleaned up on teardown.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, and `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: HTTP route handlers (`Phase 04`).

**Phase 03 verification** — `npm run test:run` passed all 219 tests in 37 files. Lint, typecheck, and formatting for the changed files passed. The untracked F021 draft was temporarily set aside for the documentation index check and restored with its original checksum. The new Settings and Calendar endpoints and browser verification are scheduled in later phases.

**T010 approved supporting files** — `src/domain/categories/rules.ts` exposes the explicit PI snapshot semantics, and `src/domain/capacity/types.ts` declares the Team overhead defaults returned by the Capacity service.

---

## Phase 04: Local HTTP API Route Handlers (`/api/about`, `/api/settings/*`, `/api/calendar/*`) & Route Tests

**Purpose**: Expose thin, strict Zod-validated Next.js App Router Route Handlers matching `contracts/api.md`, verified by `tests/integration/settings-routes.test.ts` and updated `tests/integration/calendar-routes.test.ts`.

- [x] **T012** `[P]` `[US1, US4, US6]` Implement `/api/about`, `/api/settings/backup-data`, `/api/settings/team-defaults`, `/api/capacity/review-acknowledge`, and update `/api/capacity/team-settings`
  - **Target files/components**: `src/app/api/about/route.ts`, `src/app/api/settings/backup-data/route.ts`, `src/app/api/settings/team-defaults/route.ts`, `src/app/api/capacity/review-acknowledge/route.ts`, `src/app/api/capacity/team-settings/route.ts`
  - **Expected behavior**: Wire thin adapters (`Cache-Control: no-store`, strict Zod, uniform error envelopes) matching `contracts/api.md` §§1, 2.3. `/api/settings/backup-data` and `/api/about` call `backup-data-service.ts` directly (never `organizationDb()`), returning `200` on `problem_found` and `503` only on unexpected handler/filesystem failure.
  - **Constraints**: Zero business/SQL logic in route handlers; reject unknown keys and actor IDs.
  - **Validation/test location**: `tests/integration/settings-routes.test.ts` (`T014`).
  - **Out-of-scope files/components**: UI components (`Phase 05`).

- [x] **T013** `[P]` `[US5]` Extend `/api/calendar/absences`, `/api/calendar/absences/[id]`, `/api/calendar/overtime`, and add `/api/calendar/overtime/[id]`
  - **Target files/components**: `src/app/api/calendar/absences/route.ts`, `src/app/api/calendar/absences/[id]/route.ts`, `src/app/api/calendar/overtime/route.ts`, `src/app/api/calendar/overtime/[id]/route.ts`
  - **Expected behavior**: Use `CreateCalendarAbsenceInputSchema` to support multi-day `{ fromDate, toDate }` returning `{ absence, absences, warnings: string[], warningDetails }` on `POST /api/calendar/absences`, add `DELETE /api/calendar/absences/[id]`, update `PUT|DELETE /api/calendar/overtime` (query string only on `DELETE`), and add `PATCH|DELETE /api/calendar/overtime/[id]` matching `contracts/api.md` §§2.4–2.6.
  - **Constraints**: Backward-compatible single-day absence creation.
  - **Validation/test location**: `tests/integration/settings-routes.test.ts` & `tests/integration/calendar-routes.test.ts` (`T014`).
  - **Out-of-scope files/components**: Ceremony/meeting/milestone/holiday routes.

- [x] **T014** `[US1, US4, US5, US6]` Add HTTP route contract tests (`settings-routes.test.ts`) and update `calendar-routes.test.ts`
  - **Target files/components**: `tests/integration/settings-routes.test.ts` (create), `tests/integration/calendar-routes.test.ts` (update)
  - **Expected behavior**: Exercise every new and extended route verifying `200`/`201`, `Cache-Control: no-store` on all responses (including error responses), `POST /api/calendar/absences` single-day & range responses (`warnings: string[]` + `warningDetails`, ignoring `actual` overtime), `POST /api/capacity/overhead-deductions/bulk` real `{ teamId, piId, mode, appliedCount, clearedCount }` shape, `POST /api/capacity/review-acknowledge` (undismissed → `acknowledged: true`, repeat → original `dismissedAt`, no-row → `200 { acknowledged: false, dismissedAt: null }` with zero insert, missing Team/PI → `404`), `PATCH /api/calendar/overtime/[id]` (note-only edit on `< 60` min row succeeds; moving `planned` to past date fails `400`), `400 VALIDATION_ERROR` (unknown keys, actor injection, invalid 100% total, `dailyStandupMinutes: 5`, `< 60` min overtime, `actual` on future date, new `planned` on past date, empty weekend-only range), `404 NOT_FOUND`, `409 CONFLICT` (multi-day overlap rollback, overtime date collision, archived Team/Member, bulk-apply mode mismatch), `200 problem_found` on DB health failure for `/api/settings/backup-data`, and `503 SERVICE_UNAVAILABLE` uniform error envelope (with `Cache-Control: no-store`) when DB is unavailable on DB-backed routes or unexpected handler failure occurs.
  - **Constraints**: Zero external network requests.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, and `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: UI components.

**Phase 04 verification** — `npm run test:run` passed 226 tests in 38 files. Lint, typecheck, and formatting for the changed files passed. The untracked F021 draft was set aside for the documentation index check and restored with its original checksum. Playwright verification is scheduled in later phases.

**Approved supporting changes** — The Calendar service supports both kinds for composite overtime deletion. The shared HTTP helper provides an opt-in `503 SERVICE_UNAVAILABLE` envelope for Phase 04 adapters. The existing Capacity route suite asserts the new envelope for the team-settings adapter and retains its previous expectations for the other Capacity routes.

---

## Phase 05: 47-Icon Kumiko Sync, v3 Profile Menu & About, Settings Shell, Active Sections & Redirects

**Purpose**: Synchronize the 47-icon Kumiko set with size-based stroke scaling, update Profile menu and About dialog, build the modular `/settings` shell and all 6 active M0 sections under `Visual-Fidelity Mode: Visual-fidelity` targeting Prototype v3 (`1440px` baseline, deviations `D1`–`D9`), and add `/organization` and `/calendar/holidays` redirects.

*(Note: `T018–T023` share `src/ui/settings/settings.module.css` and are ordered sequentially without `[P]`.)*

**Approved Phase 05 scope** — Reuse and adapt the existing Organization UI components and the Settings-specific header behavior in `FloatingHeader.tsx`. Use the Phase 05 browser specs for this phase's visual and functional checks. Run the full browser gate in Phase 06 after T029 updates the Calendar and Capacity specs.

**Per-PI browser coverage carried to T027/T029** — Re-home the F003 per-PI cases on `/capacity`: editing persisted overrides, explicit zero and reset-to-Team defaults, Team/PI isolation, drift without redistribution, archived read-only state, and allocation-table layout at all three widths. Retain the catalog lifecycle, ART default validation, and catalog layout coverage in Phase 05.

**Phase 05 review follow-up** — The Organization components now render the handoff's expandable Team and PI trees. The existing Calendar holiday view skips the duplicate read-only Location registry when embedded under Settings. Backup and Data now returns the configured `backupDirectory` so the UI can show the actual storage path. The reference PNGs for this checkout were extracted from the v3 archive for comparison.

**Phase 05 verification** — All 231 unit and integration tests passed with the unrelated untracked F021 draft temporarily set aside and restored unchanged. Lint, typecheck, build, and formatting passed. All 26 scoped Chrome checks passed across the initial run and the focused rerun. The visual checks covered 1440px, 1024px, and 768px, with screenshots and prototype sources used for handoff comparison. The full browser gate and the new delete-confirmation and Organization scenarios remain scheduled for T029–T031.

- [x] **T015** `[P]` `[US1]` Synchronize 47-icon Kumiko set and stroke-width scaling in `src/ui/icons/kumiko-icons.ts`, `src/ui/icons/KumikoIcon.tsx`, and `tests/unit/kumiko-icons.test.ts`
  - **Match**: `docs/handoffs/azusa-handoff-v3.zip` → `icons/icons.json`, `icons/svg/`, `prototype/Icons.dc.html` & `screenshots/31-8-icon-set-kumiko-line.png` (47 icons; corrected geometry; stroke width `1.75` for `>=16px`, `2.2` for `13–15px`, `2.6` for `<=12px`).
  - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; unit assertions for all 47 keys and 3 stroke tiers.
  - **Translation note**: Regenerate `kumiko-icons.ts` directly from `icons/icons.json`; compute `strokeWidth` from `size` in `KumikoIcon.tsx`.
  - **Provenance**: `lifted from prototype CSS`/SVG (`icons/icons.json`, `Icons.dc.html`).
  - **Done when**: `tests/unit/kumiko-icons.test.ts` passes, Tier 1 (`npm run test:visual`) green, AND Tier 2 screenshots reviewed against `31-8-icon-set-kumiko-line.png`.
  - **Out-of-scope files/components**: Non-icon shell layout.

- [x] **T016** `[US1]` Update Profile Menu (`src/ui/shell/ProfileMenu.tsx`) and add About Dialog (`src/ui/shell/AboutDialog.tsx`) in `src/ui/shell/shell.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v3.zip` → `prototype/PreferencesDialogs.dc.html#L19` & `screenshots/30-9-1-preferences-dialogs.png` (270 px text-only Profile menu with `#FCEFE2` active highlight, disabled `Preferences` with F021 note per `D2`, `Settings`, `About`, divider, disabled `Sign out`; 480 px About dialog with 166 px logo, live `APP_VERSION` + build ID per `D3`, tagline, copyable DB path, Last backup link to `/settings/app/backup-and-data`, `Close`).
  - **Breakpoints/checkpoints**: `1440px` (fidelity baseline), `1024px`, `768px`; states: menu open on `/settings` and non-Settings, About dialog loading/populated/copy-confirmed.
  - **Translation note**: Lift menu and dialog CSS from `PreferencesDialogs.dc.html#L19`; bind live metadata from `GET /api/about`.
  - **Provenance**: Menu & About layout `lifted from prototype CSS` (`PreferencesDialogs.dc.html#L19`); disabled `Preferences` note and live binding `recreated manually` (Deviations `D2`, `D3`).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440px`/`1024px`/`768px` AND Tier 2 screenshots reviewed against `30-9-1-preferences-dialogs.png`.
  - **Out-of-scope files/components**: `/preferences` (`F021`).

- [x] **T017** `[US1]` Build modular `/settings` App Router layout & `SettingsShell` (`src/app/settings/layout.tsx`, `src/app/settings/page.tsx`, `src/ui/settings/SettingsShell.tsx`, `src/ui/settings/settings.module.css`)
  - **Match**: `docs/handoffs/azusa-handoff-v3.zip` → `prototype/Settings.dc.html` (4-group independently scrollable left nav with `#F2A65A` active highlight, thin dividers, `#F3F3F5` setting tiles, info/amber/red boxes, ART picker, `ART › [Team ▾]` breadcrumb grouped by ART) & `screenshots/20-7-settings.png`.
  - **Breakpoints/checkpoints**: `1440px` (fidelity baseline), `1024px`, `768px`; states: active section, 5 disabled future sections (`D1`), ART selector, Team breadcrumb, `/settings` redirect.
  - **Translation note**: Lift Settings shell/nav/card/tile CSS from `Settings.dc.html` into `settings.module.css`; mount as nested Next.js layout.
  - **Provenance**: Shell/nav/card/tile styles `lifted from prototype CSS` (`Settings.dc.html`); disabled future items `recreated manually` (Deviation `D1`).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440px`/`1024px`/`768px` AND Tier 2 screenshots reviewed against `20-7-settings.png`.
  - **Out-of-scope files/components**: Future Settings pages (`F007`, `F014`, `F016`).

- [x] **T018** `[US2]` Build `Settings → Organization → ARTs and teams` (`src/app/settings/organization/arts-and-teams/page.tsx`, `src/ui/settings/ArtsAndTeamsSection.tsx`) and `/organization` redirect (`src/app/organization/page.tsx`)
  - **Match**: `docs/handoffs/azusa-handoff-v3.zip` → `prototype/Settings.dc.html` (ARTs and teams) + `SettingsPeopleDialogs.dc.html` & `screenshots/20`, `21`.
  - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: ART tree, modals, `⋯` menus, empty state, `/organization` redirect.
  - **Translation note**: Reuse F002 `/api/organization/*` endpoints; convert `src/app/organization/page.tsx` to server `redirect('/settings/organization/arts-and-teams')`; in the Team delete modal, call `DELETE /api/organization/teams/[id]`, display `409 CONFIRMATION_REQUIRED` `details` (`affectedPiAllocations`, `affectedTeamDefaults`), and resend with `?confirm=true` on operator confirmation (`[OP 2026-12-04]`).
  - **Provenance**: `lifted from prototype CSS` (`Settings.dc.html`, `SettingsPeopleDialogs.dc.html`).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440px`/`1024px`/`768px` AND Tier 2 screenshots reviewed against `21-7-1-settings-arts-and-teams-dialogs.png`.
  - **Out-of-scope files/components**: `organization-service.ts` business rules.

- [x] **T019** `[US2]` Build `Settings → Organization → Iterations` (`src/app/settings/organization/iterations/page.tsx`, `src/ui/settings/IterationsSection.tsx`)
  - **Match**: `docs/handoffs/azusa-handoff-v3.zip` → `prototype/Settings.dc.html` (Iterations) + `SettingsDialogs.dc.html` & `screenshots/22`.
  - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: PI/Sprint cards, New PI modal, Edit Sprint modal, Team `±1` offsets, empty state.
  - **Translation note**: Reuse F002 `/api/organization/pis*` and `/api/organization/iterations*`; in the PI delete modal, call `DELETE /api/organization/pis/[id]`, display `409 CONFIRMATION_REQUIRED` `details` (`affectedPiAllocations`), and resend with `?confirm=true` on operator confirmation (`[OP 2026-12-04]`).
  - **Provenance**: `lifted from prototype CSS` (`Settings.dc.html`, `SettingsDialogs.dc.html`).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440px`/`1024px`/`768px` AND Tier 2 screenshots reviewed against `22-7-2-settings-iterations-dialogs.png`.
  - **Out-of-scope files/components**: `cadence-service.ts` business rules.

- [x] **T020** `[US2]` Build `Settings → Organization → Locations and holidays` (`src/app/settings/organization/locations-and-holidays/page.tsx`, `src/ui/settings/LocationsAndHolidaysSection.tsx`) and `/calendar/holidays` redirect (`src/app/calendar/holidays/page.tsx`)
  - **Match**: `docs/handoffs/azusa-handoff-v3.zip` → `prototype/Settings.dc.html` (Locations and holidays) + `SettingsLocDialogs.dc.html` & `screenshots/23`.
  - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: Locations CRUD modals, annual Month × Location grid, refresh/override/suppress, `/calendar/holidays` redirect.
  - **Translation note**: Compose F002 Locations CRUD with F005 `HolidayManagementView`; convert `src/app/calendar/holidays/page.tsx` to server `redirect('/settings/organization/locations-and-holidays')`.
  - **Provenance**: `lifted from prototype CSS` (`Settings.dc.html`, `SettingsLocDialogs.dc.html`).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440px`/`1024px`/`768px` AND Tier 2 screenshots reviewed against `23-7-3-settings-locations-and-holidays-dialogs.png`.
  - **Out-of-scope files/components**: Per-Location workday hours.

- [x] **T021** `[US3]` Build `Settings → ART settings → Work categories` (`src/app/settings/art/work-categories/page.tsx`, `src/ui/settings/WorkCategoriesSection.tsx`)
  - **Match**: `docs/handoffs/azusa-handoff-v3.zip` → `prototype/Settings.dc.html` (Work categories) + `SettingsCatDialogs.dc.html` & `screenshots/24` (ART selector, `#00B0F0` Training, `8px` rounded-square swatches, custom-colour native picker last, no hex row, `⋯` menus).
  - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: ART switch, Create/Edit modal swatches + native colour picker, 100% validation.
  - **Translation note**: Reuse F003 `/api/categories*`; omit workflow picker (`D4`); in the Category delete modal, call `DELETE /api/categories/[id]`, display `409 CONFIRMATION_REQUIRED` `details` (`affectedPiAllocations`, `affectedTeamDefaults`) noting remaining PIs may need rebalancing to 100%, and resend with `?confirm=true` on operator confirmation (`[OP 2026-12-04]`).
  - **Provenance**: `lifted from prototype CSS` (`Settings.dc.html`, `SettingsCatDialogs.dc.html`); workflow picker omitted per Deviation `D4`.
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440px`/`1024px`/`768px` AND Tier 2 screenshots reviewed against `24-7-4-settings-work-categories-dialogs.png`.
  - **Out-of-scope files/components**: `workflow_id` (`F014`), per-PI Team allocation matrix (lives on `/capacity` per `R1`).

- [x] **T022** `[US4]` Build `Settings → Team settings → Planning and capacity` (`src/app/settings/team/planning-and-capacity/page.tsx`, `src/ui/settings/PlanningAndCapacitySection.tsx`)
  - **Match**: `docs/handoffs/azusa-handoff-v3.zip` → `prototype/Settings.dc.html` (Planning and capacity: `ART › [Team ▾]` breadcrumb, Planning style card, Capacity and velocity card, **Overhead deduction defaults** card [`D7`] with single Team-level `Fixed hours | % of available capacity` switch [`Settings.dc.html:732-736`, `R3`], and Team allocation defaults table [Category, ART default, Team override, Effective %, Development total 100%]) & `screenshots/20-7-settings.png`.
  - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: Team switch across ARTs, mode switch preserving separate hour/% values (`R3`), allocation override/inherit + 100%/drift validation, archived Team read-only state.
  - **Translation note**: Bind to `GET/PATCH /api/settings/team-defaults`; keep wording generic; use `"Overhead deduction defaults"` / `"deduction"` (`D7`).
  - **Provenance**: `lifted from prototype CSS` (`Settings.dc.html`); `"deduction"` wording per Deviation `D7`.
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440px`/`1024px`/`768px` AND Tier 2 screenshots reviewed against `20-7-settings.png`.
  - **Out-of-scope files/components**: Per-PI allocation editing (on `/capacity` per `R1`).

- [x] **T023** `[US6]` Build `Settings → App settings → Backup and data` (`src/app/settings/app/backup-and-data/page.tsx`, `src/ui/settings/BackupAndDataSection.tsx`)
  - **Match**: `docs/handoffs/azusa-handoff-v3.zip` → `prototype/Settings.dc.html` (Backup and data) + `SettingsDataDialogs.dc.html` & `screenshots/28` (Database `Healthy` / `Problem found` card, Backups table sorted by `createdAt` desc, CLI-only Back up or restore card with exact commands from `docs/operations/database-and-recovery.md`).
  - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: `Healthy` with snapshots, `Healthy` empty, `Problem found` (`D5`, `A5`).
  - **Translation note**: Bind to `GET /api/settings/backup-data`; zero graphical restore buttons.
  - **Provenance**: `lifted from prototype CSS` (`Settings.dc.html`, `SettingsDataDialogs.dc.html`).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440px`/`1024px`/`768px` AND Tier 2 screenshots reviewed against `28-7-8-settings-backup-and-data-states.png`.
  - **Out-of-scope files/components**: Startup read-only mode (`A5`, `D5`).

- [x] **T024** `[US1, US2, US3]` Update existing F001–F003 E2E & visual specs for Settings routes, Profile menu & redirects
  - **Target files/components**: `tests/e2e/foundation-smoke.spec.ts`, `tests/e2e/organization-cadence.spec.ts`, `tests/e2e/categories-allocation.spec.ts`, `tests/visual/shell-fidelity.spec.ts`, `tests/visual/categories-allocation.spec.ts`
  - **Expected behavior**: Update existing specs to expect the v3 Profile menu, 47-icon set, `/settings/organization/...`, and `/settings/art/work-categories` destinations, plus explicit redirect checks for `/organization` and `/calendar/holidays`.
  - **Constraints**: Preserve all existing F001–F003 functional assertions.
  - **Validation/test location**: `npm run lint`, `npm run typecheck`, `npm run test:run`, `npm run build` exit `0`.
  - **Out-of-scope files/components**: New F020 visual/E2E suites (`Phase 06`).

---

## Phase 06: Shared Day Entry Modal, Editable `/capacity` Allocations & Alignment, `/calendar` Alignment, Visual & E2E Suites

**Purpose**: Deliver reusable `DayEntryModal` (Board 3.1), make `/capacity`'s `TeamAllocationMatrix` editable with drift notice (`R1`), replace `/capacity`'s inline Team settings with a Settings link (`R4`), align `/capacity`'s Normalized Velocity tile, post-FTE `MemberCapacityTable` (`#00b0f0` Training fix per `R8`), `BreakdownPopover`, bulk-apply prefill (`R2`, `R3`), and ceremony-review notice (`R4`), align `/calendar` (daily `Dev h` cells, `DayEntryModal`, Daily stand-up prefill, public notes, Settings link), and run Playwright visual & E2E + `@axe-core/playwright` suites.

**Phase 06 implementation notes** — Day Entry uses native date controls. The Calendar view exposes the server date and the Team's Daily stand-up default, and Capacity opens Day Entry with the selected Sprint's roster. The browser fixture seeds an isolated historical planned overtime entry and a pending capacity review to exercise the upgrade paths. The About dialog uses a regular button row to satisfy the landmark check added in this phase.

**Phase 06 verification** — All 231 unit and integration tests, 27 visual tests, and 19 E2E tests passed. Lint, typecheck, formatting, and the production build passed. The visual suite ran in local Chrome at 1440px, 1024px, and 768px, and screenshots were reviewed against the v3 reference boards. The unrelated untracked F021 draft was temporarily set aside for the docs-index test and restored unchanged.

- [x] **T025** `[US5]` Build shared reusable `DayEntryModal` (`src/ui/calendar/DayEntryModal.tsx`, `src/ui/calendar/calendar.module.css`)
  - **Match**: `docs/handoffs/azusa-handoff-v3.zip` → `prototype/CapacityDialogs.dc.html#L19` & `screenshots/09-3-1-capacity-dialogs.png` (500 px modal: `"Add entry"` / `"Edit entry"`, Member avatar + Team + Location chip, `Day off | Overtime` switch in Add mode; Day off: `From`/`To` in Add mode, single `Date` in Edit mode per `D6`, `Type`, side-by-side `Portion` & `Kind`, public `Note`, Edit `Cancel leave` + `Delete` + explainer; Overtime: `Date`, `Hours` `>= 1.0 h` in `0.25 h` steps, green `Planned` vs. grey `Actual` badge, edit-by-`id` preserving `kind` per `R5`, inline explanation when editing a legacy `< 60` min row).
  - **Breakpoints/checkpoints**: `1440px` (fidelity baseline), `1024px`, `768px`; states: Add multi-day Day off, Add Planned/Actual Overtime, Edit single Day off (`Cancel leave`/`Delete`), Edit past Planned Overtime, legacy `< 60` min inline error, `409` overlap error, multi-entry cell inspection.
  - **Translation note**: Lift modal DOM & styles from `CapacityDialogs.dc.html#L19`; expose reusable props (`member`, `initialDate`, `entryPoint: 'calendar' | 'capacity' | 'sprint_planning'`, `existingEntries`, `onSaved`, `onClose`).
  - **Provenance**: `lifted from prototype CSS` (`CapacityDialogs.dc.html#L19`); single-day Edit mode per Deviation `D6`.
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440px`/`1024px`/`768px` AND Tier 2 screenshots reviewed against `09-3-1-capacity-dialogs.png`.
  - **Out-of-scope files/components**: Sprint Planning Team strip (`F013`).

- [x] **T026** `[US5]` Wire `DayEntryModal`, post-FTE daily cells (`R6`), Daily stand-up prefill (`R7`), public notes & Settings holiday link into `/calendar` (`src/ui/calendar/TeamCalendarWorkspace.tsx`, `src/ui/calendar/CalendarGrid.tsx`, `src/ui/calendar/CalendarTables.tsx`)
  - **Match**: `docs/handoffs/azusa-handoff-v3.zip` → `prototype/CapacityDialogs.dc.html#L19` & `AZUSA_HANDOFF_UPDATE_v3.md` §§5, 9.1 (cell click opens `DayEntryModal`; public note tooltips; distinct visual indicator for `actual` vs. `planned` overtime; Daily stand-up form prefills `team.dailyStandupMinutes`; Holidays card links to `/settings/organization/locations-and-holidays`).
  - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: empty/occupied cell, multi-entry cell, past `actual` vs. future `planned` overtime, Dev Hours post-FTE daily cells (`day × FTE + planned OT`) with the `Dev`, `vs PI`, and `vs Sprint` columns and **unscaled** overhead in the Member `Dev` tooltip (`sprintOverheadHours`, tooltip `"Sprint overhead (unscaled hours; deducted after FTE)"`) and Team `Dev h` cell tooltip `"Team Dev h = Σ Member Dev h (clamped per Member before summing)"` (`R6`, `D9`), and Daily stand-up prefill (`team.dailyStandupMinutes`, falling back to `15` min if `0` per `R7`).
  - **Translation note**: Replace `CellEntryPopover` usage with `DayEntryModal` (retaining multi-entry selector when >1 entry occupies a cell); update Holidays link to `/settings/organization/locations-and-holidays`.
  - **Provenance**: Modal & badge tokens `lifted from prototype CSS` (`CapacityDialogs.dc.html#L19`); multi-entry selector wrapper `recreated manually` (F005 `A5` multi-entry inspection).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440px`/`1024px`/`768px` AND Tier 2 screenshots reviewed.
  - **Out-of-scope files/components**: Meeting dialog copy reconciliation (`INFO`, out of F020 scope).

- [x] **T027** `[US4]` Make `/capacity` `TeamAllocationMatrix` editable (`R1`) with drift notice (`src/ui/capacity/TeamAllocationMatrix.tsx`, `src/ui/capacity/capacity.module.css`)
  - **Match**: Existing F004 Kumiko card/table styling in `src/ui/capacity/capacity.module.css` + F003 Team PI allocation edit & drift notice pattern (`src/ui/organization/CategoriesAndAllocationPanel.tsx:715`).
  - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: valid 100% PI allocation, editing percentages with live sum & save via `PUT /api/categories/allocations`, `"Reset to Team defaults"` via `DELETE /api/categories/allocations`, drift/invalid warning banner, archived read-only state.
  - **Translation note**: Make `TeamAllocationMatrix` interactive for active PIs reusing `PUT /api/categories/allocations` and `DELETE /api/categories/allocations`, refreshing `/capacity` immediately on save so Category Budgets recalculate live; move F003's drift notice here so Settings holds only Team defaults (`R1`).
  - **Provenance**: `recreated manually` extending existing `TeamAllocationMatrix.tsx` (reason: `[OP 2026-12-03]` `R1` — preserves per-PI allocation editing after `/organization` redirects to Settings).
  - **Done when**: Tier 1 (`npm run test:visual` including `capacity-planner.spec.ts`) green at `1440px`/`1024px`/`768px`, AND `tests/e2e/capacity-planner.spec.ts` verifies editing, drift notice, reset, and reload persistence.
  - **Out-of-scope files/components**: Team allocation defaults in Settings (`T022`).

- [x] **T028** `[US4]` Align `/capacity` Normalized Velocity tile, post-FTE `MemberCapacityTable` (`#00b0f0` TR fix) & `BreakdownPopover`, bulk-apply prefill, Settings link & ceremony review flag (`src/ui/capacity/CapacityKpiStrip.tsx`, `src/ui/capacity/MemberCapacityTable.tsx`, `src/ui/capacity/BreakdownPopover.tsx`, `src/ui/capacity/CapacityPlannerWorkspace.tsx`)
  - **Match**: `docs/handoffs/azusa-handoff-v3.zip` → `prototype/Capacity.dc.html` (Normalized velocity tile: `✎` edit, `↺` refresh reset, amber overridden styling, source tooltip) & `screenshots/05-3-capacity-planner.png`.
  - **Breakpoints/checkpoints**: `1440px` (fidelity baseline), `1024px`, `768px`; states: inherited seed vs. amber PI override, post-FTE `BreakdownPopover` (including `'rolling_window'` source label at `BreakdownPopover.tsx:53`), `MemberCapacityTable` displaying `TR` badge with `#00b0f0` (`R8`), bulk-apply modal prefilled from `team_overhead_defaults` under `teams.deduction_mode` (`R2`, `R3`), `"Planning and capacity settings"` link replacing inline Team controls (`R4`), persistently dismissible (`"Reviewed"` → `POST /api/capacity/review-acknowledge`) amber General Work review notice when `needsGeneralWorkReview === true` (`R4`, `D8`), and `+ Day off` opening `DayEntryModal`.
  - **Translation note**: Lift Normalized Velocity tile styling from `Capacity.dc.html` into `capacity.module.css`; update `MemberCapacityTable.tsx:321-324` from `#5c7a1f` to `#00b0f0` (`R8`); update `BreakdownPopover.tsx` to `max(0, (Days − Leaves) × FTE − TR − GW) + Planned OT = Dev` (`R4`); keep Team capacity settings in Settings (superseding F004 `D5`).
  - **Provenance**: Normalized Velocity tile `lifted from prototype CSS` (`Capacity.dc.html`); post-FTE breakdown, Settings link, and ceremony review banner `recreated manually` (`A2`, `R4`, `R8`).
  - **Done when**: Tier 1 (`npm run test:visual` including `capacity-planner.spec.ts`) green at `1440px`/`1024px`/`768px` AND Tier 2 screenshots reviewed against `05-3-capacity-planner.png`.
  - **Out-of-scope files/components**: Broad `/capacity` layout redesign.

- [x] **T029** `[US4, US5]` Update existing `/capacity` and `/calendar` Playwright specs for F020 alignment
  - **Target files/components**: `tests/e2e/capacity-planner.spec.ts`, `tests/e2e/team-calendar.spec.ts`, `tests/visual/capacity-planner.spec.ts`, `tests/visual/team-calendar.spec.ts`
  - **Expected behavior**: Update assertions for editable `TeamAllocationMatrix`, Settings link (replacing inline Team settings), post-FTE capacity numbers, bulk-apply `fixed_hours`/`percent` prefill, v3 Normalized Velocity tile, `DayEntryModal`, and `/settings/organization/locations-and-holidays` destination.
  - **Constraints**: Preserve full regression coverage of F004 and F005 workflows.
  - **Validation/test location**: `npm run test:visual` and `npm run test:e2e` exit `0`.
  - **Out-of-scope files/components**: New F020 suites (`T030`–`T031`).

- [x] **T030** `[P]` `[US1, US2, US3, US4, US5, US6]` Add Playwright Tier-1 visual geometry & Tier-2 screenshot suite (`tests/visual/settings-m0-alignment.spec.ts`)
  - **Target files/components**: `tests/visual/settings-m0-alignment.spec.ts`
  - **Expected behavior**: Verify zero horizontal overflow, bounding-box/collision checks, and capture frozen-state screenshots at `1440px`, `1024px`, and `768px` for Profile menu + About dialog, `/settings` shell + all 6 active sections, `DayEntryModal`, editable `/capacity` `TeamAllocationMatrix`, and `/capacity` Normalized Velocity tile.
  - **Constraints**: Run sequentially on port `3100`; zero external network requests.
  - **Validation/test location**: `npm run test:visual` exits `0` and Tier 2 screenshots reviewed against Prototype v3.
  - **Out-of-scope files/components**: Application code.

- [x] **T031** `[US1, US2, US3, US4, US5, US6, US7]` Add comprehensive F020 Playwright E2E + `@axe-core/playwright` suite (`tests/e2e/settings-m0-alignment.spec.ts`)
  - **Target files/components**: `tests/e2e/settings-m0-alignment.spec.ts`
  - **Expected behavior**: End-to-end verification of US1–US6 with reload persistence: Profile menu & About, `/settings` 4-group nav & disabled future items, `/organization` & `/calendar/holidays` redirects, Organization + Holiday refresh/override/suppression CRUD, Work Categories (`#00B0F0`, `8px` swatches, native custom picker), Planning & capacity Team defaults (mode switch preserving separate hour/% values, zero mutation of existing PIs, new PI copying defaults), editable `/capacity` `TeamAllocationMatrix` + drift notice + Normalized Velocity `✎`/`↺`/amber + bulk-apply prefill + ceremony review flag + `+ Day off`, `/calendar` unified `DayEntryModal` (multi-day Day off, atomic overlap rejection, single-day Edit `Cancel leave`/`Delete`, Planned vs. Actual overtime, edit past `planned` without overwriting `actual`, public note tooltip), Backup and data cards, zero external network requests, and zero `@axe-core/playwright` violations across `1440px`, `1024px`, and `768px`.
  - **Constraints**: Clean up seeded test data cleanly.
  - **Validation/test location**: `npm run test:e2e` exits `0`.
  - **Out-of-scope files/components**: Application code.

---

## Phase 07: Release Prep (Version Sync `0.6.0`, Living Documentation & ADRs `0004` / `0005`)

**Purpose**: Synchronize application version metadata (`0.6.0`) and update all living documentation, ADRs `0004` & `0005`, roadmap, and changelog before running the final Browser Smoke Test.

**Phase 07 verification** — All seven pre-smoke gates exited 0 in sequence. Vitest passed 231 tests, Playwright visual passed 27, and Playwright E2E passed 19. The browser gates used local Chrome through a temporary ignored config, which was removed. The untracked F021 draft was set aside during the docs-index test and restored with its original hash.

**Release scope** — The package and lockfile changes are limited to root version fields. The roadmap test now checks the two M1 prerequisites and continues to require explicit UAT acceptance. Documentation links resolve, and the scope audit found no tracked test artifacts. F020 remains unchecked pending Phase 08 and operator UAT.

- [x] **T032** `[P]` `[US7]` Synchronize application version metadata to `0.6.0`
  - **Target files/components**: `src/persistence/version.ts`, `package.json`, `package-lock.json`
  - **Expected behavior**: Bump `APP_VERSION` and root `version` fields from `0.5.1` to `0.6.0` without altering the dependency graph.
  - **Constraints**: Root version fields only.
  - **Validation/test location**: `npm run test:run` and `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Dependency upgrades.

- [x] **T033** `[P]` `[US7]` Update ADRs `0004` & `0005` and architecture docs (`overview.md`, `domain-model.md`, `data-dictionary.md`)
  - **Target files/components**: `docs/architecture/decisions/0004-capacity-engine-and-planner.md`, `docs/architecture/decisions/0005-team-calendar-and-availability.md`, `docs/architecture/overview.md`, `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`
  - **Expected behavior**: Supersede pre-FTE overhead, separate `/capacity` ceremony deduction, F004 `D5` inline Team settings, and pre-FTE display in ADRs `0004` & `0005`; document explicit PI-creation copy (`R2`), single Team `deduction_mode` (`R3`), accepted upgrade recalculation (`R4`), overtime `kind`/edit-by-`id` (`R5`), `/settings` architecture, migration `0005`, and `-auto` backup naming in `overview.md`, `domain-model.md`, and `data-dictionary.md`.
  - **Constraints**: Explain *why, what, and where* concisely.
  - **Validation/test location**: `tests/unit/docs-completeness.test.ts` via `npm run test:run`.
  - **Out-of-scope files/components**: Unrelated future ADRs.

- [x] **T034** `[P]` `[US7]` Update `docs/operations/database-and-recovery.md`, `docs/REPO_MAP.md`, `README.md`, `docs/feature-roadmap.md`, and `CHANGELOG.md`
  - **Target files/components**: `docs/operations/database-and-recovery.md`, `docs/REPO_MAP.md`, `README.md`, `docs/feature-roadmap.md`, `CHANGELOG.md`
  - **Expected behavior**: Document daily/pre-migration `-auto` backup, midnight legacy `-startup` handling, `skipped_unverified` precedence, `Settings → Backup and data`, `/settings` modules, 47-icon set, About dialog, F020/F021 roadmap entries (keeping F020 `[ ]` unchecked until UAT acceptance), and `[0.6.0]` changelog entry (explicitly noting the accepted post-FTE capacity recalculation per `R4`).
  - **Constraints**: Keep all relative links valid.
  - **Validation/test location**: `tests/unit/docs-completeness.test.ts` via `npm run test:run`.
  - **Out-of-scope files/components**: Feature briefs under `docs/features/`.

- [x] **T035** `[US7]` Run full pre-smoke quality gate suite
  - **Target files/components**: Repository-wide verification (no code edits)
  - **Expected behavior**: Run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, and `npm run test:e2e` sequentially and confirm every command exits `0`.
  - **Constraints**: Fix any regression before Phase 08.
  - **Validation/test location**: All 7 commands exit `0`.
  - **Out-of-scope files/components**: Out-of-scope features.

- [x] **T036** `[US7]` Verify documentation completeness and clean git diff scope
  - **Target files/components**: `git status`, `git diff --stat`
  - **Expected behavior**: Confirm all modified/added files align with `plan.md`'s `Affected Areas` and zero temporary files are tracked.
  - **Constraints**: Do not commit directly to `main`.
  - **Validation/test location**: Clean `git status` review.

---

## Phase 08: Browser Smoke Test (Real-Browser Verification of Merge State)

**Purpose**: Walk every User Story's **Independent Test** (`US1`–`US7`) in a real browser against the built `0.6.0` to-be-merged application (ordered AFTER Release Prep).

- [x] **T037** `[US1]` Smoke test Profile Menu, About Dialog, Settings Shell & 47-Icon Kumiko Set (`/` and `/settings/*`, `1440px`/`1024px`/`768px`, zero console errors, zero external requests)
- [x] **T038** `[US2]` Smoke test Organization & Holiday Management Migration + `/organization` & `/calendar/holidays` redirects (CRUD + PI creation allocation copy + refresh/override/suppression)
- [x] **T039** `[US3]` Smoke test Work Categories v3 Refinements (`#00B0F0` Training, swatches with `8px` corners, native custom picker, no hex row, no `workflow_id`)
- [x] **T040** `[US4]` Smoke test Planning & Capacity Settings, Single `deduction_mode`, Editable `/capacity` Allocations, Velocity Tile, Bulk-Apply Prefill, Ceremony Review Flag & Post-FTE Breakdown (`/settings/team/planning-and-capacity`, `/capacity`)
- [x] **T041** `[US5]` Smoke test Unified Day Entry Modal (multi-day Day off skipping weekends/holidays, atomic overlap rejection, single-day Edit `Cancel leave`/`Delete`, Planned vs. Actual overtime, edit past `planned` by ID, public note tooltips, `/calendar` & `/capacity`)
- [x] **T042** `[US6]` Smoke test Backup and Data Settings (`Healthy` & CLI commands, `createdAt` sort, no graphical restore, same-day restart skips duplicate automatic snapshot)
- [x] **T043** `[US7]` Record final verification summary in `specs/020-settings-m0-alignment/tasks.md` and present F020 for operator UAT acceptance (ticking `docs/feature-roadmap.md` ONLY after explicit operator UAT sign-off)

### Phase 08 verification summary

The initial production walkthrough used Azusa 0.6.0 with a fresh database and a copy of the operator’s 0.5.x database. The upgrade preserved existing records, took a pre-migration snapshot, and applied the Training recolour. The walkthrough checked horizontal overflow and external requests at 1440, 1024, and 768px. Its nine findings were fixed in `ebae3c1`.

The PR #10 recheck on 2026-12-06 built 0.6.0 from `ebae3c1` plus the holiday-year hydration fix. Chrome exercised the production build with an isolated database. The original walkthrough and the recheck provide the following evidence.

- **T037 / US1 — passed.** Profile menu, live About data, full backup time and link on one line, Settings navigation and scope selectors, and all 47 icons with the three stroke tiers. Shell geometry and accessibility checks ran at 1440, 1024, and 768px.
- **T038 / US2 — passed.** Both redirects, ART/Team/Member and cadence workflows, PI allocation copy, and the Calendar Holidays link. Location and holiday tests covered refresh, company holidays, overrides, suppressions, and the registry updating after writes. The Organization E2E test loaded at a browser New Year without page errors.
- **T039 / US3 — passed.** Training recolour, palette and custom colour controls, persisted category edits, category constraints, and allocation validation.
- **T040 / US4 — passed.** Team settings, separate values under the single overhead mode, PI allocation copy and editing, bulk prefill, velocity override, and the General Work review notice. Calendar and Capacity reconcile with the post-FTE calculation.
- **T041 / US5 — passed.** Shared Day Entry from Calendar and Capacity, multi-day skipping and atomic overlap rejection, single-day edits and removal, public notes, and independent Planned and Actual overtime. The overlap request returned the expected 409.
- **T042 / US6 — passed.** Backup and data rendered the healthy and problem states, snapshot list and CLI commands. Browser and integration checks covered sibling restore, startup decisions, same-day deduplication, pre-migration backups, sorting, and retention.
- **T043 / US7 — verification recorded.** Lint, formatting, typecheck, all 231 Vitest tests, and the production build passed. Of the 46 Playwright tests, 44 passed against production. The two simulated-startup-failure tests passed on the development server, where fault injection is enabled.

#### PR #10 production recheck, 2026-12-07

Chrome tested the 0.6.0 production build from `3e39d1e`, which includes the v3.1 UI changes in `3720f80` and the review fixes. The production recheck passed all 44 applicable Playwright tests, including visual and accessibility coverage at 1440, 1024, and 768px.

- **US1 / T037:** Profile, About, Settings navigation, scope selectors, and 47-icon sizing.
- **US2 / T038:** Organization and Calendar redirects, ART/Team/Member and cadence flows, Sprint archive/reactivate, and holiday refresh, overrides, suppression, and Locations refresh.
- **US3 / T039:** Work categories, custom colour persistence, rejected single-category saves that would take the ART total off 100%, and bulk allocation rebalancing.
- **US4 / T040:** Team defaults, editable PI allocations, overhead modes and bulk prefill, velocity, the General Work review notice, and Calendar/Capacity reconciliation.
- **US5 / T041:** Shared Day Entry, atomic multi-day leave, public notes, and separate planned and actual overtime.
- **US6 / T042:** Database health, automatic backup display, CLI commands, and sibling snapshot restore. A separate production smoke upgraded an isolated synthetic 0.5.1 database through `0005_settings_m0_alignment` and `0006_sprint_archive`. It confirmed the automatic pre-migration snapshot, Training recolour, and archive/reactivate of the preserved Sprint.
- **US7 / T043:** Lint, format, typecheck, and the production build passed. All 232 Vitest checks passed across the main run, the documentation suite against tracked files, and a retry of four tests that needed Windows directory rename or junction permissions. The two startup fault-injection Playwright tests passed on the development server.

### Final PR #10 review and acceptance (2026-12-07)

- **Final-gate review** — The PR #10 re-check at head `feb65b2` passed with no blocking findings. Both CI checks passed, and the PR was mergeable with no review threads.
- **T043** — The operator completed UAT and explicitly accepted F020 on `feb65b2` on 2026-12-07. The roadmap (`6 / 21`) and the 0.6.0 changelog record that acceptance.
