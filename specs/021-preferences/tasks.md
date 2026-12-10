# Tasks: Preferences (F021)

**Branch**: `021-preferences` | **Date**: 2026-12-08 (Review Pass 4)  
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Data Model**: [data-model.md](./data-model.md) · **Contracts**: [contracts/api.md](./contracts/api.md)

## Conventions

- **Status legend**: `[x]` done · `[ ]` pending · `[~]` skipped
- **Parallel marker**: `[P]` indicates tasks touching distinct files with no shared edits that can run in parallel within the same phase
- **Phase dependencies**: `01 → 02 → 03 → 04 → 05 → 06 → 07` (every phase is additive and leaves the test suite, typecheck, and linter green)
- **Verification commands**: `npm run test:run` · `npm run lint` · `npm run format:check` · `npm run typecheck` · `npm run build` · `npm run test:visual` · `npm run test:e2e`

## Phase Summary

| Phase | Focus | Task IDs | User Stories |
|---|---|---|---|
| **Phase 01** | Pure Domain Rules, Multi-Clock Formatting, Default Team Precedence & Unit Tests | `T001–T004` | `US1, US2, US3, US4` |
| **Phase 02** | Drizzle Schema, Migration `0007_preferences.sql`, `AppMetadataEntrySchema` & Migration/Backup Tests | `T005–T006` | `US1, US4, US5` |
| **Phase 03** | Preferences Application Service, Local HTTP API Routes & Persistence/Contract Tests | `T007–T010` | `US1, US2, US3, US4, US5` |
| **Phase 04** | Shell Context, Start-Up Redirect & Visual-Fidelity Header Integration | `T011–T015` | `US1, US2, US3, US4` |
| **Phase 05** | Preferences Routes, Visual-Fidelity Sections, Visual & E2E Suites | `T016–T021` | `US1, US2, US3, US4, US5` |
| **Phase 06** | Release Prep (Version Sync `0.7.0`, Living Documentation & Quality Gates) | `T022–T026` | `US5` |
| **Phase 07** | Browser Smoke Test (Real-Browser Verification of Merge State) | `T027–T032` | `US1, US2, US3, US4, US5` |

---

## Phase 01: Pure Domain Rules, Multi-Clock Formatting, Default Team Precedence & Unit Tests

**Purpose**: Establish pure TypeScript domain contracts and rules for Preferences validation, IANA time-zone normalization & multi-clock formatting, Monday-based ISO CW mini-calendar generation, avatar contrast ink, start-up route fallback, and `OrganizationContext` default Team precedence — verified deterministically with Vitest.

- [x] **T001** `[P]` `[US1, US2, US3, US4]` Create Preferences domain schemas and pure resolution helpers
  - **Target files/components**: `src/domain/preferences/schemas.ts`, `src/domain/preferences/resolution.ts`
  - **Expected behavior**:
    - `schemas.ts`: Export `AVATAR_SWATCHES` (10 prototype swatches matching `Preferences.dc.html#L79`), `WEEK_STARTS_ON = ['monday', 'sunday']`, `SUPPORTED_STARTUP_SCREENS = ['capacity', 'calendar']` (`A2`), and `.strict()` Zod schemas reusing Settings member field validation (`src/domain/organization/schemas.ts`): `SetLocalOperatorSchema` (`memberId`, optional `detectedTimeZone`), `UnlinkLocalOperatorSchema` (`memberId`), `UpdateProfileSchema` (required `memberId` + at least one of `fullName` non-empty trimmed, `nickname` trimmed, `initials` trimmed `.transform((v) => v.toUpperCase()).pipe(z.string().min(1).max(4))` so Unicode expansions like `"ßßß"` → `"SSSSSS"` fail with `400` before reaching the DB check, `avatarColor` `^#[0-9A-Fa-f]{6}$` normalized uppercase), and `UpdatePreferencesSchema` (required `memberId` + at least one of `homeTimeZone`, `additionalTimeZones` 0..2 unique zones where `canonicalizeTimeZone(value)` is in `getSupportedTimeZones()`, `weekStartsOn`, `startupScreen`, `defaultTeamId` UUID or `null`).
    - `resolution.ts`: Export pure `resolveStartupHref(startupScreen)` (`'capacity'` → `'/capacity'`, `'calendar'` → `'/calendar'`, unknown/unavailable → `'/capacity'` per `A2`), `resolveAvatarInk(hexColor)` (WCAG 2.1 `>= 4.5:1` contrast choosing `#FFFFFF` or `#1A1B22`, falling back to `#000000` for mid-tones like `#787878` where neither reaches `4.5:1`, scoped to F021 surfaces), `formatMemberRoleLabel(role)` (`SM` → `Scrum Master`, `PO` → `Product Owner`, `RTE` → `Release Train Engineer`, `Admin` → `Admin`, `Team member` → `Team member`), `formatProfileMenuSubtitle(role, teamName)`, `normalizeDetectedTimeZone(tz?)` (returns `canonicalizeTimeZone(tz)` iff it is in `getSupportedTimeZones()`, else `'UTC'` fallback per `A5`), and `buildMiniCalendarMonth(year, month, weekStartsOn, todayIso)` returning 7-column weeks ordered `Mon..Sun` or `Sun..Sat` with Monday-based ISO `CW` labels (`A3`).
  - **Constraints**: Pure TypeScript + `zod` only; zero DB/React/Next.js imports; zero new npm dependencies.
  - **Validation/test location**: `tests/unit/preferences-domain.test.ts` (`T004`).
  - **Out-of-scope files/components**: Persistence (`Phase 02`), UI (`Phase 04`–`05`).

- [x] **T002** `[P]` `[US3]` Extend `src/domain/calendar/iso-week.ts` with normalized IANA catalog, labels & multi-clock Today widget
  - **Target files/components**: `src/domain/calendar/iso-week.ts`
  - **Expected behavior**:
    - Export one authoritative `canonicalizeTimeZone(tz)` (`const resolved = new Intl.DateTimeFormat('en-US', { timeZone: tz }).resolvedOptions().timeZone; return aliases[resolved] ?? resolved`, mapping `US/Eastern` → `America/New_York`, `Asia/Calcutta` → `Asia/Kolkata`, `Etc/UTC` / `Etc/GMT` / `GMT` → `UTC`) and use it inside `normalizeTimeZone`, detection, persistence, picker options, and duplicate checks.
    - Export `getSupportedTimeZones()` built as `Intl.supportedValuesOf('timeZone')` → `canonicalizeTimeZone` → deduplicate → ensure `'UTC'` included → sort (with safe fallback list), and export `isSupportedTimeZone(value)` returning `true` iff `canonicalizeTimeZone(value)` is in `getSupportedTimeZones()` (so offset strings like `+05:30` and `Etc/GMT+5` are rejected while `GMT` → `'UTC'` is accepted and appears in the picker).
    - Extend `labels` (and DST-aware short-name lookup) for prototype zones (`Asia/Manila` → `PHT`, `Asia/Kolkata` → `IST`, `America/Chicago` → `CST`/`CDT`, `Europe/Warsaw` → `CET`/`CEST`, `Asia/Tokyo` → `JST`, `Asia/Singapore` → `SGT`, `UTC` → `UTC`).
    - Export `formatTimeZoneOption(timeZone, now)` returning `<Zone> · <Abbrev> · <UTC±HH:MM>` when a named abbreviation exists, or `<Zone> · <UTC±HH:MM>` when no named abbreviation exists (never duplicating the UTC offset).
    - Export `getMultiClockTodayModel(date, homeTimeZone, additionalTimeZones, cadenceOverride?)` reusing `formatLocalDate`, `computeIsoCalendarWeek`, and `formatViewerClock` so `homeTimeZone` drives `dateText`, `cwText`, and the primary clock while up to 2 `additionalTimeZones` produce secondary clock entries (`A5`). Preserve existing `getTodayWidgetModel()` signature and behavior.
  - **Constraints**: Pure TypeScript using standard `Intl.DateTimeFormat`; keep ISO CW Monday-based.
  - **Validation/test location**: `tests/unit/preferences-domain.test.ts` (`T004`) and existing `iso-week` unit tests.
  - **Out-of-scope files/components**: `src/domain/calendar/grid.ts`, `src/domain/capacity/engine.ts`.

- [x] **T003** `[P]` `[US4]` Extend `reconcileActiveContext` for explicit-vs-automatic `localStorage` & Default Team precedence (`A4`)
  - **Target files/components**: `src/domain/organization/context.ts`
  - **Expected behavior**:
    - Extend `StoredContext` with optional `explicit?: boolean` (treating missing/false — including all pre-F021 entries — as automatic).
    - Add optional fourth parameter `preferredTeamId?: string | null` to `reconcileActiveContext(tree, stored, today, preferredTeamId?)`.
    - Resolve active Team & ART strictly in order: (1) active **explicit** `stored?.teamId` (`stored?.explicit === true`), (2) active `preferredTeamId` (deriving its active ART), (3) active **automatic** `stored?.teamId` (`stored?.explicit !== true`), (4) existing `stored?.trainId` / first active Team fallback (`A4`).
    - Ignore archived or missing `preferredTeamId` without mutating or crashing; preserve 100% backward compatibility when `preferredTeamId` is omitted.
  - **Constraints**: Pure TypeScript; do not alter `pickCurrentPi` or existing 3-argument callers.
  - **Validation/test location**: `tests/unit/preferences-domain.test.ts` (`T004`) and existing organization context unit tests.
  - **Out-of-scope files/components**: `OrganizationContext.tsx` (`Phase 04`).

- [x] **T004** `[US1, US2, US3, US4]` Add comprehensive pure domain unit tests (`tests/unit/preferences-domain.test.ts`)
  - **Target files/components**: `tests/unit/preferences-domain.test.ts`
  - **Expected behavior**:
    - Test `SetLocalOperatorSchema`, `UnlinkLocalOperatorSchema`, `UpdateProfileSchema` (requiring `memberId`, accepting 4-char Settings initials and converting lowercase `sm` → `SM`, **rejecting Unicode uppercase expansion `"ßßß"` → `"SSSSSS"` with `400`**, rejecting empty name/initials, `> 4` initials, invalid hex, read-only keys like `role`/`fteFactor`/`locationId`), and `UpdatePreferencesSchema` (requiring `memberId`, rejecting invalid IANA zone, **rejecting `+05:30` and `Etc/GMT+5` with `400`**, **accepting `GMT` → `'UTC'`**, rejecting `> 2` additional clocks, duplicate clocks including alias duplicates `US/Eastern` + `America/New_York`, placeholder `startupScreen` like `'iteration'`).
    - Test `canonicalizeTimeZone` (`US/Eastern` → `America/New_York`, `Asia/Calcutta` → `Asia/Kolkata`, `Etc/UTC` / `GMT` → `UTC`), `getSupportedTimeZones()` (every option survives `canonicalizeTimeZone` unchanged; `'UTC'` and `'Asia/Kolkata'` appear in the list; `'Asia/Calcutta'`, `'US/Eastern'`, `'+05:30'`, and `'Etc/GMT+5'` do not), `formatTimeZoneOption()` (named abbrevs like `PHT`, `IST`, `CST`/`CDT`, `CET`/`CEST` vs no duplicate offset for offset-only zones), `normalizeDetectedTimeZone` (detected zone outside `getSupportedTimeZones()` such as `Etc/GMT+5` falls back to `'UTC'`), DST transitions (`America/Chicago` CST/CDT, `Europe/Warsaw` CET/CEST), and `getMultiClockTodayModel` (0, 1, and 2 additional clocks; `homeTimeZone` driving date/CW across a date boundary).
    - Test `buildMiniCalendarMonth` for `monday` vs `sunday` verifying column order changes while ISO `CW` numbering stays Monday-based across month/year boundaries (`A3`).
    - Test `resolveAvatarInk` WCAG `>= 4.5:1` contrast across all 10 `AVATAR_SWATCHES`, extreme light/dark custom hexes, AND mid-tone `#787878` returning `#000000`; test `formatMemberRoleLabel` (`SM`/`PO`/`RTE`/`Admin`/`Team member`), `resolveStartupHref` (`capacity`, `calendar`, unknown slug fallback to `/capacity`), and `reconcileActiveContext` precedence (explicit `stored.teamId` wins over `preferredTeamId`; `preferredTeamId` wins over a **legacy pre-F021 `stored.teamId` without `explicit`** and over `explicit: false`; archived `preferredTeamId` safely falls back to automatic stored Team / first active Team).
  - **Constraints**: Zero DB/network/React imports; deterministic fixed timestamps.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Integration/E2E suites (`Phase 02`–`05`).

---

## Phase 02: Drizzle Schema, Migration `0007_preferences.sql`, `AppMetadataEntrySchema` & Migration/Backup Tests

**Purpose**: Add the `member_preferences` table via additive migration `0007_preferences.sql`, extend `AppMetadataEntrySchema` so `local_operator_member_id` passes health and `db:restore` validation, and verify `0006 → 0007` upgrade and CLI backup/restore round-trips.

- [x] **T005** `[US1, US4, US5]` Add `member_preferences` Drizzle schema, commit migration `0007_preferences.sql`, and register `local_operator_member_id` in `AppMetadataEntrySchema`
  - **Target files/components**: `src/persistence/schema/preferences.ts`, `src/persistence/schema/index.ts`, `src/persistence/migrations/0007_preferences.sql`, `src/persistence/migrations/meta/_journal.json`, `src/persistence/migrations/meta/0007_snapshot.json`, `src/domain/health/schemas.ts`
  - **Expected behavior**:
    - `preferences.ts`: Define `memberPreferences` (`member_preferences`) with `auditColumns()`, `memberId` (unique FK → `members.id`, `ON DELETE CASCADE`), `homeTimeZone` (non-empty check), `additionalTimeZones` (`jsonb`, default `'[]'`, check array & length `<= 2`), `weekStartsOn` (`'monday' | 'sunday'`, default `'monday'`), `startupScreen` (non-empty check, default `'capacity'`), `defaultTeamId` (nullable FK → `teams.id`, `ON DELETE SET NULL`), plus indexes `member_preferences_member_id_unique` and `member_preferences_default_team_id_idx`. Export from `schema/index.ts`.
    - `0007_preferences.sql`: Additive SQL matching `data-model.md` §2.1; update `_journal.json` and commit `0007_snapshot.json`.
    - `domain/health/schemas.ts`: Add `{ memberId: uuid }` to `AppMetadataValueSchema` and `key: z.literal('local_operator_member_id')` to `AppMetadataEntrySchema` so `readHealth()` and `db:restore` validate linked operator metadata cleanly.
  - **Constraints**: Never modify `0000`–`0006` migrations; zero changes to `members` or `teams` columns; zero commitment/actuals tables.
  - **Validation/test location**: `tests/integration/preferences-migration-backup.test.ts` (`T006`).
  - **Out-of-scope files/components**: `APP_VERSION` bump (`Phase 06`).

- [x] **T006** `[US5]` Add upgrade migration, SQL constraint & CLI backup/restore integration tests (`tests/integration/preferences-migration-backup.test.ts`)
  - **Target files/components**: `tests/integration/preferences-migration-backup.test.ts`
  - **Expected behavior**:
    - Upgrade a populated `0006_sprint_archive` PGlite database through `0007_preferences.sql` and verify 100% of existing M0/F020 records survive intact.
    - Verify SQL constraints on `member_preferences`: unique `member_id`, `additional_time_zones` rejects non-array and length `> 2`, `week_starts_on` rejects invalid values, `default_team_id` triggers `ON DELETE SET NULL` when a Team is deleted, and `member_id` triggers `ON DELETE CASCADE` when an unreferenced Member is hard-deleted (while archiving a Member preserves `member_preferences`).
    - Insert `app_metadata` row `local_operator_member_id` + `member_preferences` row and verify `readHealth()` / `AppMetadataEntrySchema` passes and CLI `db:backup` → `db:restore` round-trips all rows cleanly.
  - **Constraints**: Real PGlite in temp directory; clean up temp dirs.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Service/HTTP routes (`Phase 03`).

---

## Phase 03: Preferences Application Service, Local HTTP API Routes & Persistence/Contract Tests

**Purpose**: Implement the transactional Preferences application service and `/api/preferences/*` HTTP route adapters with strict Zod validation, read-only `GET`, and full real-PGlite service + API contract test coverage.

- [x] **T007** `[US1, US2, US3, US4]` Implement `src/application/preferences/preferences-service.ts`
  - **Target files/components**: `src/application/preferences/preferences-service.ts`
  - **Expected behavior**:
    - `getPreferencesState(db)` (**strictly read-only**): Reads `app_metadata['local_operator_member_id']`, active selectable Members (with live open Team/ART assignment), server-authoritative `supportedTimeZones` (from `getSupportedTimeZones()`), and if linked Member is active, returns `status: 'active'`, `activeMember`, live `teamDetails` (`role`, `teamId`, `teamName`, `trainId`, `trainName`, `locationCode`, `locationName`), and `preferences` (including derived `defaultTrainId`, `defaultTeamStatus: 'none' | 'active' | 'unavailable'`, and `resolvedStartupHref`). Returns `status: 'unlinked'` when unset or `status: 'archived_or_missing'` (with `archivedMemberName`) when the linked Member is archived/missing.
    - `setLocalOperator(db, input)`: Validates `SetLocalOperatorSchema`. Inside one transaction, checks whether `app_metadata['local_operator_member_id']` already points to an **active** Member — if it points to the *same* `input.memberId`, return `200` idempotently (ensuring `member_preferences` exists without overwriting); if it points to a *different* active Member, throw `ConflictError` (`409`, `A1` no API-level profile switching). Otherwise verify target Member exists (`404`) and is active (`409` if archived), upsert `app_metadata['local_operator_member_id']`, and insert default `member_preferences` (`ON CONFLICT (member_id) DO NOTHING`) using `normalizeDetectedTimeZone(input.detectedTimeZone)` (`A1`, `A5`).
    - `unlinkLocalOperator(db, input)`: Validates `UnlinkLocalOperatorSchema` (`{ memberId }`). Inside one transaction, if `app_metadata['local_operator_member_id']` is absent (already unlinked), returns `200` (`status: 'unlinked'`) idempotently; if it matches `input.memberId`, deletes ONLY `app_metadata['local_operator_member_id']` (preserving all `member_preferences` rows and leaving the Member unmodified) and returns `status: 'unlinked'`; if it points to a *different* Member, throws `ConflictError` (`409`) without clearing the newer binding (`[OP 2026-12-08]`).
    - `updateProfile(db, input)`: Validates `UpdateProfileSchema`. Inside one transaction, requires active linked operator matching `input.memberId` (`409 CONFLICT` if unlinked, archived, or mismatched), updates ONLY `full_name`, `nickname`, `initials`, `avatar_color`, `updated_at`, `updated_by` on `members`, and returns refreshed `PreferencesStateResponse`.
    - `updatePreferences(db, input)`: Validates `UpdatePreferencesSchema`. Inside **one transaction**, requires active linked operator matching `input.memberId` (`409 CONFLICT` on mismatch), reads the current `member_preferences` row, merges the patch with stored values, validates the merged `(homeTimeZone, additionalTimeZones)` for max 2 and zero duplicates (`400 VALIDATION_ERROR` on duplicate), verifies non-null `defaultTeamId` exists (`404`) and is active (`409` if archived), upserts `member_preferences`, and returns refreshed `PreferencesStateResponse`.
  - **Constraints**: Use `OrganizationError` subclasses (`ValidationError`, `NotFoundError`, `ConflictError`) and `resolveActor()`; zero organizational duplication; zero side effects on Sprint/calendar/capacity tables.
  - **Validation/test location**: `tests/integration/preferences-service.test.ts` (`T009`).
  - **Out-of-scope files/components**: HTTP adapters (`T008`), UI (`Phase 04`–`05`).

- [x] **T008** `[US1, US2, US3, US4]` Implement `/api/preferences/*` HTTP route handlers
  - **Target files/components**: `src/app/api/preferences/route.ts`, `src/app/api/preferences/operator/route.ts`, `src/app/api/preferences/profile/route.ts`
  - **Expected behavior**:
    - `GET /api/preferences`: `requireNoQuery(request)` → `organizationResponse(() => getPreferencesState(await organizationDb()))`.
    - `PUT /api/preferences/operator`: `readBody(request, SetLocalOperatorSchema)` → `setLocalOperator(...)`.
    - `DELETE /api/preferences/operator`: `readBody(request, UnlinkLocalOperatorSchema)` → `unlinkLocalOperator(...)`.
    - `PATCH /api/preferences/profile`: `readBody(request, UpdateProfileSchema)` → `updateProfile(...)`.
    - `PATCH /api/preferences`: `readBody(request, UpdatePreferencesSchema)` → `updatePreferences(...)`.
  - **Constraints**: Reuse `src/app/api/organization/http.ts` (`Cache-Control: no-store`, standard error envelope, `503 DB_UNAVAILABLE`). Match `contracts/api.md` exactly.
  - **Validation/test location**: `tests/integration/preferences-api.test.ts` (`T010`).
  - **Out-of-scope files/components**: Shell/Preferences UI (`Phase 04`–`05`).

- [x] **T009** `[P]` `[US1, US2, US3, US4, US5]` Add real-PGlite service integration tests (`tests/integration/preferences-service.test.ts`)
  - **Target files/components**: `tests/integration/preferences-service.test.ts`
  - **Expected behavior**:
    - Verify `getPreferencesState` performs zero writes and returns `'unlinked'` on fresh DB.
    - Verify `setLocalOperator` rejects missing (`404`), archived (`409`), and **re-binding to a different Member while an active operator is already linked (`409`)**, treats same-Member retries idempotently (`200`), initializes `home_time_zone` from `detectedTimeZone` (fallback `'UTC'`), and preserves existing `home_time_zone` if an archived Member is reactivated and re-linked later (`A1`, `A5`).
    - Verify `unlinkLocalOperator` clears ONLY `app_metadata['local_operator_member_id']` when `memberId` matches, preserves `member_preferences` rows, leaves the Member active/unmodified, is idempotent when already unlinked, **returns `409 CONFLICT` without clearing B when a stale `DELETE` sends A after B is linked**, and allows binding a different active Member after a valid unlink (`[OP 2026-12-08]`).
    - Verify `updateProfile` rejects mismatched `memberId` (`409`), updates only the 4 `members` columns (converting lowercase initials to uppercase and preserving 4-char Settings initials), and leaves `role`, `location_id`, `fte_factor`, and `member_team_assignments` untouched; verify `teamDetails` updates live when a Member is transferred to another Team in Settings.
    - Verify `updatePreferences` rejects mismatched `memberId` (`409`), validates merged `(homeTimeZone, additionalTimeZones)` transactionally (returning `400` if a single-field `homeTimeZone` patch collides with an existing additional clock or vice versa), enforces max 2 additional clocks, enforces active `defaultTeamId` (`409` on archived Team), and reports `defaultTeamStatus === 'unavailable'` if the default Team is later archived (`A4`); verify archiving the linked Member preserves its `member_preferences` row and returns `status: 'archived_or_missing'`.
  - **Constraints**: Isolated temp PGlite per test file.
  - **Validation/test location**: `npm run test:run` exits `0`.
  - **Out-of-scope files/components**: UI tests (`Phase 05`).

- [x] **T010** `[P]` `[US1, US2, US3, US4, US5]` Add HTTP route contract tests (`tests/integration/preferences-api.test.ts`)
  - **Target files/components**: `tests/integration/preferences-api.test.ts`
  - **Expected behavior**:
    - Exercise `GET /api/preferences`, `PUT /api/preferences/operator`, `DELETE /api/preferences/operator`, `PATCH /api/preferences/profile`, and `PATCH /api/preferences` covering `200`, `400 VALIDATION_ERROR` (extra query params, invalid JSON, unknown keys like `role`/`fteFactor`, `"ßßß"` initials expansion, `+05:30` / `Etc/GMT+5` unsupported zone IDs, `> 2` clocks, duplicate merged zone, placeholder `startupScreen`, missing `memberId` on `DELETE`), `404 NOT_FOUND`, `409 CONFLICT` (unlinked operator, active operator already bound on `PUT /operator`, stale `DELETE` with Member A leaving Member B linked, stale/mismatched `memberId` on `PATCH`, archived Member/Team), `503 DB_UNAVAILABLE` (matching `src/app/api/organization/http.ts`'s `{ code: 'DB_UNAVAILABLE', message: 'The organization database is unavailable.', details: [{ stage, recoveryHint }] }`), and `Cache-Control: no-store`.
  - **Constraints**: Verify exact response shapes from `contracts/api.md`.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: UI components (`Phase 04`–`05`).

---

## Phase 04: Shell Context, Start-Up Redirect & Visual-Fidelity Header Integration

**Purpose**: Wire `PreferencesContextProvider` into `AppShell`, connect `OrganizationContext` Default Team precedence (`A4`) and initial launch redirect (`A2`), and align `ProfileMenu`, `TodayWidget`, and `FloatingHeader` visually with Prototype v3.1 Boards 9 & 9.1.

- [x] **T011** `[US1, US3, US4]` Add `PreferencesContextProvider` (with serialized autosave & route refetch) and wire `OrganizationContext` Default Team precedence + `homeTimeZone`
  - **Target files/components**: `src/ui/shell/PreferencesContext.tsx`, `src/ui/shell/AppShell.tsx`, `src/ui/shell/OrganizationContext.tsx`
  - **Expected behavior**:
    - `PreferencesContext.tsx`: Maintain **one shared monotonic request counter** across `GET /api/preferences` and all mutations (`PUT`/`DELETE`/`PATCH`), applying a response only if its sequence number is newer than the last applied response; skip background `GET` refetches while any write is queued or in flight. Route both `/api/preferences/profile` and `/api/preferences` through **one shared serialized write queue** (at most one in-flight `PATCH` at a time across both endpoints, coalescing pending profile and preferences edits separately while in flight and flushing strictly in order so counter order always matches server commit order, capturing `memberId` at queue time and dropping stale queued writes if the binding changes). Fetch `GET /api/preferences` on mount AND refetch on `usePathname()` route change so edits made in Settings reflect immediately without a full reload. Expose `state`, `settled`, `loading`, `unavailable`, `refresh()`, `selectOperator(memberId)`, `unlinkOperator(memberId)` (taking the explicit `memberId` captured when confirmation opened), `saveProfile(patch)`, and `savePreferences(patch)`; surface structured errors without overwriting persisted state on failure. Automatically pass `Intl.DateTimeFormat().resolvedOptions().timeZone` on `selectOperator`.
    - `AppShell.tsx`: Wrap `OrganizationContextProvider` inside `PreferencesContextProvider` and mount `<StartupRedirect />` (`T012`).
    - `OrganizationContext.tsx`: Mark explicit user picks (`setTeamId`, `setSelection`) with `explicit: true` in `localStorage` (`azusa:active-context:v1`); **preserve `stored.explicit` inside `setPiId` and in the `localStorage` persistence effect**; treat legacy entries without `explicit` as automatic. Read `preferredTeamId` (when `preferences?.defaultTeamStatus === 'active'`) and `homeTimeZone` (for `today` date used in automatic PI/Sprint selection, `A5`) from `PreferencesContext`; pass `preferredTeamId` into `reconcileActiveContext(trains, stored, today, preferredTeamId)`; gate `localStorage` persistence on `loaded && preferencesSettled` (`A4`).
  - **Constraints**: Never overwrite a valid explicit (`explicit: true`) `stored.teamId` in `localStorage` when `preferredTeamId` changes; fall back gracefully if `/api/preferences` returns an error.
  - **Validation/test location**: `tests/e2e/preferences.spec.ts` (`T021`) + existing `npm run test:run` / `npm run test:e2e`.
  - **Out-of-scope files/components**: `/preferences` page components (`Phase 05`).

- [x] **T012** `[US4]` Add shell-level session-scoped `StartupRedirect` in `src/ui/shell/StartupRedirect.tsx`
  - **Target files/components**: `src/ui/shell/StartupRedirect.tsx`, `src/ui/shell/AppShell.tsx`
  - **Expected behavior**:
    - `StartupRedirect.tsx`: Mounted once inside `AppShell.tsx`. On the shell's first mount in a tab (when `sessionStorage.getItem('azusa:launch-handled')` is absent), capture `initialPathname = pathname` and immediately write `sessionStorage.setItem('azusa:launch-handled', '1')` regardless of route.
    - ONLY if `initialPathname === '/'`, the current `pathname` is STILL `'/'` when `PreferencesContext` settles (cancelling if the user navigated away while `/api/preferences` was still loading), AND `status === 'active'`, call `router.replace(state.preferences.resolvedStartupHref)` (`'/capacity'` default or `'/calendar'`, `A2`).
    - When `status !== 'active'` (unlinked DB / existing M0/F020 fixtures) or when the tab started off `/` or navigated away before settlement, render nothing and never redirect.
  - **Constraints**: Never hijack deliberate in-app navigation to `/`; never redirect to placeholder routes; `src/app/page.tsx` stays untouched.
  - **Validation/test location**: `tests/e2e/preferences.spec.ts` (`T021`) + existing shell navigation E2E tests.
  - **Out-of-scope files/components**: `src/app/page.tsx` and other placeholder routes.

- [x] **T013** `[US1, US2]` Profile Menu with active `Preferences` item and live Member identity in `src/ui/shell/ProfileMenu.tsx` & `src/ui/shell/shell.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v3.1.zip:azusa-handoff/prototype/PreferencesDialogs.dc.html#L19` and `Preferences.dc.html#L37` (with `profileOpen=true`)
  - **Breakpoints**: `1440`, `1024`, `768`; states: closed trigger (custom avatar colour + WCAG `>= 4.5:1` contrasting ink via `resolveAvatarInk`), open menu on `/preferences` (`#FCEFE2` active highlight), open menu on other routes, unlinked fallback (`SM` / `Scrum Master`), keyboard arrow/Escape navigation, `Sign out` disabled with multi-user note
  - **Translation note**: Replicate Board 9.1's `270px` menu DOM structure and tokens (`#FFFFFF`, `16px` radius, `36px` header avatar, text-only items, `#FCEFE2` active background, `#EFEAE3` divider, `#A9ACB4`/`#8A8D96` disabled `Sign out`); render human-readable role via `formatMemberRoleLabel` (`Scrum Master · Palawan`); trigger `refresh()` when opening the menu so recent Settings edits reflect immediately; replace F020's disabled `Preferences` `<span>` with a Next.js `<Link href="/preferences" prefetch={false}>` carrying `aria-current="page"` on `/preferences` and `/preferences/*`.
  - **Provenance**: `lifted from prototype CSS` (extending F020's lifted `shell.module.css` classes with dynamic `background`/`color` via `resolveAvatarInk`).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440`, `1024`, `768` AND Tier 2 frozen-state screenshots reviewed against `screenshots/09.1-preferences-dialogs.png` and the source of `PreferencesDialogs.dc.html#L19`.

- [x] **T014** `[US3]` Multi-clock `TodayWidget` and `/preferences` header mode in `src/ui/shell/TodayWidget.tsx`, `src/ui/shell/FloatingHeader.tsx`, & `src/ui/shell/shell.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v3.1.zip:azusa-handoff/prototype/Preferences.dc.html#L24-L38,L47`
  - **Breakpoints**: `1440`, `1024`, `768`; states: 1 clock (primary orange `#A65307`), 2 clocks (1 orange + 1 ink `#1A1B22`), 3 clocks (1 orange + 2 ink), search-overlap hidden state, `/preferences` header (context selector & `TodayWidget` hidden)
  - **Translation note**: Consume `getMultiClockTodayModel(now, homeTimeZone, additionalTimeZones, cadenceLabel)` so `homeTimeZone` drives date, ISO `CW`, and the primary `#A65307` clock (`18px` mono `600`, `10.5px` muted `#67635C` zone abbr, `14px` gap between clocks), with up to 2 additional clocks in `#1A1B22`. Extend `FloatingHeader.tsx`'s `organization` check to include `/preferences` and `/preferences/*`. Below `1440px`, adapt clock spacing/visibility cleanly under Principle II & VII to avoid header collisions.
  - **Provenance**: `lifted from prototype CSS` (ink `#1A1B22` and `14px` clock row gap from `Preferences.dc.html#L47`; primary colour follows D7; responsive adaptation below `1440px` `recreated manually` per Constitution Principle II).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440`, `1024`, `768` AND Tier 2 frozen-state screenshots verified against `screenshots/09-preferences.png` (`/preferences` clean header), `screenshots/01-team-pi-board.png` (header TodayWidget placement), and `Preferences.dc.html#L24-L38,L47` source (multi-clock Today widget tokens and spacing).

- [x] **T015** `[US1, US2, US3]` Update existing F020 shell/profile-menu tests for enabled `Preferences` link
  - **Target files/components**: Existing tests under `tests/visual/` and `tests/e2e/` that explicitly assert `Preferences` is disabled (`"Available in F021"`)
  - **Expected behavior**: Update only the stale F020 `"Available in F021"` disabled assertions to reflect that `Preferences` is now an active link to `/preferences`, while keeping `Sign out` disabled assertions intact.
  - **Constraints**: Do not weaken any other F020 assertion; inspect before editing.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck`, `npm run test:visual`, and existing `npm run test:e2e` pass.
  - **Out-of-scope files/components**: Unrelated feature tests.

---

## Phase 05: Preferences Routes, Visual-Fidelity Sections, Visual & E2E Suites

**Purpose**: Build the three-section `/preferences` experience matching Prototype v3.1 Board 9 (`1440px`) with autosave, explicit local operator selection (`D3`), live avatar/Today/mini-calendar previews, and complete visual, accessibility, and E2E verification.

- [x] **T016** `[US1]` Preferences shell, nested routes & local operator selection card in `src/app/preferences/*` & `src/ui/preferences/{PreferencesShell.tsx,preferences.module.css}`
  - **Match**: `docs/handoffs/azusa-handoff-v3.1.zip:azusa-handoff/prototype/Preferences.dc.html#L40-L51,L70-L77`
  - **Breakpoints**: `1440`, `1024`, `768`; states: active linked operator (`Profile` / `Time and calendar` / `Start-up` active nav in `#F2A65A`), unlinked operator selection card (`D3`), archived linked operator re-link card (`D3`), zero-Members empty state with link to `/settings/organization/arts-and-teams` (`D3`), DB unavailable error state
  - **Translation note**: Create `src/app/preferences/layout.tsx` (mounting `PreferencesShell`), `page.tsx` (server redirect to `/preferences/profile`), `profile/page.tsx`, `time-and-calendar/page.tsx`, and `start-up/page.tsx`. Replicate Board 9's `236px` sticky left nav (`h1` Zen Kaku Gothic New `26px` bold, 3 nav links with `40px` min-height, `8px` radius, `#F2A65A` active background + bold ink) and `max-width: 880px` main column (`#EFEAE3` `1px`-gap `14px`-radius card container). Zero Save buttons.
  - **Provenance**: `lifted from prototype CSS` (nav & card shell from `Preferences.dc.html#L40-L51`; `D3` unlinked/empty card styled with lifted `#FFFFFF`/`#EFEAE3` card tokens).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440`, `1024`, `768` AND Tier 2 frozen-state screenshots verified against `screenshots/09-preferences.png` (`/preferences` clean header), `screenshots/01-team-pi-board.png` (header TodayWidget placement), and `Preferences.dc.html#L24-L38,L47` source (multi-clock Today widget tokens and spacing).

- [x] **T017** `[P]` `[US2]` Profile section (`Name`, `Avatar colour`, read-only `Team details`) in `src/ui/preferences/ProfileSection.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v3.1.zip:azusa-handoff/prototype/Preferences.dc.html#L46,L79-L85`
  - **Breakpoints**: `1440`, `1024`, `768`; states: default, live avatar preview updating on input, preset swatch selected (double ring `0 0 0 2px #FFFFFF, 0 0 0 4px #1A1B22`), custom native `<input type="color">` picker selected, inline validation/save error state, unassigned Team state
  - **Translation note**: Replicate Board 9's three stacked white `<section>` cards inside the `#EFEAE3` `14px`-radius container: (1) **Name** with `64px` circular avatar preview (using `resolveAvatarInk`) + 3-column grid (`1.6fr / 1fr / 96px`) for Display name, Short name, Initials (`maxLength={3}`, mono uppercase); (2) **Avatar colour** with `role="radiogroup"` 10 `28px × 28px` `8px`-radius swatches + final conic-gradient `+` label wrapping `<input type="color">` (commit serialized autosave on `change`); (3) **Team details** read-only `140px / 1fr` rows (`Role` formatted via `formatMemberRoleLabel`, `Team`, `Location` with dark pill code), footer link `"Set by your team in Settings › ARTs and teams."` (`/settings/organization/arts-and-teams`, `D4`), and a minimal `"Not you? Unlink"` confirmation action that captures `confirmMemberId = activeMember.id` when opened (closing if `activeMember.id` changes) and calls `unlinkOperator(confirmMemberId)` (`DELETE /api/preferences/operator`, `[OP 2026-12-08]`, `D3`).
  - **Provenance**: `lifted from prototype CSS` (from `Preferences.dc.html#L46,L79-L85`).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440`, `1024`, `768` AND Tier 2 frozen-state screenshots reviewed against `screenshots/09-preferences.png` (`sec=profile`).

- [x] **T018** `[P]` `[US3]` Time and calendar section (`Select your time zone`, `Additional clocks`, Today preview, `Week starts on` + mini-calendar) in `src/ui/preferences/TimeAndCalendarSection.tsx` & `src/ui/preferences/MiniCalendarPreview.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v3.1.zip:azusa-handoff/prototype/Preferences.dc.html#L47,L87-L106` (source comparison — `support.js` is not bundled in handoff)
  - **Breakpoints**: `1440`, `1024`, `768`; states: 0 additional clocks, 1 additional clock, 2 additional clocks (`+ Add clock` disabled with tooltip `"Up to 2 more clocks"`), `Monday` vs `Sunday` segmented switch + live mini-calendar preview (`D2`), inline error state
  - **Translation note**: Replicate Board 9's three white `<section>` cards: (1) **Select your time zone** (`420px` IANA selector populated exclusively from server-provided `state.supportedTimeZones` — plus any currently saved value — and formatted by `formatTimeZoneOption()`); (2) **Additional clocks** (0..2 `420px` selectors from `state.supportedTimeZones` excluding duplicate zones, with `32px` remove `×` button, `+ Add clock` button with `12px` plus icon, info line with `16px` Kumiko `info` icon, and `#F4F1EC` `12px`-radius **Today widget preview** driven by `getMultiClockTodayModel` with `#A65307` primary clock and `#1A1B22` additional clocks); (3) **Week starts on** (`#F4F1EC` segmented `role="radiogroup"` with `#1A1B22` active pill for `Monday | Sunday`) followed by compact `MiniCalendarPreview` (`D2`) displaying Monday-based ISO `CW` column + 7-column `Mon..Sun` or `Sun..Sat` grid.
  - **Provenance**: `lifted from prototype CSS` (Time & calendar cards and Today preview from `Preferences.dc.html#L47,L87-L106`; `MiniCalendarPreview` `recreated manually` using lifted `#F4F1EC`/`#1A1B22`/`#67635C` tokens per `D2`).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440`, `1024`, `768` AND Tier 2 frozen-state screenshots verified against `Preferences.dc.html#L47,L87-L106` source (structure, tokens, copy) and `screenshots/09-preferences.png` shell chrome.

- [x] **T019** `[P]` `[US4]` Start-up section (`Open on launch`, `Default team`) in `src/ui/preferences/StartUpSection.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v3.1.zip:azusa-handoff/prototype/Preferences.dc.html#L48` (source comparison — `support.js` is not bundled in handoff)
  - **Breakpoints**: `1440`, `1024`, `768`; states: `Capacity planner` (default) vs `Team calendar` (`D1`), ART + Team selected, no Default team (`None`), previously archived Default team (`unavailable` notice), inline error state
  - **Translation note**: Replicate Board 9's two white `<section>` cards: (1) **Open on launch** (`Screen` label + `420px` selector offering only `Capacity planner` and `Team calendar`, `D1`); (2) **Default team** (caption *"Where boards and planners open when you haven't picked a team yet."* + `max-width: 560px` two-column `ART` and `Team` selectors listing only active ARTs and active Teams in the chosen ART, plus an explicit `"No default team"` option). Changing `ART` auto-selects that ART's first active Team and autosaves `defaultTeamId`; selecting `"No default team"` saves `null` (`A4`).
  - **Provenance**: `lifted from prototype CSS` (from `Preferences.dc.html#L48`).
  - **Done when**: Tier 1 (`npm run test:visual`) green at `1440`, `1024`, `768` AND Tier 2 frozen-state screenshots verified against `Preferences.dc.html#L48` source (structure, tokens, copy) and `screenshots/09-preferences.png` shell chrome.

- [x] **T020** `[P]` `[US1, US2, US3, US4, US5]` Add Tier-1 visual geometry & `@axe-core/playwright` suite (`tests/visual/preferences.spec.ts`)
  - **Target files/components**: `tests/visual/preferences.spec.ts`
  - **Expected behavior**:
    - Verify `1440px` layout fidelity against Boards 9 & 9.1 (left nav `236px`, `#F2A65A` active item, `64px` avatar preview, 10 `28px` rounded-square swatches + custom colour tile, `TodayWidget` primary `#A65307` + 2 `#1A1B22` clocks with zero horizontal overflow, ProfileMenu `#FCEFE2` active highlight and live Member header with human-readable role).
    - Verify collision-free responsive layout and zero `@axe-core/playwright` violations across `1440px`, `1024px`, and `768px` on `/preferences/profile`, `/preferences/time-and-calendar`, `/preferences/start-up`, and `/capacity` (with 3-clock header).
  - **Constraints**: **Unlink `local_operator_member_id` and clean up seeded test data in `try/finally` or `afterAll`** so `/` does not start redirecting in `foundation-smoke` or `organization-cadence` on the shared Playwright DB.
  - **Validation/test location**: `npm run test:visual` exits `0`.
  - **Out-of-scope files/components**: Application code.

- [x] **T021** `[P]` `[US1, US2, US3, US4, US5]` Add Playwright E2E suite (`tests/e2e/preferences.spec.ts`)
  - **Target files/components**: `tests/e2e/preferences.spec.ts`
  - **Expected behavior**:
    - Walk US1–US5 end-to-end with reload persistence: empty/unlinked state → Settings link → explicit active Member linking (no auto-bind) → `"Not you? Unlink"` confirmation recovery preserving `member_preferences` and re-linking, PLUS stale-confirmation check (open Member A's unlink confirmation, re-bind to Member B in another context, confirm A's dialog → `409 CONFLICT` and Member B stays linked) → Profile autosave (Display name, Short name, Initials, preset swatch + custom mid-tone `#787878` colour) reflected across ProfileMenu, `/capacity`, `/calendar`, and Settings → edit linked Member in Settings and client-navigate to `/preferences` without full reload verifying live refresh → read-only Team details → serialized autosave & cross-endpoint ordering test (delay profile `PATCH`, send preferences `PATCH`, verify what the page shows **before** reloading as well as after reloading; also test slow `GET` and failed middle save) → Home Time Zone & 2 Additional Clocks (+ disabled `+ Add clock` at 2) updating inline preview and header `TodayWidget`, verifying the picker uses server-provided `supportedTimeZones` (even when browser `Intl.supportedValuesOf` omits the saved zone, it still displays selected and only server-accepted zones are offered) → `Week starts on` `Monday ↔ Sunday` updating live mini-calendar while ISO CW stays Monday-based and `/calendar` stays unchanged → `Open on launch` redirect on fresh tab `/`, starting a fresh tab on `/capacity` then clicking `Team PI board` (`/`) verifying NO hijack, AND delaying `/api/preferences` on `/` while navigating away verifying the late redirect is cancelled → `Default team` precedence across reloads **without clearing `localStorage`** (legacy/automatic entry overridden by `default_team_id`; explicit header pick preserved across `setPiId` + reload and when `default_team_id` changes; ART change auto-selects first active Team; archived Default team safe fallback) → zero external network requests.
    - Cover provider refresh separately from the stale-request `409` case. Hold a background `GET /api/preferences` from the original tab, open Member A's unlink confirmation, and unlink A and link Member B from another browser context. Let the held GET reach the server so it returns B. Without reloading the original tab, verify its confirmation closes, that tab sends no `DELETE /api/preferences/operator`, and Member B remains linked.
  - **Constraints**: **Unlink `local_operator_member_id` (via `DELETE /api/preferences/operator`) and clean up seeded test data in `try/finally` or `afterAll`** so shared Playwright DB specs remain unaffected.
  - **Validation/test location**: `npm run test:e2e` exits `0`.
  - **Out-of-scope files/components**: Application code.

---

## Phase 06: Release Prep (Version Sync `0.7.0`, Living Documentation & Quality Gates)

**Purpose**: Synchronize application version metadata (`0.7.0`) and update all living documentation, roadmap, and changelog before running the final Browser Smoke Test (Constitution Principle VI and Definition of Done).

- [x] **T022** `[P]` `[US5]` Synchronize application version metadata to `0.7.0`
  - **Target files/components**: `src/persistence/version.ts`, `package.json`, `package-lock.json`
  - **Expected behavior**: Bump `APP_VERSION` and root `version` fields from `0.6.0` to `0.7.0` without altering the dependency graph.
  - **Constraints**: Root version fields only; update any test asserting `0.6.0` version string if present.
  - **Validation/test location**: `npm run test:run` and `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Dependency upgrades.

- [x] **T023** `[P]` `[US5]` Update architecture docs (`domain-model.md`, `data-dictionary.md`, `overview.md`) & add `ADR-0006`
  - **Target files/components**: `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0006-local-operator-preferences.md`
  - **Expected behavior**: Document `member_preferences` entity/fields/constraints (`0007_preferences.sql`), `app_metadata['local_operator_member_id']` local operator binding, reused `members` identity columns, `PreferencesContextProvider` → `OrganizationContextProvider` shell boundary, and `A1`–`A5` invariants concisely; add short `ADR-0006` recording the decision to bind a single local operator via `app_metadata` without introducing authentication.
  - **Constraints**: Explain *why, what, and where*; no duplicated specs.
  - **Validation/test location**: `tests/unit/docs-completeness.test.ts` via `npm run test:run`.
  - **Out-of-scope files/components**: Unrelated feature ADRs.

- [x] **T024** `[P]` `[US5]` Update `README.md`, `docs/REPO_MAP.md`, `docs/operations/database-and-recovery.md`, `docs/feature-roadmap.md`, and `CHANGELOG.md`
  - **Target files/components**: `README.md`, `docs/REPO_MAP.md`, `docs/operations/database-and-recovery.md`, `docs/feature-roadmap.md`, `CHANGELOG.md`
  - **Expected behavior**: Document `/preferences` user-facing surface and F021 modules/routes/schema in `README.md` and `docs/REPO_MAP.md`; update `docs/operations/database-and-recovery.md` for `0.7.0`, migration `0007_preferences`, `local_operator_member_id`, and isolated `--from`/`--to` restore verification; update `docs/feature-roadmap.md` F021 status (keeping `[ ]` unchecked until explicit operator UAT sign-off); and add the `[0.7.0]` `CHANGELOG.md` entry.
  - **Constraints**: Keep all relative links valid.
  - **Validation/test location**: `tests/unit/docs-completeness.test.ts` via `npm run test:run`.
  - **Out-of-scope files/components**: Feature briefs under `docs/features/`.

- [x] **T025** `[US5]` Run full pre-smoke quality gate suite
  - **Target files/components**: Repository-wide verification (no code edits)
  - **Expected behavior**: Run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, and `npm run test:e2e` sequentially and confirm every command exits `0`.
  - **Constraints**: Fix any regression before Phase 07.
  - **Validation/test location**: All 7 commands exit `0`.
  - **Out-of-scope files/components**: Out-of-scope features.
  - **Verification notes**: The shared browser fixture retries GETs once on network errors, and the Capacity Planner spec uses that fixture. The Team Calendar spec waits for the page title immediately before running axe. The Settings shell case warms the Backup and data page in its setup so cold compilation occurs before the timed About link navigation.
  - **Review verification**: The focused Settings case passed, then `npm run build` and `npm run test:e2e` passed in order (24/24 E2E).

- [x] **T026** `[US5]` Verify documentation completeness and clean git diff scope
  - **Target files/components**: `git status`, `git diff --stat`
  - **Expected behavior**: Confirm all modified/added files align with `plan.md`'s **Affected Areas**, zero temporary artifacts are tracked, and `docs-completeness.test.ts` passes.
  - **Constraints**: Do not commit directly to `main`.
  - **Validation/test location**: Clean `git status` review.

---

## Phase 07: Browser Smoke Test (Real-Browser Verification of Merge State)

**Purpose**: Walk every User Story's **Independent Test** (`US1`–`US5`) in a real browser against the built `0.7.0` to-be-merged application (ordered AFTER Release Prep).

- [x] **T027** `[US1]` Walk US1 Independent Test — Profile menu `Preferences` entry, unlinked/empty state → Settings link, explicit local operator linking (no auto-bind), 3-section left nav (`#F2A65A`), `ProfileMenu` live Member identity & `#FCEFE2` active state, `Sign out` disabled, keyboard navigation at `1440px`/`1024px`/`768px`
- [x] **T028** `[US2]` Walk US2 Independent Test — Profile Display name / Short name / Initials / preset & custom Avatar colour autosave, `64px` live preview contrast, cross-app identity consistency on `/capacity`, `/calendar`, and Settings, read-only Team details + Settings link, and validation error handling
- [x] **T029** `[US3]` Walk US3 Independent Test — Browser-detected initial `home_time_zone`, Home Time Zone + 2 Additional Clocks (`+ Add clock` disabled at 2, remove re-enables) in inline preview and header `TodayWidget` (primary `#A65307`, additional `#1A1B22`), and `Week starts on` `Monday ↔ Sunday` live mini-calendar preview with Monday-based ISO CW and unchanged `/calendar` timeline
- [x] **T030** `[US4]` Walk US4 Independent Test — `Open on launch` (`Capacity planner` default + `Team calendar` only, fresh-tab `/` redirect AND starting on `/capacity` then clicking `Team PI board` without hijack) and `Default team` (ART change auto-selecting first active Team, explicit vs automatic `localStorage` precedence without clearing `localStorage`, archived Team safe fallback)
- [x] **T031** `[US5]` Walk US5 Independent Test — Full server restart persistence, `0006 → 0007` upgrade smoke, isolated `--from`/`--to` `db:restore` check, zero console errors, zero external network requests, keyboard-only operation, and Tier-2 comparison against `screenshots/09-preferences.png` (header + Profile), `screenshots/09.1-preferences-dialogs.png` (Profile menu), and `Preferences.dc.html#L47/#L48` + `PreferencesDialogs.dc.html#L19` source
- [x] **T032** `[US5]` Record final verification summary in `specs/021-preferences/tasks.md` and present F021 for operator UAT acceptance (ticking `docs/feature-roadmap.md` ONLY after explicit operator UAT sign-off)

### Phase 07 verification

- **Production browser smoke, Azusa 0.7.0 (2026-12-10)** — Five Preferences E2E cases and three Preferences geometry and axe cases passed against `next start`. The fresh-database walkthrough confirmed the empty state, Member creation in Settings, explicit linking, browser-detected `Asia/Tokyo`, and keyboard navigation at 1440, 1024, and 768 px. It also confirmed that invalid Display name and Initials restore their saved values and that an archived default Team falls back to an active Team.
- **Persistence and recovery** — Profile, Time and calendar, and Start-up values survived a full production-server restart and startup from a sibling directory restored with `db:restore -- --from <backup-id> --to <sibling>`. The walkthrough recorded zero browser console errors and zero external requests. The populated `0006 → 0007` integration check passed and verified row-for-row preservation through backup and restore.
- **Tier-2 comparison** — Compared refreshed 1440 px production screenshots of Profile and the header with Board 9, the open Profile menu with Board 9.1, and the Time and calendar and Start-up controls with the handoff source. Verified the 236 px nav, 880 px content column, 64 px avatar, and 270 × 278 px menu. The captured screens show bold headings, monospaced initials, 13 px select chevrons, and 14 px remove-clock icons. The menu retains the active Preferences highlight and disabled Sign out.
- **Startup test stability** — The development trace showed a full reload of `/` while Calendar first compiled. The E2E case now warms Calendar and Capacity and waits for the linked profile before interacting with the direct Capacity tab. The focused case passed with the existing timeouts.
- **Quality gates** — Lint, formatting, typecheck, build, and Vitest (253/253) passed. The visual suite passed 30/30 on rerun after the Settings Iterations case passed in isolation. The full E2E rerun passed 24/24 after the focused startup check.
- **Operator UAT** — The operator confirmed completion of F021 UAT on 2026-12-11. F021 is accepted for Azusa 0.7.0.
- **Operator feedback (2026-12-11)** — About uses a wider desktop dialog with more space between the title, details, and Close button. Preferences announces autosave beside each section heading and displays save errors next to the affected controls.
- **Time and calendar feedback (2026-12-11)** — Home and Additional clocks use searchable, offset-first choices ordered east to west. The Monday/Sunday toggle continues to autosave. Removing the mini-calendar supersedes the preview portions of T018 and T029.
