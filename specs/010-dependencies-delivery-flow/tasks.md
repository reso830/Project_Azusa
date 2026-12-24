# Tasks: Dependencies & Delivery Flow (F010)

**Branch**: `010-dependencies-delivery-flow` | **Date**: 2026-12-22  
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Data Model**: [data-model.md](./data-model.md) · **Contracts**: [contracts/api.md](./contracts/api.md) · **Research**: [research.md](./research.md) · **Quickstart**: [quickstart.md](./quickstart.md)

## Conventions

- **Status legend**: `[x]` done · `[ ]` pending · `[~]` skipped (with justification)
- **Parallel marker**: `[P]` indicates tasks touching distinct files with no shared edits that can run in parallel within the same phase
- **Phase dependencies**: `01 → 02 → 03 → 04 → Release Prep (05) → Feature Verification (06)` (every phase is additive and leaves the working tree coherent, passing `npm run typecheck` at every phase boundary)
- **Project commands**: `npm run test:run` · `npm run lint` · `npm run format:check` · `npm run typecheck` · `npm run build` · `npm run test:visual` · `npm run test:e2e` · `npm run db:migrate` · `npm run db:backup` · `npm run db:restore` · `npm run db:seed`

## Phase Summary

| Phase | Focus | Task IDs | User Stories |
|---|---|---|---|
| **01** | Pure Dependency Domain Engine, Tracker Drop & Buffer-Lane Helpers, 8-Anchor Routing & Unit Tests | `T001–T005` | `US1, US2, US3, US4, US5` |
| **02** | Persistence Schema, Additive Migration `0014`, Placement/Reference Guards & Migration/Backup Tests | `T006–T010` | `US1, US2, US3, US6` |
| **03** | Transactional Dependency Services, Cross-Feature & Board Integrations, HTTP APIs, Seed Data & Integration/Contract Tests | `T011–T018` | `US1, US2, US3, US4, US5, US6` |
| **04** | v7.0 Visual-Fidelity UI: Work Item Views, Feature Page, Team PI Board (`Stories` View) & Playwright Suites | `T019–T027` | `US1, US2, US3, US4, US5, US6` |
| **05** | Release Prep (Version Sync `0.13.0` & Living Documentation) | `T028–T033` | `US6` |
| **06** | Feature Verification (Full Quality Gates, Real-Browser Walkthrough & Operator UAT Handoff) | `T034–T040` | `US1, US2, US3, US4, US5, US6` |

---

## Phase 01: Pure Dependency Domain Engine, Tracker Drop & Buffer-Lane Helpers, 8-Anchor Routing & Unit Tests

**Purpose**: Establish Azusa's pure, React-Flow-free dependency domain engine (`src/domain/dependencies/`), add backward-compatible tracker-drop and Buffer-eligible-lane helpers to `src/domain/pi-board/`, implement the pure 8-anchor SVG routing helper, and prove all graph, timing, classification, and Plan Check invariants via deterministic TDD unit tests without breaking any existing Phase 03/04 consumers (`SR-001`, `Constitution Principles III & V`).

- [x] **T001** `[P]` `[US1, US2, US3, US5]` Implement pure dependency graph, timing, classification, tracker-drop, and Buffer-lane helpers
  - **Target files/components**: `src/domain/dependencies/graph.ts`, `src/domain/dependencies/timing.ts`, `src/domain/dependencies/classification.ts`, `src/domain/pi-board/fence.ts`, `src/domain/pi-board/layout.ts`, `src/domain/pi-board/buffers.ts`
  - **Expected behavior**:
    - `graph.ts`: Export canonical direction normalizer (`normalizeDirectedDependency(currentId, targetId, direction)`), self-link & duplicate validation, `detectDependencyCycle(edges, candidateEdge)` (validating against **all persisted edges including links touching `Removed` work items** per `A3`, returning the cycle path for clear error messages), `getTransitiveChain(selectedNodeId, edges)` (reverse + forward BFS returning `{ nodeIds, edgeIds }` for `Selected card` mode), and minimal deterministic `computeDeliveryFlowOrder(activeNodes, activeEdges)` (Kahn topological waves supporting multiple predecessors/successors, branching, converging, and independent chains without artificial linear edges).
    - `timing.ts`: Export `evaluateInternalDependencyTiming(predecessor, successor)` enforcing single-Sprint Stretch (`A1`: uses assigned `sprint_id` only; zero Stretch-slice logic), same-ART timing (identical `iterationId` → `same_sprint`; otherwise compare canonical iteration `startDate`), and cross-ART Team-offset calendar boundaries (`A1`: `P.scheduledEndDate < S.scheduledStartDate` → `on_time`, `P.scheduledEndDate > S.scheduledEndDate` → `late`, overlapping window with `P.scheduledEndDate <= S.scheduledEndDate` → `same_sprint`, unscheduled → `not_evaluable`); export `evaluateExternalSprintTiming(external, consumer)` (`status === 'arrived'` → `'arrived'` clearing lateness per `A2`/`OD3`; same-ART uses canonical `startDate`; cross-ART `OD2` uses **canonical landing Sprint bounds (zero Team offset)** for the external endpoint against the moved consumer's **Team-offset Sprint schedule**), `evaluateExternalCalendarStatus(external, today)` (`arrived` green / `expectedDate < today` red `Late` / amber `Upcoming`), `deriveInitialLandingSprintId(expectedDate, piSprints)` (in-PI strict containment initialization without forcing out-of-PI dates per `A5`), and `resolveMirrorSprintIndex(sourceSprint, boardSprints, sameArt)` (`A3` exact match for same ART; calendar overlap preferring Sprint containing `scheduledEndDate` for cross-ART; `null` when unscheduled or out-of-PI).
    - `classification.ts`: Export `formatDependencyDisplayName(customName, predKey, predTitle)`, `classifyInternalDependency(pred, succ)` (`same_feature` | `cross_feature` | `cross_project` | `cross_team` | `cross_art`), and `classifyFeatureDependency(featureId, edge)` (`internal` | `incoming` | `outgoing` | `external`, active children only).
    - `src/domain/pi-board/fence.ts`, `layout.ts`, `buffers.ts` *(backward-compatible additions only)*: Extend `Subject` in `fence.ts` to `'work_item' | 'buffer' | 'external_dependency'`, add `classifyTrackerDrop(boardX, sprintCount)` (majority-width Sprint, tie to earlier Sprint, zero Stretch zone, Ended Sprints allowed, normalized via `SPRINT_COL_WIDTH`/`CARD_WIDTH` — no hardcoded literals), add optional `defaultMinHeightPx = 120` parameter to `computeLaneMinHeightPx` in `layout.ts`, and export `EXTERNAL_DEPENDENCIES_LANE = '__external_dependencies__'` + `isBufferEligibleLane(lane)` (`!lane.isExternalDependenciesLane` / `lane.laneKey !== EXTERNAL_DEPENDENCIES_LANE`) in `buffers.ts`.
  - **Constraints**: Strictly pure TypeScript; zero imports from React, `@xyflow/react`, Next.js, or Drizzle/PGlite (`SR-001`); reuse `dateRangesOverlap` from `src/domain/organization/cadence.ts`; preserve 100% compatibility with all existing F009 callers.
  - **Validation/test location**: `tests/unit/dependencies-domain.test.ts` & `tests/unit/pi-board-domain.test.ts` (`T004`).
  - **Out-of-scope files/components**: Database queries, HTTP routes, or widening existing consumer read-model interfaces (`Phases 02–03`).

- [x] **T002** `[P]` `[US1–US5]` Implement standalone dependency Plan Checks, Zod schemas, and dependency read-model contracts
  - **Target files/components**: `src/domain/dependencies/plan-checks.ts`, `src/domain/dependencies/schemas.ts`, `src/domain/dependencies/read-models.ts`, `src/domain/dependencies/index.ts`
  - **Expected behavior**:
    - `plan-checks.ts`: Implement `evaluateDependencyPlanChecks(boardItems, internalDeps, externalLinks)` generating live advisory `order` (same-Team late predecessors) and `cross_team` (cross-Team/cross-ART late predecessors — **including later-PI predecessors whose mirrors are omitted from the board** per `A3` — and non-`Arrived` late external dependencies whether or not a tracker is rendered, including retained foreign-ART links per `OD1`/`OD2`) issues with exact v7.0 plain-language messages (`data-model.md §3.5`), plus `mergeBoardPlanChecks(dependencyIssues, loadIssues)` sorting `order` → `cross_team` → `load`.
    - `schemas.ts`: Strict Zod schemas matching `contracts/api.md` (`CreateInternalDependencySchema`, `UpdateInternalDependencySchema`, `DependencyCandidatesQuerySchema`, `ListExternalDependenciesQuerySchema`, `CreateExternalDependencySchema` including optional `boardTeamId` enforcing `workItemIds.length >= 1` when set per `OD1`, `UpdateExternalDependencySchema`, `LinkExternalDependencySchema`, `MoveExternalDependencySprintSchema` validating `xPx` against `0..SPRINT_COL_WIDTH - CARD_WIDTH`, `DeleteExternalDependencySchema` requiring `expectedMutationVersion`, `expectedLinkedWorkItemIds`, and `confirmed: true`).
    - `read-models.ts` & `index.ts`: Export standalone typed read models (`WorkItemDependenciesView`, `FeatureDependenciesView`, `PiBoardCrossTeamMirrorCard`, `PiBoardExternalTrackerCard` without any Arrived badge field per `OD3`, `PiBoardDependencyLine`, `OrderPlanCheckIssue`, `CrossTeamPlanCheckIssue`, `UnifiedBoardPlanCheckIssue`).
  - **Constraints**: Keep all new types standalone in `src/domain/dependencies/` during Phase 01 (do **not** widen `TeamPiBoardView`, `BoardPlanCheckIssue`, or `WorkItemDetail` until `T013`/`T014` update producers and consumers together) so `T005` `npm run typecheck` stays green; strict Zod objects; zero `any`; never accept client-supplied `today` or `actor`.
  - **Validation/test location**: `tests/unit/dependencies-domain.test.ts` (`T004`).
  - **Out-of-scope files/components**: Updating `src/domain/pi-board/read-models.ts` or `src/domain/work-items/read-models.ts` (`T013`/`T014`).

- [x] **T003** `[P]` `[US3, US4]` Implement pure 8-anchor SVG connector routing and nearest-anchor snapping helper
  - **Target files/components**: `src/ui/pi-board/dependency-routing.ts`
  - **Expected behavior**: Export pure geometric helpers matching `docs/handoffs/azusa-handoff-v7.0.zip → prototype/Main.dc.html#L885-L943` and `prototype/PIBoardDependency.dc.html`:
    - `getCardAnchors(rect)` returning the 8 anchor points (`top: 25%, 50%, 75%`; `bottom: 25%, 50%, 75%`; `left: 50%`; `right: 50%`) with outward normal vectors `(nx, ny)`.
    - `routeDependencyConnectors(nodesById, lines)` selecting optimal source/target anchor pairs with normal-alignment penalty (`+1000` when pointing away) and shared-anchor spreading penalty (`+40`), producing SVG cubic Bézier path `d` and arrowhead polygon path `head` pointing predecessor → successor.
    - `findNearestAnchor(point, targetRect)` for live pointer snapping during interactive connection drawing (`≥ 75%` zoom).
  - **Constraints**: Pure TypeScript geometry math; zero React Flow edge state; zero DOM access so it runs deterministically in Vitest.
  - **Validation/test location**: `tests/unit/dependency-routing.test.ts` (`T004`).
  - **Out-of-scope files/components**: SVG rendering component (`T023`).

- [x] **T004** `[US1–US5]` Write comprehensive pure domain, tracker-drop, and 8-anchor routing unit tests — *depends on `T001, T002, T003`*
  - **Target files/components**: `tests/unit/dependencies-domain.test.ts`, `tests/unit/dependency-routing.test.ts`, `tests/unit/pi-board-domain.test.ts`
  - **Expected behavior**:
    - `dependencies-domain.test.ts`: Test directionality (`Needs`/`Needed by`), self-link & duplicate rejection, direct & transitive cycle detection (including cycles passing through `Removed` items `A3`), upstream/downstream transitive chains (linear, branching, converging, diamond, disconnected), minimal deterministic topological delivery flow without artificial edges, default vs. custom display naming, same-ART timing (identical `iterationId` → `same_sprint`; canonical `startDate` → `on_time`/`late`; unscheduled → `not_evaluable`), single-Sprint Stretch timing (`A1`: Stretch predecessor in `S_k` with successor in `S_{k+1}` is `on_time`), cross-ART Team-offset calendar boundaries (`A1`: `P.endDate < S.startDate`, `P.endDate === S.startDate`, `P.endDate === S.endDate`, `P.endDate > S.endDate`), **cross-ART external timing with nonzero consumer Team offset (`OD2`: canonical landing Sprint bounds with zero offset vs. consumer Team `sprintOffsetWorkdays = -1` flipping a boundary case from `same_sprint` to `late`)**, external `deriveInitialLandingSprintId` (in-PI vs. out-of-PI `A5`), external Sprint timing vs. `expectedDate` calendar pill vs. `Arrived` clearance (`A2`/`A5`/`OD3`), Feature classification (`internal`/`incoming`/`outgoing`/`external` — one row per active child association, excluding `Removed`), `resolveMirrorSprintIndex` (same-ART, cross-ART single & multi-Sprint overlap, out-of-PI, unscheduled), unified `Order` / `Cross-team` (including off-board later-PI & retained foreign-ART external links `A3`/`OD1`/`OD2`) / `Load` Plan Checks, and Zod schema validation/rejections (including `boardTeamId` requiring `workItemIds.length >= 1`, `DeleteExternalDependencySchema` requiring `expectedLinkedWorkItemIds` & `confirmed: true`, and `MoveExternalDependencySprintSchema` using `SPRINT_COL_WIDTH - CARD_WIDTH`).
    - `pi-board-domain.test.ts` (extended): Test `classifyTrackerDrop` majority-width Sprint boundary (`<50%`, `=50%` tie to earlier Sprint, `>50%`, zero Stretch, Ended Sprints allowed, `xPx` normalized within `0..SPRINT_COL_WIDTH - CARD_WIDTH`), `computeLaneMinHeightPx(..., 200)`, and `isBufferEligibleLane`.
    - `dependency-routing.test.ts`: Test 8-anchor coordinates, normal-aligned routing, shared-anchor spreading, arrowhead orientation, and nearest-anchor snapping.
  - **Constraints**: Pure Vitest suite; verify zero React/React Flow/DB imports in `src/domain/dependencies/`.
  - **Validation/test location**: `npx vitest run tests/unit/dependencies-domain.test.ts tests/unit/dependency-routing.test.ts tests/unit/pi-board-domain.test.ts`.
  - **Out-of-scope files/components**: PGlite integration tests (`Phases 02–03`).

- [x] **T005** Phase Verification — Pure Domain Engine & Routing Unit Tests — *depends on `T001–T004`*
  - **Validation/test location**: `npx vitest run tests/unit/dependencies-domain.test.ts tests/unit/dependency-routing.test.ts tests/unit/pi-board-domain.test.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run `npx vitest run tests/unit/dependencies-domain.test.ts tests/unit/dependency-routing.test.ts tests/unit/pi-board-domain.test.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: All pure dependency domain, routing, and PI board unit tests pass; `typecheck` and `lint` exit `0` with zero broken consumers.
- **Deferred verification**: Full repository regression suite reserved for Phase 06.

**Checkpoint**: Independent dependency engine, timing/classification rules, unified Plan Checks, tracker-drop math, Buffer-lane isolation helper, schemas, and 8-anchor routing math are verified with zero UI or DB coupling.

---

## Phase 02: Persistence Schema, Additive Migration `0014`, Placement/Reference Guards & Migration/Backup Tests

**Purpose**: Introduce canonical `work_item_dependencies`, `external_dependencies`, and `work_item_external_dependencies` tables and extend `board_placements_subject_valid` via additive migration `0014_dependencies_delivery_flow.sql`, extend board placement invalidation and reference guards, and prove clean `0013 → 0014` upgrade and `db:backup`/`db:restore` round-trip integrity on real PGlite (`Constitution Principle IV`).

- [x] **T006** `[US1, US2, US6]` Define Drizzle schemas for internal and external dependencies and extend `board_placements`
  - **Target files/components**: `src/persistence/schema/dependencies.ts`, `src/persistence/schema/pi-board.ts`, `src/persistence/schema/index.ts`
  - **Expected behavior**:
    - `dependencies.ts`: Define `workItemDependencies` (`from_work_item_id`, `to_work_item_id` with `ON DELETE CASCADE`, `CHECK (from_work_item_id <> to_work_item_id)`, `UNIQUE (from_work_item_id, to_work_item_id)`, optional `name`/`note` length checks, bidirectional indexes), `externalDependencies` (`train_id` `ON DELETE RESTRICT`, required `title`/`provider`, optional `contact`/`expected_date`/`landing_sprint_id` (`ON DELETE RESTRICT`)/`note`, `status` in `('upcoming','arrived')`, `mutation_version`, indexes), and `workItemExternalDependencies` (composite PK `(external_dependency_id, work_item_id)` with `ON DELETE CASCADE`, `created_at`, `created_by`, work-item index) matching `data-model.md §§2.1–2.3`.
    - `pi-board.ts`: Extend `boardPlacements.subjectType` enum and `board_placements_subject_valid` CHECK to `('work_item','buffer','feature','external_dependency','cross_team_mirror')`.
    - `index.ts`: Export `./dependencies`.
  - **Constraints**: Zero changes to unrelated F001–F009 tables; preserve `auditColumns()` conventions.
  - **Validation/test location**: `npm run typecheck` and `tests/integration/dependencies-migration-backup.test.ts` (`T009`).
  - **Out-of-scope files/components**: Application services (`Phase 03`).

- [x] **T007** `[US6]` Author additive migration `0014_dependencies_delivery_flow.sql` and update Drizzle journal/snapshot — *depends on `T006`*
  - **Target files/components**: `src/persistence/migrations/0014_dependencies_delivery_flow.sql`, `src/persistence/migrations/meta/_journal.json`, `src/persistence/migrations/meta/0014_snapshot.json`
  - **Expected behavior**: Write additive SQL creating `work_item_dependencies`, `external_dependencies`, and `work_item_external_dependencies` with all CHECK/UNIQUE/FK/index constraints and updating `board_placements_subject_valid` via `DROP CONSTRAINT` + `ADD CONSTRAINT` without modifying existing placement rows; append entry `14` (`0014_dependencies_delivery_flow`) to `meta/_journal.json`; generate `meta/0014_snapshot.json`.
  - **Constraints**: Never alter prior migrations `0000–0013`; zero data loss upgrading from `0013_optional_buffer_holder.sql`.
  - **Validation/test location**: `tests/integration/dependencies-migration-backup.test.ts` (`T009`).
  - **Out-of-scope files/components**: Seed data (`T015`).

- [x] **T008** `[P]` `[US2, US3]` Extend `placement-store.ts` for cross-Team mirror invalidation, external tracker invalidation, and external dependency reference guards — *depends on `T006`*
  - **Target files/components**: `src/application/pi-board/placement-store.ts`
  - **Expected behavior**:
    - Update `invalidateWorkItemBoardPlacementsInTx(tx, ids)` to delete `board_placements` rows matching `subject_type IN ('work_item', 'cross_team_mirror')` and `subject_id IN ids` so cross-Team mirrors auto-reposition cleanly whenever a providing Team replans, moves, removes, restores, or deletes a work item.
    - Add `invalidateExternalDependencyBoardPlacementsInTx(tx, ids, excludeBoardInstanceId?)` to clean stale `'external_dependency'` tracker placements across Team boards when `landing_sprint_id` changes or an `ExternalDependency` is deleted.
    - Add `guardExternalDependencyReferences(tx, scope, entity)` (next to `guardBufferReferences`) returning clear `ConflictError` (`409`) messages on ART or Sprint deletion.
  - **Constraints**: Keep all existing `placement-store.ts` exports backward-compatible.
  - **Validation/test location**: `tests/integration/dependencies-service.test.ts` (`Phase 03`).
  - **Out-of-scope files/components**: Route handlers (`Phase 03`).

- [x] **T009** `[US6]` Add `0013 → 0014` migration & backup/restore tests and update pinned migration assertions — *depends on `T007`*
  - **Target files/components**: `tests/integration/dependencies-migration-backup.test.ts`, `tests/integration/pi-board-migration-backup.test.ts`, `tests/integration/backlog-migration-backup.test.ts`, `tests/integration/work-item-migration-backup.test.ts`, `tests/integration/registry-migration-backup.test.ts`, `tests/integration/preferences-migration-backup.test.ts`, `tests/integration/settings-persistence.test.ts`
  - **Expected behavior**:
    - `dependencies-migration-backup.test.ts`: Upgrade a genuine pre-`0014` (`0013`) populated PGlite database to `0014`; verify 100% preservation of all existing F001–F009 tables and placements; insert rows into `work_item_dependencies`, `external_dependencies`, `work_item_external_dependencies`, and `board_placements` (`external_dependency` + `cross_team_mirror`); verify SQL CHECK/UNIQUE/FK constraints (self-link rejected, duplicate pair rejected, invalid status/date rejected, hard-delete work-item cascade); run `db:backup` → `db:restore` and verify full round-trip fidelity.
    - Update pinned latest-migration tag (`0013 → 0014`) and migration count assertions in existing integration specs.
  - **Constraints**: Isolated temp directories via `tests/support/backup-fixture.ts`.
  - **Validation/test location**: `npx vitest run tests/integration/dependencies-migration-backup.test.ts tests/integration/pi-board-migration-backup.test.ts tests/integration/backlog-migration-backup.test.ts tests/integration/work-item-migration-backup.test.ts tests/integration/registry-migration-backup.test.ts tests/integration/preferences-migration-backup.test.ts tests/integration/settings-persistence.test.ts`.
  - **Out-of-scope files/components**: Seed data (`T015`) and browser tests (`Phase 04`).

- [x] **T010** Phase Verification — Migration `0014`, Constraints & Backup/Restore — *depends on `T006–T009`*
  - **Validation/test location**: `npx vitest run tests/integration/dependencies-migration-backup.test.ts tests/integration/pi-board-migration-backup.test.ts tests/integration/backlog-migration-backup.test.ts tests/integration/work-item-migration-backup.test.ts tests/integration/registry-migration-backup.test.ts tests/integration/preferences-migration-backup.test.ts tests/integration/settings-persistence.test.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run the seven migration/backup/settings integration suites above, plus `npm run typecheck` and `npm run lint`.
- **Expected result**: Upgrade `0013 → 0014`, SQL constraints, backup/restore round-trip, and all pinned migration tests pass cleanly.
- **Deferred verification**: Full repository regression suite reserved for Phase 06.

**Checkpoint**: Canonical dependency persistence, extended `board_placements`, placement invalidation/reference guards, and backup/restore recovery are verified on real PGlite.

---

## Phase 03: Transactional Dependency Services, Cross-Feature & Board Integrations, HTTP APIs, Seed Data & Integration/Contract Tests

**Purpose**: Implement transactional internal and external dependency services (with advisory-lock cycle safety, same-ART link validation, and atomic confirmed Delete), wire authoritative dependency read models into Work Items, Feature pages, and Team PI Board `Stories` view (preserving Buffer lane isolation, persistent External lane resizing, and claimed-Sprint placement checks), expose all HTTP API endpoints (`contracts/api.md`), extend canonical seed data (including cross-ART), and verify with real-PGlite integration and API tests (`Constitution Principles III, IV & V`).

- [x] **T011** `[US1, US2, US5]` Implement transactional internal and external dependency write services
  - **Target files/components**: `src/application/dependencies/dependency-service.ts`, `src/application/dependencies/external-dependency-service.ts`
  - **Expected behavior**:
    - `dependency-service.ts`:
      - `createInternalDependency(db, input, options)`: Acquires `SELECT pg_advisory_xact_lock(hashtext('azusa:dependencies:graph'))`, locks endpoints in sorted ID order, validates existence, `!isRemoved` (`409`), and `from !== to` (`400`), checks duplicate pair (`409`), loads all persisted edges (including links touching `Removed` items `A3`) and delegates to `detectDependencyCycle` (`409` on cycle), inserts canonical row, records `'dependency_added'` in `work_item_history_events` on both endpoints, and returns enriched dependency with timing & scope.
      - `updateInternalDependency(db, id, input)` & `deleteInternalDependency(db, id)`: Updates optional `name`/`note` or deletes canonical edge, recording `'dependency_updated'` / `'dependency_removed'` (`reason: 'removed'`) on both endpoints.
      - `searchDependencyCandidates(db, query, options)`: Searches active (non-`Removed`) Stories and Bugs across all Teams and ARTs by `WI-N` key or title, excluding `workItemId`, marking `alreadyLinked`, `wouldCreateCycle`, and `timingPreview`/`timingAdvisory`.
      - `copyWorkItemDependenciesInTx(tx, sourceWorkItemId, copyWorkItemId, copyTrainId, actor)`: Acquires graph advisory lock, copies active (non-`Removed` counterpart) internal dependencies preserving direction, and copies **same-ART** (`external.trainId === copyTrainId` per `OD2`) `work_item_external_dependencies` associations pointing to existing `external_dependencies` IDs (locking each `external_dependencies` row and incrementing `mutation_version`, never cloning records, skipping foreign-ART retained links).
    - `external-dependency-service.ts`:
      - `listArtExternalDependencies(db, query, options)`: Lists ART-scoped `ExternalDependency` records (including zero-link records `OD1`) with `calendarStatus` (server-derived `today`), `linkedWorkItems`, and `alreadyLinked`.
      - `createExternalDependency(db, input, options)`: Validates active `trainId` (`404`/`409`), required `title`/`provider`, optional `piId` (`400` wrong ART, `409` archived) & `landingSprintId` (`400` wrong ART, `409` archived), optional `boardTeamId` (active Team in `trainId`; enforces `workItemIds.length >= 1` from `boardTeamId` per `OD1`), and every item in `workItemIds` (active `!isRemoved` `409` and same ART `workItem.trainId === trainId` `409` per `OD2`); initializes `landingSprintId` via `deriveInitialLandingSprintId` when omitted and `expectedDate` falls in target PI (`A5`); inserts join rows and `'external_dependency_linked'` history.
      - `updateExternalDependency(db, id, input, options)`: Validates `expectedMutationVersion` (`409`), validates `landingSprintId` ART/active if changed (`400`/`409`), increments `mutationVersion`, updates only provided fields (preserving strict independence of `expectedDate`, `landingSprintId`, and `status` `A5`; marking `arrived` never mutates linked work items `A2`/`OD3`), and calls `invalidateExternalDependencyBoardPlacementsInTx` if `landingSprintId` changed.
      - `linkExternalDependency(db, id, input)` & `unlinkExternalDependency(db, id, workItemId)`: Locks `external_dependencies`, validates same ART (`409` `OD2`), `!isRemoved` (`409`), and non-duplicate (`409`) on link; allows unlinking even after cross-ART transfer (`OD2`); **increments `external_dependencies.mutation_version` on both link and unlink**; appends history.
      - `moveExternalDependencySprint(db, id, input, options)`: Locks `external_dependencies`, validates `expectedMutationVersion` (`409`), **re-verifies `OD1` source tracker eligibility under lock before any materialization or mutation** (`teamId` active in `external.trainId`, `piId` active in `external.trainId`, ≥ 1 active linked work item owned by `teamId`, and current `landing_sprint_id` is an active Sprint of `piId`; returns `409 CONFLICT` leaving version, `landing_sprint_id`, and placements untouched on failure), allows any active Sprint of the selected PI **including Ended Sprints** (`A5`), validates `xPx` against `0..SPRINT_COL_WIDTH - CARD_WIDTH` (`fence.ts`), updates `landing_sprint_id` and increments `mutation_version` without touching `expected_date`/`status`, materializes unplaced board subjects, upserts tracker `board_placements`, and invalidates stale placements on other Team boards.
      - `deleteExternalDependency(db, id, input)`: Locks `external_dependencies`, requires `confirmed: true` (`400`), matching `expectedMutationVersion` (`409`), AND exact set equality between current linked work-item IDs and `expectedLinkedWorkItemIds` (`409` with `currentLinkedWorkItems` on mismatch), appends `'external_dependency_unlinked'` (`reason: 'deleted'`) to all linked items, deletes `'external_dependency'` `board_placements`, and deletes the canonical record.
  - **Constraints**: Zero React/HTTP imports; zero mutation of `backlog_rank`, `size_sp`, `state_id`, `is_blocked`, or capacity records.
  - **Validation/test location**: `tests/integration/dependencies-service.test.ts` (`T016`).
  - **Out-of-scope files/components**: HTTP route handlers (`T015`).

- [x] **T012** `[P]` `[US1, US3, US5]` Implement authoritative dependency read-model service for Work Item, Feature, and Team PI Board views — *depends on `T001, T002, T006`*
  - **Target files/components**: `src/application/dependencies/dependency-read-service.ts`
  - **Expected behavior**:
    - `readWorkItemDependenciesInTx(tx, workItemId, today)`: Loads predecessors, successors, and linked `ExternalDependency` rows (including foreign-ART external links retained after `moveWorkItemTeam` `OD2`) with canonical `startDate` and Team-offset Sprint schedules (`computeTeamIterationSchedule`), computing scope, Sprint timing, and calendar pill status via `src/domain/dependencies/` (retaining muted `Removed` counterparts on Work Item views `A3`).
    - `readFeatureDependenciesInTx(tx, featureId, today)`: Loads canonical dependencies touching active (non-`Removed`) child work items of `featureId`, classifying into `internal`, `incoming`, `outgoing`, and `external` (emitting **one `FeatureExternalDependencyRow` per active `(externalDependencyId, consumingWorkItemId)` association** so multiple children of the same Feature in different Sprints each get their own exact `sprintTimingStatus`) (`A3`).
    - `readTeamPiBoardDependenciesInTx(tx, boardContext)`: In `Stories` view, loads all active internal dependencies touching on-board items (including off-board/later-PI and cross-ART predecessors `A1`/`A3`) and all active external dependency links touching active work items of `board.team.id`. Constructs:
      - deduplicated `crossTeamMirrors` (`resolveMirrorSprintIndex`),
      - deduplicated `externalTrackers` **strictly per `OD1`/`OD2`**: `external.trainId === board.team.trainId` AND ≥ 1 active (`!isRemoved`) consumer on `board.team.id` AND `external.landingSprintId` in `board.sprints` (no tracker rendered for zero-consumer, `Removed`-only, out-of-PI, or foreign-ART records; no Arrived badge field `OD3`),
      - visible `dependencyLines` (same-Feature solid / cross-scope dashed / late red; Arrived external lines return to normal dashed ink `OD3`),
      - per-card `planIssueTooltips` & `crossTeamBadge`, and
      - unified `Order` & `Cross-team` Plan Checks evaluated across all active dependencies of on-board cards regardless of canvas visibility (`A3`, `OD1`, `OD2`).
  - **Constraints**: Purely read-only; single authoritative timing & classification source (`src/domain/dependencies/`).
  - **Validation/test location**: `tests/integration/dependencies-service.test.ts` (`T016`).
  - **Out-of-scope files/components**: UI rendering (`Phase 04`).

- [x] **T013** `[US1, US2, US5]` Integrate dependency reads, Duplicate copying, hard-delete counterpart history, Feature Page links, and ART/Sprint delete guards — *depends on `T008, T011, T012`*
  - **Target files/components**: `src/domain/work-items/read-models.ts`, `src/domain/work-items/schemas.ts`, `src/application/work-items/work-item-read-service.ts`, `src/application/work-items/work-item-lifecycle-service.ts`, `src/application/registry/registry-service.ts`, `src/application/organization/organization-service.ts`, `src/application/organization/cadence-service.ts`
  - **Expected behavior**:
    - `src/domain/work-items/*`: Add `dependencies: WorkItemDependenciesView` to `WorkItemDetail`, add dependency `HistoryEventType` values, and add `copyDependencies: z.boolean().default(false)` to `DuplicateWorkItemSchema` (`A4`).
    - `work-item-read-service.ts`: Populate `WorkItemDetail.dependencies` via `readWorkItemDependenciesInTx`.
    - `work-item-lifecycle-service.ts`:
      - In `deleteLockedItem` (used by `deleteWorkItem` and `undoDuplicateWorkItem`): before `DELETE FROM work_items`, (1) query all `work_item_dependencies` touching `item.id` and append `'dependency_removed'` (`reason: 'work_item_deleted'`) to `work_item_history_events` on each surviving counterpart work item, AND (2) query all `external_dependency_id`s linked to `item.id`, lock those surviving `external_dependencies` rows in deterministic ID order, and increment `mutation_version = mutation_version + 1` (with `updated_at`/`updated_by`) before the FK cascade deletes the join rows.
      - In `duplicateWorkItem`: call `copyWorkItemDependenciesInTx` when `data.copyDependencies === true` (`A4`, `OD2`).
      - In `restoreWorkItem` and `moveWorkItemTeam`: ensure `invalidateWorkItemBoardPlacementsInTx` clears stale `'cross_team_mirror'` placements; verify cross-ART `moveWorkItemTeam` preserves existing `work_item_external_dependencies` intact (`OD2`).
    - `registry-service.ts`: Populate derived `dependencies` in `getFeaturePage` via `readFeatureDependenciesInTx`.
    - `organization-service.ts` (`deleteTrain`) & `cadence-service.ts` (`deleteIteration`): Call `guardExternalDependencyReferences` returning clear `409` messages.
  - **Constraints**: Preserve 100% backward compatibility with existing F006/F007/F008 tests; `typecheck` stays green.
  - **Validation/test location**: `tests/integration/dependencies-service.test.ts`, `tests/integration/work-item-service.test.ts`, `tests/integration/feature-page-service.test.ts` (`T016`, `T018`).
  - **Out-of-scope files/components**: Team PI Board service (`T014`) and UI (`Phase 04`).

- [x] **T014** `[US2, US3, US4, US5]` Integrate Team PI Board service, Buffer lane isolation, External lane resizing, claimed-Sprint placement checks, and unified Plan Checks — *depends on `T008, T011, T012`*
  - **Target files/components**: `src/domain/pi-board/read-models.ts`, `src/domain/pi-board/schemas.ts`, `src/domain/pi-board/plan-checks.ts`, `src/domain/pi-board/index.ts`, `src/application/pi-board/buffer-service.ts`, `src/application/pi-board/pi-board-service.ts`, `src/ui/pi-board/PlanChecksModal.tsx` *(minimal type-narrowing only so `typecheck` stays green; full UI in `T021`)*
  - **Expected behavior**:
    - `src/domain/pi-board/*`: Extend `PiBoardLane` (`isExternalDependenciesLane: boolean`), `PiBoardWorkItemCard` (`planIssueTooltips: string[]`, `crossTeamBadge`), `TeamPiBoardView` (`crossTeamMirrors`, `externalTrackers`, `dependencyLines`), and `BoardPlanCheckIssue` (`OrderPlanCheckIssue | CrossTeamPlanCheckIssue | LoadPlanCheckIssue`). Extend `SaveLaneHeightSchema` in `view: 'stories'` to accept `EXTERNAL_DEPENDENCIES_LANE` (keeping `view: 'features'` strictly `uuid` only). Extend `SaveBoardPlacementSchema` to accept `subjectType: 'external_dependency'` (**requiring `iterationId: uuid`**, `visualLaneKey: z.literal(EXTERNAL_DEPENDENCIES_LANE)`) and `subjectType: 'cross_team_mirror'` (accepted by schema solely so `saveBoardPlacement` rejects it with explicit `409 CONFLICT`, or rejected directly in `saveBoardPlacement`).
    - `buffer-service.ts` & `pi-board-service.ts`:
      - Use `isBufferEligibleLane` everywhere Buffers select default or allowed lanes (`createBuffer`, `moveBufferSprint`, unplaced Buffer fallback in `readBoardInTx`) so appending `__external_dependencies__` NEVER places or defaults Buffers into the External lane.
      - In `readBoardInTx` (`view === 'stories'` only; `view === 'features'` unchanged `A4`): append `__external_dependencies__` bottom lane (`computeLaneMinHeightPx(..., 200)`), auto-place `crossTeamMirrors` and `externalTrackers`, materialize them on first write in `materializeBoard`, attach `dependencyLines` and card warnings/badges, and merge `Order` + `Cross-team` + `Load` `planChecks`.
      - In `saveLaneHeight`: enforce `heightPx >= Math.max(200, minHeightPx)` for `EXTERNAL_DEPENDENCIES_LANE` in `Stories` view and reject `EXTERNAL_DEPENDENCIES_LANE` in `Features` view (`400`).
      - In `saveBoardPlacement`: reject every `subjectType === 'cross_team_mirror'` write with `409 CONFLICT`; for `subjectType === 'external_dependency'`, compare claimed `iterationId` against authoritative `external_dependencies.landing_sprint_id` (`409` on mismatch) and verify `xPx` within `0..SPRINT_COL_WIDTH - CARD_WIDTH` (`fence.ts`).
    - `PlanChecksModal.tsx`: Narrow `board.planChecks` safely on `c.kind === 'load'` (temporary 3-line narrowing before `T021` builds full `Order`/`Cross-team` UI) so Phase 03 exits `0` on `npm run typecheck`.
  - **Constraints**: Zero regression to F009 `Features` view, Buffers, Stretch drops, or `Load` checks.
  - **Validation/test location**: `tests/integration/dependencies-service.test.ts`, `tests/integration/pi-board-service.test.ts`, `tests/integration/pi-board-api.test.ts` (`T016`, `T018`).
  - **Out-of-scope files/components**: Full Phase 04 UI (`T019–T024`).

- [x] **T015** `[US1–US6]` Add F010 HTTP API route handlers and extend canonical seed dataset (including cross-ART) — *depends on `T011, T013, T014`*
  - **Target files/components**: `src/app/api/dependencies/route.ts`, `src/app/api/dependencies/[id]/route.ts`, `src/app/api/dependencies/candidates/route.ts`, `src/app/api/external-dependencies/route.ts`, `src/app/api/external-dependencies/[id]/route.ts`, `src/app/api/external-dependencies/[id]/links/route.ts`, `src/app/api/external-dependencies/[id]/links/[workItemId]/route.ts`, `src/app/api/external-dependencies/[id]/move-sprint/route.ts`, `scripts/db/mock-data.ts`, `tests/integration/seed-mock-data.test.ts`
  - **Expected behavior**:
    - Create all 8 thin Next.js route handlers matching `contracts/api.md` (`Cache-Control: no-store`, Zod validation, `tz`/`X-Azusa-Time-Zone` forwarding, structured `400`/`404`/`409`/`503` mapping).
    - Extend `scripts/db/mock-data.ts` (and assertions in `seed-mock-data.test.ts`) via application services with representative F010 scenarios aligned with Handoff §19 and Spec In Scope §6: same-Feature chain, cross-Feature dependency, out-of-order same-Team dependency (`Order` warning), cross-Team on-time/same-Sprint & late mirrors (`Cross-team` warning), **a cross-ART dependency spanning the two seeded ARTs**, and a reusable outside-Azusa `ExternalDependency` linked to work items.
  - **Constraints**: Thin HTTP adapters only; zero business logic in route files; preserve existing seeded SP/load assertions.
  - **Validation/test location**: `tests/integration/dependencies-api.test.ts` (`T017`), `tests/integration/seed-mock-data.test.ts`.
  - **Out-of-scope files/components**: UI components (`Phase 04`).

- [x] **T016** `[P]` `[US1–US6]` Add real-PGlite integration test suite for dependency services — *depends on `T011, T012, T013, T014`*
  - **Target files/components**: `tests/integration/dependencies-service.test.ts`
  - **Expected behavior**: Test on real PGlite:
    - Internal CRUD from both endpoints & bidirectional visibility; custom name/note update & default fallback; self-link/duplicate/direct-cycle/transitive-cycle rejection; serialized advisory-lock execution rejecting conflicting 4-cycle insertion without deadlock.
    - `Removed` work-item link retention + cycle prevention through `Removed` intermediary + exclusion from board/Feature/Plan Checks + automatic restoration on `restoreWorkItem` (`A3`); **hard-delete work item AND `undoDuplicateWorkItem`**: verify `'dependency_removed'` (`reason: 'work_item_deleted'`) on surviving counterparts AND verify surviving linked `external_dependencies.mutation_version` increments before FK cascade so a stale `PATCH` / `move-sprint` fails with `409 CONFLICT` (while exact-ID check also protects confirmed Delete).
    - Work Item Sprint/Project/Team move preserving dependencies & invalidating mirror placements; **cross-ART `moveWorkItemTeam` (`OD2`)**: existing external link survives in original ART, remains visible/removable in Work Item detail, evaluates timing & `Cross-team` Plan Checks using **canonical landing Sprint bounds (zero offset) vs. moved consumer's nonzero Team offset (`sprintOffsetWorkdays = -1` boundary flipping `same_sprint` to `late`)**, renders NO tracker on the new ART's board, and is skipped by `duplicateWorkItem` (`copyDependencies: true`) while new cross-ART link attempts fail with `409`.
    - **Feature page multi-consumer external dependency**: Feature with child A in Sprint 1 and child B in Sprint 3 both linked to one Sprint-2 `ExternalDependency` returns two `FeatureExternalDependencyRow` entries — one `late` (for child A) and one `on_time` (for child B).
    - `duplicateWorkItem` with `copyDependencies: false` vs. `true` (preserving active internal directions, reusing same-ART `ExternalDependency` and incrementing `mutation_version` without cloning `A4`).
    - ART-scoped `ExternalDependency` creation/reuse (`boardTeamId` requiring ≥ 1 consumer from that Team `OD1`), two-Team tracker visibility (`OD1`: visible only on Teams with ≥ 1 active consumer + in-PI `landing_sprint_id`; zero-consumer & `Removed`-only records omitted from all boards yet searchable; unlinking Team A removes Team A's tracker while preserving Team B's; restoring `Removed` restores tracker).
    - `expectedDate` in-PI auto-initialization vs. out-of-PI non-forcing + independent subsequent edits (`A5`); `Arrived` clearing `Late`/`Cross-team` checks without mutating work items (`A2`/`OD3`).
    - Single-item unlink vs. **atomic confirmed canonical delete**: link a new work item after opening confirmation (same stale `expectedMutationVersion` / stale `expectedLinkedWorkItemIds`) → `409 CONFLICT` and **both links survive**; confirm with updated version & ID set → succeeds.
    - Tracker direct Sprint move including Ended Sprints (`A5`); **`moveExternalDependencySprint` `OD1` source eligibility rejection**: submitting from a Team with 0 active consumers OR from a different PI in the same ART (even with current `expectedMutationVersion`) returns `409 CONFLICT` and leaves `mutation_version`, `landing_sprint_id`, and all `board_placements` completely untouched; **`PUT /api/pi-board/placement` submitting identical `xPx = 18` with a different `iterationId` → `409`**, and any `cross_team_mirror` placement write → `409`.
    - **`PUT /api/pi-board/lanes` for `__external_dependencies__`**: persists `heightPx >= 200` in `Stories` view (rejecting `< 200` with `400`), rejects `__external_dependencies__` in `Features` view (`400`).
    - **Buffer lane isolation**: unplaced Buffer creation and reload with Projects AND with 0 Projects (`Team buffers` fallback) while `__external_dependencies__` is present never defaults or moves a Buffer into `__external_dependencies__`.
    - Cross-ART Team-offset calendar boundary timing (`A1`) & mirror alignment (`A3`); off-board later-PI predecessor still raising `Cross-team` Plan Check (`A3`); `Features` view omitting lines/External lane (`A4`); `guardExternalDependencyReferences` `409` on ART/Sprint deletion; zero impact on F004 Planned SP / Capacity.
  - **Constraints**: Real PGlite per suite; deterministic pinned dates.
  - **Validation/test location**: `npx vitest run tests/integration/dependencies-service.test.ts`.
  - **Out-of-scope files/components**: Browser E2E (`Phase 04`).

- [x] **T017** `[P]` `[US1–US6]` Add HTTP API contract test suite for all F010 endpoints — *depends on `T015`*
  - **Target files/components**: `tests/integration/dependencies-api.test.ts`
  - **Expected behavior**: Invoke all new and extended route handlers (`/api/dependencies*`, `/api/external-dependencies*`, `/api/pi-board`, `/api/pi-board/placement`, `/api/pi-board/lanes`, `/api/work-items/[id]`, `/api/work-items/[id]/duplicate`, `/api/registry/features/[id]/page`) asserting `200`/`201`, `400 VALIDATION_ERROR` (wrong-ART `piId`/`landingSprintId`, empty `workItemIds` with `boardTeamId`, `Features`-view External lane resize, `< 200px` External lane height), `404 NOT_FOUND`, `409 CONFLICT` (duplicate, cycle, cross-ART link creation, `Removed` link target, stale `expectedMutationVersion`, stale `expectedLinkedWorkItemIds` on delete, `move-sprint` from a Team with 0 active consumers or wrong PI, claimed-Sprint placement mismatch, mirror placement write), `503 DB_UNAVAILABLE`, `Cache-Control: no-store`, and viewer-timezone midnight parity for `expected_date` overdue status.
  - **Constraints**: Direct Next.js route handler calls against real PGlite.
  - **Validation/test location**: `npx vitest run tests/integration/dependencies-api.test.ts`.
  - **Out-of-scope files/components**: Browser E2E (`Phase 04`).

- [x] **T018** Phase Verification — Dependency Services, Cross-Feature & Board Integrations, APIs & Seed — *depends on `T015, T016, T017`*
  - **Validation/test location**: `npx vitest run tests/integration/dependencies-service.test.ts tests/integration/dependencies-api.test.ts tests/integration/pi-board-service.test.ts tests/integration/pi-board-api.test.ts tests/integration/feature-page-service.test.ts tests/integration/work-item-service.test.ts tests/integration/backlog-service.test.ts tests/integration/capacity-persistence.test.ts tests/integration/seed-mock-data.test.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run the nine integration/API/seed suites above, plus `npm run typecheck` and `npm run lint`.
- **Expected result**: All F010 services, API contracts, seed scenarios (including cross-ART), and F004/F007/F008/F009 regression suites pass with zero errors and clean `typecheck`.
- **Deferred verification**: Full repository regression suite reserved for Phase 06.

**Checkpoint**: Complete backend dependency engine, services, cross-feature hooks, HTTP APIs, and canonical seed data are verified.

---

## Phase 04: v7.0 Visual-Fidelity UI: Work Item Views, Feature Page, Team PI Board (`Stories` View) & Playwright Suites

**Purpose**: Deliver all F010 user interfaces matching Azusa Handoff v7.0 (`Visual-fidelity` at `1440px`; collision-free responsive adaptation at `1024px` and `768px`) across Work Item pages/modals, Feature pages, and Team PI Board `Stories` view, split into focused reviewable UI slices and verified by Playwright visual, E2E, and `@axe-core/playwright` suites (`Constitution Principles II, V & VII`).

- [x] **T019** `[P]` `[US1, US2]` Implement shared Dependency dialogs and activate Work Item Dependencies section & Duplicate checkbox
  - **Target files/components**: `src/ui/dependencies/AddDependencyDialog.tsx`, `src/ui/dependencies/EditExternalDependencyModal.tsx`, `src/ui/dependencies/DeleteExternalDependencyDialog.tsx`, `src/ui/dependencies/EditInternalDependencyPopover.tsx`, `src/ui/dependencies/WorkItemDependenciesSection.tsx`, `src/ui/dependencies/dependencies.module.css`, `src/ui/work-items/WorkItemPlanning.tsx`, `src/ui/work-items/WorkItemDetailView.tsx`, `src/ui/work-items/WorkItemModal.tsx`, `src/ui/work-items/DuplicateWorkItemDialog.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v7.0.zip → prototype/WorkItem.dc.html#L224-L227, prototype/WorkItemDialogs.dc.html#L19` (`Add dependency`, `Duplicate work item`), `screenshots/05w-work-item-page.png`, `05w.1-work-item-dialogs.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: Empty dependencies, populated Predecessors/Successors/External (with `Removed` muted counterpart, amber Upcoming / red Late / green Arrived external pills), `AddDependencyDialog` Work Item mode (`Work item` search + timing advisory + duplicate/cycle disabled state; `External` with Direction locked to `Needs`, reuse existing ART record vs. create new) AND Board External mode (required consuming work item picker scoped to active items of the Team `OD1`), `EditExternalDependencyModal` (`Mark arrived`, `Reopen as upcoming`, per-item unlink, confirmed `Delete` listing affected items + `409` refresh on concurrent association change), Edit internal name/note, Duplicate `Dependencies` checkbox (unchecked by default), keyboard focus return, error/`409` states
  - **Provenance**: lifted from prototype CSS (adapted into CSS Modules using `globals.css` tokens and existing `MutationDialog` / `WorkItemPickers`; deviations `D1`, `D4`, `D6` applied)
  - **Expected behavior**:
    - Replace `"Dependency tracking is unavailable."` in `WorkItemPlanning.tsx` with `WorkItemDependenciesSection` across Full Story, Light Story, and Bug pages/modals, with F022 `GlossaryTerm` links (`dependency`, `external-dependency`, `predecessor`, `successor`).
    - Wire internal row clicks to open/navigate to the related work item, external row clicks to open `EditExternalDependencyModal`, per-row remove/unlink actions, and `onMutated` board/detail refresh.
    - Support `mode: 'work_item' | 'board_external'` on `AddDependencyDialog` so Team PI Board `+ Work item → External dependency` reuses the exact same dialog with a required Team consumer picker (`OD1`, no separate dialog component).
    - Add unchecked-by-default `Dependencies` checkbox (`copyDependencies`) to `DuplicateWorkItemDialog.tsx` (`A4`).
  - **Implementation note**: `WorkItemModal.tsx` needed no change; the `refresh` callback is wired in `src/ui/work-items/WorkItemPageClient.tsx`, which both the page and the modal render through.
  - **Done when**: Tier 1 geometry checks (`T025`) pass at `1440`, `1024`, `768` and Tier 2 screenshots are reviewed against `05w-work-item-page.png` and `05w.1-work-item-dialogs.png`.

- [x] **T020** `[P]` `[US5]` Activate derived flat-list **Linked → Dependencies** section on the Feature Page (`/features/[id]`)
  - **Target files/components**: `src/ui/dependencies/FeatureDependenciesSection.tsx`, `src/ui/features/FeaturePageWorkspace.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v7.0.zip → prototype/WorkItemFeature.dc.html#L126-L130`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: Empty state (quiet `"No dependencies"`), populated flat list with one row per active child association (including one row per `(externalDependency, consumingWorkItem)` pair so two children in different Sprints display separate `Late` and `On time` rows), direction icon + descriptive tooltip per type (`Internal`, `Incoming`, `Outgoing`, `External`), summary text (`<title/name> for <WI-N> · <Team/Provider> · <Sprint>`), and one timing pill (`On time`, `Same Sprint`, `Late`, `Arrived`, `Not evaluable`), clickable row opening underlying `WorkItemModal` or `EditExternalDependencyModal`
  - **Provenance**: lifted from prototype CSS (adapted into CSS Modules; deviations `D2` omitting unshipped F011 PI Objective/Risks and `D6` using `"On time"` instead of `"On track"` applied)
  - **Expected behavior**: Render **Linked → Dependencies** (with `GlossaryTerm termId="dependency"`) in the right column of `FeaturePageWorkspace.tsx` above Estimate History, strictly derived from `data.dependencies` returned by `getFeaturePage` (active child work items only).
  - **Done when**: Tier 1 geometry checks (`T025`) pass at `1440`, `1024`, `768` and Tier 2 screenshots are reviewed against `WorkItemFeature.dc.html`.

- [x] **T021** `[US2, US3, US5]` Upgrade Team PI Board title row (`Lines` dropdown, `+ Work item` menu), `BufferDialog` eligible-lane filter, Legend `Lines` row, and full `PlanChecksModal` — *depends on `T019`*
  - **Target files/components**: `src/ui/pi-board/BoardLinesDropdown.tsx`, `src/ui/pi-board/TeamPiBoardWorkspace.tsx`, `src/ui/pi-board/BufferDialog.tsx`, `src/ui/pi-board/BoardLegendPopover.tsx`, `src/ui/pi-board/PlanChecksModal.tsx`, `src/ui/pi-board/pi-board.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v7.0.zip → prototype/Main.dc.html#L80-L105, L987-L1045`, `screenshots/01-team-pi-board.png`, `01c-team-pi-board-plan-checks.png`, `01d-team-pi-board-legend.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: `Lines` dropdown (`All` / `Selected card` / `None`, hidden in `Features` view per `A4`), `+ Work item` dropdown (`Work item` · `External dependency` opening `AddDependencyDialog` in `board_external` mode `OD1`, closing on outside click/`Escape`), `BufferDialog` listing and defaulting strictly to `isBufferEligibleLane` lanes, Legend with `Categories` / `Lines` / `Cards`, `PlanChecksModal` with `Order`, `Cross-team`, and `Load` dark pills + updated `#F4F1EC` footer key + all-clear state, keyboard focus/return
  - **Provenance**: lifted from prototype CSS (adapted into `pi-board.module.css`; deviations `D2`, `D3` applied)
  - **Expected behavior**:
    - Add `BoardLinesDropdown` (`All` default, `Selected card` with hint `"Click a card to see only its chain"`, `None`) in `Stories` view; convert `+ Work item` into a dropdown menu offering **Work item** (`NewWorkItemModal`) and **External dependency** (`AddDependencyDialog` `board_external` mode `OD1`), retaining **`+ Buffer`** separately beside it.
    - Filter lane choices and default selection in `BufferDialog.tsx` strictly through `isBufferEligibleLane(lane)` so Buffers never offer or default to `__external_dependencies__`.
    - Add `Lines` row to `BoardLegendPopover` (solid Feature colour = Delivery flow, dashed ink = Across features or projects, solid red = Late dependency).
    - Upgrade `PlanChecksModal` to render `Order`, `Cross-team`, and `Load` issues with dark pills, explanatory sentences, `#F4F1EC` footer key explaining all three checks, and crosshair locate: for `Order`/`Cross-team`, close modal, zoom to `100%`, scroll both axes to center the consuming card, and apply the `2px` Persimmon ring (`locatedCardId`, cleared on empty canvas click); for `Load`, preserve F009 Sprint center behavior.
  - **Done when**: Tier 1 geometry checks (`T025`) pass at `1440`, `1024`, `768` and Tier 2 screenshots are reviewed against `01-team-pi-board.png`, `01c`, and `01d`.

- [x] **T022** `[US2, US3]` Build External dependencies swimlane cards (`CrossTeamMirrorCard`, `ExternalTrackerCard`), persistent lane resizing, and lane locks in `PiBoardCanvas` — *depends on `T019, T021`*
  - **Target files/components**: `src/ui/pi-board/CrossTeamMirrorCard.tsx`, `src/ui/pi-board/ExternalTrackerCard.tsx`, `src/ui/pi-board/ProjectLaneColumn.tsx`, `src/ui/pi-board/PiBoardCanvas.tsx`, `src/ui/pi-board/pi-board.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v7.0.zip → prototype/Main.dc.html#L165-L210, L865-L884`, `screenshots/01a-team-pi-board-100.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: `Stories` view with bottom External dependencies lane (`200px` min height, warm tint, pointer + keyboard resize separator persisting via `PUT /api/pi-board/lanes`), `Features` view unchanged (`A4`), strictly non-draggable cross-Team mirror (`lock` icon, `"Planned on <Team>'s board"`, clickable title/open opening source `WorkItemModal`, `"For WI-X +N"`), draggable outside-Azusa tracker (`dependency-external` icon + provider, clickable title/edit opening `EditExternalDependencyModal`, `"For WI-X +N"`, **no status icon / Arrived badge** `OD3`, majority-width Sprint drop calling `POST /api/external-dependencies/[id]/move-sprint` directly including Ended Sprints, within-Sprint drag calling `PUT /api/pi-board/placement` with claimed `iterationId`), lane-lock hatched feedback preventing Work Items/Buffers into External lane and trackers out of External lane
  - **Provenance**: lifted from prototype CSS (adapted into CSS Modules; deviations `D1`, `D4` applied; `OD3` matches prototype with no tracker status icon)
  - **Done when**: Tier 1 geometry checks (`T025`) pass at `1440`, `1024`, `768` and Tier 2 screenshots are reviewed against `01a-team-pi-board-100.png`.

- [x] **T023** `[US3, US5]` Implement `WorkItemBoardCard` dependency/warning cues, SVG `BoardDependencyLines`, and `Selected card` transitive chain selection — *depends on `T003, T022`*
  - **Target files/components**: `src/ui/pi-board/BoardDependencyLines.tsx`, `src/ui/pi-board/WorkItemBoardCard.tsx`, `src/ui/pi-board/PiBoardCanvas.tsx`, `src/ui/pi-board/pi-board.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v7.0.zip → prototype/Main.dc.html#L183-L185, L885-L945`, `screenshots/01-team-pi-board.png`, `01f-team-pi-board-selected-card.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: `Lines = All` (same-Feature solid Feature swatch / cross-scope dashed ink / late solid red, Feature Highlight `25%` line dimming, smooth live drag updates), `Selected card` (`< 4px` body click on card, mirror, or tracker applies `2px` Persimmon ring, reveals transitive upstream/downstream chain, fades non-chain cards/mirrors/trackers to `35%`, empty selection hides lines, click again or empty canvas clears), `None` (no lines; body clicks do nothing), title/open clicks always opening modal in every mode, card key-row amber plan-issue triangle with accessible plain tooltip & cross-Team/external indicator
  - **Provenance**: lifted from prototype CSS (synchronized SVG overlay driven by `routeDependencyConnectors` per `research.md §1`)
  - **Implementation note**: the SVG lines layer is rendered inline in `PiBoardCanvas.tsx` (it shares the canvas viewport and node geometry), so no separate `BoardDependencyLines.tsx` file exists.
  - **Done when**: Tier 1 geometry checks (`T025`) pass at `1440`, `1024`, `768` and Tier 2 screenshots are reviewed against `01-team-pi-board.png` and `01f-team-pi-board-selected-card.png`.

- [x] **T024** `[US4]` Implement 8-anchor hover handles (`≥ 75%` zoom), pointer connector drawing/snapping, and `BoardAddDependencyConfirmDialog` — *depends on `T023`*
  - **Target files/components**: `src/ui/pi-board/BoardAddDependencyConfirmDialog.tsx`, `src/ui/pi-board/WorkItemBoardCard.tsx`, `src/ui/pi-board/CrossTeamMirrorCard.tsx`, `src/ui/pi-board/ExternalTrackerCard.tsx`, `src/ui/pi-board/PiBoardCanvas.tsx`, `src/ui/pi-board/pi-board.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v7.0.zip → prototype/PIBoardDependency.dc.html#L18-L180, prototype/Main.dc.html#L820-L830`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: 8 square hover anchors (`7px × 7px` white with ink border; active/snapped `10px × 10px` Persimmon) shown on eligible cards, mirrors, and trackers at `zoom >= 0.75` only (hidden `< 0.75` and on Buffers), live Persimmon Bézier preview following pointer, target card Persimmon ring + nearest-anchor snap (mirrors and outside-Azusa trackers disallowed as successor targets `A4`), `Escape`/empty-canvas cancel with zero writes, `Add dependency?` modal (Predecessor/Successor with F022 glossary cards, downward arrow, `Swap` button enabled for card-to-card and **disabled** when drawing started from a mirror or outside-Azusa tracker `A4`, amber Order/Cross-team warning when late, disabled `Add dependency` with clear explanation for duplicate or cycle including hidden `Removed` intermediary)
  - **Provenance**: lifted from prototype CSS (`PIBoardDependency.dc.html`)
  - **Done when**: Tier 1 geometry checks (`T025`) pass at `1440`, `1024`, `768` and Tier 2 screenshots are reviewed against `PIBoardDependency.dc.html`.

- [x] **T025** `[P]` `[US1–US5]` Add/update Playwright visual geometry & Tier 2 screenshot suites (`1440px`, `1024px`, `768px`) — *depends on `T019–T024`*
  - **Target files/components**: `tests/visual/dependencies.spec.ts`, `tests/visual/pi-board.spec.ts`, `tests/visual/feature-page.spec.ts`, `tests/visual/work-items.spec.ts`
  - **Expected behavior**:
    - `dependencies.spec.ts`: Verify at `1440px`, `1024px`, and `768px` (zero horizontal page overflow, non-scrolling `/` outer viewport at `1440×900`): Team PI Board `Stories` view with resizable External dependencies lane (`≥ 200px`), `Lines` dropdown, Legend `Lines` row, `+ Work item` dropdown, curved SVG dependency connectors (same-Feature / cross-scope / late red), `Selected card` chain dimming (`35%` opacity + `2px` Persimmon ring), 8-anchor hover handles (`≥ 75%` zoom only) & `Add dependency?` confirmation dialog, updated `PlanChecksModal` (`Order`/`Cross-team`/`Load`), Work Item Dependencies section & `Add dependency` dialog, and Feature page flat `Linked → Dependencies`. Capture Tier 2 screenshots for review against v7.0 Boards `1`, `1.5`, `5w`, `5w.1`, and `5w-f` (respecting `D1–D6`).
    - Update existing `pi-board.spec.ts`, `feature-page.spec.ts`, and `work-items.spec.ts` assertions where the new `Lines` dropdown, `+ Work item` dropdown, External dependencies lane, or active Dependencies sections change expected DOM/layout.
  - **Constraints**: Weekday-anchored relative Sprint dates; deterministic `StartupRedirect` handling (`sessionStorage.setItem('azusa:launch-handled', '1')`).
  - **Validation/test location**: `npx playwright test tests/visual/dependencies.spec.ts tests/visual/pi-board.spec.ts tests/visual/feature-page.spec.ts tests/visual/work-items.spec.ts`.
  - **Out-of-scope files/components**: Unrelated visual specs.

- [x] **T026** `[P]` `[US1–US6]` Add/update Playwright E2E & `@axe-core/playwright` suites covering all F010 user journeys, keyboard operation & edge cases — *depends on `T019–T024`*
  - **Target files/components**: `tests/e2e/dependencies.spec.ts`, `tests/e2e/pi-board.spec.ts`, `tests/e2e/work-items.spec.ts`
  - **Expected behavior**:
    - `dependencies.spec.ts`: Exercise end-to-end flows for US1–US5:
      - Work Item page & modal Dependencies CRUD (`Needs`/`Needed by`, cross-Team/ART search, duplicate/cycle rejection, custom name/note, bidirectional removal, Duplicate with `Dependencies` checked vs. unchecked `A4`).
      - ART-scoped `ExternalDependency` creation (Direction locked to `Needs`, in-PI `Landing Sprint` init vs. out-of-PI non-forcing, reuse on second item, independent `Expected date` vs. `Landing Sprint` edits, `Mark arrived` clearing checks without mutating work items or adding tracker icons `OD3`, single-item unlink vs. confirmed canonical delete `A2`/`A5`, verifying Planned SP & Capacity Planner invariance, two-Team unlink & `Removed`/Restore visibility `OD1`).
      - Feature page flat `Linked → Dependencies` with direction icons/tooltips & modal navigation (excluding `Removed` children).
      - Team PI Board `Stories` view: `Lines: All / Selected card / None` (body click vs. title click disambiguation across cards, mirrors, and trackers), Highlight `25%` line dimming, Legend `Lines` row, `+ Work item` dropdown → `External dependency` reusing `AddDependencyDialog` with required Team consumer picker (`OD1`), Buffer creation & reload with Projects and with 0 Projects verifying Buffers never enter External lane, External lane pointer & keyboard resize + reload, non-draggable cross-Team mirror + replan propagation, outside-Azusa tracker majority-width drop across Sprints including Ended Sprints, lane-lock rejection, and `Features` view staying line-free (`A4`).
      - 8-anchor drawing: visible at `75%`/`100%` & hidden `< 75%`, snapping, `Swap`, mirror & outside-Azusa `Swap` disabled & successor target rejected (`A4`), `Escape`/empty cancel, **drawn duplicate link AND drawn cycle through a hidden `Removed` intermediary** verifying disabled confirm, clear feedback, and unchanged persistence (`SC-003`).
      - Live `Order` & `Cross-team` (including off-board later-PI predecessor `A3`) Plan Checks + crosshair card locate + conflict resolution.
      - **Explicit keyboard accessibility checks (`SR-004`)**: keyboard focus, activation, `Escape` dismissal, and focus return for Work Item `+ Add link`, tracker Edit modal, `Lines` dropdown, `+ Work item` dropdown, External lane resize separator, and `PlanChecksModal` Locate, plus `@axe-core/playwright` zero violations at `1440px`, `1024px`, and `768px`.
    - Update `tests/e2e/pi-board.spec.ts` (and `work-items.spec.ts` if needed) for the `+ Work item` dropdown menu (`Work item` option) and bottom External dependencies lane.
  - **Constraints**: Weekday-anchored relative Sprint dates; deterministic cleanup; zero flaky timeouts.
  - **Validation/test location**: `npx playwright test tests/e2e/dependencies.spec.ts tests/e2e/pi-board.spec.ts tests/e2e/work-items.spec.ts`.
  - **Out-of-scope files/components**: Unrelated E2E specs.

- [x] **T027** Phase Verification — UI, Visual Fidelity, Accessibility & E2E — *depends on `T025, T026`*
  - **Validation/test location**: `npx playwright test tests/visual/dependencies.spec.ts tests/visual/pi-board.spec.ts tests/visual/feature-page.spec.ts tests/visual/work-items.spec.ts tests/e2e/dependencies.spec.ts tests/e2e/pi-board.spec.ts tests/e2e/work-items.spec.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run the seven Playwright visual and E2E suites above, plus `npm run typecheck` and `npm run lint`.
- **Expected result**: All F010 visual geometry checks, Tier 2 screenshot reviews, keyboard & `@axe-core/playwright` zero-violation checks (`1440px`/`1024px`/`768px`), and E2E journeys pass with zero regressions to F007 and F009.
- **Deferred verification**: Full repository regression suite reserved for Phase 06.

**Checkpoint**: All F010 UI workflows (Work Item, Feature Page, Team PI Board lines/drawing/External lane/Plan Checks) are implemented and verified against v7.0 visual and accessibility targets.

---

## Phase 05: Release Prep (MANDATORY)

**Purpose**: Synchronize release version (`0.13.0`) and update all affected living documentation per Constitution Principle VI and the Definition of Done.

- [x] **T028** `[US6]` Synchronize application version to `0.13.0`
  - **Target files/components**: `package.json`, `package-lock.json` (root `version`), `src/persistence/version.ts` (and any version-pinning tests asserting `0.12.0`, e.g., About route tests)
  - **Expected behavior**: Bump `APP_VERSION`, `package.json` `version`, and root `package-lock.json` `version` from `0.12.0` to `0.13.0`.
  - **Constraints**: Keep `/api/about` metadata consistent via `APP_VERSION`.

- [x] **T029** `[US6]` Add `CHANGELOG.md` entry for `0.13.0` (F010 Dependencies & Delivery Flow)
  - **Target files/components**: `CHANGELOG.md`
  - **Expected behavior**: Document F010 additions and changes: pure React-Flow-free dependency engine, canonical internal work-item dependencies (Story/Bug across Features/Projects/Teams/ARTs, cycle prevention including `Removed` items, single-Sprint Stretch, same-ART canonical `startDate` & cross-ART calendar timing), ART-scoped reusable `ExternalDependency` records (`OD1` board visibility, `OD2` cross-ART transfer survival, `OD3` clean tracker cards, independent `Expected date` vs. `Landing Sprint`, `Arrived` clearance, unlink vs. atomic confirmed delete), Work Item page/modal Dependencies section & Duplicate `Dependencies` option, Feature page flat `Linked → Dependencies`, Team PI Board `Stories` view (`Lines` control, Legend `Lines`, `+ Work item` dropdown, SVG 8-anchor connectors, `Selected card` transitive chains, 8-anchor drawing with predecessor-only mirrors/trackers, resizable bottom External dependencies swimlane with non-draggable mirrors & directly draggable majority-width trackers, live `Order` & `Cross-team` Plan Checks with card crosshair locate), and additive migration `0014_dependencies_delivery_flow.sql`.

- [x] **T030** `[P]` `[US6]` Update architecture docs, add ADR `0012-dependencies-delivery-flow.md`, and register it in `docs-completeness.test.ts`
  - **Target files/components**: `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0012-dependencies-delivery-flow.md`, `tests/unit/docs-completeness.test.ts`
  - **Expected behavior**: Document `work_item_dependencies`, `external_dependencies`, `work_item_external_dependencies`, extended `board_placements` subject types, migration `0014`, `APP_VERSION = 0.13.0`, pure dependency engine boundaries, advisory-lock cycle serialization (`research.md §2`), `A1–A5` & `OD1–OD3` domain rules (single-Sprint Stretch, same-ART vs. cross-ART timing, `Removed` cycle preservation, ART-scoped external visibility/transfer/`Arrived` rules, atomic confirmed Delete, `Expected date` vs. `Landing Sprint` independence, Buffer lane isolation, SVG overlay vs. React Flow edges); register `docs/architecture/decisions/0012-dependencies-delivery-flow.md` in `tests/unit/docs-completeness.test.ts`.

- [x] **T031** `[P]` `[US6]` Update `docs/REPO_MAP.md`, `README.md`, and `docs/operations/database-and-recovery.md`
  - **Target files/components**: `docs/REPO_MAP.md`, `README.md`, `docs/operations/database-and-recovery.md`
  - **Expected behavior**: Add F010 module entries (`src/domain/dependencies/`, `src/application/dependencies/`, `src/persistence/schema/dependencies.ts`, `src/app/api/dependencies/`, `src/app/api/external-dependencies/`, `src/ui/dependencies/`, migration `0014`), update implemented feature summary in `README.md`, and update migration notes in `database-and-recovery.md` if applicable.

- [x] **T032** `[US6]` Synchronize `docs/feature-roadmap.md` status text for F010
  - **Target files/components**: `docs/feature-roadmap.md`
  - **Expected behavior**: Reflect F010 as implemented / pending operator UAT without altering unrelated roadmap rows.
  - **Constraints**: **Do NOT check the F010 completion checkbox before explicit operator UAT acceptance.**

- [x] **T033** `[US6]` Run Release Prep sanity checks — *depends on `T028–T032`*
  - **Expected behavior**: Verify version consistency (`0.13.0`) across `package.json`, `package-lock.json`, and `src/persistence/version.ts`; inspect updated docs for stale references or duplicated spec content; run `npx vitest run tests/unit/docs-completeness.test.ts`.

### Phase Verification
- [x] Run `npx vitest run tests/unit/docs-completeness.test.ts` and inspect `git diff` across docs and version files.
- **Expected result**: Version `0.13.0` is synchronized everywhere and living documentation passes completeness checks with the F010 roadmap completion box still unchecked pending UAT.

**Checkpoint**: Release metadata and affected documentation are synchronized.

---

## Phase 06: Feature Verification (MANDATORY)

**Purpose**: Execute final verification against the completed F010 feature candidate AFTER Release Prep using `scripts/prompts/agent-07-feature-verification.md`.

- [x] **T034** `[US1–US6]` Execute all standard quality gates
  - **Commands**: `npm run test:run`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build`
  - **Expected result**: All 5 commands exit `0` with zero failures.

- [x] **T035** `[US1, US2, US6]` Verify migration `0013 → 0014`, `db:backup`/`db:restore` recovery, cycle-guard integrity, and F004 capacity golden fixture invariance
  - **Expected result**: `tests/integration/dependencies-migration-backup.test.ts`, `tests/integration/dependencies-service.test.ts`, `tests/integration/dependencies-api.test.ts`, and F004 capacity golden tests pass on real PGlite.

- [x] **T036** `[US1–US5]` Execute full visual regression suite and review Tier 2 screenshots
  - **Commands**: `npm run test:visual`
  - **Expected result**: All visual specs pass; Tier 2 screenshots at `1440px` reviewed against v7.0 Boards `1`, `1.5`, `5w*`, `5w.1`, and `5w-f` (confirming documented deviations `D1–D6`).

- [x] **T037** `[US1–US6]` Execute full E2E and accessibility suite
  - **Commands**: `npm run test:e2e`
  - **Expected result**: All E2E specs and `@axe-core/playwright` checks (`1440px`, `1024px`, `768px`) pass with zero violations.

- [x] **T038** `[US1–US6]` Perform real-browser walkthrough of US1–US6 Independent Tests
  - **Expected result**: Verified in real browser against production build: Work Item page & modal Dependencies CRUD (`Full Story`, `Light Story`, `Bug`) + Duplicate with `Dependencies`, ART-scoped External Dependency reuse / Edit modal / `Mark arrived` (no tracker icon `OD3`) / unlink vs. atomic confirmed delete, Feature page flat `Linked → Dependencies`, Team PI Board `Stories` view (`Lines: All / Selected card / None`, Legend `Lines`, `+ Work item` dropdown → `External dependency` reusing `AddDependencyDialog`, `+ Buffer` eligible-lane isolation, 8-anchor drawing ≥75% zoom with Swap disabled for mirrors & trackers, resizable bottom External dependencies swimlane with non-draggable mirrors & directly draggable majority-width trackers including Ended Sprints, lane locks, live `Order` & `Cross-team` Plan Checks + crosshair card locate, conflict resolution), `Features` view line-free preservation, `1440px`/`1024px`/`768px` viewports, empty/loading/error states, keyboard operation & focus return, and non-color status indicators.

- [x] **T039** `[US6]` Populate `## Verification Record` below with verification date, branch, verified source commit SHA, working-tree status, command results, workflows executed, and any skipped checks, failures, or residual risks.

- [x] **T040** `[US1–US6]` Prepare Operator UAT handoff checklist covering US1–US6 Independent Tests and await explicit operator acceptance before checking the F010 completion box in `docs/feature-roadmap.md`.

**Checkpoint**: All mandatory verification requirements pass and are recorded; the operator accepted F010 on 2026-12-24.

---

## Operator UAT — Round 1

- **UAT-01** Match the drawn-link confirmation dialog in v7.0 `PIBoardDependency.dc.html` (520 × 327 px for the standard state).
- **UAT-02** Omit visible dependency group subheaders in Work Items. Keep the Edit and Remove icons and preserve direction for assistive technology.
- **UAT-03** Size the Work Item modal relative to the viewport. Review row spacing at the new size.
- **UAT-04 — Accepted deviation for now.** Retain the current external dependency handling, which goes beyond the v7.0 prototype.
- **UAT-05 — Accepted deviation for now.** Retain form-based dependency creation alongside drawing links on the Team PI Board.

These two exceptions apply to this round.

## Operator UAT — Round 2

These changes supersede the Round 1 decisions on group labels, editing and modal size. UAT-04 and UAT-05 remain accepted deviations for now.

- **UAT-06** Reduce the Work Item modal to 88% of viewport width and 86% of viewport height.
- **UAT-07** Restore Predecessors and Successors labels for populated groups.
- **UAT-08** Remove the Team and Sprint subtitle from internal links.
- **UAT-09** Remove the internal link pencil and Edit action. Keep Remove and the external dependency editor.
- **UAT-10** Align titles using the prototype's 76px key column.
- **UAT-11** Use tinted status pills. Chromium contrast measurements across ten workflow states and four dependency tones ranged from 4.58:1 to 5.84:1, including 5.38:1 for New.

## Operator UAT — Round 3

- **UAT-12** Show only the Work Item title or external dependency title on one line in the Work Item dependency list. Omit provider and landing Sprint text. Keep group labels, status pills and Remove actions.

The operator approved F010 on 2026-12-24 after three UAT rounds. The final dependency suite passed all six visual and end-to-end tests. Typecheck, scoped lint, formatting and diff checks passed.

## Verification Record

### PR #19 follow-up (2026-12-24)

- Verified source SHA: `62b150c822f768b4046631bf1d7d24d5e2ce8215` on `010-dependencies-delivery-flow`. Checks covered the six changed files committed at this SHA. Untracked `debug.log` was excluded.
- Passed `npm run test:run` (462 tests across 69 files), `npm run lint`, `npm run typecheck`, `npm run format:check` and `git diff --check`.
- Passed the production build and all 11 affected visual and E2E tests with `npx playwright test dependencies.spec.ts feature-page.spec.ts pi-board.spec.ts --workers=1 --reporter=line` on host Windows. The sandbox lacked Chromium and its server was unreachable from the host.
- Verified that a retained external link opens from the destination Feature using its original ART and preserves the landing Sprint without offering destination Sprints. Same-ART links use the Feature PI Sprint list. Features view disables external creation while Stories view retains the consumer picker.
- The full browser suite and manual walkthrough below describe the original Phase 06 run.

### Original Phase 06 verification summary

- Status: PASS
- Feature: F010 — Dependencies & Delivery Flow (`0.13.0`)
- Branch: `010-dependencies-delivery-flow`
- Verified source SHA: `1adf29bc895e99fb6ccf230561b93f004a4a3ce8`
- Verification date: `2026-12-24`
- Working-tree status: Clean tracked working tree at verification start (`?? debug.log` untracked and excluded from commits; this Verification Record edit is the sole tracked modification after `1adf29b`).

### Quality Gates

| Check | Result | Notes |
|---|---|---|
| Unit/domain tests (`npm run test:run`) | PASS | `69/69` test files, `462/462` tests passed (`68/69` inside sandbox + `tests/integration/lock-alias.test.ts` `3/3` passed outside the Windows symlink sandbox) |
| Lint (`npm run lint`) | PASS | `eslint .` exited `0` with zero warnings/errors |
| Formatting (`npm run format:check`) | PASS | `prettier --check .` exited `0` (all matched files formatted) |
| Type checking (`npm run typecheck`) | PASS | `tsc --noEmit` exited `0` |
| Production build (`npm run build`) | PASS | `next build --webpack` exited `0` (all 36 static + dynamic routes built cleanly) |
| Integration | PASS | Included in `npm run test:run` (`dependencies-migration-backup`, `dependencies-service`, `dependencies-api`, `pi-board-service`, `pi-board-api`, `feature-page-service`, `work-item-service`, `backlog-service`, `capacity-persistence`, `seed-mock-data`, `lock-alias`, plus all F001–F009/F020–F022 suites) |
| Visual (`npm run test:visual`) | PASS | `42/42` Playwright visual tests passed across `1440px`, `1024px`, and `768px`; Tier 2 screenshots reviewed against v7.0 (`D1–D6` confirmed) |
| E2E (`npm run test:e2e`) | PASS | `51/51` Playwright E2E and `@axe-core/playwright` tests passed with zero violations |
| Browser walkthrough | PASS | `13/13` live Chromium checks passed against production build (`next start`) on isolated seeded DB (`47` seeded items, zero console/page/network errors, `1440`/`1024`/`768` zero horizontal overflow, About `0.13.0`) |

### Additional Verification

| Workflow | Result | Evidence / Notes |
|---|---|---|
| Migration (`0013 → 0014`) | PASS | `tests/integration/dependencies-migration-backup.test.ts` verified lossless `0013 → 0014` upgrade, SQL `CHECK`/`UNIQUE`/`FK`/`RESTRICT` constraints, and `placement-store` guards on real PGlite |
| Backup and recovery (`db:backup` / `db:restore`) | PASS | Verified full CLI `db:backup` → `db:restore` round-trip fidelity across `dependencies-migration-backup.test.ts` and all prior migration/backup specs |
| Golden fixtures (F004 capacity invariance) | PASS | `tests/unit/capacity-golden.test.ts` (`4/4`) and `tests/integration/capacity-persistence.test.ts` (`7/7`) passed; live walkthrough and E2E confirmed dependencies never alter Planned SP or Capacity |
| Accessibility (`@axe-core/playwright` 1440/1024/768) | PASS | Zero violations across all E2E specs (`dependencies.spec.ts`, `pi-board.spec.ts`, `work-items.spec.ts`, `backlog.spec.ts`, `glossary.spec.ts`, `team-calendar.spec.ts`, `settings-m0-alignment.spec.ts`, `foundation-smoke.spec.ts`) and keyboard navigation/focus return verified |

### Known Failures and Residual Risks

- **Windows symlink sandbox limitation**: `tests/integration/lock-alias.test.ts` requires symlink creation outside the Windows sandbox; verified `3/3` passing directly on host Windows.
- **Playwright Windows `webServer` teardown**: On Windows, `playwright test` occasionally hangs during post-suite `webServer` process-tree teardown after printing all passing test lines (`42/42` visual, `51/51` E2E); not an application runtime defect.

### Skipped Checks

- None. All mandatory quality gates, visual/E2E suites, and real-browser walkthrough workflows were executed and passed.
