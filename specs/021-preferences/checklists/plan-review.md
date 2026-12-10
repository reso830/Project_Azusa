# Pre-Implementation Plan Review Checklist: Preferences (F021)

**Gate result**: PASS | **Review date**: 2026-12-08

**Scope**: Pre-implementation review gate for `/specs/021-preferences/` (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/api.md`, `quickstart.md`, `tasks.md`). All items are verifiable against the written plan before code is written.

Check IDs follow the order of the boxes below, starting at `CHK001`.

## 1. Spec & Plan Scope Alignment

- [x] `CHK001` Every in-scope requirement (`FR-001`–`FR-010`, `AC01`–`AC15`) and all 5 clarified operator decisions (`A1`–`A5`, plus `[OP 2026-12-08]` unlink recovery) are mapped to concrete modules, endpoints, and tests in `plan.md` and `tasks.md`.
- [x] `CHK002` Every non-goal in `spec.md` (auth, cloud sync, `Sign out`, profile switcher, themes, notifications, shortcuts, language, decimal places, confirmation toggles, placeholder launch screens, cross-app `<input type="date">` replacement, Team Calendar timeline changes, organizational membership edits, automatic clock population, scheduling/capacity side effects, non-F021 avatar ink changes) is explicitly excluded in `plan.md` → **Areas Explicitly Out of Scope**.
- [x] `CHK003` All 7 intentional deviations from Prototype v3.1 (`D1`–`D7`, including `D3` unlink recovery, `D6` green avatar contrast, and `D7` clock contrast) are documented in both `spec.md` and `plan.md` with justification and acceptance dates.

## 2. Architecture & Data-Flow Soundness

- [x] `CHK004` `PreferencesContextProvider` wraps `OrganizationContextProvider` in `AppShell.tsx`; `OrganizationContext` marks explicit picks (`explicit: true`, preserved across `setPiId` and `localStorage` writes) while treating legacy/unflagged `localStorage` entries as automatic, gates initial `localStorage` writes on Preferences hydration, uses `homeTimeZone` for `today` PI/Sprint selection (`A5`), and evaluates `explicit stored → active default_team_id → automatic stored → first active Team` (`A4`).
- [x] `CHK005` `StartupRedirect` is mounted at the shell level (`AppShell`), records `azusa:launch-handled` on first mount regardless of route, and redirects only when both the initial route AND current `pathname` at settlement are still `/` (cancelling on route change) and `status === 'active'`.
- [x] `CHK006` `FloatingHeader.tsx` hides `HeaderContextSelector` and `TodayWidget` on `/preferences` matching Prototype Board 9 and `/settings`.
- [x] `CHK007` Domain rules (unified `canonicalizeTimeZone` + single server-authoritative `getSupportedTimeZones()` returned as `supportedTimeZones` in `PreferencesStateResponse` and consumed exclusively by the picker + API validation rejecting `+05:30`/`Etc/GMT+5` and falling back detected out-of-catalog zones to `'UTC'`, non-duplicated offset labels, multi-clock formatting, ISO CW Monday invariance, mini-calendar grid, WCAG `>= 4.5:1` avatar ink with `#000000` mid-tone fallback on F021 surfaces, human-readable role labels, post-uppercase `initials` length check, explicit-vs-automatic Default Team precedence, startup route fallback) live in pure `src/domain/` modules with single-source reuse across UI previews, header widgets, and API services.

## 3. Data Model & Persistence Safety (Constitution Principles III & IV)

- [x] `CHK008` Additive migration `0007_preferences.sql` creates `member_preferences` with SQL `CHECK` constraints, `auditColumns()`, `member_id` unique FK (`ON DELETE CASCADE`), and nullable `default_team_id` FK (`ON DELETE SET NULL`).
- [x] `CHK009` Existing `members` columns (`full_name`, `nickname`, `initials`, `avatar_color`) are reused without duplicating `role`, `location_id`, `fte_factor`, or `member_team_assignments`; server reuses Settings member field schemas and validates `initials` length (`1..4`) **after** uppercasing while UI keeps `maxLength=3`.
- [x] `CHK010` Local operator binding uses existing `app_metadata` (`key = 'local_operator_member_id'`) with explicit selection only (`A1`), idempotent same-Member retries, `409 CONFLICT` on switching away from an active binding, expected `memberId` verification on `PATCH`es and `DELETE /api/preferences/operator` (with `unlinkOperator(memberId)` capturing the displayed Member ID when confirmation opens and closing if `activeMember.id` changes, returning `409` on stale unlink while staying idempotent when already unlinked), preserving `member_preferences` and leaving the Member untouched (`[OP 2026-12-08]`).
- [x] `CHK011` Member archival preserves `member_preferences`; Team archival is filtered in application logic; Team hard delete clears `default_team_id` via `ON DELETE SET NULL`.
- [x] `CHK012` Zero `PlanVersion`, `PICommitment`, `SprintCommitment`, or `Actuals` tables are introduced or modified.
- [x] `CHK013` Zero new npm dependencies are added.

## 4. API Contract Correctness

- [x] `CHK014` `GET /api/preferences` is strictly read-only (`Cache-Control: no-store`), returns server-authoritative `supportedTimeZones`, and `PreferencesContext` refetches on route change / `ProfileMenu` open (skipping background `GET` while writes are queued/in-flight) so Settings edits reflect without a full reload.
- [x] `CHK015` `PUT`/`DELETE /api/preferences/operator`, `PATCH /api/preferences/profile`, and `PATCH /api/preferences` share `PreferencesStateResponse`, use strict Zod schemas (`z.strictObject`), clean regexes (`^#[0-9A-Fa-f]{6}$`), and document exact error envelopes by status (including `503 DB_UNAVAILABLE` from `src/app/api/organization/http.ts:84-96`).
- [x] `CHK016` Client routes both `PATCH` endpoints through **one shared serialized write queue** (so monotonic request counter order matches server commit order, coalescing queued edits with captured `memberId` and dropping stale writes if binding changes); server performs transactional read-merge-validate-upsert enforcing max 2 additional clocks, distinct zones in `getSupportedTimeZones()` (`400 VALIDATION_ERROR` on merged duplicate or unsupported zone), supported `startupScreen` values, and active Member/Team status.

## 5. Testing & Documentation Plan (Constitution Principles V & VI)

- [x] `CHK017` Test strategy covers unit domain tests (legacy unflagged `localStorage`, `setPiId` preserving `explicit`, mid-tone `#787878` ink, Unicode `"ßßß"` expansion, `US/Eastern ≡ America/New_York` / `Asia/Calcutta → Asia/Kolkata` / `Etc/UTC` & `GMT → UTC`, `+05:30` & `Etc/GMT+5` rejected with `400`, detected out-of-catalog fallback to `'UTC'`, date-boundary `today`), real-PGlite service & API contract tests (`409` operator/stale-tab/stale-`DELETE` guards leaving B linked, transactional merged clock validation, exact `503` envelope), `0006 → 0007` upgrade + isolated `db:backup`/`db:restore` (`--from`/`--to`) round-trips, Playwright E2E (without clearing `localStorage`, `setPiId` preserving explicit Team, delayed profile `PATCH` + preferences `PATCH` verified **before** and after reload, slow `GET`, failed middle save, delayed `/api/preferences` cancelled on navigation away, Settings → `/preferences` navigation, unlink recovery + stale confirmation while provider refreshes from A to B leaving B linked, browser/server timezone catalog mismatch still showing saved zone selected from server `supportedTimeZones`, operator unlink cleanup in `try/finally`/`afterAll`), and Tier-1/Tier-2 visual checks (`screenshots/09-preferences.png`, `screenshots/09.1-preferences-dialogs.png`, `screenshots/01-team-pi-board.png`, and `Preferences.dc.html#L24-L38,#L47,#L48` + `PreferencesDialogs.dc.html#L19` source comparison) + `@axe-core/playwright` at `1440px`/`1024px`/`768px`.
- [x] `CHK018` Living documentation updates (`README.md`, `docs/REPO_MAP.md`, `docs/architecture/{overview,domain-model,data-dictionary}.md`, `docs/architecture/decisions/0006-local-operator-preferences.md`, `docs/operations/database-and-recovery.md`, `CHANGELOG.md`) are explicitly included in `Affected Areas` and `T023`–`T024`.

## Re-review — 2026-12-08

The server-provided time-zone catalog and the browser catalog-mismatch case in T021 address the picker finding. T011 and T017 now preserve the Member ID captured when the unlink dialog opens and close the dialog if the provider's active Member changes. The API's stale-request guard remains covered.

T021 now covers both unlink cases. A stale request still expects `409`. A separate provider-refresh case verifies that the open confirmation closes without sending a DELETE and that Member B remains linked. CHK017 is verified against the written plan.
