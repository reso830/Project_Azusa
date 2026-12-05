# Implementation Plan: Settings Consolidation & M0 Alignment (F020)

**Branch**: `020-settings-m0-alignment` | **Date**: 2026-12-04 (Review Pass 6) | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification `/specs/020-settings-m0-alignment/spec.md`, Feature Brief `/docs/features/020-settings-m0-alignment.md` (v0.1), and Design Handoff `/docs/handoffs/azusa-handoff-v3.zip`

---

## Summary

Consolidate Azusa's M0 (`F001`–`F005`, v0.5.1) configuration surfaces into a modular, extensible **`/settings`** experience aligned with Prototype v3, preserve per-PI allocation editing directly on `/capacity` (`R1`), establish an explicit PI-creation copy boundary with zero live inheritance (`R2`), unify overhead defaults under a single Team-level `deduction_mode` (`R3`), apply the operator-approved post-FTE capacity formula (`A2`, `R4`, `R6`), update the application shell (profile menu, About dialog, 47-icon Kumiko set, Backup and data), and deliver the unified Day Entry modal — with **zero new npm dependencies**.

Key architectural changes:
1. **Shared Settings Shell (`/settings` + nested routes)**: Independently scrollable 4-group left nav (`Organization`, `ART settings`, `Team settings`, `App settings`) with `#F2A65A` active highlight, scope pickers (ART picker; derived `ART › [Team ▾]` breadcrumb grouped by ART; none for Organization/App), generic wording, modal-driven actions, `⋯` row menus, and disabled entries with availability notes for the 5 future sections (`A1`, `D1`).
2. **M0 Configuration Migration & Redirects**: Relocate `/organization` and `/calendar/holidays` into `Settings → Organization` (`ARTs and teams`, `Iterations`, `Locations and holidays`) and Work Categories into `Settings → ART settings → Work categories` (`#00B0F0` Training, `8px` rounded-square swatches, native custom colour picker, no hex input row, no `workflow_id`). Redirect `/organization` and `/calendar/holidays` cleanly to Settings.
3. **Planning & Capacity Settings, Explicit PI Copy Boundary & Editable `/capacity` Allocations (`A2`, `A3`, `R1`–`R4`, `R6`–`R7`)**:
   - Create `Settings → Team settings → Planning and capacity` (Planning style defaulting to `distributed`, Workday hours, Daily stand-up in `15`-min steps prefilling `/calendar` Daily stand-up, Velocity rolling window wired into `resolveNormalizedVelocity` with seed fallback until window fills, Seed velocity, single Team `deduction_mode` [`fixed_hours` | `percent`] with separate `fixed_hours_value` / `percent_value` columns per overhead category headed `"Overhead deduction defaults"` [`D7`], and Team allocation defaults).
   - **Copy at PI creation (`R2`)**: `createPi()` (and `createTeam()` for active non-closed PIs) writes explicit `team_category_allocations` rows idempotently (`ON CONFLICT DO NOTHING`) from `team_category_defaults` falling back to ART defaults; migration `0005` backfills missing active development categories on existing pairs; zero live inheritance and zero writes on `GET`.
   - **Editable `/capacity` `TeamAllocationMatrix` (`R1`)**: Make `/capacity`'s `TeamAllocationMatrix` editable reusing `PUT /api/categories/allocations` (and `DELETE` reset to Team defaults) with the F003 drift notice; remove inline Team capacity settings controls on `/capacity` (superseding F004 `D5`) and replace them with a link to `/settings/team/planning-and-capacity`.
   - **Overhead bulk-apply (`R2`, `R3`)**: `team_overhead_defaults` prefill `/capacity`'s bulk-apply dialog (`POST /api/capacity/overhead-deductions/bulk`), which remains the sole path resolving defaults into `overhead_deductions` hours (`%` resolved against post-FTE available hours `(Gross − Leave) × FTE`).
   - **Post-FTE Capacity Semantics (`A2`, `R4`, `R6`)**: `Net Dev Hours = max(0, (Gross − Leave) × FTE − Training − General Work) + Planned Overtime`; F005 ceremonies/meetings are covered by General Work (not deducted in `/capacity` or `/calendar` daily `Dev h` cells; `'events_exceed_day'` / `'events_exceed_sprint'` warnings removed); flag PIs with existing ceremonies/meetings on `/capacity` for General Work review; update `MemberCapacityTable` (including `#00b0f0` Training detection per `R8`), `BreakdownPopover`, and Normalized Velocity override tile (`✎` / `↺` / amber / source tooltip).
4. **Unified Day Entry Modal & Planned/Actual Overtime (`A4`, `R5`, `D6`)**:
   - One reusable `DayEntryModal` (`Add entry` / `Edit entry`, Board 3.1) shared by `/calendar` and `/capacity` (`+ Day off`) and structured for F013 reuse.
   - Multi-day `Day off` (`From`..`To`) expands atomically across assigned Mon–Fri weekdays skipping weekends and full-day Location holidays (`409` on overlap; `AM`/`PM` uniform across range); `Edit entry` edits one day (`D6`) with `Cancel leave` and `Delete`; absence notes universally visible.
   - Overtime enforces `>= 60` min (`1.0 h`) in `15`-min steps and server-side `kind` rules (`actual` requires `date < today`; new `planned` requires `date >= today`), with edit-by-`id` (`PATCH /api/calendar/overtime/[id]`) preserving original `memberId` and `kind` (`R5`).
5. **Shell, 47 Icons & Backup Alignment (`A1`, `A5`)**:
   - v3 text-only `ProfileMenu` (`Preferences` disabled with F021 note, `Settings`, `About`, divider, `Sign out` disabled) and `480px` `AboutDialog` with live `APP_VERSION` (`0.6.0`), build ID, copyable DB path, and Backup & data link.
   - Canonical 47-icon Kumiko set with size-based stroke scaling (`1.75` / `2.2` / `2.6`).
   - `Settings → App settings → Backup and data` calling `readHealth()` (never `organizationDb()` `503`) to render `Healthy` or `Problem found` (`200`), Backups sorted by `createdAt` desc, exact CLI commands from `docs/operations/database-and-recovery.md`, and startup automatic backup (`backup-YYYYMMDD-HHMM-auto` local date; legacy `-startup` local date from `manifest.createdAt`; `skipped_unverified` precedence on missing/invalid marker; 10 automatic + all manual retained).

---

## Technical Context

- **Language / Runtime**: TypeScript 5.x (`strict: true`, `noUncheckedIndexedAccess: true`), Node.js 22.12+ / 24.x
- **Framework**: Next.js 16 (App Router, baseline `0.5.1` commit `dca83c1`), React 19, bound to `127.0.0.1`, `NEXT_TELEMETRY_DISABLED=1`
- **New Dependencies**: **None**
- **Storage & Locking**: Embedded PGlite + Drizzle ORM (`0005_settings_m0_alignment.sql`, `APP_VERSION = '0.6.0'`)
- **Visual-Fidelity Mode**: **`Visual-fidelity`**
  - **Prototype / Design Reference**: `docs/handoffs/azusa-handoff-v3.zip` (`Settings*.dc.html`, `CapacityDialogs.dc.html`, `Capacity.dc.html`, `PreferencesDialogs.dc.html`, `Icons.dc.html`, `icons/icons.json`, `icons/svg/`, matching `screenshots/05`, `09`, `20`–`24`, `28`, `30`, `31`). Fidelity guaranteed at `1440px`; `1024px` and `768px` adapt cleanly under Principle VII.
  - **Planned Deviations (`D1`–`D9`)**:
    - **D1** *(accepted `2026-12-03`, `A1`)*: Future Settings sections disabled with availability notes.
    - **D2** *(accepted `2026-12-03`, `A1`)*: Profile menu `Preferences` disabled with `"Available in F021"`.
    - **D3** *(Brief §4.7)*: Live `APP_VERSION` (`0.6.0`), build ID, DB path, and last backup in `About` instead of sample `0.3.0`.
    - **D4** *(Brief §4.2)*: No `workflow_id` picker in Work Categories (F014).
    - **D5** *(accepted `2026-12-03`, `A5`)*: Deferred startup read-only mode on integrity failure.
    - **D6** *(Review Pass 1)*: `Edit entry` edits a single absence date (`Date` field; `Cancel leave`/`Delete` act on that day) because `absences` stores per-day rows without `group_id`.
    - **D7** *(Review Pass 1)*: Uses `"Overhead deduction defaults"` / `"deduction"` instead of prototype `"Overhead reserve defaults"` / `"reserve"` at `1440px` (F004 operator decision).
    - **D8** *(accepted `2026-12-03`, `R4`)*: Dismissible amber General Work review notice (`"Reviewed"` action) on `/capacity` **only** for pre-0005 Team × PI pairs that had any ceremony (including Daily stand-ups) or meeting in their Team-shifted PI window before migration `0005` (not present in `Capacity.dc.html`).
    - **D9** *(Review Pass 3, `R6`)*: Separate unscaled `Overhead` reconciliation column + Member/Team tooltips on `/calendar` Dev hours view at `1440px` (Member shows unscaled `sprintOverheadHours`; Team shows `Σ Member Dev h` clamped per Member before summing).

---

## Constitution Check

- [x] **I. Purpose & Scope** — 100% local, single-user, no auth/RBAC, no graphical restore, no premature F006/F007/F014/F021 features.
- [x] **II. Spec-Driven / Prototype Fidelity** — `Visual-Fidelity Mode: Visual-fidelity` at `1440px` with deviations `D1`–`D9` documented; `1024px`/`768px` accessible under Principle VII.
- [x] **III. Domain & Historical Integrity** — Single authoritative post-FTE engine (`A2`, `R6`), explicit PI-creation snapshot copy (`R2`), separate Team defaults vs. PI records (`A3`), server-enforced overtime `kind` & edit-by-`id` (`R5`), zero commitment/actuals tables, `ON DELETE RESTRICT` + delete guards.
- [x] **IV. Architecture & Data Safety** — Zero new dependencies; explicit migration `0005` (`APP_VERSION = '0.6.0'`); strict Zod validation; daily/pre-migration automatic backup with `skipped_unverified` safety and `createdAt` sorting; CLI-only restore.
- [x] **V. Deterministic Testing** — Pure unit + updated golden capacity tests (with before/after documentation), velocity window/seed tests, `0004 → 0005` upgrade & CLI backup/restore tests, real-PGlite persistence & route tests (including `503` + `Cache-Control: no-store`), Playwright visual & E2E + `@axe-core/playwright` across `1440px`/`1024px`/`768px`.
- [x] **VI. Documentation** — Updates `README.md`, `docs/REPO_MAP.md`, `docs/feature-roadmap.md`, `docs/architecture/{overview,domain-model,data-dictionary}.md`, ADRs `0004` & `0005`, `docs/operations/database-and-recovery.md`, and `CHANGELOG.md`.
- [x] **VII. UX & Accessibility** — Warm-light Kumiko tokens, keyboard-accessible modals/`⋯` menus, `:focus-visible` `2px solid #E07F24`, clear inline errors (including legacy `< 60` min overtime guidance), zero `@axe-core/playwright` violations.

---

## Architecture

```mermaid
flowchart TD
  subgraph Shell["Shell & Icons (src/ui/shell/, src/ui/icons/)"]
    Icons["KumikoIcon + kumiko-icons.ts\n(47 icons · stroke 1.75 / 2.2 / 2.6)"]
    ProfMenu["ProfileMenu (text-only v3)\nPreferences (disabled) · Settings · About · Sign out (disabled)"]
    AboutDlg["AboutDialog (480px) → GET /api/about"]
  end

  subgraph SettingsUI["Modular Settings (src/app/settings/, src/ui/settings/)"]
    Layout["SettingsShell (4-group nav · ART / ART›Team scope bar)"]
    OrgSec["Organization: ARTs & teams · Iterations · Locations & holidays"]
    CatSec["ART settings: Work categories (#00B0F0 · 8px swatches · native picker)"]
    CapSec["Team settings: Planning & capacity (defaults only · single deduction_mode)"]
    DataSec["App settings: Backup & data → GET /api/settings/backup-data"]
    Redirects["/organization & /calendar/holidays server redirects"]
  end

  subgraph CapCalUI["Aligned /capacity & /calendar"]
    DayEntry["Shared DayEntryModal (Board 3.1)\nAdd: Day off [From..To] | Overtime · Edit: single day / overtime by id"]
    CapView["/capacity\nEditable TeamAllocationMatrix + drift · Velocity tile (✎/↺/amber)\nPost-FTE MemberCapacityTable (#00b0f0 TR) + BreakdownPopover\nBulk apply prefilled from Team overhead defaults · Settings link · Ceremony review flag"]
    CalView["/calendar\nCell → DayEntryModal · Post-FTE daily Dev h · Stand-up prefill · Public notes"]
  end

  subgraph DomainApp["Domain & Application"]
    CapEngine["src/domain/capacity/{engine.ts,velocity.ts}\nmax(0,(Gross-Leave)*FTE-TR-GW)+PlannedOT · windowSize + seed fallback"]
    SettingsSvc["src/application/settings/{team-defaults-service.ts,backup-data-service.ts}"]
    OrgCadSvc["cadence-service.ts (createPi copies defaults)\norganization-service.ts (createTeam copies defaults · delete guards)"]
    CapCalSvc["capacity-service.ts (bulk fixed_hours/percent) · calendar-service.ts (range/id edit/kind)"]
  end

  subgraph Persistence["Persistence (0005_settings_m0_alignment.sql)"]
    Schema["teams (+planning_style, daily_standup_minutes, velocity_rolling_window, deduction_mode→fixed_hours)\nteam_category_defaults · team_overhead_defaults (fixed_hours_value, percent_value)\nteam_category_allocations (backfilled) · planned_overtime (+kind)"]
    Backup["backup.ts + client.ts + migrate.ts\n-auto local date · legacy -startup manifest.createdAt · skipped_unverified wins · sort by createdAt"]
  end

  ProfMenu --> Layout
  ProfMenu --> AboutDlg
  Redirects --> OrgSec
  CapView --> DayEntry
  CalView --> DayEntry
  CapSec --> SettingsSvc
  DataSec --> SettingsSvc
  CapView --> CapCalSvc
  CalView --> CapCalSvc
  OrgSec --> OrgCadSvc
  SettingsSvc --> CapEngine
  CapCalSvc --> CapEngine
  SettingsSvc --> Schema
  SettingsSvc --> Backup
  OrgCadSvc --> Schema
  CapCalSvc --> Schema
```

### Layer Rules
1. **`src/domain/capacity/` (pure TypeScript + Zod v4)**:
   - `engine.ts`: `postFteAvailableMinutes = availability.availableMinutes * member.fteFactor`; `afterOverheadMinutes = postFteAvailableMinutes - overheadMinutes` (emits `'over_deducted'` if negative); `devMinutesRaw = Math.max(0, afterOverheadMinutes) + plannedOvertimeMinutes`. Daily calendar `Dev h` cell = `availableDayMinutes * fteFactor / 60 + plannedOvertimeMinutes / 60` (`R6`); Member `Overhead` column shows **unscaled** `sprintOverheadHours = overheadMinutes / 60` (not `× fteFactor`), and Team `Dev h` = `Σ Member Dev h` (clamped per Member before summing, `D9`). Ceremonies & meetings do not deduct from `/capacity` or `/calendar` daily `Dev h`; remove `'events_exceed_day'` and `'events_exceed_sprint'` warnings (`R6`).
   - `velocity.ts`: Accept `windowSize` (from `teams.velocity_rolling_window`, default `4`) in `resolveNormalizedVelocity()`, renaming `'rolling_4_sprint'` → `'rolling_window'` across `types.ts`, `BreakdownPopover.tsx`, and tests (`R7`). Prefer `seedValue` (`manual_seed`) while `completedSprints.length < windowSize`; use `rolling_window` once `completedSprints.length >= windowSize` and `totalActualDevDays > 0` (fall back to `rolling_partial` only if `seedValue == null` and `0 < completedSprints.length < windowSize`) (`R7`).
   - `computeBulkOverheadDeductionHours()`: Accepts `'fixed_hours' | 'percent'` (`R3`); `'fixed_hours'` prorates hours by `assignedWeekdays / scheduledWeekdays`; `'percent'` computes `snapToQuarterHour(((availableMinutes * fteFactor) / 60) * value / 100)` (`A2`).
2. **`src/domain/calendar/` (pure TypeScript + Zod v4)**:
   - `absence-range.ts`: Pure `expandMultiDayAbsenceRange()` skipping weekends and full-day Location holidays (`A4`).
   - `schemas.ts`: Single & multi-day absence creation; `UpsertOvertimeSchema` (`durationMinutes` `60..1440` `% 15 === 0`, `kind: 'planned' | 'actual'`), `UpdateOvertimeByIdSchema` (`date?`, `durationMinutes?` [validated `>= 60` only when supplied], `note?` — never allows changing `memberId` or `kind`), and `DeleteOvertimeQuerySchema` (`memberId`, `date`, `kind?`).
3. **`src/domain/settings/` (new, pure TypeScript + Zod v4)**:
   - `nav.ts`: Four-group Settings nav metadata (`A1`, `D1`).
   - `schemas.ts`: Strict Zod schemas for `GET/PATCH /api/settings/team-defaults` (with single `deductionMode: 'fixed_hours' | 'percent'`, separate `fixedHoursValue` / `percentValue` per overhead category, `dailyStandupMinutes` `0..120` step `15`, `velocityRollingWindow` `1..12`), and pure `resolveTeamAllocationDefaultsView()`.
4. **`src/application/settings/` (new)**:
   - `team-defaults-service.ts`: `getTeamDefaults` (zero writes) & transactional `updateTeamDefaults` (single canonical path; `PATCH /api/capacity/team-settings` delegates here cleanly).
   - `backup-data-service.ts`: Calls `readHealth()` + `listCompletedBackups()` directly (never `organizationDb()`) returning `200` with `healthy` or `problem_found` (+ issue/nextSteps) and exact CLI commands from `docs/operations/database-and-recovery.md`.
5. **`src/application/organization/` & `src/application/categories/` (targeted updates)**:
   - `cadence-service.ts` (`createPi`, `deletePi`), `organization-service.ts` (`createTeam`, `deleteTeam`), & `category-service.ts` (`deleteCategory`, `getTeamPiAllocation`, `saveTeamPiAllocation`, `resetTeamPiAllocation`):
     - `createPi` and `createTeam` atomically copy effective Team/ART defaults into `team_category_allocations` using `INSERT ... ON CONFLICT (team_id, pi_id, category_id) DO NOTHING` (`R2`).
     - Per `[OP 2026-12-04]`, `deleteCategory`, `deleteTeam`, and `deletePi` keep all real historical/operational `409` guards (`overhead_deductions`, `member_team_assignments`, `team_pi_velocity_overrides`, `iterations`, `sprint_ceremonies`, `meetings`, `milestones`). When `?confirm=true` is omitted and dependent generated/editable config rows (`team_category_allocations`, `team_category_defaults`, `team_overhead_defaults`, `team_pi_capacity_reviews`) exist, they throw `OrganizationError('CONFIRMATION_REQUIRED', ...)` (`409`, added to `src/application/organization/errors.ts`) with array-shaped `details: [{ affectedPiAllocations, affectedTeamDefaults }]`; with `?confirm=true` (or zero config rows), they recompute and atomically delete dependent config rows inside the delete transaction. Remaining PIs whose total ≠ 100% after `deleteCategory` are flagged `isValid: false, hasDrift: true` without auto-redistributing percentages. Existing F003 kind-immutability stays untouched.
     - `getTeamPiAllocation` reads explicit `team_category_allocations` rows without live inheritance or writes on `GET` (returning any active development category added/reactivated/kind-changed after PI creation as `overridePct: 0, effectivePct: 0, source: 'unallocated_in_pi'` for clean `PUT` round-trips); `saveTeamPiAllocation` resolves `overridePct: null` to Team/ART default and persists the integer; `resetTeamPiAllocation` overwrites PI rows with Team/ART defaults (`R2`).
6. **`src/application/capacity/` & `src/application/calendar/` (targeted updates)**:
   - `capacity-service.ts`: Updates `bulkApplyOverheadDeductions` to `'fixed_hours' | 'percent'` with post-FTE percent base (`R3`, returning `{ teamId, piId, mode, appliedCount, clearedCount }`); loads `team_pi_capacity_reviews` (`needsGeneralWorkReview`) and adds `acknowledgeGeneralWorkReview(db, { teamId, piId })` (`R4`, `D8`); loads Team overhead defaults to prefill the `/capacity` bulk-apply dialog (`R2`); passes `team.velocityRollingWindow` and `kind`-tagged overtime into the engine.
   - `calendar-service.ts`: Atomic multi-day `createCalendarAbsence` returning `{ absence, absences, warnings: string[], warningDetails }` (filtering `overlaps_planned_overtime` strictly to `kind = 'planned'` per `A4`), `deleteCalendarAbsence`, server-enforced overtime `kind`/date rules using `getServerTodayIsoDate()` (`actual => date < today`; new `planned` & `planned` date moves `=> date >= today`), and `updateOvertimeById` (validating `>= 60` only when `durationMinutes` is supplied) / `deleteOvertimeById` preserving original `memberId` and `kind` (`R5`).
7. **`src/persistence/backup.ts`, `client.ts` & `migrate.ts`**:
   - `backup-YYYYMMDD-HHMM-auto` local-date naming; legacy `-startup` local date from `manifest.createdAt`; `skipped_unverified` wins over `migrationPending` when `.azusa-last-healthy.json` is missing/invalid; `listCompletedBackups()` sorts by `manifest.createdAt` descending; retention keeps 10 newest automatic + all manual.

---

## Data Flow

1. **Settings → Team Defaults**: `GET /api/settings/team-defaults?teamId=<uuid>` (zero writes) and `PATCH /api/settings/team-defaults` update `teams`, `team_category_defaults`, and `team_overhead_defaults` without touching existing PI rows (`A3`, `R3`).
2. **PI Creation → Explicit Snapshot (`R2`)**: `createPi()` copies Team/ART allocation defaults into `team_category_allocations` inside the same transaction (`ON CONFLICT DO NOTHING`). `/capacity` edits PI allocations directly via `PUT /api/categories/allocations` (and resets via `DELETE`) (`R1`).
3. **Bulk Apply Overhead (`R2`, `R3`)**: `/capacity` bulk-apply modal prefills from `team_overhead_defaults` under `teams.deduction_mode` and posts to `POST /api/capacity/overhead-deductions/bulk`, resolving hours into `overhead_deductions`.
4. **Unified Day Entry (`A4`, `R5`, `D6`)**: `Add entry` creates multi-day `Day off` (`POST /api/calendar/absences` → `{ absence, absences, warnings: string[], warningDetails }`) or `Overtime` (`PUT /api/calendar/overtime`). `Edit entry` edits a single absence (`PATCH` / `DELETE /api/calendar/absences/[id]`) or a single overtime entry by ID (`PATCH` / `DELETE /api/calendar/overtime/[id]`) preserving `memberId` and `kind`.
5. **Backup & Data (`A5`)**: `GET /api/settings/backup-data` calls `readHealth()` + `listCompletedBackups()` returning `200` for both `healthy` and `problem_found`, and `503` only on unexpected handler/filesystem failure.

---

## Risks and Tradeoffs

| Risk | Impact | Mitigation |
|---|---|---|
| **Post-FTE capacity recalculation (`A2`, `R4`)** | Stored `deducted_hours` stay unscaled; PI capacity and Forecast SP change for `FTE < 1.0` Members or PIs with F005 ceremonies/meetings. | Accepted by `[OP 2026-12-03]`; migration `0005` seeds `team_pi_capacity_reviews` **only** for pre-0005 Team × PI pairs with any ceremony (Daily stand-ups included) or meeting in their Team-shifted PI window (dismissible via `"Reviewed"` per `D8`); update golden before/after fixtures, ADRs `0004`/`0005`, and `CHANGELOG.md`. |
| **Existing `< 60` min F005 overtime rows** | Raising SQL `CHECK` to `>= 60` would fail upgrade. | Keep SQL `CHECK >= 15` for upgrade safety; enforce `>= 60` only when `durationMinutes` is supplied (allowing note-only edits) and surface clear inline explanation in `DayEntryModal`. |
| **Legacy `-startup` UTC filename vs. local midnight** | Parsing date from legacy `-startup` filename misclassifies near midnight. | Derive local date from `manifest.createdAt` for `-startup` snapshots; cover in `T007`. |
| **Redirecting `/organization` & `/calendar/holidays`** | Existing F002/F003/F005 Playwright tests navigate to old URLs. | Update `organization-cadence.spec.ts`, `categories-allocation.spec.ts`, `capacity-planner.spec.ts`, `team-calendar.spec.ts`, and visual specs (`shell-fidelity.spec.ts`, `categories-allocation.spec.ts`, `capacity-planner.spec.ts`, `team-calendar.spec.ts`). |

---

## Validation Approach

1. **Unit & Golden Tests (`npm run test:run`)**: `settings-domain.test.ts` (new), `capacity-engine.test.ts` & `capacity-golden.test.ts` (post-FTE formula, before/after golden cases, removed event warnings, velocity `windowSize` + seed fallback, post-FTE `%` bulk helper), `calendar-domain.test.ts` (multi-day expansion, `AM`/`PM`, overtime `min 60` & `kind` schemas), `kumiko-icons.test.ts` (47 icons + 3 stroke tiers).
2. **Real-PGlite Integration & Route Tests (`npm run test:run`)**: `settings-migration-backup.test.ts` (`0004 → 0005` backfill, `fixed_days → fixed_hours`, legacy `< 60` min overtime, default vs. custom Training recolour, midnight legacy `-startup`, `skipped_unverified` precedence, pending migration snapshot, `createdAt` sort, 10-auto retention, CLI `db:backup`/`db:restore`), `settings-persistence.test.ts` (PI-creation copy, partially configured/drifted/empty pairs, `overridePct: null` resolution, mode switch preserving separate hour/% values, bulk-apply regression, overtime edit-by-`id` & date/kind rules, multi-day absence atomicity + warnings, delete guards), `settings-routes.test.ts` (including `200 problem_found`, `503` envelope, and `Cache-Control: no-store`), plus updated `backup-restore.test.ts`, `capacity-persistence.test.ts`, `calendar-persistence.test.ts`, and `calendar-routes.test.ts`.
3. **Playwright Visual & E2E + `@axe-core/playwright` (`npm run test:visual`, `npm run test:e2e`)**: `tests/visual/settings-m0-alignment.spec.ts`, `tests/e2e/settings-m0-alignment.spec.ts`, plus updated `shell-fidelity.spec.ts`, `categories-allocation.spec.ts`, `capacity-planner.spec.ts`, `team-calendar.spec.ts`, `foundation-smoke.spec.ts`, and `organization-cadence.spec.ts`.

---

## Affected Areas

### Files / Components to Be Inspected (Read-Only Reference)
- `.specify/memory/constitution.md`, `docs/features/020-settings-m0-alignment.md`, `docs/handoffs/azusa-handoff-v3.zip`, `specs/020-settings-m0-alignment/spec.md`
- `src/persistence/{lock.ts,rename-directory.ts,schema/common.ts}`, `src/app/api/organization/http.ts`, `src/ui/shell/{AppShell.tsx,FloatingHeader.tsx,nav-config.ts,page-health.ts}`

### Files / Components to Be Created or Modified
- **Version / Config**: `src/persistence/version.ts`, `package.json`, `package-lock.json` (`0.5.1 → 0.6.0`)
- **Icons & Shell**: `src/ui/icons/{kumiko-icons.ts,KumikoIcon.tsx}`, `src/ui/shell/{ProfileMenu.tsx,AboutDialog.tsx,shell.module.css}`
- **Domain**: `src/domain/capacity/{engine.ts,velocity.ts,types.ts,schemas.ts}`, `src/domain/calendar/{schemas.ts,absence-range.ts}`, `src/domain/categories/sample-catalog.ts`, `src/domain/settings/{nav.ts,schemas.ts}`, `src/domain/health/schemas.ts`
- **Application**: `src/application/settings/{team-defaults-service.ts,backup-data-service.ts}`, `src/application/calendar/calendar-service.ts`, `src/application/capacity/capacity-service.ts`, `src/application/categories/category-service.ts`, `src/application/organization/{cadence-service.ts,organization-service.ts,errors.ts}`
- **Persistence**: `src/persistence/{backup.ts,client.ts,migrate.ts}`, `src/persistence/schema/{organization.ts,capacity.ts,calendar.ts,index.ts}`, `src/persistence/migrations/0005_settings_m0_alignment.sql` + `meta/{_journal.json,0005_snapshot.json}`
- **Routes & API**: `src/app/organization/page.tsx`, `src/app/calendar/holidays/page.tsx`, `src/app/settings/{layout.tsx,page.tsx,organization/arts-and-teams/page.tsx,organization/iterations/page.tsx,organization/locations-and-holidays/page.tsx,art/work-categories/page.tsx,team/planning-and-capacity/page.tsx,app/backup-and-data/page.tsx}`, `src/app/api/{about/route.ts,settings/team-defaults/route.ts,settings/backup-data/route.ts,capacity/team-settings/route.ts,capacity/review-acknowledge/route.ts,categories/[id]/route.ts,organization/teams/[id]/route.ts,organization/pis/[id]/route.ts,calendar/absences/route.ts,calendar/absences/[id]/route.ts,calendar/overtime/route.ts,calendar/overtime/[id]/route.ts}`
- **UI**: `src/ui/settings/{SettingsShell.tsx,ArtsAndTeamsSection.tsx,IterationsSection.tsx,LocationsAndHolidaysSection.tsx,WorkCategoriesSection.tsx,PlanningAndCapacitySection.tsx,BackupAndDataSection.tsx,settings.module.css}`, `src/ui/calendar/{DayEntryModal.tsx,TeamCalendarWorkspace.tsx,CalendarGrid.tsx,CalendarTables.tsx}`, `src/ui/capacity/{CapacityKpiStrip.tsx,BreakdownPopover.tsx,MemberCapacityTable.tsx,TeamAllocationMatrix.tsx,CapacityPlannerWorkspace.tsx}`
- **Documentation**: `README.md`, `docs/REPO_MAP.md`, `docs/feature-roadmap.md`, `docs/architecture/{overview.md,domain-model.md,data-dictionary.md}`, `docs/architecture/decisions/{0004-capacity-engine-and-planner.md,0005-team-calendar-and-availability.md}`, `docs/operations/database-and-recovery.md`, `CHANGELOG.md`

### Tests to Be Added or Updated
- **Add**: `tests/unit/settings-domain.test.ts`, `tests/integration/{settings-migration-backup.test.ts,settings-persistence.test.ts,settings-routes.test.ts}`, `tests/visual/settings-m0-alignment.spec.ts`, `tests/e2e/settings-m0-alignment.spec.ts`
- **Update**: `tests/support/capacity-golden-fixture.ts`, `tests/unit/{capacity-engine.test.ts,capacity-golden.test.ts,calendar-domain.test.ts,kumiko-icons.test.ts}`, `tests/integration/{backup-restore.test.ts,capacity-migration-backup.test.ts,capacity-persistence.test.ts,capacity-routes.test.ts,categories-persistence.test.ts,categories-routes.test.ts,organization-persistence.test.ts,organization-routes.test.ts,calendar-persistence.test.ts,calendar-routes.test.ts}`, `tests/e2e/{foundation-smoke.spec.ts,organization-cadence.spec.ts,categories-allocation.spec.ts,capacity-planner.spec.ts,team-calendar.spec.ts}`, `tests/visual/{shell-fidelity.spec.ts,categories-allocation.spec.ts,capacity-planner.spec.ts,team-calendar.spec.ts}`

### Explicitly Out of Scope
- Future Settings sections (`Workflows`, `Flags and thresholds`, `Work item templates`, `Iteration board`, `Tags` — disabled only)
- `categories.workflow_id` (F014), Preferences `/preferences` (F021), startup read-only mode (`A5`), actual overtime in velocity (`Brief §8.7`), multi-day absence `group_id` (`D6`), meeting dialog copy reconciliation under `A2`, graphical backup/restore, broad `/capacity` layout redesign, and F006–F019 features.
