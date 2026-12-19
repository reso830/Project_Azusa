# Pre-Implementation Plan Review Checklist: Team PI Board & Allocation (F009)

**Feature**: F009 — Team PI Board & Allocation (`009-team-pi-board-allocation`)  
**Gate**: Pre-Implementation Review (verifiable from `spec.md`, `plan.md`, `data-model.md`, `contracts/api.md`, `research.md`, and `quickstart.md`)  
**Created**: 2026-12-19  
**Gate result**: PASS  
**Review date**: 2026-12-19

### Review 3 — 2026-12-19

All 27 items verified at the requirements stage. All four Review 2 findings resolved. No new or unchanged findings and no outstanding operator decisions.

- **3.5, 5.2** — API §4.2 and T015/T017 include full placement state and test a concurrent drag with rollback.
- **1.7, 4.1, 5.2** — Data model §4.3, API §1.4 and T005/T017/T028 align Committed fallback coordinates and cover Ended-majority rejection.
- **1.3, 4.1, 5.2** — Spec lines 391–392, API §§1.2, 2.1, 2.3 and T017/T028 keep Buffers accessible after the final Project lane disappears and cover recovery.
- **5.2** — T012/T017 guard development-to-overhead changes for Buffer-only references while preserving archival.

Implementation and runtime verification remain scheduled in the feature tasks.

### Review 2 (historical)

Previous findings 2–7 addressed in the requirements package. Buffer mutation guards, source and geometry validation, placement invalidation and collision checks, response adapters, setup commands and Capacity test paths now have corresponding corrections. Finding 1 is partially addressed.

- **MAJOR (3.5, 5.2) — Remaining #1.** contracts/api.md:409–416 and T015 cover Feature and child changes, but include only placement IDs. An in-place drag after preview preserves the ID, so Change Project can silently erase that newer position despite T015 promising a conflict on placement drift. Include placement coordinates and lane or a revision that changes on every update. In T017, reposition an existing child after preview and verify 409 with no move, reset or history write.
- **MAJOR (1.7, 4.1, 5.2) — New.** spec.md:400 requires a Committed fallback when a card crosses an Ended/current fence with the majority on the current side. With 80px left and 152px right, data-model.md:192–196 yields Stretch geometry, so contracts/api.md:174,223 rejects both a Committed reposition and a move at that location. Define one normalization rule for preview, save and reload, preserving existing Stretch placements. Test both paths and the Ended-majority rejection.
- **MAJOR (1.3, 4.1, 5.2) — New.** spec.md:85,391,404 and research.md:83 leave no destination for existing Buffers when the last participating Project disappears. A reservation can still consume capacity with no card to edit or delete. Define access to existing reservations in the empty state, restrict create/move lanes to participating Projects, and test last-lane loss and recovery without a Project FK.
- **MAJOR (5.2) — New.** T012 guards category deletion only. src/application/categories/category-service.ts:480–513 checks allocations, deductions and Work Items on kind change. A development category added after PI creation with only a Buffer reference can become overhead, violating data-model.md:83. Guard kind changes with guardBufferReferences and test 409 with a Buffer-only reference, preserving allowed archival.

### Pass 2 Remediation Notes (2026-12-19)

- **Feature `previewRevision` full placement state (3.5, 5.2)**: `spec.md`, `data-model.md §5`, `contracts/api.md §4.2`, `plan.md`, and `T015`/`T017` now hash full sorted `board_placements` rows `(id, boardInstanceId, subjectType, subjectId, visualLaneKey, xPx, yPx, updatedAt)` into `previewRevision` and test in-place drag after preview → `409`.
- **Disallowed-fence Committed coordinate normalization (1.7, 4.1, 5.2)**: `spec.md`, `data-model.md §4.3`, `contracts/api.md §1.4`, `research.md`, `plan.md`, and `T002`/`T005`/`T013`/`T017`/`T022`/`T028` define `normalizeCommittedColumnX(xPx)` clamping into `0..298` across preview, save, and reload (preserving existing Stretch placements and rejecting Ended-majority drops with `409`).
- **Fallback `Team buffers` lane & strict Buffer lane validation (1.3, 4.1, 5.2)**: `spec.md`, `data-model.md`, `contracts/api.md §§1.1, 2.1, 2.3`, `research.md`, `plan.md`, and `T004`/`T013`/`T017`/`T021–T023`/`T028` add the reserved `'__team_buffers__'` fallback swimlane when 0 participating Project lanes exist and ≥1 Buffer exists (no Project FK), restrict Buffer create/move `visualLaneKey` to the Team's active board swimlanes (`409` for foreign-Team Project IDs), and cover last-lane loss and recovery tests.
- **`updateCategory` Buffer reference guard (5.2)**: `data-model.md`, `plan.md`, and `T012`/`T017` add `guardBufferReferences` in `updateCategory` whenever flipping `'development'` → `'overhead'` (preserving allowed archival) with a `409` regression test.
- **Backward-compatible `updateFeature` vs. `updateFeatureWithImpact` (3.5, 5.2)**: `data-model.md`, `contracts/api.md §4.3`, `plan.md`, and `T015`/`T016`/`T017` keep `updateFeature(...)` returning `Promise<FeatureDetail>` for existing F006/F007 callers and add sibling `updateFeatureWithImpact(...)` returning `{ feature, impactSummary }` for `PATCH /api/registry/features/[id]`.
- **Exact test suites, `StartupRedirect`, and INFO polish (5.2, 5.3, 6.1)**: `plan.md`, `tasks.md`, and `quickstart.md` align to `capacity-persistence.test.ts` (updating `plannedSp: null` → `0`) / `capacity-routes.test.ts`, `tests/unit/icons.test.ts`, `tests/unit/kumiko-icons.test.ts`, `tests/e2e/glossary.spec.ts` (preserving `Capacity summary` region + 4 `GlossaryTerm` controls), `tests/unit/docs-completeness.test.ts` (ADR `0011`), `StartupRedirect` deterministic handling, `UpdateFeatureSchema` `hasChanges` exclusion of `expectedImpactPreviewRevision`, `NewWorkItemModal` `"Create and add another"` `featureId`/`piId` preservation, and scoped `.shell:has([data-pi-board-viewport])` containment.

---

## 1. Scope Alignment
- [x] **1.1** All three core capabilities in `docs/features/009-team-pi-board-allocation.md` and `specs/009-team-pi-board-allocation/spec.md` (`FR-001`–`FR-014`, `A1`–`A5`) are mapped to concrete modules, endpoints, and UI components in `plan.md`: Team PI Board (`/`), Capacity Planner Board 3 alignment (`/capacity`), and Full Feature Page (`/features/[id]`).
- [x] **1.2** All explicit Non-Goals are enforced: no F010 Dependencies/lines/External dependencies lane/Order & Cross-team checks, no F011 PI Brief/Objectives/Risks/Confidence Vote/Feature Linked cards, no F012 Plan Versions/`v2` chip/Start PI/PI Commitment, no F013–F015 Sprint Planning/Tasks/OverheadTickets/Start Sprint/Sprint Commitment/Buffer draws/Buffer release/Actuals, no StorySlices or Split Story, and no inert buttons for unshipped features (`D2`, `D6`).
- [x] **1.3** Operator clarification `A1` is honored: separate `+ Buffer` button beside `+ Work item`, no `project_id` FK on `buffers`, and presentation-only Project-lane placement stored solely in `board_placements.visual_lane_key`.
- [x] **1.4** Operator clarification `A2` is honored: Board 3 title-row summary replaces `CapacityKpiStrip`, live Planned SP + Sprint load % pills populate `TeamAllocationMatrix`, and title-row **Deduction mode** controls existing `teams.deduction_mode` without reinterpreting fixed-hour values or mutating existing PI `overhead_deductions`.
- [x] **1.5** Operator clarification `A3` is honored: `/features/[id]` + `"Open as page"` in F006 `FeatureDetailModal`, settled 5-case Feature status roll-up (`Removed` excluded), persistent `feature_comments` separate from History, impact-preview confirmation for Change Project (atomic child Story move + `BoardPlacement` reset), and Move to another PI advisory warning without rewriting Story Sprints.
- [x] **1.6** Operator clarification `A4` is honored: `Features` view renders derived-span Feature bars in Project swimlanes, vertical-only layout drag saved independently in `team_pi_features`, active child SP & progress including unscheduled Stories (excluding `Removed`), quiet unscheduled-Feature count, hidden no-Feature items & Buffers, click opens `/features/[id]`.
- [x] **1.7** Operator clarification `A5` is honored: F008 Ended-Sprint, Team-scoped started-Sprint, and Closed-item guards apply consistently on cross-Sprint drags and Stretch (no Stretch into/from Ended Sprints or past PI's final Sprint; layout-only within-Sprint drag allowed for Ended/Closed items); Buffer cross-Sprint moves use the load-impact confirmation dialog, disallow Stretch, and enforce the Ended-Sprint destination guard.

## 2. Architecture Soundness
- [x] **2.1** Strict layering is preserved (`src/domain/pi-board/` & `src/domain/registry/feature-rollup.ts` pure rules → `src/application/` transactional services → `src/persistence/` Drizzle/PGlite → `src/app/` & `src/ui/`). No capacity, Stretch, or scheduling validation lives inside canvas nodes or drag handlers.
- [x] **2.2** Existing authoritative engines and shared components are reused without duplication: F004 `calculateTeamPiCapacity` & `calculateLoad` (feeding `plannedSpByIteration` / `plannedSpByCategoryAndIteration`), F003/F020 allocation services, F006 registry services & modals, F007 `WorkItemModal` & `NewWorkItemModal`, F008 `applySprintChangeInTx` & `resolveOperatorToday`, and F022 `GlossaryTerm`.
- [x] **2.3** New dependency `@xyflow/react` (MIT, local-only, Handoff v5.0 §§13.17 & 17) has a bounded Phase 1 feasibility spike with explicit pass/fallback criteria in `research.md`, and `@dnd-kit` remains dedicated to Backlog and future Sprint Board.
- [x] **2.4** `GET /api/pi-board` is purely read-only (auto-placement computes coordinates deterministically in memory without database writes on GET).

## 3. Data-Model, Invalidation & Concurrency Risks
- [x] **3.1** Migration `0012_team_pi_board_allocation.sql` is purely additive from `0011_team_backlog_ranking.sql` with explicit CHECK, UNIQUE, FK, and index constraints across `board_instances`, `board_placements`, `board_lane_layouts`, `buffers`, `feature_comments`, and `feature_history_events`, preserving 100% of existing data and `db:backup`/`db:restore` compatibility.
- [x] **3.2** `buffers` has no `project_id`, `work_item_key`, `state_id`, `feature_id`, `backlog_rank`, or `commitment_type`, preserving strict domain separation from `work_items`.
- [x] **3.3** `applySprintChangeInTx` extension supports atomic board-drop Sprint + Stretch + `BoardPlacement` + single History event in one transaction while preserving F008's automatic Stretch reset for all non-board callers (`POST /api/backlog/move`, `PATCH /api/work-items/[id]`, `moveWorkItemTeam`) and keeping `backlog_rank` untouched during PI Board drops.
- [x] **3.4** External-mutation placement invalidation (`invalidateWorkItemBoardPlacementsInTx`, `invalidateFeatureBoardPlacementsInTx`, `cleanupProjectBoardLayoutsInTx`) is wired into every external write path (`backlog-service`, `work-item-service`, `work-item-lifecycle-service`, `registry-service`), backed by a read-time sanity check on `GET /api/pi-board`.
- [x] **3.5** Optimistic concurrency guards (`expectedMutationVersion` on Work Item drops and Buffer mutations; `expectedImpactPreviewRevision` hashing Feature + child items + full `board_placements` state submitted by both F009 UIs for Feature Change Project and Move PI) enforce `409 CONFLICT` on stale concurrent edits while keeping `updateFeature(...)` returning `Promise<FeatureDetail>` (and adding sibling `updateFeatureWithImpact(...)`) so existing F006/F007 tests pass unchanged.
- [x] **3.6** Zero `PlanVersion`, `PICommitment`, `SprintCommitment`, or `Actuals` records are created by any F009 operation.

## 4. API & Service Contract Correctness
- [x] **4.1** All new and updated endpoints in `contracts/api.md` define strict Zod validation, `Cache-Control: no-store`, server-resolved actor provenance, and explicit `200`/`201`/`400`/`404`/`409`/`503` responses.
- [x] **4.2** Server-derived operator `today` (`resolveOperatorToday(tx, tz)`) with validated browser timezone forwarding is specified uniformly across `/api/pi-board`, `/api/pi-board/drop`, `/api/pi-board/buffers*`, `/api/capacity`, and `/api/registry/features/[id]/page` (never trusting client-supplied `today`).
- [x] **4.3** `PUT /api/pi-board/placement` explicitly rejects cross-Sprint or cross-Project Work Item changes (`409`) so layout-only writes can never bypass scheduling validation or confirmation dialogs.
- [x] **4.4** Zero-forecast Sprints (`forecastSp = 0`) are handled safely across headers, Plan Checks, and `/capacity` without `NaN` or `Infinity%`.

## 5. Test Strategy & Verification Coverage
- [x] **5.1** Unit tests cover Sprint-fence boundary math (`<25%`, `=25%`, `>25%`, Ended/final Sprint exclusions), auto-placement & Blocked `+36px` lane clamping, Buffer planned-load aggregation & zero-forecast safety, Load Plan Checks, derived Feature Sprint spans, and all 5 `A3` Feature roll-up cases (`Removed` excluded).
- [x] **5.2** Integration tests cover real-PGlite `0011 → 0012` upgrade, `db:backup`/`db:restore`, atomic board drops, F008 Stretch auto-reset regression, external-edit placement invalidation across all write paths, Buffer CRUD/move & Ended-Sprint `409`, `/capacity` live Planned SP + `teams.deduction_mode` non-mutation of `overhead_deductions`, Feature Change Project atomic bulk move + `409` drift guard, Feature Move PI advisory warning, `feature_comments`, History assembly, viewer-timezone midnight parity, and `503 DB_UNAVAILABLE`.
- [x] **5.3** Browser E2E, visual (`1440px` against v5.0 Boards 1, 1.1–1.3, 1c, 1d, 3, 5w-f respecting `D1–D10`), and `@axe-core/playwright` (`1440px`, `1024px`, `768px`) plans cover all 21 Brief §15.3 journeys, `glossary.spec.ts` Board 3 alignment, and Glossary promotion in Phase 04.

## 6. Constitution Compliance & Risk Proportionality
- [x] **6.1** Principles I–VII are explicitly addressed in `plan.md`, including `Visual-Fidelity Mode: Visual-fidelity` and justified deviations `D1–D10`.
- [x] **6.2** Risk classification (**High risk**) accurately reflects the 6-table migration, backup/restore impact, shared Sprint-change & Capacity integration boundaries, bulk Feature-Story Project reconciliation, and `@xyflow/react` adoption, with proportional review depth and explicitly excluded unnecessary checks.
- [x] **6.3** Living documentation updates (`domain-model.md`, `data-dictionary.md`, `overview.md`, `ADR 0011`, `REPO_MAP.md`, `feature-roadmap.md` including F008 dependency, `README.md`, `CHANGELOG.md`) and F022 Glossary promotion (`team-pi-board → '/'` in Phase 04) are explicitly included in Affected Areas.
