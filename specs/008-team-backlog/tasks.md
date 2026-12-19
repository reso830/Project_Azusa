# Tasks: Team Backlog (F008)

**Branch**: `008-team-backlog` | **Date**: 2026-12-16  
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Data Model**: [data-model.md](./data-model.md) · **Contracts**: [contracts/api.md](./contracts/api.md) · **Research**: [research.md](./research.md)

## Conventions

- **Status legend**: `[x]` done · `[ ]` pending · `[~]` skipped (with justification)
- **Parallel marker**: `[P]` indicates tasks touching distinct files with no shared edits that can run in parallel within the same phase
- **Phase dependencies**: `01 → 02 → 03 → 04 → Release Prep (05) → Feature Verification (06)` (every phase is additive and leaves the working tree coherent)
- **Project commands**: `npm run test:run` · `npm run lint` · `npm run format:check` · `npm run typecheck` · `npm run build` · `npm run test:visual` · `npm run test:e2e` · `npm run db:migrate` · `npm run db:backup` · `npm run db:restore`

## Phase Summary

> **Round 1 UAT supersedes the original Phase 04–06 filter-bar requirements and checks below.** D2 was retired. The UI shows complete sections, with search in F007 Work items and filtering retained in the API. D3 now shows disabled Sprint Board and Plan Sprint buttons. The original tasks and their results are retained for traceability.

| Phase | Focus | Task IDs | User Stories |
|---|---|---|---|
| **01** | Setup (`@dnd-kit`) & Pure Backlog Domain Rules + Unit Tests | `T001–T005` | `US1, US2, US3, US4` |
| **02** | Persistence Schema, Additive Migration `0011`, Bottom-Append Hooks & Migration/Backup Tests | `T006–T009` | `US2, US5, US6` |
| **03** | Shared Sprint-Change Service, Ended/Started Guards, Backlog Services, HTTP API, Seed Alignment & Integration/Contract Tests | `T010–T015` | `US1, US2, US3, US4, US5, US6` |
| **04** | Team Backlog UI (Board 5b + v4.1 Visual Fidelity), Drag-and-Drop, Feature Details, Modal Refresh, Glossary Promotion & Playwright Suites | `T016–T023` | `US1, US2, US3, US4, US5` |
| **05** | Release Prep (Version Sync `0.11.0` & Living Documentation) | `T024–T029` | `US6` |
| **06** | Feature Verification (Full Quality Gates, Real-Browser Walkthrough & UAT Handoff) | `T030–T036` | `US1, US2, US3, US4, US5, US6` |

---

## Phase 01: Setup (`@dnd-kit`) & Pure Backlog Domain Rules + Unit Tests

**Purpose**: Install approved `@dnd-kit` dependencies and establish all framework-free Backlog ranking, Ended/Current/Upcoming/Backlog section grouping, filtering, viewer-local Aging/Missed-target/Blocked flag, and Zod schema rules under `src/domain/backlog/` with unit tests (`Constitution Principles III, IV & V`).

- [x] **T001** `[US2, US3]` Install `@dnd-kit/core`, `@dnd-kit/sortable`, and `@dnd-kit/utilities`
  - **Target files/components**: `package.json`, `package-lock.json`
  - **Expected behavior**: Add MIT-licensed `@dnd-kit/core`, `@dnd-kit/sortable`, and `@dnd-kit/utilities` (per Handoff v4.0 §13.17 & v4.1 §2) and verify clean React 19 installation with no broken peer dependencies.
  - **Constraints**: Local-only open-source packages; no paid APIs; no extra board/state engines.
  - **Validation/test location**: `npm run typecheck` exits `0`.
  - **Out-of-scope files/components**: UI components (`Phase 04`).

- [x] **T002** `[P]` `[US1, US2]` Implement pure Backlog ranking math and viewer-local flag derivations
  - **Target files/components**: `src/domain/backlog/ranking.ts`, `src/domain/backlog/flags.ts`
  - **Expected behavior**:
    - `ranking.ts`: Export `BACKLOG_RANK_STEP = 1024`, `BACKLOG_RANK_MAX_SAFE = 2_147_483_647 - 1024`, `computeNextBottomRank(maxRank)` (returning `{ needsRebalance: true }` when `maxRank > BACKLOG_RANK_MAX_SAFE` so bottom-append has bounded `INT4` overflow handling), `computeMidpointRank(prevRank, nextRank)` (returning `{ needsRebalance: true }` when `nextRank - prevRank <= 1` or inserting before `rank <= 1` or exceeding safe bounds), `computeRebalancedRanks(orderedIds)` (`1024, 2048, ...`), and pure anchor resolution helpers for `{ mode: 'end' }`, `{ mode: 'before', anchorItemId }`, and `{ mode: 'after', anchorItemId }`.
    - `flags.ts`: Implement `toLocalCalendarDate(timestamp, timeZone)` (using the same viewer/server-local timezone rule as `today`, never raw UTC), `computeAgingFlag(state, lastStateChangedAt, createdAt, today, timeZone)` (`done`-type states never age; `≥ 5d` red, `≥ 3d` amber, `< 3d` null), `computeMissedTargetFlag(targetDate, currentState, workflowStateOrder, targetStateId, today)` (`today > targetDate` and `stateType !== 'done'` and `currentSortOrder < targetSortOrder`), and `computeRowFlags(...)` (attaching Blocked everywhere; Aging and Missed-target for **Ended Sprints and Current Sprint** per `A5` and `A6`).
  - **Constraints**: Pure TypeScript only; zero React/Next/DB imports; no separate Priority field.
  - **Validation/test location**: `tests/unit/backlog-domain.test.ts` (`T005`).
  - **Out-of-scope files/components**: Persistence/SQL (`Phase 02`).

- [x] **T003** `[P]` `[US1, US4]` Implement pure Backlog section grouping (including temporary Ended Sprints), filtering, totals, and carry-over ordering contract
  - **Target files/components**: `src/domain/backlog/sections.ts`
  - **Expected behavior**:
    - Classify active PI iterations (using Team-offset scheduled dates from F002 `computeTeamIterationSchedule` against server-resolved `today`) into:
      - **Ended Sprints** (`scheduledEndDate < today`, chronological, `acceptsIncomingMoves = false`): included **only** while containing ≥ 1 non-`Removed`, non-`Closed` item evaluated **before filters** (`A6`); while shown, keep `Closed` items listed and counted. Within-section reordering remains enabled.
      - **Current Sprint** (`scheduledStartDate <= today <= scheduledEndDate`, or officially started once F013 exists).
      - **Upcoming Sprints** (`scheduledStartDate > today`, chronological).
    - Assign each non-`Removed` Team item into at most one section: matching Ended/Current/Upcoming Sprint, or **Backlog** (`sprintId === null && (piId === selectedPiId || piId === null)` — excluding items assigned to another PI per `A1`, keeping `Closed` items visible per `A5`).
    - Sort items within each section by `(carryOver.isCarriedOver DESC, backlogRank ASC)` (in F008 `isCarriedOver` defaults to `false`).
    - Compute complete section totals (`totalCount`, `totalSp`, header `flags` counts — Blocked/Missed/Aging for Ended & Current Sprints, Blocked for Upcoming Sprints) prior to filtering, then apply non-destructive combined filters (`search` on `WI-N`/title, `type`, `featureId`/`'none'`, `ownerId`/`'unassigned'`, `stateId` evaluated across all sections even where hidden, `blockedOnly`) to compute `filteredCount`, `filteredSp`, and visible `items`. Handle `sizeSp === null` as `0` SP without `NaN`.
  - **Constraints**: Pure TypeScript; never fabricate Sprint goals, commitments, or carry-over flags; never mutate `backlogRank`.
  - **Validation/test location**: `tests/unit/backlog-domain.test.ts` (`T005`).
  - **Out-of-scope files/components**: Capacity load calculations (`src/domain/capacity/`).

- [x] **T004** `[US1, US2, US3, US4]` Create strict Zod schemas, read-model types, and barrel exports — *depends on `T002, T003`*
  - **Target files/components**: `src/domain/backlog/schemas.ts`, `src/domain/backlog/read-models.ts`, `src/domain/backlog/index.ts`
  - **Expected behavior**:
    - `schemas.ts`: Strict Zod schemas matching `contracts/api.md` for `GetBacklogQuerySchema` (including optional validated `tz` IANA timezone; no client `today`) and `MoveBacklogItemSchema` (including optional `piId`, optional validated `tz`, **no** client `today`, `expectedMutationVersion`, `targetSprintId`, and discriminated union `placement: { mode: 'end' } | { mode: 'before' | 'after', anchorItemId, expectedAnchorMutationVersion }` where `expectedAnchorMutationVersion` is **required**).
    - `read-models.ts`: Export `BacklogSectionKind` (`'ended_sprint' | 'current_sprint' | 'upcoming_sprint' | 'backlog'`), `BacklogFlagSummary`, `BacklogRowFlags`, `BacklogCarryOverInfo`, `BacklogRow`, `BacklogSection` (including `acceptsIncomingMoves`), `BacklogFilterOptions`, `TeamBacklogView`, and `MoveBacklogItemResult`.
    - `index.ts`: Barrel exports.
  - **Constraints**: Strict object parsing; zero `any`.
  - **Validation/test location**: `tests/unit/backlog-domain.test.ts` (`T005`).
  - **Out-of-scope files/components**: API routes (`Phase 03`).

- [x] **T005** `[US1, US2, US3, US4]` Add comprehensive pure Backlog domain unit tests — *depends on `T002, T003, T004`*
  - **Target files/components**: `tests/unit/backlog-domain.test.ts`
  - **Expected behavior**: Test midpoint calculation, bottom-append rank + `INT4` overflow rebalance detection, gap-exhaustion rebalance sequence, filtered-list anchor math, Ended/Current/Upcoming/Backlog classification (weekend gap between Friday end and Monday start, Team ±1 workday offset, Ended Sprint visible with ≥ 1 open item + keeping Closed items counted vs. omitted when all Closed, active filter on Ended Sprint, future PI, past PI, no PI, other-PI exclusion, Removed exclusion, unset SP sum), Aging (`<3d`, `3–4d` amber, `≥5d` red, `done`-type never ages, near-midnight pre-08:00 `Asia/Manila` vs. UTC date conversion, differing browser-vs-server calendar dates), Missed-target (Ended & Current Sprints, before/at/after `targetStateId`), Blocked flags, combined filter matching (including State filter on Upcoming/Backlog), filtered vs. total counts/SP, carry-over sort contract, and Zod schema validation/rejections.
  - **Constraints**: Pure Vitest tests; zero DB/browser dependencies; pinned `today` dates.
  - **Validation/test location**: `npx vitest run tests/unit/backlog-domain.test.ts`.
  - **Out-of-scope files/components**: PGlite integration tests (`Phases 02–03`).

### Phase Verification
- [x] Run `npx vitest run tests/unit/backlog-domain.test.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: All pure Backlog domain unit tests, TypeScript checks, and lint pass with zero errors.
- **Deferred verification**: Full repository test suite reserved for Phase 06 (Feature Verification).

**Checkpoint**: `@dnd-kit` is installed and all pure Backlog domain rules are verified.

---

## Phase 02: Persistence Schema, Additive Migration `0011`, Bottom-Append Hooks & Migration/Backup Tests

**Purpose**: Add persistent Team-scoped `work_items.backlog_rank`, ship additive migration `0011_team_backlog_ranking.sql` upgrading cleanly from `0010`, wire canonical Team-locked bottom-append ranking (`A4`) into existing F007 write paths, and verify `0010 → 0011` upgrade and `db:backup`/`db:restore` round-trips (`Constitution Principle IV`).

- [x] **T006** `[US2, US6]` Add `backlogRank` column, unique constraint, and active-rank index to `work_items` schema
  - **Target files/components**: `src/persistence/schema/work-items.ts`
  - **Expected behavior**: Add `backlogRank: integer('backlog_rank').notNull()`, `uniqueIndex('work_items_team_backlog_rank_unique').on(t.teamId, t.backlogRank)`, and `index('work_items_team_active_rank_idx').on(t.teamId, t.isRemoved, t.backlogRank)` per `data-model.md §1`. **Do NOT add `CHECK (backlog_rank > 0)`** so two-phase negative-shift rebalancing executes cleanly under PostgreSQL/PGlite per-row checks.
  - **Constraints**: Keep all existing `work_items` columns, checks, and FKs intact.
  - **Validation/test location**: `npm run typecheck` and `tests/integration/backlog-migration-backup.test.ts` (`T009`).
  - **Out-of-scope files/components**: No new commitment, sprint-goal, or carry-over columns.

- [x] **T007** `[US6]` Author additive migration `0011_team_backlog_ranking.sql` and update Drizzle journal/snapshot — *depends on `T006`*
  - **Target files/components**: `src/persistence/migrations/0011_team_backlog_ranking.sql`, `src/persistence/migrations/meta/_journal.json`, `src/persistence/migrations/meta/0011_snapshot.json`
  - **Expected behavior**:
    - `0011_team_backlog_ranking.sql`: Add nullable `backlog_rank integer`, backfill deterministically partitioned by `team_id` ordered by `(created_at ASC, CAST(substring(work_item_key FROM 4) AS INTEGER) ASC, id ASC)` multiplied by `1024`, set `NOT NULL`, and create `work_items_team_backlog_rank_unique` and `work_items_team_active_rank_idx` (no positive `CHECK`) per `data-model.md §2`.
    - Update `meta/_journal.json` and add `meta/0011_snapshot.json`.
  - **Constraints**: Zero data loss on upgrade from `0010_allow_unassigned_sprint_work_items.sql`; must not mutate `updated_at` or `mutation_version` on backfilled rows; never modify prior migrations `0000–0010`.
  - **Validation/test location**: `tests/integration/backlog-migration-backup.test.ts` (`T009`).
  - **Out-of-scope files/components**: Mock seed date alignment (handled alongside the ended-Sprint check in `T010`).

- [x] **T008** `[US2, US5, US6]` Wire canonical Team-locked bottom-append rank allocation & overflow rebalance into F007 create, duplicate, restore, and `moveWorkItemTeam` services — *depends on `T006, T007`*
  - **Target files/components**: `src/application/work-items/work-item-store.ts`, `src/application/work-items/work-item-service.ts`, `src/application/work-items/work-item-lifecycle-service.ts`
  - **Expected behavior**:
    - `work-item-store.ts`: Add `lockTeamForRanking(tx, teamId)` (`SELECT id FROM teams WHERE id = $1 FOR UPDATE`), `lockTeamsForTransfer(tx, teamIdA, teamIdB)` (locking both Teams in ascending `id` order `FOR UPDATE`), `lockItemWithTeamLock(tx, workItemId)` (discovers `teamId`, acquires `lockTeamForRanking(tx, teamId)`, acquires `lockWorkItem(tx, workItemId)`, and revalidates `lockedItem.teamId === teamId` throwing `409 CONFLICT` on intervening Team transfer), `rebalanceTeamBacklogRanks(tx, teamId)` (raw SQL two-phase shift `-row_num` → `row_num * 1024` updating **only** `backlog_rank` so `updated_at` and `mutation_version` on unrelated items are never mutated), and `allocateNextBottomBacklogRank(tx, teamId)` (rebalancing automatically when `maxRank > 2_147_483_647 - 1024`, then returning `COALESCE(MAX(backlog_rank), 0) + 1024`). Update `insertWorkItem` to allocate bottom rank when `backlogRank` is not provided.
    - `work-item-service.ts` (`createWorkItem`): Acquire Team rank lock before inserting so newly created items append to the bottom (`A4`).
    - `work-item-lifecycle-service.ts`: Update `duplicateWorkItem` (Team lock + bottom rank), `restoreWorkItem` (`lockItemWithTeamLock` + bottom rank rather than prior rank), and `moveWorkItemTeam` (two-Team ascending lock before item lock + bottom rank in destination `toTeamId`; shared Sprint-change call added in `T010`).
  - **Constraints**: Canonical lock order `teams → work_items` with post-lock Team revalidation across all rank writers; preserve all existing F007 invariants.
  - **Validation/test location**: Existing `tests/integration/work-item-service.test.ts` + `tests/integration/backlog-service.test.ts` (`T013`).
  - **Out-of-scope files/components**: Shared Sprint-change Stretch reset & ended/started Sprint guards (`T010`).

- [x] **T009** `[US6]` Add `0010 → 0011` upgrade migration and `db:backup`/`db:restore` tests + update pinned migration fixtures — *depends on `T007, T008`*
  - **Target files/components**: `tests/integration/backlog-migration-backup.test.ts`, `tests/integration/work-item-migration-backup.test.ts`, `tests/integration/preferences-migration-backup.test.ts`, `tests/integration/registry-migration-backup.test.ts`, `tests/integration/settings-persistence.test.ts`
  - **Expected behavior**:
    - `backlog-migration-backup.test.ts`: Retain a genuine pre-`0011` (`0010`) populated PGlite fixture (including multi-Team items with equal `created_at` and `WI-2` vs. `WI-10` to verify numeric key tie-break); upgrade to `0011` and verify 100% prior data preservation, deterministic `1024, 2048, ...` per-Team backfill, untouched `updated_at`/`mutation_version`, `UNIQUE (team_id, backlog_rank)`, and CLI `db:backup` → `db:restore` round-trip.
    - Update `work-item-migration-backup.test.ts` (latest migration tag `0010 → 0011`, pinned migration count, and raw post-upgrade/post-restore `work_items` inserts to include `backlog_rank`), plus update pinned `0010` migration tag/count assertions in `preferences-migration-backup.test.ts`, `registry-migration-backup.test.ts`, and `settings-persistence.test.ts`.
  - **Constraints**: Isolated temp directories via `tests/support/backup-fixture.ts`.
  - **Validation/test location**: `npx vitest run tests/integration/backlog-migration-backup.test.ts tests/integration/work-item-migration-backup.test.ts tests/integration/preferences-migration-backup.test.ts tests/integration/registry-migration-backup.test.ts tests/integration/settings-persistence.test.ts tests/integration/work-item-service.test.ts`.
  - **Out-of-scope files/components**: UI/E2E tests (`Phase 04`).

### Phase Verification
- [x] Run `npx vitest run tests/integration/backlog-migration-backup.test.ts tests/integration/work-item-migration-backup.test.ts tests/integration/preferences-migration-backup.test.ts tests/integration/registry-migration-backup.test.ts tests/integration/settings-persistence.test.ts tests/integration/work-item-service.test.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: Migration `0010 → 0011`, backup/restore round-trip, all pinned migration tests, and existing F007 service tests pass with zero regressions.
- **Deferred verification**: Full repository regression suite reserved for Phase 06.

**Checkpoint**: Persistent `backlog_rank` schema, migration `0011`, and F007 bottom-append hooks are verified on real PGlite.

---

## Phase 03: Shared Sprint-Change Service, Ended/Started Guards, Backlog Services, HTTP API, Seed Alignment & Integration/Contract Tests

**Purpose**: Implement the shared `applySprintChangeInTx` operation (`A1`, `A2`, `A3`, `A6`, `A7`), ended-Sprint picker filtering, seed data alignment, transactional Backlog read/move/rebalance services, HTTP API routes (`/api/backlog`, `/api/backlog/move`), and full real-PGlite service & API contract test suites (`Constitution Principles III, IV & V`).

- [x] **T010** `[US3, US5]` Implement shared Sprint-change operation, unified server-derived clock, ended/started guards, wire into F007 services/pickers, and align seed & F007 test dates
  - **Target files/components**: `src/application/backlog/sprint-change.ts`, `src/application/work-items/work-item-service.ts`, `src/application/work-items/work-item-lifecycle-service.ts`, `src/application/work-items/work-item-read-service.ts`, `src/application/work-items/work-item-store.ts`, `scripts/db/mock-data.ts`, `tests/integration/seed-mock-data.test.ts`, `tests/integration/work-item-api.test.ts`, `tests/support/work-items-browser-fixture.ts`
  - **Expected behavior**:
    - `sprint-change.ts`: Export:
      - `resolveOperatorToday(tx, viewerTz?, options?)`: resolves authoritative `{ today, timeZone }` on the server (test `options.today` → linked F021 local operator's saved `home_time_zone` → validated viewer IANA `tz` → server-local timezone) so reads, pickers, and writes never disagree around midnight and stale tabs cannot bypass ended-Sprint checks.
      - `SprintStartedCheck = (tx, teamId, sprintId) => boolean | Promise<boolean>`, `assertSprintMutableForBacklog(tx, teamId, sprintId, options)` (`409` if started for that Team; defaults to `false` until F013), `assertSprintNotEndedForAssignment(sprint, teamOffsetWorkdays, today)` (`409` if `scheduledEndDate < today`, per `A6`).
      - `applySprintChangeInTx(tx, item, nextSprintId, actor, options)`: when `nextSprintId === item.sprintId`, returns no-op; when `nextSprintId !== item.sprintId`, enforces `assertSprintMutableForBacklog` on `(item.teamId, item.sprintId)` and `(item.teamId, nextSprintId)`, validates active target Sprint & active PI in `item.trainId` + `assertSprintNotEndedForAssignment` (deriving `piId = sprint.piId`, or preserving `item.piId` when `nextSprintId === null` per `A1`), silently resets `commitmentType` from `'stretch'` to `'committed'` and clears `stretchReason = null` (`A2`), returns advisory `FEATURE_PI_MISMATCH` warning, and optionally writes/returns **one** human-readable History summary naming both the Sprint change and any automatic Stretch → Committed reset.
    - `work-item-service.ts`:
      - `createWorkItem`: enforce `assertSprintNotEndedForAssignment` (`409`) against `resolveOperatorToday` when `sprintId` is supplied (`A6`).
      - `updateWorkItem`: use `lockItemWithTeamLock` when `sprintId` is in payload; route Sprint validation/PI-derivation/ended-Sprint/started-Sprint/Stretch-reset through `applySprintChangeInTx` (single validation path, **one** History event whose summary names the Stretch reset — no duplicate `checkLinks`/`recordPatchHistory` logging); preserve existing F007 explicit-PI behaviors (`{ sprintId: <Sprint in PI-1>, piId: <PI-2> }` → `400 VALIDATION_ERROR`; `{ sprintId: null, piId: <different active PI> }` → clears Sprint, resets Stretch if Sprint was non-null, and sets the explicit active PI); when `sprintId` actually changes, Stretch reset wins over any simultaneous `commitmentType: 'stretch'` and item is appended to bottom of Team rank (`A7`); selecting the same Sprint changes neither rank nor Stretch; unrelated edits to items already in an ended Sprint succeed (`A6`).
    - `work-item-lifecycle-service.ts` (`moveWorkItemTeam`): when `item.sprintId !== null`, explicitly call `applySprintChangeInTx(tx, item, null, actor, { ...options, skipHistoryWrite: true })` to enforce Team-scoped started-Sprint guard (`409`) and reset Stretch (`commitmentType = 'committed'`, `stretchReason = null`), noting the Stretch reset in the `team_moved` History summary (`A2`), while retaining explicit `piId = null` clearing and `work_item_team_changes`.
    - `work-item-read-service.ts` (`readPickerOptions`): accept optional validated `tz`, resolve `today` via `resolveOperatorToday`, and filter ended Sprints (`scheduledEndDate < today`) out of selectable Sprint choices while retaining an existing item's own already-assigned ended Sprint as its current value (`A6`).
    - `scripts/db/mock-data.ts` & `tests/integration/seed-mock-data.test.ts`: create Sprint 1 members with an earlier effective date inside Sprint 1, create Sprint 1's Closed item using `createWorkItem(..., { today: <date inside Sprint 1> })` (no service bypass), and seed **one unfinished (non-Closed) item in Sprint 1** so the temporary Ended Sprint section appears in seeded data for UAT.
    - `tests/integration/work-item-api.test.ts` & `tests/support/work-items-browser-fixture.ts`: fake/pin system date before 2027-01-29 in `work-item-api.test.ts` and make `work-items-browser-fixture.ts` Sprint dates relative to the **Monday of the current week** (keeping Sprint boundaries on weekdays even when tests run on a weekend) so F007 tests never fail after 2027-01-29 (`n3`).
  - **Constraints**: Never create/modify official `PICommitment`, `SprintCommitment`, or `Actuals` records.
  - **Validation/test location**: `tests/integration/backlog-service.test.ts` (`T013`), `tests/integration/seed-mock-data.test.ts`, `tests/integration/work-item-service.test.ts`, `tests/integration/work-item-api.test.ts`.
  - **Out-of-scope files/components**: F009 Team PI Board confirmation dialog.

- [x] **T011** `[US1, US2, US3, US4]` Implement transactional `backlog-service.ts` (`readTeamBacklog`, `moveBacklogItem`) — *depends on `T008, T010`*
  - **Target files/components**: `src/application/backlog/backlog-service.ts`
  - **Expected behavior**:
    - `readTeamBacklog(db, query, options)`: Validates via `GetBacklogQuerySchema`; resolves `{ today, timeZone }` via `resolveOperatorToday(tx, query.tz, options)`; loads Team, optional PI (`400` if cross-ART, `404` if missing), active iterations with Team-offset dates, active (`is_removed = false`) Team work items ordered by `backlog_rank ASC`, latest `work_item_state_changes` per item, and workflow state orders; delegates Ended/Current/Upcoming/Backlog grouping, Aging (converted in resolved `timeZone`), Missed-target, Blocked flags, totals, and filtering to `src/domain/backlog/`.
    - `moveBacklogItem(db, input, options)`: Validates via `MoveBacklogItemSchema`; resolves `{ today }` via `resolveOperatorToday(tx, input.tz, options)` (never from a client `today` date); inside `workItemWrite`: locks `teams` (`FOR UPDATE`) then target `work_items` (`FOR UPDATE`); validates `item.teamId === input.teamId` (`400`), `!item.isRemoved` (`409`), `item.mutationVersion === input.expectedMutationVersion` (`409`); validates anchor (`400` self/other-Team, `404` missing, `409` Removed, `409` stale required `expectedAnchorMutationVersion`, `409` wrong destination section — including exact no-PI Backlog check `anchor.sprintId === null && anchor.piId === null` when `piId` is omitted/null); if `targetSprintId !== item.sprintId`, rejects Closed items (`409`) and invokes `applySprintChangeInTx`; computes new `backlog_rank` from `placement` (invoking raw-SQL `rebalanceTeamBacklogRanks` in `work-item-store.ts` preserving unrelated `updated_at`/`mutation_version` when gap `<= 1` or `INT4` overflow); updates moved item and returns `MoveBacklogItemResult`.
  - **Constraints**: Canonical lock order `teams → work_items`; zero mutation of unrelated Team work items' `updated_at` or `mutation_version`.
  - **Validation/test location**: `tests/integration/backlog-service.test.ts` (`T013`).
  - **Out-of-scope files/components**: HTTP adapters (`T012`).

- [x] **T012** `[US1, US2, US3, US4]` Create thin HTTP API route handlers matching `contracts/api.md` (plus `tz` forwarding on F007 routes) — *depends on `T011`*
  - **Target files/components**: `src/app/api/backlog/route.ts` (`GET`), `src/app/api/backlog/move/route.ts` (`POST`), `src/app/api/work-items/route.ts`, `src/app/api/work-items/[id]/route.ts`, `src/app/api/work-items/draft-options/route.ts`
  - **Expected behavior**: Adapt `readTeamBacklog` and `moveBacklogItem` using shared `src/app/api/organization/http.ts` helpers (`Cache-Control: no-store`, structured `400`/`404`/`409`/`503` responses); forward optional validated `tz` (`?tz=` or `X-Azusa-Time-Zone`) on F007 create, PATCH, detail, and draft-options routes so all surfaces resolve `today` identically.
  - **Constraints**: Thin HTTP adapters only; zero business logic in route files.
  - **Validation/test location**: `tests/integration/backlog-api.test.ts` (`T014`).
  - **Out-of-scope files/components**: UI components (`Phase 04`).

- [x] **T013** `[US1, US2, US3, US4, US5, US6]` Add real-PGlite Backlog service integration test suite — *depends on `T010, T011`*
  - **Target files/components**: `tests/integration/backlog-service.test.ts`
  - **Expected behavior**: Test with pinned `today` / timezone fixtures:
    - `readTeamBacklog` scoping: Ended Sprints (shown above Current with ≥ 1 open item keeping Closed items counted, disappearing when last open item is closed or moved out, weekend gap between Friday end and Monday start, active filter on Ended Sprint), Current Sprint with Team ±1 offset, Upcoming Sprints, Backlog selected-PI + unscheduled, other-PI exclusion, Removed exclusion, saved home timezone differing from server timezone (around midnight), Aging/Missed-target/Blocked flags, combined filters including State on Upcoming/Backlog.
    - Within-section reorder: preserves SP, State, Owner, Stretch; allowed for Closed items, inside Ended Sprints, and inside started Sprints; filtered-list neighbor anchors.
    - Cross-section moves: PI derivation, cross-PI API move + Feature/PI advisory warning, automatic Stretch → Committed reset + `stretch_reason` clear + **exactly one** History event whose summary names the Stretch reset, Backlog move (`sprint_id = null`, `pi_id` preserved, Stretch reset).
    - Shared paths: `updateWorkItem` Sprint change (bottom-append `A7`, same-Sprint no-op, Stretch reset wins over simultaneous `commitmentType: 'stretch'`, single History event, `{ sprintId: null, piId: <different active PI> }` succeeds, `{ sprintId: <PI-1>, piId: <PI-2> }` returns `400`, unrelated edit to item in ended Sprint succeeds), `createWorkItem` rejected in ended Sprint (`409`), `readPickerOptions` excludes ended Sprints while keeping item's own ended Sprint, `moveWorkItemTeam` calls `applySprintChangeInTx` (resets Stretch + logs it in History + enforces Team-scoped started-Sprint guard), post-lock Team revalidation (`lockItemWithTeamLock`) rejects intervening Team transfer with `409`.
    - Guards & conflicts: Ended Sprint rejected on `POST /api/work-items`, `PATCH`, and `moveBacklogItem` (`409`) including stale overnight move and home-timezone vs. server-timezone midnight boundary; Team-scoped started-Sprint guard rejects Team A (`409`) while allowing Team B sharing the same Sprint ID; Closed item Sprint-change blocked (`409`); wrong-section anchor, no-PI Backlog rejecting PI-assigned anchor (`409`), stale required `expectedAnchorMutationVersion` (`409`), deleted anchor (`404`), overlapping moves of different items, stale `expectedMutationVersion` (`409`); gap-exhaustion & bottom-append `INT4`-overflow rebalancing asserting unrelated items' `updated_at` and `mutation_version` are unchanged; concurrent moves and Team transfer interleaved with source/destination rebalance.
  - **Constraints**: Real PGlite instance per suite; pinned `today` in every Sprint-scheduling test.
  - **Validation/test location**: `npx vitest run tests/integration/backlog-service.test.ts`.
  - **Out-of-scope files/components**: Browser E2E (`Phase 04`).

- [x] **T014** `[US1, US2, US3, US4]` Add Backlog HTTP API contract tests (including `503 DB_UNAVAILABLE` and midnight timezone boundary) — *depends on `T012`*
  - **Target files/components**: `tests/integration/backlog-api.test.ts`
  - **Expected behavior**: Exercise `GET /api/backlog` and `POST /api/backlog/move` (plus `POST /api/work-items`, `PATCH /api/work-items/[id]`, `move-team`, `draft-options`) for `200`, `400 VALIDATION_ERROR` (self-anchor, other-Team anchor, cross-ART Sprint, missing `expectedAnchorMutationVersion`, invalid `tz`), `404 NOT_FOUND` (deleted anchor/item), `409 CONFLICT` (stale version, stale/wrong-section anchor, no-PI Backlog rejecting PI-assigned anchor, Removed item/anchor, Closed Sprint move, archived Sprint, ended Sprint across home-timezone/browser/server midnight boundary, started Sprint), `503 DB_UNAVAILABLE`, and `Cache-Control: no-store`.
  - **Constraints**: Direct Next.js route handler invocation against real PGlite, pinned `today` dates.
  - **Validation/test location**: `npx vitest run tests/integration/backlog-api.test.ts`.
  - **Out-of-scope files/components**: Browser E2E (`Phase 04`).

- [x] **T015** Phase Verification — Services, Seed & API Contract checks — *depends on `T013, T014`*
  - **Expected behavior**: Run Backlog & F007 service/API/seed integration suites plus lint and typecheck.
  - **Validation/test location**: `npx vitest run tests/integration/backlog-service.test.ts tests/integration/backlog-api.test.ts tests/integration/seed-mock-data.test.ts tests/integration/work-item-service.test.ts tests/integration/work-item-api.test.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run `npx vitest run tests/integration/backlog-service.test.ts tests/integration/backlog-api.test.ts tests/integration/seed-mock-data.test.ts tests/integration/work-item-service.test.ts tests/integration/work-item-api.test.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: All Backlog, Seed, and F007 service/API tests, typecheck, and lint pass with zero errors.
- **Deferred verification**: Full repository regression suite reserved for Phase 06.

**Checkpoint**: All Backlog backend services, shared Sprint-change operation, ended/started/Closed guards, seed alignment, and HTTP APIs are verified.

---

## Phase 04: Team Backlog UI (Board 5b + v4.1 Visual Fidelity), Drag-and-Drop, Feature Details, Modal Refresh, Glossary Promotion & Playwright Suites

**Purpose**: Activate `/backlog` with Board 5b + Handoff v4.1 visual fidelity (`1440px` baseline; responsive `1024px`/`768px`), `@dnd-kit` drag-and-drop and keyboard/`Move up`/`Move down` reordering, always-visible compact filter bar (`A5`), temporary Ended Sprint sections (`A6`), shared F007 modals with refresh-on-save (`onMutated`), F022 Glossary destination promotion (published when `/backlog` ships), and Playwright visual/E2E/a11y suites (`Constitution Principles II, V & VII`).

- [x] **T016** `[US1, US5]` Build Team Backlog page shell, `OrganizationContext` wiring, `WorkItemModal` `onMutated` hook, F007 browser timezone forwarding, and base Board 5b CSS
  - **Target files/components**: `src/app/backlog/page.tsx`, `src/ui/backlog/TeamBacklogWorkspace.tsx`, `src/ui/backlog/backlog.module.css`, `src/ui/work-items/WorkItemModal.tsx`, `src/ui/work-items/WorkItemPageClient.tsx`, `src/ui/work-items/WorkItemDetailView.tsx`, `src/ui/work-items/NewWorkItemModal.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v4.1.zip → prototype/TeamBacklog.dc.html#L52-L57` and `screenshots/05b-team-backlog.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: loading, populated, empty (no Team/no PI), error/rollback + authoritative refetch on `409`/`404`, advisory Feature/PI mismatch banner, modal open (`WorkItemModal`, `NewWorkItemModal`)
  - **Provenance**: lifted from prototype CSS (adapted into CSS Modules using Azusa design tokens in `globals.css`)
  - **Expected behavior**:
    - Replace `PlaceholderScreen` in `src/app/backlog/page.tsx` with `TeamBacklogWorkspace` (within `AppShell`).
    - Extend `WorkItemModal` and `WorkItemRecord` with an optional `onMutated?: () => void` callback fired after any successful mutation while the modal is open, keeping `onClose` refresh as a fallback so `/backlog` rows and totals refresh immediately on save.
    - Forward the resolved viewer timezone (`savedHomeTimeZone ?? browserTz`, via `X-Azusa-Time-Zone` header or `?tz=`) from F007 browser calls in `NewWorkItemModal`, `WorkItemPageClient`, and `WorkItemDetailView` (`draft-options`, `GET /api/work-items/[id]`, `POST /api/work-items`, `PATCH /api/work-items/[id]`) so F007 pickers and scheduling writes always agree with `/backlog` around midnight even when no home timezone is saved.
    - Render title row (`Team backlog` in `Zen Kaku Gothic New` 28px bold + F022 `GlossaryTerm` where relevant + primary `#1A1B22` `+ Work item` button).
    - Read active Team/PI from `OrganizationContext`, pass the same timezone `OrganizationContext` uses (saved home timezone, else browser IANA `tz`) to `GET /api/backlog` and `POST /api/backlog/move` (never passing a client `today` date on writes), and refresh on Team/PI change, `+ Work item` creation (prefilled `teamId`, unscheduled `sprintId`), or modal mutation/close.
    - Wire `@dnd-kit` `DndContext` with `PointerSensor` (`activationConstraint: { distance: 6 }`) and `KeyboardSensor` (`sortableKeyboardCoordinates`), sending `expectedMutationVersion` and required `expectedAnchorMutationVersion` to `POST /api/backlog/move`. On any error (`400`/`404`/`409`/`503`), roll back optimistic UI immediately, display accessible alert/toast feedback, and on `409 CONFLICT` or `404 NOT_FOUND` (e.g. deleted anchor) immediately refetch authoritative `GET /api/backlog`.
  - **Constraints**: Never restore a stale pre-drag snapshot after `409`; omit Sprint Board/Planning icons (`D3`).
  - **Done when**: Tier 1 geometry checks (`T021`) pass and Tier 2 screenshots are reviewed against Board 5b.

- [x] **T017** **(superseded by Round 1 UAT, D2 retired)** `[P]` `[US4]` Implement always-visible compact `BacklogFilterBar` directly below the title row
  - **Target files/components**: `src/ui/backlog/BacklogFilterBar.tsx`
  - **Expected behavior**:
    - Render compact, always-visible filter bar (`A5`, `D2` — no collapsible toggle) directly below the title row: Search input (by `WI-N` key or title), Type picker (`All`, `Story`, `Bug`), Feature picker (in-scope Features + `No feature`), Owner picker (Team Members + `Unassigned`), State picker (all workflow states, matching across all sections even where State column is hidden), Blocked toggle, and Clear button (visible when any filter is active).
    - Use Azusa custom pickers (`WorkItemSelect` / accessible controls) matching F007 `/work-items` visual language; wrap cleanly without horizontal overflow at `1024px` and `768px`.
  - **Constraints**: Non-destructive filtering only; never alters persisted rank or scheduling.
  - **Validation/test location**: `tests/e2e/backlog.spec.ts` (`T022`), `tests/visual/backlog.spec.ts` (`T021`).
  - **Out-of-scope files/components**: Saved searches or global query builder.

- [x] **T018** `[US1, US3, US4]` Implement `BacklogSectionCard` (Ended Sprints, Current Sprint, Upcoming Sprints, Backlog) — *depends on `T016`*
  - **Target files/components**: `src/ui/backlog/BacklogSectionCard.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v4.1.zip → prototype/TeamBacklog.dc.html#L58-L76, L102-L106` and `screenshots/05b-team-backlog.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: expanded, collapsed, empty, filtered-empty, drag-over target (incoming cross-section drops disabled when `acceptsIncomingMoves === false`, while within-section drag/keyboard/menu reordering stays enabled)
  - **Provenance**: lifted from prototype CSS (CSS Modules + design tokens; `ENDED` pill `#ECE7DF`/`#4E4A44` added per `D7`)
  - **Expected behavior**:
    - White `#FFFFFF` 14px-radius card with collapsible chevron button (`aria-expanded`), Sprint name (15px semibold), scheduled date range (12.5px muted), status pill (`ENDED` `#ECE7DF`/`#4E4A44` per `D7`, `CURRENT` `#FCEFE2`/`#A65307`, `UPCOMING` `#E6EEFB`/`#244FA3`), aggregate flag counters (Ended & Current Sprints: Blocked, Missed target, Aging; Upcoming Sprints: Blocked — shown when > 0 with accessible labels/tooltips), right-aligned mono counts/SP (`11 items · 55 SP`, or `3 of 11 items · 16 of 55 SP` when filtered), optional `SPRINT GOAL` row only when `sprintGoal !== null` (omitted otherwise), and `@dnd-kit` sortable zone (blocking incoming drops from other sections when `acceptsIncomingMoves === false` while keeping within-section reordering active).
    - Empty section message: `"Nothing here. Drag items in from another section."`; filtered-empty message: `"No matching items in this section."`.
    - Omit Sprint Board (F014) and Sprint Planning (F013) header icon buttons (`D3`).
  - **Constraints**: Never fabricate Sprint goals, capacity bars, or commitment totals; Ended Sprints never accept incoming moves from other sections (`A6`).
  - **Done when**: Tier 1 geometry checks (`T021`) pass and Tier 2 screenshots are reviewed against Board 5b.

- [x] **T019** `[US1, US2, US3, US5]` Implement `BacklogItemRow` and `BacklogMoveMenu` with v4.1 Stretch hexagon, flags, Closed/Ended rules, and `Move up`/`Move down` — *depends on `T016`*
  - **Target files/components**: `src/ui/backlog/BacklogItemRow.tsx`, `src/ui/backlog/BacklogMoveMenu.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v4.1.zip → prototype/TeamBacklog.dc.html#L77-L100`, `screenshots/05b-team-backlog.png`, and `AZUSA_HANDOFF_UPDATE_v4.1.md §1.3`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: default, hover, focus-visible, dragging, stretch badge, blocked/aging/missed-target flags, Closed row, carry-over amber tint (when `carryOver.isCarriedOver === true`), `⋯` move menu open
  - **Provenance**: lifted from prototype CSS + v4.1 §1.3 Stretch hexagon (`#F2C230`, ink tilde, 16px) + `Move up`/`Move down` menu items (`D8`)
  - **Expected behavior**:
    - `1440px` 8-column grid (`16px 84px minmax(0, 1fr) 200px 96px 30px 56px 32px`, 44px min-height, `1px solid #F3EFE9` top hairline): dedicated drag-handle button (bound to `@dnd-kit` listeners so title/menu clicks never drag), 4px Category bar + mono `WI-N` key, clickable Title button (opens `WorkItemModal`), inline 16px yellow Stretch hexagon (`#F2C230`, ink tilde, `aria-label` + tooltip) when `commitmentType === 'stretch'`, inline Flags (Ended & Current Sprints: Missed target, Aging, Blocked; Upcoming/Backlog: Blocked only), Feature colour swatch + `F-N Name` (or muted `"No feature"`), State (Ended & Current Sprints only), 24px Owner avatar (when assigned), mono SP (`08 SP` / `—`), and `⋯` menu trigger.
    - `BacklogMoveMenu`:
      - Lists valid in-scope destinations (Current Sprint when not started, Upcoming Sprints, Backlog — **never** Ended Sprints) with current location marked `"Here now"` and disabled.
      - For `Closed` items or items in a started Sprint, omits cross-section Sprint/Backlog destinations (showing only `Move up` / `Move down` within the section).
      - Provides `Move up` and `Move down` actions (`D8`) that move past the adjacent visible row (`before`/`after` anchor) and are disabled at the visible top/bottom of the section. Closes on outside click and `Escape`.
    - Responsive adaptation at `1024px`/`768px` preserves `WI-N`, Title, SP, Stretch/Blocked indicators, and `⋯` menu without horizontal overflow.
  - **Constraints**: Non-colour cues for all flags/badges; no Buffer rows (`D6`).
  - **Done when**: Tier 1 geometry checks (`T021`) pass and Tier 2 screenshots are reviewed against Board 5b + v4.1 §1.3.

- [x] **T020** `[P]` `[US5]` Promote `team-backlog` in F022 Glossary destinations now that `/backlog` is live — *depends on `T016`*
  - **Target files/components**: `src/domain/glossary/destinations.ts`, `tests/unit/glossary-integrity.test.ts`
  - **Expected behavior**: Add `'team-backlog': '/backlog'` to `IMPLEMENTED_DESTINATION_ROUTES`, promote `'team-backlog'` in `GLOSSARY_DESTINATIONS` from `future(...)` to `implemented('team-backlog', 'Team backlog')`, and update `tests/unit/glossary-integrity.test.ts`.
  - **Constraints**: Keep all other future destinations (`sprint-planning`, `sprint-board`, `team-pi-board`, etc.) unchanged.
  - **Validation/test location**: `npx vitest run tests/unit/glossary-integrity.test.ts`.
  - **Out-of-scope files/components**: Glossary UI components.

- [x] **T021** `[US1, US2, US4]` Add Playwright visual geometry & screenshot suite for Board 5b + v4.1 — *depends on `T016, T017, T018, T019`*
  - **Target files/components**: `tests/visual/backlog.spec.ts`
  - **Expected behavior**: Generate Sprint fixture dates relative to the server's `today` anchored to the **Monday of the current week** (keeping Sprint boundaries on weekdays even when tests run on a weekend), and do **not** freeze the browser clock to a different date via `freezeClock` (avoiding header PI vs. Ended/Current/Upcoming disagreement). Verify `/backlog` layout geometry (Ended/Current/Upcoming/Backlog section cards, row heights, 8-column alignment at `1440px`, Stretch hexagon, flag indicators, filter bar, open `⋯` move menu with `Move up`/`Move down`, empty section state) and zero horizontal overflow at `1440px`, `1024px`, and `768px`, capturing Tier 2 frozen-state screenshots for review against `05b-team-backlog.png` + v4.1 §1.3.
  - **Constraints**: Reuse existing Playwright visual harness (`tests/visual/`).
  - **Validation/test location**: `npx playwright test tests/visual/backlog.spec.ts`.
  - **Out-of-scope files/components**: Unrelated visual specs.

- [x] **T022** `[US1, US2, US3, US4, US5]` Add Playwright E2E & `@axe-core/playwright` suite for Team Backlog — *depends on `T016–T020`*
  - **Target files/components**: `tests/e2e/backlog.spec.ts`
  - **Expected behavior**:
    - Exercise all US1–US5 Independent Tests in a real browser (generating Sprint fixture dates relative to the **Monday of the current week** so Sprint boundaries stay on weekdays and never drift past hardcoded 2027 dates): navigation via **Sprint → Team backlog**, Team/PI context switching, Ended/Current/Upcoming/Backlog grouping (Ended Sprint disappearing when last open item is closed or moved out, within-section drag/keyboard/`Move up`/`Move down` working inside Ended Sprints while incoming drops are rejected, other-PI exclusion, Closed visibility, Removed exclusion), drag-and-drop and keyboard/`Move up`/`Move down` reordering persisting across reload (leaving SP/State/Owner/Stretch intact), cross-section drag & `⋯` move (verifying Stretch auto-reset + single visible History entry, Backlog `pi_id` preservation, Ended Sprints absent from `⋯` and rejecting incoming drops, Closed-item menu omitting destinations and refusing cross-section drop with reopen message, collapsed/empty drop targets, authoritative refetch after `409 CONFLICT` or deleted-anchor `404 NOT_FOUND` when server order differs from pre-drag snapshot), always-visible filter bar combinations + State filter across sections + filtered `Move up`/`Move down` and drag safety, `+ Work item` bottom-append creation + ended Sprints absent from both create and modal Sprint selectors, row-title `WorkItemModal` refreshing `/backlog` immediately on save (while modal is still open) + bottom-append on modal Sprint change, browser-vs-server date-boundary parity (using a browser timezone whose calendar date differs from the server's with no saved home timezone, verifying `/backlog` and F007 create/modal pickers & writes agree on ended Sprints), F022 Glossary `/glossary` `team-backlog` link, and `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px`.
  - **Constraints**: Deterministic test data; clean up created fixtures.
  - **Validation/test location**: `npx playwright test tests/e2e/backlog.spec.ts`.
  - **Out-of-scope files/components**: F009/F013/F014 routes.

- [x] **T023** Phase Verification — UI, Visual, Glossary & E2E checks — *depends on `T020, T021, T022`*
  - **Expected behavior**: Run focused Backlog Playwright visual & E2E suites, Glossary integrity test, lint, and typecheck.
  - **Validation/test location**: `npx vitest run tests/unit/glossary-integrity.test.ts`, `npx playwright test tests/visual/backlog.spec.ts tests/e2e/backlog.spec.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run `npx vitest run tests/unit/glossary-integrity.test.ts`, `npx playwright test tests/visual/backlog.spec.ts tests/e2e/backlog.spec.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: Board 5b + v4.1 geometry, Glossary destination promotion, `@axe-core/playwright` zero-violation checks (`1440px`, `1024px`, `768px`), and all Backlog E2E journeys pass.
- **Deferred verification**: Full repository regression suite reserved for Phase 06.

**Checkpoint**: `/backlog` UI, drag-and-drop, filter bar, Ended Sprint sections, shared F007 modal refresh, F022 Glossary promotion, visual geometry, and E2E flows are verified.

---

## Phase 05: Release Prep (MANDATORY)

**Purpose**: Synchronize release version (`0.11.0`) and update all affected living documentation per Constitution Principle VI and the Definition of Done.

- [x] **T024** `[US6]` Synchronize application version to `0.11.0`
  - **Target files/components**: `package.json`, `package-lock.json` (root `version`), `src/persistence/version.ts` (and any version-pinning integration tests if asserting `0.10.0`)
  - **Expected behavior**: Bump `APP_VERSION`, `package.json` `version`, and root `package-lock.json` `version` from `0.10.0` to `0.11.0`.
  - **Constraints**: Keep in-app `/api/about` metadata consistent via `APP_VERSION`.

- [x] **T025** `[US6]` Add `CHANGELOG.md` entry for `0.11.0` (F008 Team Backlog)
  - **Target files/components**: `CHANGELOG.md`
  - **Expected behavior**: Document F008 additions (ranked `/backlog` workspace, migration `0011`, gap-spaced Team-scoped `backlog_rank`, shared Sprint-change Stretch auto-reset, temporary Ended Sprint sections + ended-Sprint guard, Team-scoped started-Sprint guard, always-visible filter bar, `@dnd-kit` drag-and-drop + keyboard/`Move up`/`Move down`, F022 Glossary `team-backlog` promotion).

- [x] **T026** `[P]` `[US6]` Update domain model, data dictionary, architecture overview, and add ADR `0010-team-backlog.md`
  - **Target files/components**: `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0010-team-backlog.md`
  - **Expected behavior**: Document `work_items.backlog_rank`, gap-spaced ranking & raw-SQL Team-locked rebalancing, shared Sprint-change Stretch auto-reset (`v4.1 §1.1–§1.2`), temporary Ended Sprint sections & ended-Sprint guard (`A6`), Team-scoped started-Sprint guard (`A3`), bottom-append insertion across all entry points (`A4`, `A7`), F015 carry-over read-model contract, and update version `0.11.0` / migration `0011` in `overview.md`.

- [x] **T027** `[P]` `[US6]` Update `docs/REPO_MAP.md`, `README.md`, and `docs/operations/database-and-recovery.md`
  - **Target files/components**: `docs/REPO_MAP.md`, `README.md`, `docs/operations/database-and-recovery.md`
  - **Expected behavior**: Add F008 Team Backlog module map (`src/domain/backlog/`, `src/application/backlog/`, `src/app/api/backlog/`, `src/app/backlog/`, `src/ui/backlog/`, migration `0011`), update current feature list in `README.md`, and note migration `0011` in `database-and-recovery.md` if migration list is tracked there.

- [x] **T028** `[US6]` Synchronize `docs/feature-roadmap.md` status for F008
  - **Target files/components**: `docs/feature-roadmap.md`
  - **Expected behavior**: Update F008 status to reflect implemented / pending operator UAT.
  - **Constraints**: **Do NOT check the F008 completion checkbox before explicit operator UAT acceptance.**

- [x] **T029** `[US6]` Run Release Prep sanity checks — *depends on `T024–T028`*
  - **Expected behavior**: Verify version consistency across `package.json`, `package-lock.json`, and `src/persistence/version.ts`; verify zero stale references; run `npx vitest run tests/unit/docs-completeness.test.ts`.

### Phase Verification
- [x] Run `npx vitest run tests/unit/docs-completeness.test.ts` and inspect `git diff` across docs/version files.
- **Expected result**: Version `0.11.0` is synchronized everywhere and all living documentation passes completeness checks without premature roadmap completion.

**Checkpoint**: Release metadata and affected documentation are synchronized.

---

## Phase 06: Feature Verification (MANDATORY)

**Purpose**: Execute full final verification against the completed F008 candidate AFTER Release Prep using `scripts/prompts/agent-07-feature-verification.md`.

- [x] **T030** `[US1–US6]` Execute all standard quality gates
  - **Commands**: `npm run test:run`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build`
  - **Expected result**: All 5 commands exit `0` with zero failures.

- [x] **T031** `[US6]` Verify migration `0010 → 0011` and `db:backup`/`db:restore` recovery
  - **Expected result**: `tests/integration/backlog-migration-backup.test.ts` and full integration suite pass on real PGlite, verifying deterministic `backlog_rank` backfill, `UNIQUE (team_id, backlog_rank)`, and full backup/restore round-trip.

- [x] **T032** `[US1, US2, US4]` Execute full visual regression suite and review Tier 2 screenshots
  - **Commands**: `npm run test:visual`
  - **Expected result**: All visual specs pass; Tier 2 screenshots of `/backlog` at `1440px` reviewed against `screenshots/05b-team-backlog.png` + v4.1 §1.3 (confirming documented deviations `D1–D8`).

- [x] **T033** `[US1–US5]` Execute full E2E and accessibility suite
  - **Commands**: `npm run test:e2e`
  - **Expected result**: All E2E specs and `@axe-core/playwright` checks (`1440px`, `1024px`, `768px`) pass with zero violations.

- [x] **T034** `[US1–US6]` Perform real-browser walkthrough of US1–US6 Independent Tests
  - **Expected result**: Verified in real browser: Ended/Current/Upcoming/Backlog grouping (Ended Sprint disappearing when last open item is closed/moved out), Team/PI switching, drag-and-drop & keyboard/`Move up`/`Move down` reorder, cross-section move + Stretch auto-reset + single visible History entry + Backlog `pi_id` preservation + Closed-item rules + `409` refetch, always-visible filter bar & filtered reorder safety, empty/loading/error states, non-color status indicators, `+ Work item` bottom-append + ended-Sprint selector exclusion, F007 `WorkItemModal` refresh-on-save + modal Sprint bottom-append, and `/glossary` `team-backlog` link.

- [x] **T035** `[US6]` Populate `## Verification Record` below with exact date, branch, verified source commit SHA, working-tree status, command results, and any residual risks.

- [x] **T036** `[US1–US6]` Prepare concise Operator UAT checklist from US1–US6 Independent Tests and hand off for explicit operator acceptance (keep roadmap checkbox unchecked until operator accepts).

**Checkpoint**: All mandatory verification requirements pass and are recorded; feature is ready for Operator UAT.

---

## Verification Record

### Round 1 UAT and PR #17 follow-up

- Status: PASS on `008-team-backlog` at verified source SHA `c861e53c6073007dc4d71578859a5ba47a16654f` (2026-12-19 local).
- [CI run 50346038695](https://github.com/reso830/Project_Azusa/actions/runs/50346038695) passed lint, formatting, type checking, all 383 tests across 58 files, production build, 43 E2E tests and 39 visual tests.
- Local Chromium passed both shell navigation checks and the Board 5b layout test (3/3). Tier 2 comparison with the v4.1 handoff at 1440px confirmed the heading leads directly into ranked sections, with the PI selector, linked Feature labels and section icons. The fixture includes an Ended section and no saved Sprint Goal. Columns scale at 2560px and geometry checks passed at 1024px and 768px. The 768px full-page screenshot captured the sticky header over part of the first section after scrolling, limiting visual comparison there.

- `160ea60` removed the filter bar, restored disabled section controls, added linked Feature details, proportional columns, destination notes and transient move feedback. Work items gained streamlined actions and tags, corrected tooltip dismissal and full-page navigation without the extra breadcrumb. Glossary links now scroll the list to the selected term.
- The operator confirmed all Round 1 issues were addressed and reported no further Round 2 findings. Sprint Goal creation remains deferred.
- **Operator UAT** (2026-12-19): The operator confirmed F008 passes UAT. F008 is accepted for Azusa 0.11.0.
- [Run 50340456460](https://github.com/reso830/Project_Azusa/actions/runs/50340456460) on `b4fcb3c` failed because the shell expected the retired filter bar. Both shell suites now assert its absence and still require the creation control and implemented screen.

### Earlier Phase 06 verification summary

- Status: PASS
- Feature: F008 — Team Backlog
- Branch: `008-team-backlog`
- Verified source SHA: `1829215b927ccf3a1485d527c5bd5cf4664cf0ac` (full CI green in [run 50257853478](https://github.com/reso830/Project_Azusa/actions/runs/50257853478); prior local Phase 06 pass on `3167a8389766864d7e8de536560611208722532f`)
- Verification date: `2026-12-18`
- Working-tree status: Clean at verification start (only `specs/008-team-backlog/tasks.md` updated after verification to record `PASS`)

### Quality Gates

| Check | Result | Notes |
|---|---|---|
| Unit/domain tests (`npm run test:run`) | PASS | `58/58` files (`382/382` tests) passed on `2655617` (`57/58` in sandbox; `tests/integration/lock-alias.test.ts` `3/3` passed outside Windows sandbox symlink restriction); only `tests/visual/work-items.spec.ts` and `playwright.config.ts` changed between `2655617` and `3167a83` |
| Lint (`npm run lint`) | PASS | Exit `0` on `3167a83` |
| Formatting (`npm run format:check`) | PASS | Exit `0` on `3167a83` |
| Type checking (`npm run typecheck`) | PASS | Exit `0` on `3167a83` |
| Production build (`npm run build`) | PASS | Exit `0` on `2655617` (all 36 routes including `/backlog`, `/api/backlog`, `/api/backlog/move`; no `src/` changes in `d560b66` or `3167a83`) |
| Integration (`tests/integration/backlog-*.test.ts`) | PASS | Included in `test:run`; `backlog-service.test.ts`, `backlog-api.test.ts`, `backlog-migration-backup.test.ts` all passed |
| Visual (`npm run test:visual`) | PASS | `39/39` passed locally on `3167a83` (`tests/visual/backlog.spec.ts` + Tier 2 screenshots at `1440px`/`768px`/menu reviewed against `screenshots/05b-team-backlog.png` + v4.1 §1.3, confirming `D1–D8`); passed in [CI run 50240903341](https://github.com/reso830/Project_Azusa/actions/runs/50240903341) on `89d0ba2` and [CI run 50257853478](https://github.com/reso830/Project_Azusa/actions/runs/50257853478) on `1829215` |
| E2E (`npm run test:e2e`) | PASS | `43/43` passed locally on `2655617`; passed in [CI run 50240903341](https://github.com/reso830/Project_Azusa/actions/runs/50240903341) on `89d0ba2` and [CI run 50257853478](https://github.com/reso830/Project_Azusa/actions/runs/50257853478) on `1829215`, including Backlog Axe coverage at all three widths and lifecycle timezone regressions |
| Browser walkthrough | PASS (headless real-Chromium) | US1–US6 Independent Tests verified in real Chromium via `tests/e2e/backlog.spec.ts`, Tier 2 visual screenshots, and a headless Chromium walkthrough against the production build (`0` console/page errors); interactive host Chrome DevTools attach was unavailable (`DevToolsActivePort` not enabled) and is covered in the Operator UAT checklist |

### Additional Verification

| Workflow | Result | Evidence / Notes |
|---|---|---|
| Migration (`0010 → 0011`) | PASS | `tests/integration/backlog-migration-backup.test.ts` verified deterministic `backlog_rank` backfill and `UNIQUE (team_id, backlog_rank)` on real PGlite |
| Backup and recovery (`db:backup` / `db:restore`) | PASS | `tests/integration/backlog-migration-backup.test.ts` verified full CLI backup and restore round-trip |
| Golden fixtures | N/A | F008 does not modify capacity or reporting engines |
| Accessibility (`@axe-core/playwright` 1440/1024/768) | PASS | `tests/e2e/backlog.spec.ts:497` (`no axe violations at supported viewport widths`) passed with zero violations |

### Known Failures and Residual Risks

- **Windows sandbox symlink restriction (env-only)**: `tests/integration/lock-alias.test.ts` fails inside the Windows sandbox with `EPERM: operation not permitted, symlink` and passes (`3/3`) outside the sandbox.
- **Interactive Chrome DevTools attach unavailable (env-only)**: The browser subagent could not attach to host Chrome (`ENOENT: DevToolsActivePort`); US1–US6 real-browser coverage was verified via Playwright Chromium E2E + Tier 2 screenshots and is included in the Operator UAT checklist below.

### Skipped Checks

- **Interactive Chrome DevTools session (`T034` manual attach)**: Unavailable because host Chrome remote debugging (`DevToolsActivePort`) is not enabled; compensated by full real-Chromium Playwright E2E (`43/43`) and Tier 2 visual screenshot review (`39/39`), with live interactive checks in Operator UAT.

### Historical remediation follow-up (2026-12-18, superseded by PASS on `3167a83`)

- Base source: `2a852d1ea4bbc7b18478f796b96389eb1e9a233f` on `008-team-backlog`. The corrections below were exercised in the uncommitted working tree following the failed verification. The original commit's verification record above is retained.
- **Addressed — T030**: Formatted `src/ui/backlog/backlog.module.css`. `npm run format:check`, `npm run lint`, and `npm run typecheck` exited 0. The prior unit/integration and production-build passes remain recorded against the base SHA.
- **Addressed — T032**: Updated the shell-fidelity destination test to assert the implemented Backlog filters and creation control. Allowed bounded cold-navigation/data-loading waits on the Calendar and Work Item visual paths. All three previously failing visual tests passed in the full browser rerun (39 visual tests, no failure artifacts).
- **Addressed — T033**: Updated keyboard-only shell navigation to assert the implemented Backlog controls. Allowed a bounded wait for the Capacity member row. The delayed Preferences startup test now holds every matching initial request until navigation completes, including duplicate reads during development remounts. All three previously failing E2E tests passed in the full browser rerun (43 E2E tests, no failure artifacts). The Backlog Axe test passed at all three supported widths.
- **Browser rerun evidence**: `npx playwright test --project=visual --project=e2e --workers=1 --reporter=list` ran both complete projects on a shared isolated server. The runner reached and reported success for test 82 of 82, with no `error-context.md` failure artifacts. The process stalled during teardown and was interrupted after the test results, so a normal process exit and final aggregate summary were not obtained. Development-server Fast Refresh and listener warnings were observed.
- **Resolution**: Subsequent commits recorded the corrections and completed the formal Phase 06 gates above. Operator UAT remains pending.

### Historical second remediation follow-up (2026-12-18, superseded by PASS on `3167a83`)

- Base source: `265561771d3cc1dd746736314d583d8892b3a10b` on `008-team-backlog`. The latest formal verification passed T030, T031, and T033 and isolated the remaining T032 failure to Work Item modal loading.
- **Addressed — T032**: Set the `Work item details` heading readiness assertion in `tests/visual/work-items.spec.ts` to a 20-second timeout, matching the existing full-page Work Item assertion. The test continues to require the actual content before taking screenshots.
- `npm run test:visual -- --workers=1 --reporter=list` reported all 39 visual tests passed, including the previously failing Work Item spec at 1440px, 1024px, and 768px (1.0 minute). No failure artifacts were produced. The runner stalled after reporting the last test success and was interrupted during teardown, so its normal exit status is unverified.
- `npx prettier --check tests/visual/work-items.spec.ts` and `git diff --check` passed. The correction was committed in `d560b66`; Phase 06 verification was completed on `3167a83` and documented above.

### PR #17 review follow-up

- The lifecycle timezone review finding was committed in `1829215b927ccf3a1485d527c5bd5cf4664cf0ac`. All seven detail-returning lifecycle routes and their F007 browser callers forward the validated viewer timezone so returned Sprint picker options use the same server-derived calendar day as the initial detail read. The midnight-boundary API regression covers Close, Reopen, Remove, Restore, Duplicate, Change type, and Team transfer, including conflicting or invalid timezone inputs.
- Full CI on `1829215` passed in [CI run 50257853478](https://github.com/reso830/Project_Azusa/actions/runs/50257853478): both `Lint, typecheck, test, build` and `Playwright (e2e + visual)` completed with `SUCCESS`, covering the extended browser timezone journey, Axe checks, and all visual/E2E suites cleanly without teardown interruption.
- The earlier remediation notes are historical and superseded by the recorded Phase 06 PASS and passing CI run `50257853478` on `1829215`. The release documentation reflects completed verification and pending operator UAT. The optional drag-and-drop optimism suggestion is deferred; moves retain the authoritative server order and refetch on conflicts, as required by FR-005.
- UAT mock data (`npm run db:seed`, development-only; no `src/` change): the seed now creates 47 work items across all three Teams, with five more members and Sprints in PI 2 and the Platform ART. It covers Ended, Current, Upcoming and Backlog sections and the Blocked, Aging, Missed target and Stretch flags. To show Aging, it shifts a few mock timestamps back with SQL. `tests/integration/seed-mock-data.test.ts` passed, along with typecheck and lint on the changed files. Sprint goals are not seeded because no schema field exists before F013.
