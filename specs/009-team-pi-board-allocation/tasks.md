# Tasks: Team PI Board & Allocation (F009)

**Branch**: `009-team-pi-board-allocation` | **Date**: 2026-12-19  
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Data Model**: [data-model.md](./data-model.md) · **Contracts**: [contracts/api.md](./contracts/api.md) · **Research**: [research.md](./research.md) · **Quickstart**: [quickstart.md](./quickstart.md)

## Conventions

- **Status legend**: `[x]` done · `[ ]` pending · `[~]` skipped (with justification)
- **Parallel marker**: `[P]` indicates tasks touching distinct files with no shared edits that can run in parallel within the same phase
- **Phase dependencies**: `01 → 02 → 03 → 04 → Release Prep (05) → Feature Verification (06)` (every phase is additive and leaves the working tree coherent)
- **Project commands**: `npm run test:run` · `npm run lint` · `npm run format:check` · `npm run typecheck` · `npm run build` · `npm run test:visual` · `npm run test:e2e` · `npm run glossary:formulas` · `npm run db:migrate` · `npm run db:backup` · `npm run db:restore` · `npm run db:seed`

## Phase Summary

| Phase | Focus | Task IDs | User Stories |
|---|---|---|---|
| **01** | Setup (`@xyflow/react` + Feasibility Spike) & Pure F009 Domain Rules + Unit Tests | `T001–T006` | `US1, US2, US3, US4, US6` |
| **02** | Persistence Schema, Additive Migration `0012`, Placement/Planned-SP Stores & Migration/Backup Tests | `T007–T011` | `US2, US4, US5, US6, US7` |
| **03** | Transactional Services, Shared Sprint-Change & Invalidation Hooks, HTTP APIs, Seed Data & Integration/Contract Tests | `T012–T019` | `US1, US2, US3, US4, US5, US6, US7` |
| **04** | v5.0 Icons & UI: Team PI Board (`/`), Capacity Planner Board 3 (`/capacity`), Feature Page (`/features/[id]`), Glossary Promotion & Playwright Suites | `T020–T029` | `US1, US2, US3, US4, US5, US6, US7` |
| **05** | Release Prep (Version Sync `0.12.0` & Living Documentation) | `T030–T035` | `US7` |
| **06** | Feature Verification (Full Quality Gates, Real-Browser Walkthrough & UAT Handoff) | `T036–T042` | `US1, US2, US3, US4, US5, US6, US7` |

---

## Phase 01: Setup (`@xyflow/react` + Feasibility Spike) & Pure F009 Domain Rules + Unit Tests

**Purpose**: Install `@xyflow/react`, validate its bounded-canvas feasibility spike against F009's frozen-header/zoom/freehand requirements (`SR-001`, Brief §17.1), and establish all pure TypeScript/Zod domain rules under `src/domain/pi-board/` and `src/domain/registry/feature-rollup.ts` with deterministic unit tests (`Constitution Principles III, IV & V`).

- [x] **T001** `[US1, US2, US3]` Install `@xyflow/react` and execute bounded feasibility spike
  - **Target files/components**: `package.json`, `package-lock.json`, `specs/009-team-pi-board-allocation/research.md` (record spike verdict)
  - **Expected behavior**: Install MIT-licensed `@xyflow/react` (v12, React 19 compatible, local-only) and verify via a focused spike that controlled bounded-canvas mode (`panOnDrag={false}`, `zoomOnScroll={false}`, `nodeDragThreshold={4}`, `minZoom={0.2}` allowing `Fit < 50%` at `1024px` or 6+ Sprints, explicit `width`/`height` + `viewport={{ x: 0, y: 0, zoom }}`) works cleanly under Next 16 webpack (`npm run build`) with custom compact (`zoom < 0.7`) / full (`zoom >= 0.7`) card nodes (`nodrag` interactive children), sticky `58px` Sprint headers and `44px` rotated Project labels, vertical-only Feature bar clamping, and Playwright pointer drags. Record pass/fallback decision in `research.md`.
  - **Constraints**: Local-only MIT dependency; keep `@dnd-kit` for Team Backlog and future Sprint Board; do not leave throwaway spike files in `src/`.
  - **Validation/test location**: `npm run typecheck` and `npm run build` exit `0`; spike verdict documented in `research.md`.
  - **Out-of-scope files/components**: Full board UI (`Phase 04`).

- [x] **T002** `[P]` `[US1, US2, US4]` Implement pure PI Board fence math, auto-placement/lane clamping, and Buffer defaults/load helpers
  - **Target files/components**: `src/domain/pi-board/fence.ts`, `src/domain/pi-board/layout.ts`, `src/domain/pi-board/buffers.ts`
  - **Expected behavior**:
    - `fence.ts`: Export geometry constants (`SPRINT_COL_WIDTH = 530`, `CARD_WIDTH = 232`, `CARD_HEIGHT = 126`, `BLOCKED_EXTRA_HEIGHT = 36`, `STRETCH_OVERLAP_RATIO = 0.25`), column-relative ↔ board-absolute conversion helpers (`toBoardX`, `toColumnRelativeX` per `M3`), `normalizeCommittedColumnX(xPx)` (clamping column-relative `x_px` into `[0, SPRINT_COL_WIDTH - CARD_WIDTH] = 0..298` whenever a disallowed-fence drag falls back to a Committed move/reposition so preview, save, and reload satisfy pure server geometry checks while preserving existing Stretch placements), pure `classifyBoardGeometryX(boardX, sprintCount, subjectType)` (read-time validity & same-state repositioning, never applying Ended-Sprint rules per `M2`), and `classifyBoardDrop(boardX, sprints, subjectType, sourceSprint)` (enforcing `A5` Ended-Sprint source/destination & PI final-Sprint Stretch rules on drop and returning normalized `xPx` on disallowed-fence Committed fallbacks while rejecting Ended-majority drops).
    - `layout.ts`: Export deterministic `autoPlaceCardsInLane(...)` checking **all intersecting rectangles across the entire Project lane** (including adjacent-column protruding Stretch rectangles per Codex Major #4), placing Committed/Buffer cards in the first open 2-column slot and Stretch Work Items straddling their owning Sprint's right fence (`xRel = 414`, or inside the column when in the PI's final Sprint per `M2`), `computeLaneMinHeightPx(cardsInLane)` (accounting for Blocked `+36px` height and padding), `computeEffectiveLaneHeightPx(savedHeightPx, minHeightPx)`, `clampLaneRelativeY(yPx, cardHeight, laneHeight)`, and `isWorkItemPlacementValid(placement, item, sprints)` (using pure `classifyBoardGeometryX` per `M2`).
    - `buffers.ts`: Export `defaultBufferTitleForCategory(category)` (mapping SW maintenance → `"Bugfix buffer"`, Feature development → `"Feature buffer"`, Enablers → `"Enabler buffer"`, Technical debt → `"Tech debt buffer"`, Estimations → `"Estimation buffer"`, fallback `"<Category> buffer"`), and pure Sprint planned-SP breakdown helper summing `committedWorkItemSp + bufferSp` (base) and `stretchWorkItemSp` cleanly.
  - **Constraints**: Pure TypeScript only; zero React/Next/DB imports; no grid snapping; no StorySlices.
  - **Validation/test location**: `tests/unit/pi-board-domain.test.ts` (`T005`).
  - **Out-of-scope files/components**: Persistence/SQL (`Phase 02`).

- [x] **T003** `[P]` `[US3, US4, US6]` Implement pure live Load Plan Checks and authoritative Feature Status roll-up / derived Sprint spans
  - **Target files/components**: `src/domain/pi-board/plan-checks.ts`, `src/domain/registry/feature-rollup.ts`
  - **Expected behavior**:
    - `plan-checks.ts`: Implement `evaluateBoardPlanChecks(sprints)` reusing F004's `calculateLoad(plannedSp, forecastSp)` (`src/domain/capacity/load.ts`). Flag `<85%` (`"<Sprint> is underutilized at <X>% of capacity (below 85%)."`) and `>115%` (`"<Sprint> is overloaded at <X>% of capacity (above 115%)."`), formatting load with one decimal place near boundary thresholds (`84.5 ≤ loadPct < 85` or `115 < loadPct < 115.5`) so `84.6%` never rounds to `"85% (below 85%)"`. Handle `forecastSp === null` (`load === null` → zero Load issues per `m5`) and `forecastSp === 0` safely (`0/0` → no issue; `N/0` → overloaded issue without `Infinity%`). Structure the issue union type cleanly so F010 can add `order` and `cross_team` without redesign.
    - `feature-rollup.ts`: Implement `deriveFeatureStatus(activeWorkItems)` enforcing the exact `A3` roll-up rule (empty → `'not_started'`, all `'waiting'` → `'not_started'`, any `'active'` OR mixed `'done'` + `'waiting'` → `'in_progress'`, all `'done'` (≥1) → `'done'`; `Removed` always excluded), `computeFeatureProgress(activeWorkItems, piSprints)` (`totalSp`, `doneSp`, `inProgressSp`, `notStartedSp`, story counts, per-Sprint tiles), and `deriveFeatureSprintSpan(activeWorkItems, piSprints)` (`A4` earliest-to-latest scheduled Sprint index within the selected PI, or `null` when unscheduled in that PI).
  - **Constraints**: Pure TypeScript; reuse F004 `calculateLoad` (never duplicate load thresholds); never store derived spans or status.
  - **Validation/test location**: `tests/unit/pi-board-domain.test.ts` & `tests/unit/feature-rollup.test.ts` (`T005`).
  - **Out-of-scope files/components**: F010 Order/Cross-team dependency checks.

- [x] **T004** `[US1–US6]` Create strict Zod schemas, read-model contracts, and registry schema extensions — *depends on `T002, T003`*
  - **Target files/components**: `src/domain/pi-board/schemas.ts`, `src/domain/pi-board/read-models.ts`, `src/domain/pi-board/index.ts`, `src/domain/registry/schemas.ts`
  - **Expected behavior**:
    - `src/domain/pi-board/schemas.ts`: Strict Zod schemas matching `contracts/api.md` for `GetPiBoardQuerySchema`, `SaveBoardPlacementSchema` (column-relative `xPx` in `-232..1000`), `SaveLaneHeightSchema`, `DropBoardWorkItemSchema` (`action: 'move' | 'make_stretch' | 'commit'`, `expectedMutationVersion`, column-relative `xPx`), `CreateBufferSchema`, `UpdateBufferSchema` (strictly excluding `iterationId`, requiring `expectedMutationVersion`), `MoveBufferSprintSchema` (requiring `expectedMutationVersion` and column-relative `xPx`), and `DeleteBufferQuerySchema` (requiring `expectedMutationVersion`).
    - `src/domain/pi-board/read-models.ts` & `index.ts`: Export typed `TeamPiBoardView`, `PiBoardSprintColumn` (nullable `forecastSp` and `load`), `PiBoardLane` (`laneKey`, nullable `projectId`, `isFallbackBufferLane` for `'__team_buffers__'`), `PiBoardWorkItemCard`, `PiBoardBufferCard`, `PiBoardFeatureBar`, `BoardPlanCheckIssue`, and mutation result types.
    - `src/domain/registry/schemas.ts`: Add `CreateFeatureCommentSchema`, `FeatureImpactQuerySchema`, and optional `expectedImpactPreviewRevision` (SHA-256 hex string) on `UpdateFeatureSchema` (backward-compatible with F006/F007 callers, and explicitly excluded from `UpdateFeatureSchema`'s `hasChanges` refinement so a payload containing only `expectedImpactPreviewRevision` without any Feature field is rejected with `400`).
  - **Constraints**: Strict object parsing; zero `any`; never accept client-supplied `today` or `actor`.
  - **Validation/test location**: `tests/unit/pi-board-domain.test.ts` & `tests/unit/feature-rollup.test.ts` (`T005`).
  - **Out-of-scope files/components**: API route handlers (`Phase 03`).

- [x] **T005** `[P]` `[US1–US4, US6]` Add comprehensive pure domain unit tests — *depends on `T002, T003, T004`*
  - **Target files/components**: `tests/unit/pi-board-domain.test.ts`, `tests/unit/feature-rollup.test.ts`
  - **Expected behavior**:
    - `pi-board-domain.test.ts`: Test pure `classifyBoardGeometryX` vs. `classifyBoardDrop` overlap boundaries (`24.9%` vs. `25.0%` vs. `75.0%`, tie-break, Ended source/left/right exclusions, Ended/current fence majority-on-current-side `normalizeCommittedColumnX` clamping into `0..298` vs. Ended-majority rejection, PI final Sprint exclusion + clamping, Stretch card retaining validity when its Sprint ends, Buffer never-Stretch), column-relative ↔ board-absolute coordinate conversion (`M3`), auto-placement (Committed inside column, Stretch straddling right fence or inside final Sprint, lane-wide collision avoidance with protruding adjacent-column Stretch rectangles), Blocked `+36px` lane min-height clamping, Buffer default titles, Planned SP aggregation (`Committed + Stretch + Buffer`), Load Plan Checks (`<85%`, `84.6%` 1-decimal formatting, `85%`, `115%`, `115.4%`, `>115%`, `forecastSp === null`, `0/0`, `N/0`), and Zod schema validation/rejections (including `UpdateBufferSchema` rejecting `iterationId`, `DeleteBufferQuerySchema` requiring `expectedMutationVersion`, and `UpdateFeatureSchema` rejecting a payload containing only `expectedImpactPreviewRevision`).
    - `feature-rollup.test.ts`: Test all 5 `A3` Feature roll-up states (empty, all Waiting, mixed Done+Waiting, any Active, all Done), `Removed` Story exclusion, unset SP (`null` → `0`), unscheduled Story inclusion in Feature SP/progress (`A4`), cross-PI Story handling in derived Sprint span, and per-Sprint tile aggregation.
  - **Constraints**: Pure Vitest tests; zero DB/browser dependencies.
  - **Validation/test location**: `npx vitest run tests/unit/pi-board-domain.test.ts tests/unit/feature-rollup.test.ts`.
  - **Out-of-scope files/components**: PGlite integration tests (`Phases 02–03`).

- [x] **T006** Phase Verification — Spike, Domain Rules & Unit Tests — *depends on `T001–T005`*
  - **Validation/test location**: `npx vitest run tests/unit/pi-board-domain.test.ts tests/unit/feature-rollup.test.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run `npx vitest run tests/unit/pi-board-domain.test.ts tests/unit/feature-rollup.test.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: React Flow spike verdict is recorded in `research.md`, all pure F009 domain & Feature roll-up unit tests pass, and lint/typecheck exit `0`.
- **Deferred verification**: Full repository regression suite reserved for Phase 06.

**Verified 2026-12-19** — 14 focused tests passed, plus 14 existing registry tests. Typecheck, lint, scoped Prettier checks, production build and the isolated React Flow spike passed. See [research.md](./research.md) for pointer measurements.

**Review follow-up** — All 18 focused tests and 14 registry tests passed after adding coverage for board bounds, fractional pointer coordinates, fallback lane heights and blank Buffer notes.

**Checkpoint**: `@xyflow/react` feasibility is confirmed and all pure PI Board, Buffer, Plan Checks, and Feature roll-up domain rules are verified.

---

## Phase 02: Persistence Schema, Additive Migration `0012`, Placement/Planned-SP Stores & Migration/Backup Tests

**Purpose**: Add the six F009 tables via additive migration `0012_team_pi_board_allocation.sql`, implement the reusable board-placement invalidation store and shared Planned SP query helper, and verify `0011 → 0012` upgrade and `db:backup`/`db:restore` round-trips on real PGlite (`Constitution Principle IV`).

- [x] **T007** `[US2, US4, US6, US7]` Define Drizzle schemas for PI Board layouts, Buffers, Feature comments, and Feature history
  - **Target files/components**: `src/persistence/schema/pi-board.ts`, `src/persistence/schema/registry.ts`, `src/persistence/schema/index.ts`
  - **Expected behavior**:
    - `pi-board.ts`: Define `boardInstances` (**`ON DELETE CASCADE`** on `train_id`, `team_id`, `pi_id` per `M4`), `boardPlacements` (column-relative `x_px` with `CHECK (x_px >= -232 AND x_px <= 1000)` per `M3`), `boardLaneLayouts`, and `buffers` (`ON DELETE RESTRICT` on parent FKs; **no `project_id`**, `work_item_key`, `state_id`, `feature_id`, `backlog_rank`, or `commitment_type`) matching `data-model.md §§2.1–2.4`.
    - `registry.ts`: Add `featureComments` and `featureHistoryEvents` matching `data-model.md §§2.5–2.6` with `ON DELETE CASCADE` on `feature_id`.
    - `index.ts`: Export `./pi-board`.
  - **Constraints**: Preserve all existing F001–F008 tables unchanged; use `auditColumns()` consistently.
  - **Validation/test location**: `npm run typecheck` and `tests/integration/pi-board-migration-backup.test.ts` (`T010`).
  - **Out-of-scope files/components**: Commitment/PlanVersion tables (`F012`/`F013`).

- [x] **T008** `[US7]` Author additive migration `0012_team_pi_board_allocation.sql` and update Drizzle journal/snapshot — *depends on `T007`*
  - **Target files/components**: `src/persistence/migrations/0012_team_pi_board_allocation.sql`, `src/persistence/migrations/meta/_journal.json`, `src/persistence/migrations/meta/0012_snapshot.json`
  - **Expected behavior**: Write clean additive SQL creating the six tables and all CHECK/FK/UNIQUE/index constraints matching `T007`; append entry `12` (`0012_team_pi_board_allocation`) to `meta/_journal.json`; generate `meta/0012_snapshot.json`.
  - **Constraints**: Zero modification to prior migrations `0000–0011`; zero data loss on upgrade from `0011_team_backlog_ranking.sql`.
  - **Validation/test location**: `tests/integration/pi-board-migration-backup.test.ts` (`T010`).
  - **Out-of-scope files/components**: Seed mock data (`T016`).

- [x] **T009** `[P]` `[US2, US4, US5]` Implement `placement-store.ts` and shared `planned-sp.ts` persistence helpers — *depends on `T007`*
  - **Target files/components**: `src/application/pi-board/placement-store.ts`, `src/application/pi-board/planned-sp.ts`
  - **Expected behavior**:
    - `placement-store.ts`: Export transactional helpers `getOrCreateBoardInstance(tx, { viewType, trainId, teamId, piId }, actor)`, `materializeUnplacedBoardSubjectsInTx(tx, boardInstanceId, unplacedPlacements, actor)` (`M1`), `upsertBoardPlacement(tx, { boardInstanceId, subjectType, subjectId, visualLaneKey, xPx, yPx }, actor)`, `upsertLaneLayout(tx, { boardInstanceId, laneKey, heightPx }, actor)`, `invalidateWorkItemBoardPlacementsInTx(tx, workItemIds)`, `invalidateFeatureBoardPlacementsInTx(tx, featureIds)`, `invalidateBufferBoardPlacementsInTx(tx, bufferIds)`, `cleanupProjectBoardLayoutsInTx(tx, projectId)`, and `guardBufferReferences(tx, scope, entity)` (`M4`).
    - `planned-sp.ts`: Export `readTeamPiPlannedSp(tx, teamId, iterationIds, activeCategoryIds)` querying active non-`Removed` `work_items` + `reserved` `buffers` in `iterationIds`, returning `{ plannedSpByIteration, plannedSpByCategoryAndIteration, breakdownByIteration, archivedPlannedCategories }` (initializing every active Sprint and active development category to `0`, and surfacing any archived development category carrying Planned SP in `archivedPlannedCategories` per `m6`).
  - **Constraints**: Pure persistence/query layer; no HTTP or React imports.
  - **Validation/test location**: `tests/integration/pi-board-service.test.ts` & `tests/integration/capacity-persistence.test.ts` (`Phase 03`).
  - **Out-of-scope files/components**: HTTP route handlers (`Phase 03`).

- [x] **T010** `[US7]` Add `0011 → 0012` upgrade migration and `db:backup`/`db:restore` tests + update pinned migration assertions — *depends on `T008`*
  - **Target files/components**: `tests/integration/pi-board-migration-backup.test.ts`, `tests/integration/backlog-migration-backup.test.ts`, `tests/integration/work-item-migration-backup.test.ts`, `tests/integration/registry-migration-backup.test.ts`, `tests/integration/preferences-migration-backup.test.ts`, `tests/integration/settings-persistence.test.ts`
  - **Expected behavior**:
    - `pi-board-migration-backup.test.ts`: Upgrade a genuine pre-`0012` (`0011`) populated PGlite cluster to `0012`; verify 100% prior F001–F008 data preservation; insert records into all 6 new tables (`board_instances`, `board_placements`, `board_lane_layouts`, `buffers`, `feature_comments`, `feature_history_events`); verify SQL CHECK/UNIQUE constraints (e.g., `size_sp > 0`, valid `view_type`, valid `status`); run CLI `db:backup` → `db:restore` and verify full round-trip fidelity.
    - Update pinned latest-migration tag (`0011 → 0012`) and migration count assertions in the existing migration/settings integration specs.
  - **Constraints**: Isolated temp directories via `tests/support/backup-fixture.ts`.
  - **Validation/test location**: `npx vitest run tests/integration/pi-board-migration-backup.test.ts tests/integration/backlog-migration-backup.test.ts tests/integration/work-item-migration-backup.test.ts tests/integration/registry-migration-backup.test.ts tests/integration/preferences-migration-backup.test.ts tests/integration/settings-persistence.test.ts`.
  - **Out-of-scope files/components**: UI/E2E tests (`Phase 04`).

- [x] **T011** Phase Verification — Migration `0012` & Backup/Restore — *depends on `T007–T010`*
  - **Validation/test location**: `npx vitest run tests/integration/pi-board-migration-backup.test.ts tests/integration/backlog-migration-backup.test.ts tests/integration/work-item-migration-backup.test.ts tests/integration/registry-migration-backup.test.ts tests/integration/preferences-migration-backup.test.ts tests/integration/settings-persistence.test.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run `npx vitest run tests/integration/pi-board-migration-backup.test.ts tests/integration/backlog-migration-backup.test.ts tests/integration/work-item-migration-backup.test.ts tests/integration/registry-migration-backup.test.ts tests/integration/preferences-migration-backup.test.ts tests/integration/settings-persistence.test.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: Additive migration `0011 → 0012`, SQL constraints, backup/restore round-trip, and all pinned migration tests pass with zero regressions.
- **Deferred verification**: Full repository regression suite reserved for Phase 06.

**Verified 2026-12-19** — All 11 tests across the six Phase 02 suites passed after correcting the location fixture and F007 table inventory. The populated 0011 upgrade preserved every baseline row. CLI backup and restore reproduced all 49 public tables, including the six populated additions. Typecheck, lint and scoped formatting passed.

**Checkpoint**: All six F009 tables, migration `0012`, backup/restore, and placement/Planned-SP stores are verified on real PGlite.

---

## Phase 03: Transactional Services, Shared Sprint-Change & Invalidation Hooks, HTTP APIs, Seed Data & Integration/Contract Tests

**Purpose**: Implement the transactional PI Board, Buffer, Capacity live-Planned-SP, and Feature page/impact/comment/history application services, wire external-edit placement invalidation across F006/F007/F008, expose all HTTP API contracts (`contracts/api.md`), update mock seed data, and verify with real-PGlite integration and API tests (`Constitution Principles III, IV & V`).

- [x] **T012** `[US2, US4]` Extend shared `applySprintChangeInTx`, wire external placement invalidation into F007/F008, and add Buffer deletion guards (`M4`)
  - **Target files/components**: `src/application/backlog/sprint-change.ts`, `src/application/backlog/backlog-service.ts`, `src/application/work-items/work-item-service.ts`, `src/application/work-items/work-item-lifecycle-service.ts`, `src/application/organization/organization-service.ts`, `src/application/organization/cadence-service.ts`, `src/application/categories/category-service.ts`
  - **Expected behavior**:
    - `sprint-change.ts`: Extend `applySprintChangeInTx` with optional `boardStretchAction?: 'make_stretch' | 'commit'` (default `undefined` so all non-board callers retain F008's automatic Stretch reset unchanged). For `'make_stretch'`: validate **source Sprint** (if assigned) is NOT Ended (`A5`, Codex Major #3), destination Sprint is active, non-Ended, non-started, NOT the PI's final active Sprint, and the immediately following active Sprint in the PI is also non-Ended (`A5`); clear any prior `stretch_reason`, set `commitment_type = 'stretch'`, derive `pi_id` if Sprint changed, and write **one** coherent History event. For `'commit'`: validate same Sprint, non-started, clear Stretch + `stretch_reason`, and write one History event.
    - Wire `invalidateWorkItemBoardPlacementsInTx(tx, [id])` inside the existing transactions of:
      - `backlog-service.ts` (`moveBacklogItem`, whenever `sprint_id` changes),
      - `work-item-service.ts` (`updateWorkItem`, whenever `sprint_id`, `project_id`, **or `commitment_type`** changes per `M2` / Codex Major #4),
      - `work-item-lifecycle-service.ts` (`moveWorkItemTeam`, `removeWorkItem`, `deleteWorkItem`).
    - Wire `guardBufferReferences(tx, ...)` (`M4`) with clear `409 CONFLICT` messages into `deleteTrain`, `deleteTeam`, `deleteMember` (`organization-service.ts`), `deleteIteration` (`cadence-service.ts`), `deleteCategory` (`category-service.ts`), **AND `updateCategory` (`category-service.ts`) whenever `changingKind` flips a category from `'development'` to `'overhead'`** (preserving allowed archival of categories referenced by Buffers), and confirm `board_instances` cascades cleanly on empty ART/Team/PI deletion.
  - **Constraints**: Zero regression to existing F007/F008 Stretch auto-reset, bottom-append rank, or locking behavior.
  - **Validation/test location**: `tests/integration/pi-board-service.test.ts` (`T017`), `tests/integration/backlog-service.test.ts`, `tests/integration/work-item-service.test.ts`.
  - **Out-of-scope files/components**: PI Board UI (`Phase 04`).

- [x] **T013** `[P]` `[US1, US2, US3, US4]` Implement `buffer-service.ts` and `pi-board-service.ts` — *depends on `T009, T012`*
  - **Target files/components**: `src/application/pi-board/buffer-service.ts`, `src/application/pi-board/pi-board-service.ts`
  - **Expected behavior**:
    - `buffer-service.ts`: Implement `createBuffer`, `updateBuffer` (non-Sprint fields only; rejects `iterationId`, requires `expectedMutationVersion`, increments `mutation_version` on every edit per Codex Major #2), `moveBufferSprint` (requires `expectedMutationVersion`, validates column-relative `xPx` lands in `targetIterationId` as non-Stretch, validates `visualLaneKey` against the Team's active participating Project swimlanes — or `'__team_buffers__'` when 0 Project lanes exist — rejecting foreign-Team Project IDs with `409`, enforces Team-scoped started-Sprint & Ended-Sprint destination guards, increments `mutation_version`, materializes unplaced board cards per `M1`, and upserts `board_placements`), and `deleteBuffer` (requires `expectedMutationVersion`, removes `board_placements` atomically). On `createBuffer`, validate optional `visualLaneKey` against the Team's active participating Project swimlanes (or `'__team_buffers__'` when 0 Project lanes exist, rejecting foreign-Team Project IDs with `409`).
    - `pi-board-service.ts`:
      - `readTeamPiBoard(db, query, options)`: Purely read-only transaction resolving `today` via `resolveOperatorToday(tx, tz, options)`, reusing F004 capacity (preserving nullable `forecastSp`/`load` per `m5`), deriving swimlanes solely from Team Projects (`m2`) plus a single fallback `Team buffers` swimlane (`laneKey = '__team_buffers__'`, `projectId = null`, `isFallbackBufferLane = true`) when the Team has 0 participating Project lanes and ≥1 existing Buffers in the PI, assembling cards/Buffers/Features (`A4` derived spans + `A3` roll-up + `unscheduledFeatureCount`), read-only column-relative auto-placement (straddling right fence for Stretch, lane-wide collision avoidance with protruding Stretch cards, orphaned Buffers falling back to last remaining Project lane or `'__team_buffers__'` when 0 Project lanes remain), effective lane heights, and live Load Plan Checks.
      - `dropBoardWorkItem(db, input, options)`: Single atomic transaction locking `work_items`, verifying `expectedMutationVersion` (`409`), `!isClosed` (`409`), server-side `classifyBoardGeometryX` verifying column-relative `xPx` matches `action` and `targetSprintId` (`400` on mismatch per `m1`, accepting normalized `0..298` coordinates from disallowed-fence Committed fallbacks while rejecting Ended-majority drops with `409`), calling `applySprintChangeInTx` (enforcing Ended-source & Ended-target Stretch rules per Codex Major #3), preserving `backlog_rank` untouched, materializing unplaced board cards (`M1`), and upserting `board_placements`.
      - `saveBoardPlacement(db, input)`: Layout-only placement upsert materializing unplaced cards (`M1`), validating column-relative `xPx` with pure `classifyBoardGeometryX` (no Ended-Sprint check per `M2`; normalized `0..298` for Committed fallback positions), rejecting cross-Sprint/cross-Project Work Item changes (`409`), allowing presentation-only lane moves for Buffers strictly across the Team's active board swimlanes (or `'__team_buffers__'` when 0 Project lanes exist, `A1`), and forcing `xPx = 0` for vertical-only Feature bars (`A4`).
      - `saveLaneHeight(db, input)`: Layout-only `board_lane_layouts` upsert (materializing unplaced cards on first write per `M1`).
  - **Constraints**: Never create `PlanVersion`, `PICommitment`, `SprintCommitment`, or `Actuals` records; never trust client `today`.
  - **Validation/test location**: `tests/integration/pi-board-service.test.ts` (`T017`).
  - **Out-of-scope files/components**: HTTP route handlers (`T016`).

- [x] **T014** `[P]` `[US5]` Wire live Planned SP and viewer-timezone `today` into Capacity Planner service and route — *depends on `T009`*
  - **Target files/components**: `src/application/capacity/capacity-service.ts`, `src/app/api/capacity/route.ts`
  - **Expected behavior**:
    - Update `readTeamPiCapacityInput` to call `readTeamPiPlannedSp(tx, teamId, activeSprintIds, activeDevCategoryIds)` and pass `plannedSpByIteration` and `plannedSpByCategoryAndIteration` into `calculateTeamPiCapacity`, and expose `archivedPlannedCategories` on `TeamPiCapacityView.allocation` (`m6`) when any archived development category holds Planned SP in the selected PI.
    - Update `getTeamPiCapacity` and `GET /api/capacity` to accept optional validated `tz` (`?tz=` or `X-Azusa-Time-Zone`) and resolve `today` via `resolveOperatorToday(tx, tz, options)`.
    - Verify existing `updateTeamCapacitySettings` (`PATCH /api/capacity/team-settings`) updates only `teams.deduction_mode` without modifying `overhead_deductions` or `team_overhead_defaults` (`A2`).
  - **Constraints**: Do not modify F004's core capacity, FTE, holiday, absence, or normalized velocity formulas in `src/domain/capacity/engine.ts`.
  - **Validation/test location**: `tests/integration/capacity-persistence.test.ts`, `tests/integration/capacity-routes.test.ts` (`T017`).
  - **Out-of-scope files/components**: `/capacity` UI (`T024`).

- [x] **T015** `[P]` `[US6]` Extend `registry-service.ts` for Feature Page, Impact Preview, Discussion, History & Placement Invalidation — *depends on `T009`*
  - **Target files/components**: `src/application/registry/registry-service.ts`
  - **Expected behavior**:
    - Add `getFeaturePage(db, featureId, options)`: Returns Board `5w-f` read model with `A3` derived Feature status roll-up, Progress bar & per-Sprint tiles (`resolveOperatorToday` for `NOW`), Stories table (with `hasPiMismatch` indicator), `feature_comments`, newest-first History (merging synthetic/stored creation, `feature_history_events`, `feature_estimate_revisions` add/edit events, and child `work_item_state_changes`), and picker options.
    - Add `previewFeatureChangeImpact(db, featureId, query)`: Returns deterministic SHA-256 `previewRevision` (over Feature `id`/`projectId`/`piId`/`updatedAt`, sorted child Work Items' `id`/`projectId`/`piId`/`sprintId`/`isRemoved`/`mutationVersion`, and full sorted `board_placements` rows `(id, boardInstanceId, subjectType, subjectId, visualLaneKey, xPx, yPx, updatedAt)` so even an in-place drag after preview triggers `409`), total Change Project child count **including `Removed` items** (`activeAffectedWorkItemCount` + `removedAffectedWorkItemCount` per `m3`), `boardPlacementResetCount`, and Move PI `mismatchedWorkItemCount` counted by `item.pi_id` (covering both Sprint-scheduled and PI-only unscheduled Stories per `m3`).
    - Add `addFeatureComment(db, featureId, input)`: Validates nonblank body, verifies active ART, inserts `feature_comments` with resolved actor provenance.
    - Keep `updateFeature(...)` returning `Promise<FeatureDetail>` (delegating internally) for 100% backward compatibility with existing F006/F007 callers (`registry-service.test.ts`), and add sibling `updateFeatureWithImpact(...)` returning `{ feature, impactSummary }` for `src/app/api/registry/features/[id]/route.ts` and `feature-page-service.test.ts`.
    - Update `createFeature`, `updateFeature`/`updateFeatureWithImpact`, `moveProjectFeatures`, `deleteFeature`, & `deleteProject`: Write `feature_history_events` (`created`, `target_date_changed`, `project_changed`, `pi_changed`, `team_changed`, `details_updated`); under lock in `updateFeatureWithImpact`, validate optional `expectedImpactPreviewRevision` (`409` on any Feature/child/placement-state drift for both Change Project and Move PI); on `projectId` change, atomically reconcile child work items (including `Removed`) + call `invalidateWorkItemBoardPlacementsInTx` + `invalidateFeatureBoardPlacementsInTx`; on `piId` change, update only `features.pi_id` (zero Story Sprint/placement changes) and return `impactSummary`; on `moveProjectFeatures`, invalidate Feature + child Work Item placements; on `deleteFeature`, call `invalidateFeatureBoardPlacementsInTx(tx, [id])` (`INFO #5`); on `deleteProject`, call `cleanupProjectBoardLayoutsInTx(tx, id)`.
  - **Constraints**: Preserve 100% backward compatibility with existing F006/F007 callers and `tests/integration/registry-service.test.ts` (keep `updateFeature` return type `Promise<FeatureDetail>`).
  - **Validation/test location**: `tests/integration/feature-page-service.test.ts` (`T017`), `tests/integration/registry-service.test.ts`.
  - **Out-of-scope files/components**: Feature page UI (`T025`).

- [x] **T016** `[US1–US6]` Add F009 HTTP API route handlers and seed sample PI-planned Buffers & Feature comments — *depends on `T013, T014, T015`*
  - **Target files/components**: `src/app/api/pi-board/route.ts`, `src/app/api/pi-board/drop/route.ts`, `src/app/api/pi-board/placement/route.ts`, `src/app/api/pi-board/lanes/route.ts`, `src/app/api/pi-board/buffers/route.ts`, `src/app/api/pi-board/buffers/[id]/route.ts`, `src/app/api/pi-board/buffers/[id]/move/route.ts`, `src/app/api/registry/features/[id]/route.ts`, `src/app/api/registry/features/[id]/page/route.ts`, `src/app/api/registry/features/[id]/impact/route.ts`, `src/app/api/registry/features/[id]/comments/route.ts`, `scripts/db/mock-data.ts`, `tests/integration/seed-mock-data.test.ts`
  - **Expected behavior**:
    - Create all ten thin Next.js route handlers matching `contracts/api.md` (`Cache-Control: no-store`, Zod validation, `tz` / `X-Azusa-Time-Zone` forwarding, structured `400`/`404`/`409`/`503` responses) AND update `src/app/api/registry/features/[id]/route.ts` `PATCH` to call `updateFeatureWithImpact(...)` and return `{ feature, impactSummary }` as top-level sibling properties (`Codex Minor #5`).
    - Update `scripts/db/mock-data.ts` (and assertions in `seed-mock-data.test.ts`) to seed representative PI-planned Buffers (e.g., Bugfix buffers in upcoming Sprints) and a Feature Discussion comment via application services (no service bypass).
  - **Constraints**: Thin HTTP adapters only; zero domain logic in route handlers.
  - **Validation/test location**: `tests/integration/pi-board-api.test.ts` (`T018`), `tests/integration/seed-mock-data.test.ts`.
  - **Out-of-scope files/components**: UI components (`Phase 04`).

- [x] **T017** `[P]` `[US1–US6]` Add real-PGlite integration tests for PI Board, Buffers, Capacity live Planned SP, and Feature Page — *depends on `T012, T013, T014, T015`*
  - **Target files/components**: `tests/integration/pi-board-service.test.ts`, `tests/integration/feature-page-service.test.ts`, `tests/integration/capacity-persistence.test.ts`, `tests/integration/capacity-routes.test.ts`
  - **Expected behavior**:
    - `pi-board-service.test.ts`: Test `readTeamPiBoard` (`stories` & `features` views, nullable `forecastSp`/`load` per `m5`, Stretch auto-placement straddling right fence vs. final Sprint, lane-wide collision avoidance with protruding Stretch cards, `unscheduledFeatureCount`, live Load Plan Checks), first-write materialization (`M1`: drag one card on an unplaced board, reload, verify no other card shifted — in both `Stories` and `Features` views), Sprint insert/archive immunity (`M3`: insert earlier Sprint and archive a Sprint with placed Work Items & Buffers, verify relative `x_px` keeps every card under its true Sprint), `saveBoardPlacement` (layout-only, disallowed-fence Committed fallback normalized `0..298` reposition, Buffer presentation-only lane change strictly within Team's active board swimlanes rejecting foreign-Team Project IDs with `409`, `409` on cross-Sprint/cross-Project bypass, Feature `xPx=0`), `dropBoardWorkItem` (server-side geometry validation `400` on mismatched `xPx`/`action` per `m1`, disallowed-fence Ended/current Committed fallback normalized `0..298` move vs. Ended-majority `409` rejection, atomic Move, Make Stretch same-Sprint & cross-Sprint with single History event, Commit, untouched `backlog_rank`, `409` stale version, `409` Ended **source** Sprint on `make_stretch` without writes while ordinary `move` out of Ended Sprint succeeds per Codex Major #3, `409` Ended destination / Team-scoped started Sprint / Closed item / final-Sprint Stretch), F008 Stretch auto-reset regression outside explicit board Stretch, external placement invalidation (Backlog, PATCH Sprint/Project/**Commitment** per `M2` — modal Stretch, modal Commit, Sprint ending over time retaining Stretch position — Team transfer, Remove, Delete, Feature Change Project & `deleteFeature`), Buffer CRUD (`PATCH` rejects `iterationId`, `POST` & `/move` reject foreign-Team `visualLaneKey` with `409`, version increments on every edit, `DELETE` requires version, stale edit/delete `409`) + cross-Sprint `/move` + Ended-Sprint `409` + overhead-category rejection + last-Project-lane loss & fallback `Team buffers` (`'__team_buffers__'`) edit/delete/recovery when a new Project lane is added without a Project FK, `board_instances` CASCADE allowing empty ART/Team/PI deletion + `guardBufferReferences` clear `409` messages on ART/Team/Member/Sprint/Category deletion (`M4`) AND on `updateCategory` flipping a development category referenced solely by a Buffer to `overhead` (while preserving allowed category archival), and viewer-timezone midnight parity.
    - `feature-page-service.test.ts`: Test `getFeaturePage` (`A3` roll-up, Progress tiles, Stories table, `feature_comments`, newest-first History merging creation + `feature_history_events` + `feature_estimate_revisions` + child `work_item_state_changes`), `previewFeatureChangeImpact` (`previewRevision`, Change Project count including `Removed` items, Move PI count by `item.pi_id` including PI-only unscheduled Stories), `updateFeatureWithImpact` atomic Change Project + `BoardPlacement` reset + `409` stale `expectedImpactPreviewRevision` (testing concurrent Feature edit, swapped child Story with same count, changed PI mismatch, **and repositioning an existing child card in-place after preview with no move, reset, or history write**), and Move to another PI preserving Story Sprints/placements with advisory mismatch count & `409` stale preview rejection.
    - `capacity-persistence.test.ts` & `capacity-routes.test.ts`: Update existing pre-F009 `plannedSp: null` assertion to `0` for active Sprints, and add tests verifying live `plannedSpByIteration` / `plannedSpByCategoryAndIteration` (Stories + Bugs + Buffers, excluding `Removed` and `released`), read-only `archivedPlannedCategories` reconciling archived-category Planned SP (`m6`), and confirming toggling `teams.deduction_mode` leaves existing PI `overhead_deductions` and `team_overhead_defaults` untouched (`A2`).
  - **Constraints**: Real PGlite instance per suite; pinned `today` dates.
  - **Validation/test location**: `npx vitest run tests/integration/pi-board-service.test.ts tests/integration/feature-page-service.test.ts tests/integration/capacity-persistence.test.ts tests/integration/capacity-routes.test.ts`.
  - **Out-of-scope files/components**: Browser E2E (`Phase 04`).

- [x] **T018** `[P]` `[US1–US6]` Add F009 HTTP API contract test suite — *depends on `T016`*
  - **Target files/components**: `tests/integration/pi-board-api.test.ts`
  - **Expected behavior**: Exercise all new/extended routes (`/api/pi-board`, `/drop`, `/placement`, `/lanes`, `/buffers*`, `/api/capacity`, `/api/registry/features/[id]/{page,impact,comments}` and `PATCH /api/registry/features/[id]`) verifying `200`/`201` (explicitly asserting top-level `{ feature, impactSummary }` on Feature `PATCH` and `{ workItem, placement, advisoryWarnings }` on `/drop`), `400 VALIDATION_ERROR` (including `PATCH /buffers/[id]` rejecting `iterationId`, `DELETE /buffers/[id]` missing `expectedMutationVersion`, `/drop` coordinate/action mismatch, and revision-only Feature `PATCH` with no field changes), `404 NOT_FOUND`, `409 CONFLICT` (including stale `expectedImpactPreviewRevision`, foreign-Team `visualLaneKey` on `POST /buffers` & `/move`, and Ended-source `make_stretch`), `503 DB_UNAVAILABLE`, `Cache-Control: no-store`, and viewer-timezone midnight boundary parity.
  - **Constraints**: Direct Next.js route handler invocation against real PGlite.
  - **Validation/test location**: `npx vitest run tests/integration/pi-board-api.test.ts`.
  - **Out-of-scope files/components**: Browser E2E (`Phase 04`).

- [x] **T019** Phase Verification — Services, APIs, Seed & Cross-Feature Regressions — *depends on `T016, T017, T018`*
  - **Validation/test location**: `npx vitest run tests/integration/pi-board-service.test.ts tests/integration/pi-board-api.test.ts tests/integration/feature-page-service.test.ts tests/integration/capacity-persistence.test.ts tests/integration/capacity-routes.test.ts tests/integration/registry-service.test.ts tests/integration/backlog-service.test.ts tests/integration/work-item-service.test.ts tests/integration/seed-mock-data.test.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run `npx vitest run tests/integration/pi-board-service.test.ts tests/integration/pi-board-api.test.ts tests/integration/feature-page-service.test.ts tests/integration/capacity-persistence.test.ts tests/integration/capacity-routes.test.ts tests/integration/registry-service.test.ts tests/integration/backlog-service.test.ts tests/integration/work-item-service.test.ts tests/integration/seed-mock-data.test.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: All F009 backend services, HTTP APIs, seed alignment, and F004/F006/F007/F008 regression suites pass with zero errors.
- **Deferred verification**: Full repository regression suite reserved for Phase 06.

**Verified 2026-12-20** — All 54 tests across the nine Phase 03 suites passed against PGlite, including board reloads, stale writes, Sprint changes, live Planned SP, and timezone boundaries. Typecheck and lint passed.

**Checkpoint**: All F009 backend domain, persistence, invalidation, capacity Planned SP, Buffer, Feature page, and HTTP API contracts are verified.

---

## Phase 04: v5.0 Icons & UI: Team PI Board (`/`), Capacity Planner Board 3 (`/capacity`), Feature Page (`/features/[id]`), Glossary Promotion & Playwright Suites

**Purpose**: Deliver all three user-facing F009 workspaces at v5.0 visual fidelity (`1440px` baseline; collision-free responsive adaptation at `1024px` and `768px`), sync v5.0 Kumiko icons, promote `team-pi-board` in F022 Glossary, and verify with Playwright visual, E2E, and `@axe-core/playwright` suites (`Constitution Principles II, V & VII`).

- [x] **T020** `[P]` `[US1, US6, US7]` Sync v5.0 Kumiko status/seal icons, update pinned icon unit tests, extend `NewWorkItemModal` prefill props, and verify F022 Glossary terms
  - **Target files/components**: `src/ui/icons/kumiko-icons.ts`, `tests/unit/icons.test.ts`, `tests/unit/kumiko-icons.test.ts`, `src/ui/work-items/NewWorkItemModal.tsx`, `src/domain/glossary/data/glossary-data.json` (only if any v5.0 term referenced by F009 is missing)
  - **Expected behavior**:
    - `kumiko-icons.ts`: Add `status-not-started`, `status-in-progress`, and `status-done` matching `docs/handoffs/azusa-handoff-v5.0.zip → AZUSA_HANDOFF_v5.0.md §15.1` and `prototype/WorkItemFeature.dc.html`; update `commit-committed` to the v5.0 green seal (`#3E9A5B` hexagon with white inner hexagon outline). Update the pinned 48 → 51 icon key lists and semantic fill/stroke assertions in `tests/unit/icons.test.ts` and `tests/unit/kumiko-icons.test.ts`.
    - `NewWorkItemModal.tsx`: Accept optional `teamId?`, `featureId?`, and `piId?` prefill props (leaving `sprintId` unassigned by default) so `/features/[id]` (`+ Story` / `+ Add story`) and `/` (`+ Work item`) prefill context cleanly, AND preserve prefilled `featureId` and `piId` inside `blankDraft(...)` so `"Create and add another"` from `/features/[id]` keeps subsequent Stories linked to the Feature.
    - Confirm all `GlossaryTerm` IDs used across `/`, `/capacity`, and `/features/[id]` resolve in `glossary-data.json` (run `npm run glossary:formulas` if any formula term is added).
  - **Constraints**: Preserve all existing F007 `NewWorkItemModal` callers; zero duplicate icon sets.
  - **Validation/test location**: `npx vitest run tests/unit/glossary-integrity.test.ts tests/unit/icons.test.ts tests/unit/kumiko-icons.test.ts` and `npm run typecheck`.
  - **Out-of-scope files/components**: Glossary destination promotion (`T026`, done once `/` is live).

- [x] **T021** `[US1, US3, US4]` Build Team PI Board page shell, title row, Filters bar, Legend popover, Zoom bar, and frozen Sprint/Project frame
  - **Target files/components**: `src/app/page.tsx`, `src/ui/shell/shell.module.css`, `src/ui/pi-board/TeamPiBoardWorkspace.tsx`, `src/ui/pi-board/SprintHeaderRow.tsx`, `src/ui/pi-board/ProjectLaneColumn.tsx`, `src/ui/pi-board/BoardFiltersBar.tsx`, `src/ui/pi-board/BoardLegendPopover.tsx`, `src/ui/pi-board/BoardZoomBar.tsx`, `src/ui/pi-board/pi-board.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v5.0.zip → prototype/Main.dc.html#L25-L120`, `screenshots/01-team-pi-board.png`, `01d-team-pi-board-legend.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: loading, populated, empty (no Sprints / no Projects / fallback `Team buffers` lane when 0 Projects + ≥1 Buffers), Filters open/closed, Feature Highlight active, Legend open/closed, SP vs. `%` header toggle, Zoom (`Fit`, `50%`, `75%`, `100%`, `125%`, Zoom-to-Sprint active), error/conflict banner
  - **Provenance**: lifted from prototype CSS (adapted into CSS Modules with `globals.css` tokens; deviations `D2`, `D3`, `D9` applied)
  - **Expected behavior**:
    - Replace `PlaceholderScreen` in `src/app/page.tsx` with `TeamPiBoardWorkspace` (`data-pi-board-viewport`) and add a scoped flex-containment rule `.shell:has([data-pi-board-viewport])` in `src/ui/shell/shell.module.css` (rather than hardcoded `calc(100vh - Npx)`) so the outer document stays non-scrolling at `1440 × 900` resilient to header/banner height changes while the board container scrolls internally in both axes.
    - Title row: `"Team PI board"`, Plan Checks trigger (live amber triangle + count or quiet green check), **Filters**, **Legend**, separate **`+ Buffer`** (`D3`/`A1`, remaining enabled whenever Sprints exist even with 0 Project lanes), and primary **`+ Work item`** (omitting unshipped `v2`, `Lines`, `Start PI` per `D2`).
    - `SprintHeaderRow`: Frozen `58px` 2-line headers (`name`, `· IP`, `NOW` pill, Zoom-to-Sprint magnifier `+`/`−`, dates, clickable `Committed(+Buffer) + Stretch / Capacity` ⇄ load `%`, rendering `—` when `forecastSp === null`, `3px` solid+hatched load-band edge gauge).
    - `ProjectLaneColumn`: Frozen `44px` left column with rotated Project names (or `"Team buffers"` when `isFallbackBufferLane = true`) synced vertically with lane heights.
    - `BoardFiltersBar` uses the operator-approved v6.0 View and Highlight controls only (D9, UAT-019). Team and PI remain in the topbar via OrganizationContext. Dim unrelated cards to 35%. Escape or an outside click closes the open dropdown. Keep the bar open until toggled. Provide fallback positions for both menus (UAT-020).
    - `BoardLegendPopover`: Floating white `12px`-radius popover showing Categories & Cards (omitting `Lines` per `D2` and `Committed` per `D10`); closes on outside click, `Escape`, or trigger toggle.
    - `BoardZoomBar`: Floating dark bottom-right `− / % / + / Fit` control scaling only the board canvas (supporting `Fit < 50%` via `minZoom={0.2}`, switching compact `<70%` vs. full `≥70%`).
  - **Done when**: Tier 1 geometry checks (`T027`) pass at `1440`, `1024`, `768` and Tier 2 screenshots are reviewed against `01-team-pi-board.png` & `01d-team-pi-board-legend.png`.

- [x] **T022** `[US1, US2, US3, US4]` Build shared Work Item Board Card, Buffer Board Card, Derived-Span Feature Bar, and bounded React Flow canvas — *depends on `T001, T020, T021`*
  - **Target files/components**: `src/ui/pi-board/WorkItemBoardCard.tsx`, `src/ui/pi-board/BufferBoardCard.tsx`, `src/ui/pi-board/FeatureSpanBar.tsx`, `src/ui/pi-board/PiBoardCanvas.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v5.0.zip → prototype/Main.dc.html#L121-L260, L640-L820`, `prototype/ProgramBoard.dc.html` (Feature bar adaptation `D5`), `screenshots/01-team-pi-board.png`, `01a-team-pi-board-100.png`, `01.3-team-pi-board-blocked.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: compact (`zoom < 0.7`), full (`zoom >= 0.7`), Stretch hexagon, Blocked reason strip (`+36px`, at most two lines with ellipsis, UAT-015), Buffer reserved vs. released veil, Feature bar hover/drag, dragging lifted shadow + dashed origin placeholder, invalid Project-lane hatch + `not-allowed` cursor + floating dark notice, Feature Highlight dimmed (`35%`)
  - **Provenance**: lifted from prototype CSS (adapted for `@xyflow/react` custom nodes + CSS Modules; deviations `D1`, `D4`, `D5` applied)
  - **Expected behavior**:
    - In Work Item details, center the glossary icon vertically with the AC, DoR and DoD tab labels (UAT-016).
    - `WorkItemBoardCard`: Reusable Sprint-board card component (shared with future F014) rendering full (`zoom >= 0.7`) and screen-size compact (`zoom < 0.7`) layouts: 4px category bar, Feature pastel strip (`"No feature"` fallback) + right-aligned mono SP chip (`08 SP` / `08` / `—`), canonical workflow-group status icon (tooltip = actual State name), `WI-N` key, Stretch yellow hexagon, 2-line clickable title + expand icon (`nodrag`, opening F007 `WorkItemModal` with `onMutated` refresh), Owner avatar (dashed empty circle when unset), Task progress slot (when available), and pink Blocked strip (no red outline).
    - `BufferBoardCard`: Dashed card border, hatched 4px category bar, `"Buffer · outside the commitment"` strip (or veiled `"Buffer · released at Sprint close"`), SP chip, title, holder avatar/name, no key/status icon/commitment toggle; click opens Buffer edit dialog (`A1`).
    - `FeatureSpanBar` (`A4`/`D5`): Derived-span horizontal pastel bar across `[startSprintIndex .. endSprintIndex]` showing key, name, active child SP, Done/total stories progress bar, and `A3` roll-up status icon; vertical-only drag inside its Project lane (`PUT /api/pi-board/placement`); click opens `/features/[id]`; quiet unscheduled-Feature count linking to `/projects`.
    - `PiBoardCanvas`: Bounded `@xyflow/react` canvas (`minZoom={0.2}`, or spike fallback if decided in `T001`) with full-height Sprint fences, Current Sprint warm `#FFFBF6` tint, resizable horizontal lane-boundary grips (`PUT /api/pi-board/lanes`, clamped to `minHeightPx`) supporting **both pointer dragging AND keyboard resizing** (`role="separator"`, `tabIndex={0}`, `aria-valuenow`/`aria-valuemin`, `ArrowUp`/`ArrowDown` 16px, `Shift+Arrow` 64px, `Home` reset to min height per `m7`), `<4px` pointer threshold, Project-lane hatching + floating dark note for Story/Bug cross-lane drags, live Stretch hexagon preview while dragging across eligible fences, consistent `normalizeCommittedColumnX` (`0..298`) clamping on disallowed-fence Committed fallbacks across preview/confirm/save (while preserving existing Stretch cards), fallback `Team buffers` lane rendering when 0 Project lanes + ≥1 Buffer exist, immediate `GET /api/pi-board` refresh after confirmed drops, and `409`/`404` authoritative board refetch on rejected drops.
  - **Done when**: Tier 1 geometry checks (`T027`) pass and Tier 2 screenshots are reviewed against `01-team-pi-board.png`, `01a-team-pi-board-100.png`, and `01.3-team-pi-board-blocked.png`.

- [x] **T023** `[US2, US4]` Build PI Board drop confirmation dialogs, compact Buffer dialog, and live Plan Checks modal — *depends on `T021, T022`*
  - **Target files/components**: `src/ui/pi-board/BoardDropConfirmDialog.tsx`, `src/ui/pi-board/BufferDialog.tsx`, `src/ui/pi-board/PlanChecksModal.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v5.0.zip → prototype/PIBoardMove.dc.html`, `PIBoardStretch.dc.html`, `Main.dc.html` (Plan Checks modal), `screenshots/01.1-team-pi-board-move.png`, `01.2-team-pi-board-stretch.png`, `01c-team-pi-board-plan-checks.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: Move Story, Make Stretch (same-Sprint & cross-Sprint), Commit Stretch, Move Buffer, Buffer create/edit/delete confirm, Plan Checks with Load issues vs. all-clear empty state, busy/submitting, `409` error feedback
  - **Provenance**: lifted from prototype CSS (using Azusa standard dialog tokens & `MutationDialog`; deviation `D2` omits Order/Cross-team checks until F010)
  - **Expected behavior**:
    - `BoardDropConfirmDialog`: Renders exact standard confirmation copy (`Move <KEY> to Sprint <name>?`, `Make <KEY> a stretch?`, `Commit <KEY> to Sprint <name>?`, and Buffer move equivalent `A5`) with source/destination planned SP before → after and band-coloured load `%`; keeps card lifted at drop spot + dashed origin placeholder while open; Cancel restores origin; Confirm calls `POST /api/pi-board/drop` or `POST /api/pi-board/buffers/[id]/move` and refreshes board.
    - Board 1.4 BufferDialog (UAT-017) shows Team and PI, title, Sprint, Project (visual lane with Team buffers fallback), Category (default Bugs), positive Story Points, optional Held by and Note. Keep confirmed Sprint moves and versioned delete on edit. Migration 0013 allows null holders and keeps assigned Member references restricted.
    - `PlanChecksModal`: Displays live `Load` rows (amber warning triangle, dark `"Load"` pill, explanatory sentence, crosshair button that closes modal, zooms to `100%`, and centers that Sprint) + `#F4F1EC` footer key explaining `Load` (and clean all-clear state with no passing list when 0 issues). Use the operator-approved v6.0 Plan checks layout with a 600px maximum width, header close button, warning icons, inline Load pills, crosshair actions and a rounded footer key. Escape closes the dialog. There is no Done button.
  - **Done when**: Tier 1 geometry checks (`T027`) pass and Tier 2 screenshots are reviewed against `01.1`, `01.2`, and `01c`.

- [x] **T024** `[P]` `[US5]` Align Capacity Planner (`/capacity`) with v6.0 Board 3 (PI velocity, Deduction mode switch, live Team Allocation)
  - **Target files/components**: `src/ui/capacity/CapacityPlannerWorkspace.tsx`, `src/ui/capacity/CapacitySummaryHeader.tsx`, `src/ui/capacity/TeamAllocationMatrix.tsx`, `src/ui/capacity/capacity.module.css` (remove unused `CapacityKpiStrip.tsx` reference)
  - **Match**: `docs/handoffs/azusa-handoff-v5.0.zip → prototype/Capacity.dc.html`, `screenshots/03-capacity-planner.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: default live Planned SP, velocity inline edit & amber override + `↺` reset, Deduction mode `Fixed hours` vs. `% of available`, inline PI allocation edit (valid 100% vs. invalid warning + Reset to Team defaults), read-only archived view
  - **Provenance**: lifted from prototype CSS (adapted into `capacity.module.css` preserving existing F004/F020 member table & spreadsheet palette)
  - **Expected behavior**:
    - For UAT-018, use the v6.0 Board 3 title row with PI velocity, Deduction mode and + Day off. Remove the summary line. The 44px velocity field supports edit, save, cancel, source and reset with amber override styling. Use white-on-ink tooltips on hover and keyboard focus for the value and actions (UAT-021). Omit the team FTE indicator and its popover above Member capacity (UAT-022). Preserve F004 calculation precedence. Keep live planned SP, forecast and load in Team allocation, dev days and per-member FTE in Member capacity, and glossary access at the corresponding labels.
    - Add title-row **Deduction mode** segmented switch (`Fixed hours | % of available`) beside `+ Day off`, wired to existing `PATCH /api/capacity/team-settings` (`teams.deduction_mode`) with an explicit tooltip/note clarifying it sets the Team's default deduction mode for subsequent bulk-apply actions and never alters existing PI `overhead_deductions` (`A2`).
    - Update `TeamAllocationMatrix` to render live `Planned SP / Budget SP` per active development category across PI total and every Sprint, plus read-only historical rows for any archived development category carrying Planned SP in `allocation.archivedPlannedCategories` (outside the editable 100% total per `m6`), plus live `Planned SP / Forecast SP` and band-coloured Sprint load `%` pills in the `Planned SP` footer row, while preserving all existing inline 100% editing, drift warnings, and `Reset to Team defaults` behavior. Forward `OrganizationContext.timeZone` on `GET /api/capacity`.
  - **Done when**: Tier 1 geometry checks (`T027`) pass and Tier 2 screenshots are reviewed against `03-capacity-planner.png`.

- [x] **T025** `[P]` `[US6]` Implement Full Feature Page (`/features/[id]`, Board `5w-f`) and add `"Open as page"` + impact-preview dialogs to `FeatureDetailModal` — *depends on `T020`*
  - **Target files/components**: `src/app/features/[id]/page.tsx`, `src/ui/features/FeaturePageWorkspace.tsx`, `src/ui/features/FeatureProgressSection.tsx`, `src/ui/features/FeatureStoriesTable.tsx`, `src/ui/features/FeatureDiscussionSection.tsx`, `src/ui/features/FeatureHistoryTab.tsx`, `src/ui/features/FeatureImpactConfirmModal.tsx`, `src/ui/features/feature-page.module.css`, `src/ui/registry/FeatureDetailModal.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v5.0.zip → prototype/WorkItemFeature.dc.html`, `screenshots/05w-f-work-item-feature.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: Details tab, History tab, Description edit, empty Stories (`Not started`), mixed Done+Waiting (`In progress`), all Done (`Done`), `+ Story` modal open, Work Item row modal open, Change Project impact-preview modal, Move PI advisory-preview modal, Delete Feature confirm, Discussion composer submitting, `404` Feature not found
  - **Provenance**: lifted from prototype CSS (reusing F006 `WorkItemModalLayout` / `WorkItemPickers` / `EstimateRevisionModal` and F007 `WorkItemModal` / `NewWorkItemModal`; deviations `D6`, `D7`, `D8` applied)
  - **Expected behavior**:
    - `/features/[id]` renders Board `5w-f`: 4px Feature colour bar, `F-N` (`Feature Key` glossary card) `· Feature`, inline-editable title, `+ Story` (prefills Project/Team/Feature/PI, Sprint unassigned), Team PI board link (`/`), Projects & features link (`/projects`), Copy link, `⋯` menu (Add estimate revision, Move to another PI, Change project, red Delete feature), 6-item metadata strip (derived `A3` Status + icon, Project, Team, PI, Target date, High-Level Estimate glossary card), Details/History tabs, Description editor, derived Progress (`X / Y SP done`, Story counts, 3-segment bar, per-Sprint tiles with `NOW` & `"Nothing planned"`), Stories table (status icon, `WI-N`, Title, Sprint, SP, Owner avatar, State pill; row click opens F007 `WorkItemModal` with `onMutated` refresh; `+ Add story`), persistent Discussion (`POST /api/registry/features/[id]/comments`), Estimate History (latest-only edit via F006 `EstimateRevisionModal`), Details panel (Key, Colour, ART, Created/Updated), and newest-first History tab. Omit unshipped F010/F011 `Linked` panel (`D6`).
    - `FeatureImpactConfirmModal`: Always fetches `GET /api/registry/features/[id]/impact` before applying **Change project** or **Move to another PI** from both `/features/[id]` and `FeatureDetailModal` (submitting `expectedImpactPreviewRevision` on `PATCH` even when affected counts are `0`, per Codex Major #1); when `affectedWorkItemCount > 0` (including `Removed` breakdown per `m3`) or `mismatchedWorkItemCount > 0` (counted by `item.pi_id` per `m3`), opens the confirmation dialog showing exact counts, sample items, `BoardPlacement` reset explanation (for Project change), or explicit non-rescheduling advisory notice (for PI change), and refreshes the preview cleanly on `409 CONFLICT`.
    - `FeatureDetailModal.tsx`: Add `"Open as page"` action navigating to `/features/[id]` and reuse `FeatureImpactConfirmModal` for Project/PI changes when child Stories are impacted.
  - **Done when**: Tier 1 geometry checks (`T027`) pass and Tier 2 screenshots are reviewed against `05w-f-work-item-feature.png`.

- [x] **T026** `[US7]` Promote `team-pi-board` in F022 Glossary destinations now that `/` is live — *depends on `T021`*
  - **Target files/components**: `src/domain/glossary/destinations.ts`, `tests/unit/glossary-integrity.test.ts`
  - **Expected behavior**: Add `'team-pi-board': '/'` to `IMPLEMENTED_DESTINATION_ROUTES`, promote `'team-pi-board'` in `GLOSSARY_DESTINATIONS` from `future(...)` to `implemented('team-pi-board', 'Team PI board')`, and update `tests/unit/glossary-integrity.test.ts`.
  - **Constraints**: Keep all unshipped destinations (`art-program-board`, `team-pi-brief`, `sprint-planning`, `sprint-board`, etc.) marked `future`.
  - **Validation/test location**: `npx vitest run tests/unit/glossary-integrity.test.ts`.
  - **Out-of-scope files/components**: Glossary UI layout.

- [x] **T027** `[P]` `[US1–US6]` Add/update Playwright visual geometry & screenshot suites (`1440px`, `1024px`, `768px`) — *depends on `T021–T025`*
  - **Target files/components**: `tests/visual/pi-board.spec.ts`, `tests/visual/feature-page.spec.ts`, `tests/visual/capacity-planner.spec.ts`, `tests/visual/shell-fidelity.spec.ts`
  - **Expected behavior**:
    - `pi-board.spec.ts`: Verify `/` non-scrolling outer viewport at `1440 × 900`, frozen Sprint headers (`58px`) & Project lane column (`44px`), compact (`Fit`) vs. full (`100%`) cards, Move/Stretch/Blocked drag states, Plan Checks modal, Legend popover, Buffer card, `Features` view derived bars, and collision-free responsive adaptation at `1024px` and `768px`, capturing Tier 2 screenshots for review against Boards `1`, `1.1–1.3`, `1c`, `1d`.
    - `feature-page.spec.ts`: Verify `/features/[id]` Details & History tabs, Progress tiles, Stories table, Discussion, Estimate History, and impact-preview modal at `1440px`/`1024px`/`768px`, capturing Tier 2 screenshots against `05w-f-work-item-feature.png`.
    - `capacity-planner.spec.ts`: Update assertions for Board 3 PI velocity field, title-row Deduction mode switch, and live `Planned / Budget SP` + Sprint load `%` pills against `03-capacity-planner.png`.
    - `shell-fidelity.spec.ts`: Update `/` expectation from placeholder to implemented Team PI Board.
  - **Constraints**: Use weekday-anchored relative Sprint dates (Monday of current week) matching F008's pattern so tests never break on weekends or after 2027. Handle F021 `StartupRedirect` deterministically in Playwright fixtures that open `/` against a linked-operator DB (pre-seed `sessionStorage.setItem('azusa:launch-handled', '1')` via `page.addInitScript` or navigate via **PI → Team PI board**).
  - **Validation/test location**: `npx playwright test tests/visual/pi-board.spec.ts tests/visual/feature-page.spec.ts tests/visual/capacity-planner.spec.ts tests/visual/shell-fidelity.spec.ts`.
  - **Out-of-scope files/components**: Unrelated visual specs.

- [x] **T028** `[P]` `[US1–US7]` Add/update Playwright E2E & `@axe-core/playwright` suites covering all 21 Brief §15.3 journeys — *depends on `T021–T026`*
  - **Target files/components**: `tests/e2e/pi-board.spec.ts`, `tests/e2e/feature-page.spec.ts`, `tests/e2e/capacity-planner.spec.ts`, `tests/e2e/glossary.spec.ts`, `tests/e2e/foundation-smoke.spec.ts`
  - **Expected behavior**:
    - `pi-board.spec.ts`: Exercise Brief §15.3 journeys 1–14 & 21 (open `/`, switch `Stories`/`Features` views, first-drag stability verifying dragging one card on a fresh board does not reshuffle other cards on reload per `M1`, within-Sprint freehand drag persisting across reload with unchanged `backlog_rank`, Sprint move confirm & cancel, Stretch create across fence & re-commit, disallowed-fence Committed fallback normalization vs. Ended-majority rejection, Project-lane block, Ended-Sprint & Closed-item rejection vs. within-Sprint layout drag, shared Work Item modal edit including same-Sprint Committed ⇄ Stretch invalidating placement & external Sprint edit invalidating placement, pointer AND keyboard lane resize (`ArrowUp`/`ArrowDown` on separator per `m7`) + reload, zoom + Zoom-to-Sprint, Buffer create/edit/presentation-lane-drag/cross-Sprint move confirm/delete, fallback `Team buffers` lane accessibility when 0 Project lanes exist & load update, Plan Checks live update + crosshair locate, Filters dropdown Escape/outside-click dismissal while Filters button toggles bar (`m9`) + Highlight + Legend, Glossary `/glossary` `team-pi-board` link, zero commitment records created, and `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, `768px`).
    - `capacity-planner.spec.ts`: Exercise journeys 15–17 (live Planned SP from Stories/Bugs/Buffers, Board 3 PI velocity field & velocity override, Deduction mode switch leaving existing PI `overhead_deductions` untouched, PI allocation edit + invalid 100% rejection + Team defaults snapshot independence + Reset to Team defaults, and `@axe-core/playwright` at `1440px`, `1024px`, `768px`).
    - `feature-page.spec.ts`: Exercise journeys 18–20 (`"Open as page"` from `/projects` modal, `/features/[id]` progress/Stories/Discussion/Estimate History/History tab, `+ Story` prefilled creation including `"Create and add another"` preserving `featureId`/`piId`, Status roll-up transitions across Waiting/Done/Active, Change Project impact-preview modal + atomic bulk move + placement reset, Move PI advisory warning without rewriting Story Sprints, and `@axe-core/playwright` at `1440px`, `1024px`, `768px`).
    - Test glossary access for Normalized velocity at PI velocity and for Planned SP, Forecast SP and Development capacity at the table rows.
    - `foundation-smoke.spec.ts`: Update `/` smoke assertion for implemented Team PI Board (handling `StartupRedirect` cleanly when linked).
  - **Constraints**: Weekday-anchored relative Sprint dates; deterministic `StartupRedirect` handling; deterministic cleanup.
  - **Validation/test location**: `npx playwright test tests/e2e/pi-board.spec.ts tests/e2e/feature-page.spec.ts tests/e2e/capacity-planner.spec.ts tests/e2e/glossary.spec.ts tests/e2e/foundation-smoke.spec.ts`.
  - **Out-of-scope files/components**: Unrelated E2E specs.

- [x] **T029** Phase Verification — UI, Visual Fidelity, Glossary & E2E checks — *depends on `T026, T027, T028`*
  - **Validation/test location**: `npx vitest run tests/unit/glossary-integrity.test.ts tests/unit/icons.test.ts tests/unit/kumiko-icons.test.ts`, `npx playwright test tests/visual/pi-board.spec.ts tests/visual/feature-page.spec.ts tests/visual/capacity-planner.spec.ts tests/visual/shell-fidelity.spec.ts tests/e2e/pi-board.spec.ts tests/e2e/feature-page.spec.ts tests/e2e/capacity-planner.spec.ts tests/e2e/glossary.spec.ts tests/e2e/foundation-smoke.spec.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run `npx vitest run tests/unit/glossary-integrity.test.ts tests/unit/icons.test.ts tests/unit/kumiko-icons.test.ts`, `npx playwright test tests/visual/pi-board.spec.ts tests/visual/feature-page.spec.ts tests/visual/capacity-planner.spec.ts tests/visual/shell-fidelity.spec.ts tests/e2e/pi-board.spec.ts tests/e2e/feature-page.spec.ts tests/e2e/capacity-planner.spec.ts tests/e2e/glossary.spec.ts tests/e2e/foundation-smoke.spec.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: All F009 visual geometry checks, Tier 2 screenshots, `@axe-core/playwright` zero-violation checks (`1440px`/`1024px`/`768px`), Glossary promotion, and all 21 Brief §15.3 E2E journeys pass.
- **Deferred verification**: Full repository regression suite reserved for Phase 06.

**Verified 2026-12-20** — All 12 focused unit tests and 37 Playwright tests across the nine Phase 04 suites passed across the initial run and targeted reruns. Both board journeys passed twice consecutively after the drag and Buffer refresh fixes. Reviewed v5.0 screenshots and checked accessibility at 1440, 1024 and 768 px. Typecheck, lint and scoped formatting passed.

**Checkpoint**: `/`, `/capacity` (Board 3), `/features/[id]` (Board 5w-f), v5.0 icons, F022 Glossary promotion, and all focused Playwright visual/E2E/a11y suites are verified.

---

## Phase 05: Release Prep (MANDATORY)

**Purpose**: Synchronize release version (`0.12.0`) and update all affected living documentation per Constitution Principle VI and the Definition of Done.

- [x] **T030** `[US7]` Synchronize application version to `0.12.0`
  - **Target files/components**: `package.json`, `package-lock.json` (root `version`), `src/persistence/version.ts` (and any version-pinning integration tests asserting `0.11.0`)
  - **Expected behavior**: Bump `APP_VERSION`, `package.json` `version`, and root `package-lock.json` `version` from `0.11.0` to `0.12.0`.
  - **Constraints**: Keep `/api/about` metadata consistent via `APP_VERSION`.

- [x] **T031** `[US7]` Add `CHANGELOG.md` entry for `0.12.0` (F009 Team PI Board & Allocation)
  - **Target files/components**: `CHANGELOG.md`
  - **Expected behavior**: Document F009 additions and changes (freehand Team PI Board at `/` with `@xyflow/react`, Stories & derived-span Features views, resizable Project lanes, persistent `BoardPlacement`/`LaneLayout`, atomic Sprint/Stretch drops extending F008 `applySprintChangeInTx`, PI-planned Buffers, live Load Plan Checks, Capacity Planner `/capacity` v5.0 Board 3 alignment with live Planned SP & Team Deduction mode switch, full Feature Page `/features/[id]` with roll-up/Discussion/History/impact-preview moves, v5.0 Kumiko status & seal icons, F022 `team-pi-board` promotion, migration `0012`).

- [x] **T032** `[P]` `[US7]` Update architecture documentation, add ADR `0011-team-pi-board-allocation.md`, and register it in `docs-completeness.test.ts`
  - **Target files/components**: `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0011-team-pi-board-allocation.md`, `tests/unit/docs-completeness.test.ts`
  - **Expected behavior**: Document `board_instances`, `board_placements`, `board_lane_layouts`, `buffers` (keyless, no `project_id`, presentation-only lane + `'__team_buffers__'` fallback), `feature_comments`, `feature_history_events`, migration `0012`, `APP_VERSION = 0.12.0`, `@xyflow/react` bounded-canvas spike outcome, atomic board Sprint+Stretch rules, `A3` Feature roll-up, `A4` derived Feature spans, and `A2` Capacity Planner live Planned SP & Deduction mode invariance; register `docs/architecture/decisions/0011-team-pi-board-allocation.md` in `tests/unit/docs-completeness.test.ts` alongside ADRs `0008–0010`.

- [x] **T033** `[P]` `[US7]` Update `docs/REPO_MAP.md`, `README.md`, and `docs/operations/database-and-recovery.md`
  - **Target files/components**: `docs/REPO_MAP.md`, `README.md`, `docs/operations/database-and-recovery.md`
  - **Expected behavior**: Add F009 module entries (`src/domain/pi-board/`, `src/domain/registry/feature-rollup.ts`, `src/application/pi-board/`, `src/app/api/pi-board/`, `src/ui/pi-board/`, `src/app/features/[id]/`, `src/ui/features/`, migration `0012`), update implemented feature summary in `README.md`, and note migration `0012` in `database-and-recovery.md` if tracked there.

- [x] **T034** `[US7]` Synchronize `docs/feature-roadmap.md` for F009
  - **Target files/components**: `docs/feature-roadmap.md`
  - **Expected behavior**: Update F009's dependency list and dependency summary table to include `F008` (per Brief §18.4, since F009 consumes F008's shared Sprint-change operation) and update F009 status text to reflect implemented / pending operator UAT.
  - **Constraints**: **Do NOT check the F009 completion checkbox before explicit operator UAT acceptance.**

- [x] **T035** `[US7]` Run Release Prep sanity checks — *depends on `T030–T034`*
  - **Expected behavior**: Verify version consistency (`0.12.0`) across `package.json`, `package-lock.json`, and `src/persistence/version.ts`; inspect docs for stale references or duplicated specs; run `npx vitest run tests/unit/docs-completeness.test.ts`.

### Phase Verification
- [x] Run `npx vitest run tests/unit/docs-completeness.test.ts` and inspect `git diff` across docs and version files.
- **Expected result**: Version `0.12.0` is synchronized everywhere, F008 is added to F009's roadmap dependencies, and living docs pass completeness checks without premature roadmap completion.

**Verified 2026-12-20** — Release 0.12.0 matches both package manifests, APP_VERSION, and the About route. All 33 documentation tests and five Settings route tests passed. Typecheck, lint, scoped Prettier, and diff checks passed. Both F009 dependency lists include F008. Operator UAT is pending.

**Checkpoint**: Release metadata and affected documentation are synchronized.

---

## Phase 06: Feature Verification (MANDATORY)

**Purpose**: Execute final verification against the completed F009 feature candidate AFTER Release Prep using `scripts/prompts/agent-07-feature-verification.md`.

- [x] **T036** `[US1–US7]` Execute all standard quality gates
  - **Commands**: `npm run test:run`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build`
  - **Expected result**: All 5 commands exit `0` with zero failures.

- [x] **T037** `[US5, US7]` Verify migration `0011 → 0012`, `db:backup`/`db:restore` recovery, and F004 capacity golden fixture parity
  - **Expected result**: `tests/integration/pi-board-migration-backup.test.ts`, existing F004 capacity golden unit/integration tests, and full integration suite pass on real PGlite.

- [x] **T038** `[US1–US6]` Execute full visual regression suite and review Tier 2 screenshots
  - **Commands**: `npm run test:visual`
  - **Expected result**: All visual specs pass; Tier 2 screenshots at `1440px` reviewed against v5.0 Boards `1`, `1.1–1.3`, `1c`, `1d`, `3`, and `5w-f` (confirming documented deviations `D1–D10`).

- [x] **T039** `[US1–US7]` Execute full E2E and accessibility suite
  - **Commands**: `npm run test:e2e`
  - **Expected result**: All E2E specs and `@axe-core/playwright` checks (`1440px`, `1024px`, `768px`) pass with zero violations.

- [x] **T040** `[US1–US7]` Perform real-browser walkthrough of US1–US7 Independent Tests
  - **Expected result**: Verified in real browser: `/` Team PI Board (non-scrolling outer viewport, frozen Sprint headers & Project lanes, Zoom/Fit/Zoom-to-Sprint, Filters Highlight, Legend, freehand drag + lane resize persistence, Project-lane hatch block, Sprint move / Make Stretch / Commit confirmation dialogs, Ended-Sprint & Closed-item guards, `+ Buffer` CRUD & cross-Sprint move confirm, live Load Plan Checks + crosshair locate, `Features` view derived spans & vertical drag), `/capacity` Board 3 alignment (PI velocity field and override, Team Deduction mode toggle leaving PI `overhead_deductions` unchanged, live Planned/Budget SP + Sprint load `%` pills + 100% validation & snapshot independence), `/features/[id]` (roll-up, Progress tiles, Stories table, `+ Story`, persistent Discussion, Estimate History, History tab, Change Project & Move PI impact previews), empty/loading/error states, keyboard operation, non-color status indicators, and `/glossary` `team-pi-board` link.

- [x] **T041** `[US7]` Populate `## Verification Record` below with exact verification date, branch, verified source commit SHA, working-tree status, command results, workflows executed, and any residual risks or skipped checks.

- [x] **T042** `[US1–US7]` Operator UAT completed and accepted for US1–US7 on 2026-12-22.

**Checkpoint**: All mandatory verification requirements pass and are recorded; feature is ready for Operator UAT.

---

## Verification Record

### F009 Final Phase 06 Verification — PASS — 2026-12-22

Verified source `063aa96bd20e8d291eda016e719537f63c4cc872` on `009-team-pi-board-allocation`. Tracked working tree contained five documentation-only updates (`CHANGELOG.md`, `docs/REPO_MAP.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/domain-model.md`, `docs/architecture/overview.md`) synchronizing migration `0013_optional_buffer_holder.sql` and optional Buffer holders (plus unrelated untracked `debug.log`). No source, migration, config, or test files were modified during verification.

| Check | Result | Evidence / Notes |
| --- | --- | --- |
| `npm run lint` | PASS | `eslint .` exited `0` |
| `npm run format:check` | PASS | `prettier --check .` exited `0` |
| `npm run typecheck` | PASS | `tsc --noEmit` exited `0` |
| `npm run build` | PASS | `next build --webpack` exited `0` |
| `npm run test:run` | PASS | `64/64` files, `423/423` tests (`63/64` / `420/423` sandboxed + `tests/integration/lock-alias.test.ts` `3/3` unsandboxed due to Windows sandbox symlink `EPERM`), covering PGlite migration `0011 → 0012 → 0013`, `db:backup`/`db:restore`, F004 capacity golden fixtures (`4/4`), and `docs-completeness.test.ts` (`33/33`) |
| `npm run test:visual` | PASS | `41/41` passed across `1440px`, `1024px`, `768px`, and `2160px` wide viewport |
| `npm run test:e2e` | PASS | `46/46` passed including `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px` |
| Browser walkthrough (`T040`) | PASS | Real Chromium walkthrough against `next start` (`0.12.0`) with fresh isolated `npm run db:seed` database (`47` work items, Kestrel load bands amber/red/green): `0` console errors, `0` 4xx/5xx responses; visually inspected `/` Fit, v6.0 Filters `View` popover, `Features` view (`1 unscheduled Features`), `Plan checks` modal, v6.0 `Add buffer` dialog with optional `Unassigned` holder (create + delete), `/capacity` v6.0 `PiVelocityField` + live matrix, and `/features/[id]` with resolved actor names |

- **Operator UAT (`T042`)**: Accepted by operator on `2026-12-22`; `docs/feature-roadmap.md` reflects `12 / 22` with F009 checked.
- **Known failures / skipped checks**: None. Note that host Chrome `DevToolsActivePort` was unavailable, so the real-browser walkthrough was executed via Playwright Chromium against the `next start` production build.

### PR #18 review follow-up — 2026-12-21

Focused checks passed on the changes committed as `738b45af16548257532ccd4dac5bf0fda3e3ddc0` on `009-team-pi-board-allocation`. The tracked tree was clean after the source commit. The checks below supplement the original Phase 06 record. Operator UAT remains pending.

- `npm run test:run -- pi-board feature-page seed-mock-data registry-service capacity-persistence` passed 47/47 across eight files after updating the Sprint totals and archival assertions for the additional seeded Buffer.
- `playwright test pi-board.spec.ts feature-page.spec.ts --workers=1` passed 5/5 on Chromium, including the delayed layout save across a View change, pending Feature edits, actor names, keyboard Buffer movement with load confirmation, and responsive visual and accessibility checks.
- Typecheck, lint, changed-file Prettier and whitespace checks passed. The production Playwright build succeeded.
- CI at `a453c31` exposed a resize shortcut sent while Work Item changes were refreshing. The separator now reports its disabled state and ignores input until ready. The browser test waits for readiness before resizing. The same five Playwright cases, typecheck, changed-file lint and formatting passed again locally.

### F009 — PASS — 2026-12-21

Verified source `5d2d66296bbfbcdbf23c9a0d1b16ad6f365aba28` on `009-team-pi-board-allocation`. All tracked inputs were clean. An unrelated untracked `debug.log` was excluded. This record is a subsequent documentation-only update.

| Command | Result | Evidence |
| --- | --- | --- |
| `npm run test:run` | PASS | 423 tests in 64 files, including real PGlite migration 0011 → 0012, backup/restore, F004 golden fixtures and lock aliases |
| `npm run lint` | PASS | Exit 0 |
| `npm run format:check` | PASS | Exit 0 |
| `npm run typecheck` | PASS | Exit 0 |
| `npm run build` | PASS | Production build, exit 0 |
| `npm run test:e2e` | PASS | 46/46 in 6.0 minutes, including Preferences → Capacity → Calendar and axe at 1440, 1024 and 768px |
| `npm run test:visual` | PASS | 41/41 in 3.5 minutes, run separately before E2E |

An earlier run at `81aadef` passed 46/46 E2E but failed the 1440px Capacity center alignment assertion (40/41 visual). The corrected CSS gives all summary items a shared row height. The test assertion is unchanged.

The Preferences test waits for the canonical Capacity URL and persisted Team and PI before Calendar navigation. Production (3100) and fault simulation (3101) used separate Next.js output directories and databases. Both servers released their ports.

Chromium covered US1–US7 across board layout, zoom, filters, legend, card and lane persistence, scheduling confirmations and guards, Buffers, Plan Checks, Capacity inputs and allocation, Feature roll-up, Stories, Discussion, History, impact previews and Glossary. An additional production walkthrough on an isolated seeded database recovered from a simulated 503 with Retry, resized a lane by keyboard, dragged a Feature bar from (28, 263) to (28, 279), confirmed its position after reloading and reopening Features, and followed its link.

Reviewed 1440px Fit and full board, Move, Stretch, blocked hint, Plan Checks, Legend, Capacity and Feature Details against v5.0 Boards 1, 1.1–1.3, 1c, 1d, 3 and 5w-f with D1–D10, plus compact Fit and the velocity override separator. Screenshots use fixture data. No mandatory checks skipped or unresolved failures. Operator acceptance followed on 2026-12-22.

### T042 — Operator UAT

- [x] US1 — Check sticky headers and lanes, Fit, Sprint zoom, Highlight and Legend.
- [x] US2 — Drag and resize, reload, then try Move, Stretch, Commit and blocked scheduling.
- [x] US3 — Check derived Feature spans and vertical placement after reopening Features.
- [x] US4 — Create, move and delete a Buffer. Locate a live load issue through Plan Checks.
- [x] US5 — Compare Capacity loads, velocity override, deduction modes and 100% allocation validation.
- [x] US6 — Add a Story and comment, check progress and history, and preview Project and PI changes.
- [x] US7 — Check Glossary navigation and confirm board data survives backup and restore in an isolated test environment.

**Accepted 2026-12-22.** The operator confirmed UAT passed after the fixes through UAT-022. F009 is marked complete in the roadmap.

## Historical verification — superseded by the pass above


### Findings follow-up — 2026-12-21

All findings below were addressed in the working tree based on `d9719b1903277bdfb23ea602de89220e34e874e8`. The original verification record describes that commit before remediation. A clean-commit verdict and T042 operator handoff remain pending.

- **T038** — `npm run test:visual` passed 41/41 in 3.3 minutes. The live Capacity summary restores the amber override background at all three widths. Removed the unused KPI strip and its CSS. Reviewed the updated board, Capacity and Feature screenshots, including the 768px Fit header and long Story title fixture.
- **T039** — The first E2E rerun passed 45/46 and exposed a redirect readiness race. After waiting for the organization read, `npm run test:e2e` passed 46/46 in 5.5 minutes including accessibility. Playwright now builds and serves the application on 3100, with a separate development server on 3101 for the two simulated failure scenarios. Both full suites exited normally on Windows and released both ports. No listener warnings or Webpack runtime errors appeared in the final logs.
- **UI** — Sprint labels avoid duplicate IP markers. The name truncates separately from NOW. Board zoom clears attribution and drag previews keep SP visible. Feature details use single-line table headings, padded SP, a labelled colour swatch and distinct NOW and CURRENT pills. Category defaults no longer overwrite custom or existing Buffer titles.
- **Regression checks** — `npm run test:run` passed 423/423 across 64 files outside the Windows sandbox, including lock aliases. Typecheck, lint, formatting and whitespace checks passed. Both browser runs built the production application in the isolated Playwright output directory.

### Verification Summary

- Status: Needs Changes
- Feature: F009 — Team PI Board & Allocation
- Branch: `009-team-pi-board-allocation`
- Verified source SHA: `d9719b1903277bdfb23ea602de89220e34e874e8`
- Verification date: `2026-12-21`
- Working-tree status: Clean tracked working tree before Phase 06 verification (only pre-existing untracked `debug.log`). Only `specs/009-team-pi-board-allocation/tasks.md` was updated during Phase 06.

### Quality Gates

| Check | Result | Notes |
|---|---|---|
| Unit/domain tests (`npm run test:run`) | PASS | `63/64` files (`419/422` tests) passed in sandbox; `tests/integration/lock-alias.test.ts` (`3/3`) failed with Windows sandbox symlink `EPERM` and passed `3/3` outside sandbox (`64/64` files, `422/422` tests total). |
| Lint (`npm run lint`) | PASS | `eslint .` exited `0`. |
| Formatting (`npm run format:check`) | PASS | `prettier --check .` exited `0`. |
| Type checking (`npm run typecheck`) | PASS | `tsc --noEmit` exited `0`. |
| Production build (`npm run build`) | PASS | `next build --webpack` exited `0`; `/` and `/features/[id]` compiled cleanly as dynamic routes. |
| Integration | PASS | All PGlite integration suites passed (`pi-board-service`, `pi-board-api`, `pi-board-migration-backup`, `feature-page-service`, `capacity-persistence`, `capacity-routes`, `seed-mock-data`, `lock-alias` unsandboxed, etc.). |
| Visual (`npm run test:visual`) | FAIL | `38/41` passed; `3` deterministic failures in `tests/visual/settings-m0-alignment.spec.ts:83:3` (`1440px`, `1024px`, `768px`) where overridden `Normalized velocity` `<article>` computed `background-color: rgba(0, 0, 0, 0)` instead of `rgb(252, 239, 226)`. All F009 visual specs (`pi-board`, `capacity-planner`, `feature-page`, `shell-fidelity`) passed; Tier 2 screenshot review surfaced minor visual polish defects. |
| E2E (`npm run test:e2e`) | FAIL | Full 46-test run had `39/46` passed and `7` failures (`organization-cadence.spec.ts`, 4× `settings-m0-alignment.spec.ts`, 1× `team-calendar.spec.ts`, 1× `work-items.spec.ts`) from `next dev` server stalls / 12s navigation timeouts after test 21. All F009 E2E specs (`pi-board`, `feature-page`, `capacity-planner`, `glossary`, `foundation-smoke`) passed on the full run, and re-running the 4 failed specs in isolation passed `16/16`. |
| Browser walkthrough | PASS (with observations) | Executed real Chromium walkthrough against `next start` production build (`0.12.0`) with isolated `npm run db:seed` database (`47` work items): `0` console errors, `0` 4xx/5xx network responses, non-scrolling `1440×900` `/` viewport, Filters/Highlight Escape retention (`m9`), Legend, `Features` view, Plan Checks, Buffer create/delete, `/capacity` Board 3 & null-forecast rendering, `/projects` → `Open as page` → `/features/[id]` Discussion reload persistence & History tab, and `1024px`/`768px` overflow checks. Surfaced `OWNE`/`R` header wrap in `/features/[id]` Stories table and `IP Sprint · IP` suffix duplication. |

### Additional Verification

| Workflow | Result | Evidence / Notes |
|---|---|---|
| Migration (`0011 → 0012`) | PASS | `tests/integration/pi-board-migration-backup.test.ts` and `tests/integration/migration-upgrade.test.ts` passed on real PGlite. |
| Backup and recovery (`db:backup` / `db:restore`) | PASS | `tests/integration/pi-board-migration-backup.test.ts`, `backup-restore.test.ts`, `backup-locking.test.ts`, `backup-recovery.test.ts` passed. |
| Golden fixtures (F004 capacity parity) | PASS | `tests/unit/capacity-golden.test.ts` (`4/4`) and `tests/unit/capacity-engine.test.ts` (`36/36`) passed. |
| Accessibility (`@axe-core/playwright` 1440/1024/768) | PASS | Zero axe violations across all F009 E2E suites (`pi-board`, `feature-page`, `capacity-planner`, `glossary`, `foundation-smoke`) and all other E2E suites (including `work-items`, `team-calendar`, `settings-m0-alignment` on rerun). |

### Known Failures and Residual Risks

1. **BLOCKER (Visual Regression — `npm run test:visual` `38/41`)**: `tests/visual/settings-m0-alignment.spec.ts:83:3` fails at `1440px`, `1024px`, and `768px` on line 114 (`expect(tile).toHaveCSS('background-color', 'rgb(252, 239, 226)')` received `rgba(0, 0, 0, 0)`). Root cause: `CapacitySummaryHeader.tsx` replaced `<section className={styles.kpis}>` with `<section className={styles.summary}>`, so `.kpis .velocityOverridden { border-color: #e3ad68; background: #fcefe2; }` (`src/ui/capacity/capacity.module.css:263-266`) no longer matches, and `.summary .velocityOverridden` (`capacity.module.css:760-762`) only sets `color: #924507;`.
2. **BLOCKER (Full E2E Suite Reliability — `npm run test:e2e` `39/46`)**: Running all 46 E2E tests against a single `next dev --webpack` server (`scripts/test/start-playwright-server.ts`) hit 7 failures (`organization-cadence.spec.ts:135`, 4× `settings-m0-alignment.spec.ts`, `team-calendar.spec.ts:49`, `work-items.spec.ts:523`) with 12s `page.goto` timeouts, hung `Loading capacity…`/`Loading Team backlog…` states, `[WebServer] MaxListenersExceededWarning` on `[Socket]` during `pi-board.spec.ts`, and `TypeError: __webpack_require__.C is not a function` on `/api/work-items/[id]/comments`. All 16 tests in those 4 specs pass `16/16` in isolation.
3. **MINOR (Visual — `/features/[id]` Stories table `OWNER` header wraps mid-word)**: On `src/ui/features/feature-page.module.css:7`, `.page { overflow-wrap: anywhere; }` causes the `OWNER` column `<th>` in `FeatureStoriesTable` to split onto two lines (`OWNE` / `R`) when long Story titles are present (observed on seeded `F-1` `Saved cards`).
4. **MINOR (Visual — Team PI Board `768px` Fit zoom header overlap)**: In `test-results/.../768-fit.png`, long Sprint titles (`Sprint prefill`) overlap the `NOW` badge pill at narrow column widths (`32%` Fit zoom) inside `SprintHeaderRow.tsx:31-34` / `pi-board.module.css:407-411`.
5. **MINOR (Visual/Data — Duplicate `"IP Sprint · IP"` label)**: `SprintHeaderRow.tsx:33` (and `FeatureProgressSection` / Capacity headers) unconditionally append `' · IP'` whenever `kind === 'ip'`, producing `IP Sprint · IP` when an IP Sprint's name already includes `"IP"` (observed across `/`, `/capacity`, and `/features/[id]` on the seeded DB).
6. **MINOR (Cleanup — Dead `CapacityKpiStrip.tsx` & `.kpis` CSS)**: `src/ui/capacity/CapacityKpiStrip.tsx` is now unreferenced dead code after `T024`, and `.kpis` rules in `capacity.module.css` remain orphaned.
7. **INFO / Polish**:
   - `React Flow` attribution text in the bottom-right corner sits directly underneath/crowded by `.zoom` (`BoardZoomBar`).
   - Hover tooltip `New · Unassigned` on `WorkItemBoardCard` (`pi-board.module.css:113-131`) positions at `top: 2px; right: 4px`, covering the `05 SP` badge while dragging/hovering (visible in `blocked.png`).
   - On `/features/[id]`, `Estimate History` renders `Revision 1 Edit latest` with tight spacing and no `CURRENT` pill, `Sprint prefill NOW` renders `NOW` as plain text instead of a pill, `Colour` select displays lowercase token (`sky`) without a swatch, and `SP` column is unpadded (`3` vs `03`).
   - In `BufferDialog.tsx:100-108`, changing Category unconditionally overwrites the `Title` input even when editing an existing Buffer or after typing a custom title.
   - Playwright `webServer` teardown (`scripts/test/start-playwright-server.ts`) hangs on Windows after all tests complete instead of exiting cleanly.

### Skipped Checks

- Host Chrome DevTools `browser` subagent attachment was unavailable (`DevToolsActivePort` not present in default Chrome profile). Real-browser walkthrough (`T040`) was executed instead via Playwright Chromium against the `next start` production build (`0.12.0`) and an isolated `npm run db:seed` database.
- `T042` Operator UAT handoff is withheld until the blocking visual regression and full-suite E2E instability are resolved and re-verified (`Pass`).
