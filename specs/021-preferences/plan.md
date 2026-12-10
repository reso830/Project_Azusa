# Implementation Plan: Preferences (F021)

**Branch**: `021-preferences` | **Date**: 2026-12-08 (Review Pass 4) | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification `/specs/021-preferences/spec.md`, Feature Brief `/docs/features/021-preferences.md` (v0.1), and Design Handoff `/docs/handoffs/azusa-handoff-v3.1.zip`

---

## Summary

Deliver Azusa's local-first, per-person **Preferences** experience (`/preferences`) keyed to the active local operator's existing `members` record, activate `Preferences` in the header `ProfileMenu`, drive the header `TodayWidget` from the operator's persisted Home Time Zone and up to two Additional Clocks, persist `week_starts_on` with a live mini-calendar preview, and apply Start-up screen and Default Team preferences — with **zero new npm dependencies**.

Key architectural elements:
1. **Explicit Local Operator Binding (`A1`)**: Persist `local_operator_member_id` in existing `app_metadata`. Never auto-bind silently. When unset or pointing to a missing/archived Member, `/preferences` presents a minimal active-Member selection card (or an empty state linking to `/settings/organization/arts-and-teams` when zero active Members exist).
2. **Per-Person Persistence (`member_preferences` + `members`)**: Reuse `members` (`full_name`, `nickname`, `initials`, `avatar_color`) for Profile identity edits. Add `member_preferences` via additive migration `0007_preferences.sql` (`home_time_zone`, `additional_time_zones`, `week_starts_on`, `startup_screen`, `default_team_id` with `ON DELETE SET NULL`). Never duplicate `role`, `location_id`, `fte_factor`, or `member_team_assignments`.
3. **Shared Shell Integration**: Introduce `PreferencesContextProvider` wrapping `OrganizationContextProvider` in `AppShell`:
   - `ProfileMenu` enables `Preferences` (`/preferences`, `#FCEFE2` active highlight) and displays the linked Member's live initials, avatar colour (WCAG contrasting ink), full name, and `Role · Team`.
   - `TodayWidget` consumes `home_time_zone` (date, ISO `CW`, primary orange clock `#A65307`) and up to 2 `additional_time_zones` (ink `#1A1B22`) via one authoritative domain formatter (`src/domain/calendar/iso-week.ts`).
   - `OrganizationContext` marks explicit header Team picks (`explicit: true` in `localStorage`) while treating legacy/unflagged entries as automatic, waits for Preferences hydration before writing `localStorage`, consumes `homeTimeZone` for `today` PI/Sprint selection, and evaluates `1. explicit active localStorage Team → 2. active preferred default_team_id → 3. automatic active localStorage Team → 4. first active Team` (`A4`, `A5`).
   - Shell-level `StartupRedirect` records the per-tab launch flag on the shell's first mount regardless of route and redirects ONLY when that initial route is `/` and `status === 'active'` (`Capacity planner` default or `Team calendar`, `A2`) so deliberate in-app visits to `/` are never hijacked.
4. **Autosave Modular Preferences UI (`/preferences/*`)**: Mirrors F020's `/settings` nested App Router pattern (`layout.tsx` + `PreferencesShell` with `#F2A65A` active left nav) across three routes: `/preferences/profile`, `/preferences/time-and-calendar`, and `/preferences/start-up` (with `/preferences` redirecting to `/preferences/profile`). Zero Save buttons; strict Zod validation before persistence; actionable inline errors on failure without displaying unsaved inputs as persisted.

---

## Technical Context

- **Language / Version**: TypeScript 5.x (`strict: true`, `noUncheckedIndexedAccess: true`), Node.js 22.12+ / 24.x
- **Primary Dependencies**: Next.js 16 (App Router), React 19, Drizzle ORM, PGlite, Zod — **zero new npm dependencies**
- **Storage**: Embedded local PGlite (`0007_preferences.sql`, `APP_VERSION = '0.7.0'`)
- **Testing**: Vitest (unit, domain, real-PGlite integration, upgrade `0006 → 0007`, CLI `db:backup`/`db:restore`, API route contracts) + Playwright (E2E, visual geometry at `1440px`, `@axe-core/playwright` at `1440px`/`1024px`/`768px`)
- **Target Platform**: Localhost web app (`127.0.0.1`), `NEXT_TELEMETRY_DISABLED=1`, offline-capable
- **Prototype / Design Reference**: `docs/handoffs/azusa-handoff-v3.1.zip` (`prototype/Preferences.dc.html` [Board 9], `prototype/PreferencesDialogs.dc.html` [Board 9.1], `screenshots/09-preferences.png`, `screenshots/09.1-preferences-dialogs.png`)
- **Visual-Fidelity Mode**: **`Visual-fidelity`** (guaranteed at `1440px`; `1024px` and `768px` adapt cleanly under Principle VII)
  - **Planned Deviations from Prototype v3.1**:
    - **D1** *(accepted `2026-12-08`, `A2`)*: **Open on launch** offers only implemented screens (`Capacity planner` [default], `Team calendar`) rather than prototype's `Sprint board` until F014 ships.
    - **D2** *(accepted `2026-12-08`, `A3`)*: Adds an inline live mini-calendar preview under **Week starts on** (`Monday | Sunday`) with Monday-based ISO `CW` labels, and defers cross-application replacement of native `<input type="date">` inputs.
    - **D3** *(accepted `2026-12-08`, `A1`, `[OP 2026-12-08]`)*: Adds a minimal active-Member selection card (or empty state linking to `Settings › ARTs and teams`) when `local_operator_member_id` is unset or archived, plus a minimal `"Not you? Unlink"` confirmation action under **Preferences → Profile** (`DELETE /api/preferences/operator`) to recover from a wrong pick without archiving the Member.
    - **D4** *(accepted `2026-12-08`, Brief §4.1)*: Team details link reads `Settings › ARTs and teams` (`/settings/organization/arts-and-teams`) instead of prototype `"Settings › People"` (already flagged outdated in Handoff v3 known issues).
    - **D5** *(accepted `2026-12-08`, `A5`)*: Initializes `home_time_zone` from the browser/OS IANA time zone (fallback `UTC`) instead of hardcoded `Asia/Manila`.
    - **D6** *(accepted `2026-12-08`)*: Use black initials on the `#2E8B57` avatar preset. Black gives 4.95:1 contrast and meets the 4.5:1 requirement. Prototype white gives 4.25:1.
    - **D7** *(F001 operator decision, `2026-11-21`)*: Retain the existing primary-clock token `#A65307` in the header and Preferences preview for 4.83:1 contrast on the warm background.

---

## Constitution Check

- [x] **I. Purpose & Scope** — Local-first, single-operator, no authentication, no cloud sync, no profile-switcher menu, no out-of-scope sections (themes, notifications, shortcuts, language, decimal places, confirmation toggles).
- [x] **II. Spec-Driven / Prototype Fidelity** — `Visual-Fidelity Mode: Visual-fidelity` targeting Boards 9 & 9.1 at `1440px`; all 7 deviations (`D1`–`D7`) explicitly documented and operator-accepted.
- [x] **III. Domain & Historical Integrity** — No `PlanVersion`, `PICommitment`, `SprintCommitment`, or `Actuals` tables touched. Business rules (IANA timezone normalization/formatting, ISO CW Monday invariance, avatar contrast luminance, default Team precedence, startup route fallback) live in pure `src/domain/` modules consumed identically by previews, header widgets, and APIs.
- [x] **IV. Architecture & Data Safety** — Zero new dependencies; explicit additive migration `0007_preferences.sql` with SQL `CHECK` constraints and FKs (`ON DELETE CASCADE` on `member_id`, `ON DELETE SET NULL` on `default_team_id`); strict Zod validation; `GET` endpoints strictly read-only; CLI backup/restore round-trip verified; recoverable inline error handling on autosave failure.
- [x] **V. Deterministic Testing** — Pure domain unit tests (timezone/DST, ISO CW, mini-calendar, default Team precedence, startup fallback, luminance ink), real-PGlite integration & `0006 → 0007` upgrade/backup/restore tests, HTTP contract tests (including `400`/`404`/`503` and `Cache-Control: no-store`), Playwright E2E + visual + `@axe-core/playwright`.
- [x] **VI. Documentation** — Updates `README.md`, `docs/REPO_MAP.md`, `docs/architecture/{overview,domain-model,data-dictionary}.md`, `docs/architecture/decisions/0006-local-operator-preferences.md`, `docs/operations/database-and-recovery.md`, and `CHANGELOG.md`.
- [x] **VII. UX & Accessibility** — Kumiko warm-light tokens, `role="radiogroup"` colour swatches and week-start switch, keyboard-operable pickers/menus, WCAG contrasting avatar ink, `:focus-visible` `2px solid #E07F24`, actionable error states, zero `@axe-core/playwright` violations across `1440px`/`1024px`/`768px`.

---

## Architecture

```mermaid
flowchart TD
  subgraph Shell["App Shell (src/ui/shell/)"]
    PrefCtx["PreferencesContextProvider\nGET /api/preferences · autosave mutations"]
    OrgCtx["OrganizationContextProvider\nwaits for PrefCtx before localStorage write\nreconcileActiveContext(..., preferredTeamId)"]
    Header["FloatingHeader\nhides context+TodayWidget on /settings & /preferences"]
    ProfMenu["ProfileMenu\nlive initials/avatarColor/fullName/Role·Team\nPreferences enabled (#FCEFE2 active)"]
    Today["TodayWidget\nhomeTimeZone (orange) + up to 2 additional (ink)"]
    Launch["StartupRedirect (on /)\nsession-scoped redirect to capacity | calendar"]
  end

  subgraph PrefUI["Preferences UI (src/app/preferences/, src/ui/preferences/)"]
    ShellUI["PreferencesShell (236px nav · #F2A65A active)\nUnlinked/Archived operator card · Empty state"]
    Sec1["ProfileSection\n64px preview · Name/Short/Initials · 10 swatches + native color · Read-only Team details"]
    Sec2["TimeAndCalendarSection\nHome TZ · 0..2 Additional Clocks · Live Today preview · Week start + Mini-calendar"]
    Sec3["StartUpSection\nOpen on launch (Capacity | Calendar) · Default team (ART › Team)"]
  end

  subgraph API["HTTP Adapters (src/app/api/preferences/)"]
    GetPref["GET /api/preferences (read-only)"]
    PutOp["PUT / DELETE /api/preferences/operator"]
    PatchProf["PATCH /api/preferences/profile"]
    PatchPref["PATCH /api/preferences"]
  end

  subgraph DomainApp["Domain & Application"]
    PrefDom["src/domain/preferences/{schemas,resolution}.ts\nIANA validation · ink contrast · mini-calendar · startup fallback"]
    IsoWeek["src/domain/calendar/iso-week.ts\ngetMultiClockTodayModel · formatTimeZoneOption"]
    OrgDom["src/domain/organization/context.ts\nreconcileActiveContext (+ preferredTeamId)"]
    PrefSvc["src/application/preferences/preferences-service.ts\noperator binding · profile update · preferences upsert"]
  end

  subgraph DB["Persistence (0007_preferences.sql)"]
    Meta["app_metadata\nkey='local_operator_member_id'"]
    Members["members (reused)\nfull_name · nickname · initials · avatar_color"]
    PrefsTbl["member_preferences (new)\nhome_time_zone · additional_time_zones · week_starts_on · startup_screen · default_team_id"]
  end

  PrefCtx --> OrgCtx
  OrgCtx --> Header
  Header --> ProfMenu
  Header --> Today
  PrefUI --> PrefCtx
  PrefCtx --> API
  API --> PrefSvc
  PrefSvc --> PrefDom
  PrefSvc --> DB
  Today --> IsoWeek
  Sec2 --> IsoWeek
  Sec2 --> PrefDom
  OrgCtx --> OrgDom
  Launch --> PrefDom
```

### Data Flow

1. **Bootstrap, Freshness & Monotonic State Ordering**: `PreferencesContextProvider` maintains **one shared monotonic request counter** across `GET /api/preferences` and all mutations (`PUT`/`DELETE`/`PATCH`), applying a response only if its sequence number is newer than the last applied response. It fetches `GET /api/preferences` (strictly read-only, `Cache-Control: no-store`) on mount and refetches on route change (and when opening `ProfileMenu`), skipping background `GET` refetches while any write is queued or in flight so a slow `GET` or cross-endpoint `PATCH` never overwrites newer state.
   - If `status === 'active'`, context exposes `activeMember`, `teamDetails` (with human-readable role labels), `preferences` (`homeTimeZone`, `additionalTimeZones`, `weekStartsOn`, `startupScreen`, `defaultTeamId`, `defaultTeamStatus`), and server-authoritative `supportedTimeZones` (so the browser picker never diverges from Node's ICU catalog).
   - If `status === 'unlinked'` or `'archived_or_missing'`, `ProfileMenu` and `TodayWidget` fall back cleanly to default shell behavior (`"SM"` / browser timezone), while `/preferences` renders the explicit Member selector (or empty state linking to `/settings/organization/arts-and-teams`).
2. **Operator Linking & Unlink Recovery (`PUT` / `DELETE /api/preferences/operator`)**:
   - `PUT /api/preferences/operator`: User explicitly selects an active Member; client sends `{ memberId, detectedTimeZone }`. Inside one transaction, if `local_operator_member_id` already points to the *same* active `memberId`, returns `200 OK` idempotently (ensuring `member_preferences` exists without overwriting); if it points to a *different* active Member, returns `409 CONFLICT` (`A1` — no direct API re-binding). Otherwise verifies target Member exists (`404`) and is active (`409` if archived), upserts `app_metadata`, and inserts default `member_preferences` (`ON CONFLICT (member_id) DO NOTHING`) using `canonicalizeTimeZone(detectedTimeZone)` (fallback `UTC`).
   - `DELETE /api/preferences/operator`: Triggered only after confirmation via `"Not you? Unlink"` under **Preferences → Profile** (`[OP 2026-12-08]`). Accepts `{ memberId }` (expected linked Member); returns `200 OK` (`status: 'unlinked'`) if already unlinked or if `memberId` matches (clearing only `app_metadata['local_operator_member_id']`, preserving all `member_preferences` rows, and leaving the Member unmodified), and returns `409 CONFLICT` if a different Member is now bound (preventing stale-tab unlink from clearing a newer binding).
3. **Serialized Autosave (`PATCH /api/preferences/profile` & `PATCH /api/preferences`)**:
   - Client uses **one serialized write queue shared by both `PATCH` endpoints** (at most one in-flight `PATCH` at a time across both endpoints, coalescing pending profile and preferences patches separately while in flight and flushing strictly in order) so monotonic request counter order always matches server commit order and no saved state is ever dropped. Each queued edit captures `memberId` at queue time; if the active binding changes before flush, the stale queued edit is dropped and state is refetched.
   - Every `PATCH` includes the expected `memberId`; server returns `409 CONFLICT` if it does not match the active linked operator (blocking stale-tab overwrites).
   - Server reads the current row, merges the patch, validates the merged state (accepting time zones **only** when `canonicalizeTimeZone(value)` is in `getSupportedTimeZones()`, enforcing distinctness and max 2), and upserts inside a **single DB transaction**.
   - Profile edits reuse Settings member field schemas (`src/domain/organization/schemas.ts`), converting `initials` to uppercase and validating `1..4` length **after** uppercasing (preventing Unicode expansion like `ßßß` → `SSSSSS` from reaching the DB check); UI keeps `maxLength=3`; only `full_name`, `nickname`, `initials`, and `avatar_color` are writable.
   - Changing `ART` in **Start-up → Default team** auto-selects that ART's first active Team and autosaves `defaultTeamId`; `"No default team"` saves `null`.
4. **Default Team Precedence (`OrganizationContext`)**: `OrganizationContext` marks explicit user picks (`setTeamId`, `setSelection`) with `explicit: true` in `localStorage` (`azusa:active-context:v1`), preserves `explicit` on `setPiId` and `localStorage` writes, treats unflagged/legacy entries as automatic, uses `homeTimeZone` for `today` PI/Sprint selection (`A5`), and delays writing its reconciled selection to `localStorage` until both `/api/organization/context` and `/api/preferences` have settled. `reconcileActiveContext(trains, stored, today, preferredTeamId)` resolves:
   1. Active **explicit** `stored.teamId` (`stored?.explicit === true`).
   2. Active `preferredTeamId` from Preferences.
   3. Active **automatic** `stored.teamId` (`stored?.explicit !== true`).
   4. First active Team in the first eligible active ART.
5. **Shell-Level Start-Up Launch Redirect (`StartupRedirect` in `AppShell`)**: Mounted once inside `AppShell`. On the shell's first mount in a tab (when `sessionStorage.getItem('azusa:launch-handled')` is absent), it immediately marks `azusa:launch-handled = '1'` regardless of route; ONLY if both the initial route AND the current `pathname` when `PreferencesContext` settles are still `/` (cancelling if the user navigated away before `/api/preferences` settled) and `status === 'active'`, it calls `router.replace(state.preferences.resolvedStartupHref)` (`'/capacity'` or `'/calendar'`). Starting off `/` or navigating away before settlement is never hijacked.

---

## Risks & Tradeoffs

| Risk / Tradeoff | Mitigation |
|---|---|
| **Automatic `localStorage` Team blocking Default team** | Pre-F021 installs and first loads write an automatic `teamId` to `localStorage`. **Mitigation**: Mark explicit picks with `explicit: true` (`setTeamId`/`setSelection`), treat unflagged entries as automatic, and gate initial `localStorage` write on `preferencesSettled`. |
| **Start-up redirect hijacking deliberate `/` navigation** | Setting `azusa:launch-handled` only on `/` would redirect a user who started on `/capacity` and later clicked `Team PI board`. **Mitigation**: Mount `StartupRedirect` in `AppShell`, set `azusa:launch-handled` on first mount regardless of route, and redirect only if the initial route is `/`. |
| **Header width with 3 clocks in `TodayWidget` at `1024px` / `768px`** | Adding 2 extra clocks widens `TodayWidget` on narrower viewports. **Mitigation**: Keep `1440px` matching Prototype Board 9 (`14px` gap, mono `18px` time + `11px` abbr); below `1440px`, allow compact spacing or hide secondary clocks gracefully under Principle II & VII so no header collision occurs. |
| **Overlapping autosave writes committing out of order or bypassing duplicate-clock checks** | Rapid swatch clicks, colour-picker drags, or back-to-back profile + clock edits could interleave `PATCH`es. **Mitigation**: Update live previews immediately, commit `<input type="color">` on `change`, route both `PATCH` endpoints through **one shared serialized write queue** (so counter order matches commit order) with a shared monotonic request counter across `GET`/mutations, and perform read-merge-validate-upsert inside a single DB transaction on the server. |
| **Test isolation on shared Playwright DB** | Playwright specs share one PGlite database; leaving `local_operator_member_id` linked causes `/` to redirect in `foundation-smoke` and `organization-cadence`. **Mitigation**: Only trigger `StartupRedirect` when `status === 'active'`, AND unlink the operator + clean seeded records in `try/finally` or `afterAll` in both `tests/visual/preferences.spec.ts` and `tests/e2e/preferences.spec.ts`. |

---

## Validation Approach

1. **Unit & Domain Tests (Vitest)**:
   - `tests/unit/preferences-domain.test.ts`: IANA validation/normalization, DST offset/abbreviation formatting, multi-clock `TodayWidget` model (primary + 0/1/2 additional), ISO CW Monday invariance across `monday`/`sunday` mini-calendar grids, `resolveAvatarInk` WCAG contrast, `resolveStartupHref` fallback, `reconcileActiveContext` precedence (`localStorage` vs. `preferredTeamId` vs. archived vs. fallback).
2. **Persistence, Upgrade & Backup/Restore Tests (Vitest + real PGlite)**:
   - `tests/integration/preferences-service.test.ts`: operator binding (`app_metadata`), lazy initialization with browser-detected timezone & `UTC` fallback, Profile updates isolated to 4 `members` columns, Preferences CRUD + max-2/dedup/archived-Team validation, Member archival preserving `member_preferences`, Team hard-delete `ON DELETE SET NULL`.
   - `tests/integration/preferences-migration-backup.test.ts`: upgrade `0006_sprint_archive` → `0007_preferences` preserving all M0/F020 data, plus CLI `db:backup` → `db:restore` round-trip.
3. **API Contract Tests (Vitest)**:
   - `tests/integration/preferences-api.test.ts`: `GET /api/preferences`, `PUT /api/preferences/operator`, `PATCH /api/preferences/profile`, `PATCH /api/preferences` — `200`, `400 VALIDATION_ERROR`, `404 NOT_FOUND`, `409 CONFLICT`, `503 DB_UNAVAILABLE`, `Cache-Control: no-store`.
4. **Browser E2E, Visual & Accessibility Tests (Playwright)**:
   - `tests/e2e/preferences.spec.ts`: Full workflow covering US1–US5 (empty state → Settings link → explicit operator link → Profile autosave + cross-screen `/capacity` & `/calendar` consistency → Home & Additional clocks in preview & header `TodayWidget` → `Week starts on` live mini-calendar → `Open on launch` redirect → `Default team` precedence & archived fallback → reload persistence + `@axe-core/playwright` at `1440px`/`1024px`/`768px`).
   - `tests/visual/preferences.spec.ts`: `1440px` layout & fidelity assertions against Boards 9 & 9.1 (plus zero-overlap header check with 3 clocks at `1440px`/`1024px`/`768px`).
5. **Required Quality Gates**: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, `npm run test:e2e`.

---

## Affected Areas

### Files / Components Likely to Be Inspected (Inspect Only)
- `src/persistence/schema/app-metadata.ts` — existing `app_metadata` table definition
- `src/persistence/schema/organization.ts` — `members`, `teams`, `trains`, `member_team_assignments` constraints
- `src/app/api/organization/http.ts` — shared HTTP adapter (`readBody`, `requireNoQuery`, `organizationDb`, `organizationResponse`)
- `src/application/organization/organization-service.ts` — Member archive/delete behavior (`ON DELETE CASCADE` compatibility)
- `src/ui/settings/SettingsShell.tsx` & `src/ui/settings/settings.module.css` — visual & layout parity for left nav and cards
- `src/ui/capacity/MemberCapacityTable.tsx`, `src/ui/calendar/CalendarTables.tsx`, `src/ui/calendar/DayEntryModal.tsx`, `src/ui/organization/TeamsAndMembersPanel.tsx` — verify existing `avatarColor` / `fullName` / `initials` propagation

### Files / Components Likely to Be Added or Modified
- **Persistence**:
  - Add `src/persistence/schema/preferences.ts`
  - Modify `src/persistence/schema/index.ts` (export `preferences`)
  - Add `src/persistence/migrations/0007_preferences.sql` + update `meta/_journal.json` & add `meta/0007_snapshot.json`
  - Modify `src/persistence/version.ts` (`APP_VERSION = '0.7.0'`)
- **Domain**:
  - Add `src/domain/preferences/schemas.ts`
  - Add `src/domain/preferences/resolution.ts`
  - Modify `src/domain/calendar/iso-week.ts` (multi-clock model + IANA zone option formatter)
  - Modify `src/domain/organization/context.ts` (`reconcileActiveContext` optional `preferredTeamId` + `formatProfileSubtitle` support)
- **Application**:
  - Add `src/application/preferences/preferences-service.ts`
- **API Routes**:
  - Add `src/app/api/preferences/route.ts` (`GET`, `PATCH`)
  - Add `src/app/api/preferences/operator/route.ts` (`PUT`, `DELETE`)
  - Add `src/app/api/preferences/profile/route.ts` (`PATCH`)
- **App Shell & Launch**:
  - Add `src/ui/shell/PreferencesContext.tsx`
  - Add `src/ui/shell/StartupRedirect.tsx`
  - Modify `src/ui/shell/AppShell.tsx` (mount `PreferencesContextProvider` outside `OrganizationContextProvider` and mount `StartupRedirect` inside the shell)
  - Modify `src/ui/shell/OrganizationContext.tsx` (mark explicit picks `explicit: true`, consume `preferredTeamId` and `homeTimeZone` from `PreferencesContext`, gate initial `localStorage` write)
  - Modify `src/ui/shell/FloatingHeader.tsx` (hide context selector & `TodayWidget` on `/preferences`)
  - Modify `src/ui/shell/ProfileMenu.tsx` (enable `Preferences` link, render live Member initials/avatarColor/ink/fullName/Role·Team, refetch on menu open)
  - Modify `src/ui/shell/TodayWidget.tsx` (consume `homeTimeZone` + up to 2 `additionalTimeZones`, primary clock in orange `#A65307`)
  - Modify `src/ui/shell/shell.module.css` (multi-clock TodayWidget & avatar contrast styling)
- **Preferences Routes & UI**:
  - Add `src/app/preferences/layout.tsx`, `page.tsx`, `profile/page.tsx`, `time-and-calendar/page.tsx`, `start-up/page.tsx`
  - Add `src/ui/preferences/PreferencesShell.tsx`, `ProfileSection.tsx`, `TimeAndCalendarSection.tsx`, `StartUpSection.tsx`, `MiniCalendarPreview.tsx`, `preferences.module.css`
- **Documentation**:
  - Modify `README.md`, `docs/REPO_MAP.md`, `docs/architecture/{overview,domain-model,data-dictionary}.md`, `docs/operations/database-and-recovery.md`, `CHANGELOG.md`
  - Add `docs/architecture/decisions/0006-local-operator-preferences.md`

### Tests Likely to Be Added or Updated
- Add `tests/unit/preferences-domain.test.ts`
- Add `tests/integration/preferences-service.test.ts`
- Add `tests/integration/preferences-api.test.ts`
- Add `tests/integration/preferences-migration-backup.test.ts`
- Add `tests/e2e/preferences.spec.ts`
- Add `tests/visual/preferences.spec.ts`
- Update existing shell/profile-menu tests that previously asserted `Preferences` is disabled (`"Available in F021"`) or `APP_VERSION === '0.6.0'`

### Areas Explicitly Out of Scope
- `src/domain/capacity/engine.ts` and `src/domain/calendar/grid.ts` (zero changes to capacity calculations, Sprint schedules, holiday dates, or Team Calendar Sprint timeline)
- All native `<input type="date">` inputs in `DayEntryModal`, `HolidayManagementView`, `TeamsAndMembersPanel`, and `TrainsAndCadencePanel` (`A3`)
- All placeholder routes (`/program-board`, `/pi-brief`, `/backlog`, `/sprint-planning`, `/iteration`, `/dashboard`) (`A2`)
- Editing organizational membership, `role`, `fte_factor`, `location_id`, `record_status`, or `member_team_assignments` from Preferences (`Brief §4.1`, `§7`)
- Automatic population of additional clocks based on Team or Location (`Brief §4.2`)
- Scheduling, calendar-record, or capacity-calculation side effects from changing `home_time_zone` or `week_starts_on` (`A5`)
- Avatar contrast changes on non-F021 Member displays (`MemberCapacityTable`, `CalendarTables`, `DayEntryModal`, `TeamsAndMembersPanel`)
- Authentication, `Sign out` enabling, cloud sync, profile-switching UI, themes/dark mode, notifications, keyboard shortcuts, language, decimal places, confirmation toggles (`Brief §7`)
