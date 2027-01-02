# Tasks: Plan Versioning and PI Commitment (F012)

**Branch**: `012-plan-versioning-pi-commitment` | **Date**: 2027-01-02  
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Data Model**: [data-model.md](./data-model.md) · **Contracts**: [contracts/api.md](./contracts/api.md) · **Research**: [research.md](./research.md) · **Quickstart**: [quickstart.md](./quickstart.md)

## Conventions

- **Status legend**: `[x]` done · `[ ]` pending · `[~]` skipped (with justification)
- **Parallel marker**: `[P]` marks tasks that touch separate files with no unmet dependencies so they can run in parallel
- **Phase dependencies**: `01 → 02 → 03 → 04 → 05 → 06 → Release Prep (07) → Feature Verification (08)`. Every phase is additive and passes `npm run typecheck`.
- **Project commands**: `npm run test:run` · `npm run lint` · `npm run format:check` · `npm run typecheck` · `npm run build` · `npm run test:visual` · `npm run test:e2e` · `npm run glossary:formulas` · `npm run db:migrate` · `npm run db:backup` · `npm run db:restore` · `npm run db:seed`

## Phase Summary

| Phase | Focus | Task IDs | User Stories |
|---|---|---|---|
| **01** | Pure Domain Modules: Comparison Engine, Restore Eligibility, PI Predictability and Results Rules, and Unit Tests | `T001–T005` | `US1, US2, US3, US4, US6` |
| **02** | Persistence Schema, Additive Migration `0016`, Immutability Triggers, Reference Guards, and Migration and Backup Tests | `T006–T010` | `US1, US4, US5, US6` |
| **03** | Plan Versioning Backend: Snapshot Capture, Version CRUD, Five-Tab Compare, Historical Board, Guarded Restore and Undo, and API Tests | `T011–T018` | `US1, US2, US3, US6` |
| **04** | Team PI Brief Steps, Locks, Vote Comments, PI Results, ART Start PI, Commitment Trail, Glossary, Seed Data, and Integration Tests | `T019–T026` | `US4, US5, US6` |
| **05** | Plan Versioning UI: Board Version Chip, Historical Board, Restore, Empty and Closed-PI Boards, `/plan-compare`, and Playwright Visual and E2E Suites | `T027–T034` | `US1, US2, US3, US6` |
| **06** | Brief Steps, Locks, Changes Since Draft, Live PI Results, `/program-board` Start PI, Work Item Commitment Trail UI, and Playwright Visual and E2E Suites | `T035–T042` | `US4, US5, US6` |
| **07** | Release Prep (MANDATORY — Version Sync `0.15.0` and Living Documentation) | `T043–T048` | `US6` |
| **08** | Feature Verification (MANDATORY — Full Quality Gates, Real-Browser Walkthrough, and Operator UAT Handoff) | `T049–T055` | `US1, US2, US3, US4, US5, US6` |

---

## Phase 01: Pure Domain Modules: Comparison Engine, Restore Eligibility, PI Predictability and Results Rules, and Unit Tests

**Purpose**: Establish pure TypeScript domain modules with zero React or database imports (`SR-001`, Constitution Principles III and V). Cover comparison, Restore classification, base fallback, PI Predictability, and PI Results availability.

- [ ] **T001** `[P]` `[US1, US3, US4]` Build the shared pure plan comparison engine, Planning Summary, and base fallback rules
  - **Target files**: `src/domain/plan-versions/schemas.ts`, `src/domain/plan-versions/read-models.ts`, `src/domain/plan-versions/summary.ts`, `src/domain/plan-versions/compare.ts`, `src/domain/plan-versions/index.ts`
  - **Expected behavior**:
    - Define strict Zod schemas matching `contracts/api.md §1` with optional `from` and `to` on Compare. Reject single-side queries or `from === to`. Enforce 40-character notes, `expectedMutationVersion`, `confirmed: true`, `previewFingerprint`, and `expectedPostFingerprint`.
    - Implement `computeComparePlanningSummary(from, to)` using each side's own captured capacity and F011 load bands. Use `none` for zero or unset forecast, showing `—`. Calculate Committed plus Buffer non-hatched totals, hatched Stretch totals, and deltas.
    - Implement `comparePlanSnapshots(from, to, mode)` matching records by stable ID across two explicit modes (`A3`):
      - `compare`: track Work items (`Moved`, `Added`, `Removed`, `Re-estimated`, `Commitment`) and Objectives (`Added`, `Removed`, `Business value`, `Commitment`). Track Risks (`Added`, `Removed`, `ROAM`, `Owner`) and Capacity (`Forecast` with `Dev days From → To`). Track Dependencies (`Added`, `Removed`, `Expected date`), emitting endpoint or direction changes as `Removed` and `Added`.
      - `changes_since_draft`: add Risk `due` plus Dependency `status` and `target`. Also add Feature `Added`, `Removed`, and `Changed` when `spanStartIndex`, `spanEndIndex`, or `totalSp` differs. Add Capacity Sprints Stretch row changes by mapping work item Stretch toggles to affected Sprint rows.
    - Emit one row per distinct change kind without duplicating field changes for `Added` or `Removed` records. Exclude board layout and category budgets.
    - Implement `resolveFallbackBaseVersion(survivingVersions, deletedVersion)` to pick the next older surviving non-`pi_close` version by `captured_at DESC, id DESC`. Return `null` when no earlier version exists.
  - **Constraints**: Zero imports from React, `@xyflow/react`, Next.js, Drizzle, or PGlite (`SR-001`).
  - **Validation**: `tests/unit/plan-compare-domain.test.ts` (`T004`).

- [ ] **T002** `[P]` `[US2]` Implement pure Restore eligibility classification and Buffer rules (`A2`, `D-1`)
  - **Target files**: `src/domain/plan-versions/restore.ts`
  - **Expected behavior**:
    - Export `isSprintProtectedForRestore(sprint, today)`. Return `true` when the PI is closed, the Sprint is archived, or `sprint.isStarted` is `true`. Also return `true` when `sprint.scheduledEndDate < today` or `sprint.scheduledStartDate <= today`.
    - Export `classifyRestoreImpact(sourceSnapshot, liveState, today)` enforcing `A2` and `D-1`:
      - Classify eligible unstarted-Sprint local work item moves, soft-Removed restorations, and post-version returns to Team backlog. Also classify estimate changes, designation changes, and placements.
      - Classify unstarted-Sprint Buffers: restore surviving reserved snapshot Buffers, and mark post-version unstarted Buffers for atomic deletion (never `released`). Skip previously hard-deleted snapshot Buffers without recreating them.
      - Protect started, Ended, and Closed Sprints plus Done and Closed work items. Also protect hard-deleted items, transferred items, and items whose Feature moved or was deleted.
      - Report non-restored differences for dependencies, objectives, risks, votes, and capacity.
      - Emit amber capacity warnings when projected post-restore Sprint loads exceed live forecast. Example message: `"2708 goes over capacity: 59 of 47 SP"`.
  - **Constraints**: Pure TypeScript; zero DB or UI imports (`SR-001`).
  - **Validation**: `tests/unit/plan-versions-domain.test.ts` (`T004`).

- [ ] **T003** `[P]` `[US4, US6]` Implement pure PI Predictability, Results availability, and additive read-model types
  - **Target files**: `src/domain/pi-brief/results.ts`, `src/domain/pi-brief/schemas.ts`, `src/domain/pi-brief/read-models.ts`, `src/domain/pi-brief/index.ts`, `src/domain/pi-board/read-models.ts`, `src/domain/work-items/read-models.ts`
  - **Expected behavior**:
    - `results.ts`: implement `resolvePiResultsAvailability`. Open PI Results after Final lock at scheduled IP Sprint start, or final active Sprint start if none exists. Implement `calculatePiPredictability` with nullable `0–10` Actual BV on Final objectives only (`A5`). Retain unscored committed objectives in the denominator and track partial-score counts. Return `—` when zero scored or zero committed Planned BV.
    - Extend `src/domain/pi-brief/schemas.ts` with `LockPlanSchema`, `UpdateVoteCommentSchema`, `DeleteVoteCommentSchema`, `ScoreObjectiveActualBvSchema`, and `step` on vote and comment schemas.
    - Extend `TeamPiBoardView` additively with `piLifecycleStatus`, `piClosedAt`, and `isEmptyPlan` only. Do **not** add `versionSummary`. Extend `WorkItemDetail` with `commitmentTrail`, including `piCommitmentEstimateState: 'none' | 'unestimated' | 'estimated'` (`D-2`).
  - **Constraints**: Zero actor fields on vote or comment schemas (`SR-004`).
  - **Validation**: `tests/unit/pi-results-domain.test.ts` (`T004`).

- [ ] **T004** `[US1, US2, US3, US4, US6]` Write pure domain unit tests covering every F012 formula and invariant — *depends on `T001, T002, T003`*
  - **Target files**: `tests/unit/plan-compare-domain.test.ts`, `tests/unit/plan-versions-domain.test.ts`, `tests/unit/pi-results-domain.test.ts`
  - **Expected behavior**:
    - `plan-compare-domain.test.ts`: test Sprint `2708` (`59 / 51 SP` 116% red vs. `44 / 47 SP` 94% green). Test PI totals (`244 / 265 → 245 / 261`, `+1 SP`, `−4 SP`). Test Capacity tab (`32 → 29` dev days, `51 → 47 SP`) and zero forecast (`—`). Test `8` work item changes, `R-5`, and `2` dependency changes plus endpoint or direction changes. Test `6 changes since v2`, `changes_since_draft` Feature (`spanStartIndex`, `spanEndIndex`, `totalSp`), Stretch Sprint-row mapping, and `captured_at` base fallback.
    - `plan-versions-domain.test.ts`: test Sprint protection, Done protection, and Buffer deletion vs. hard-deleted Buffer skipping (`D-1`). Test moved Feature skips, `"2708 goes over capacity: 59 of 47 SP"`, and Zod schema bounds.
    - `pi-results-domain.test.ts`: test `34 / 31 = 110%` green, `< 85%` red, and `85–115%` green. Also test `> 115%` amber and `> 150%` exact value. Test `0` vs. `null` Actual BV, partial-score counts, zero-scored and zero-denominator `—`, IP Sprint window, and final-Sprint fallback.
    - Assert zero imports from React, `@xyflow/react`, Next.js, or DB drivers.
  - **Validation**: `npx vitest run tests/unit/plan-compare-domain.test.ts tests/unit/plan-versions-domain.test.ts tests/unit/pi-results-domain.test.ts`.

- [ ] **T005** Phase Verification — Pure Domain Modules and Unit Tests — *depends on `T001–T004`*
  - **Validation**: Run `npx vitest run tests/unit/plan-compare-domain.test.ts tests/unit/plan-versions-domain.test.ts tests/unit/pi-results-domain.test.ts`, `npm run typecheck`, and `npm run lint`.

### Phase Verification
- [ ] Run `npx vitest run tests/unit/plan-compare-domain.test.ts tests/unit/plan-versions-domain.test.ts tests/unit/pi-results-domain.test.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: All F012 unit tests pass, and `typecheck` and `lint` exit `0`.
- **Deferred verification**: Full repository regression suite is reserved for Phase 08.

**Checkpoint**: All pure comparison, Restore, base fallback, and PI Predictability rules are tested with zero UI or DB coupling.

---

## Phase 02: Persistence Schema, Additive Migration `0016`, Immutability Triggers, Reference Guards, and Migration and Backup Tests

**Purpose**: Extend `pis` and `vote_comments`, create all F012 tables and PL/pgSQL immutability triggers in migration `0016_plan_versioning_pi_commitment.sql`, and wire reference guards. Test upgrades, triggers, and backup recovery on real PGlite (Constitution Principle IV).

- [ ] **T006** `[US1, US4, US5, US6]` Define F012 Drizzle schemas and extend `pis` and `vote_comments`
  - **Target files**: `src/persistence/schema/plan-versions.ts`, `src/persistence/schema/organization.ts`, `src/persistence/schema/pi-brief.ts`, `src/persistence/schema/index.ts`
  - **Expected behavior**:
    - `organization.ts`: Add nullable `startedAt`, `startedBy`, `closedAt`, and `closedBy` to `pis`. Add `pis_started_by_valid`, `pis_closed_by_valid`, `pis_started_lifecycle_valid`, `pis_closed_lifecycle_valid`, and `pis_train_single_in_progress_unique`.
    - `pi-brief.ts`: Add `updatedAt` and `mutationVersion` (`>= 1`) to `voteComments`, keeping zero actor columns (`SR-004`).
    - `plan-versions.ts`: Define `planVersionCounters`, `planVersions`, `teamPiPlanBases` (five `last_restore_*` columns), `planLocks`, and `piCommitments`. On `piCommitments`, add nonblank `train_name`, `team_name`, and `pi_name` historical metadata columns. On `planVersions`, add `isSealed`, `plan_versions_number_valid` (`version_number IS NOT NULL AND version_number >= 1` for `saved`), `plan_versions_tombstone_valid`, and `plan_versions_sealed_saved_valid`. Define normalized `piCarryOverDecisions` (`decision` in `('next_pi', 'backlog', 'remove')`, `destination_pi_id`, `destination_iteration_id`). Define all 13 `plan_version_*` child tables matching `data-model.md §§2–3`.
    - `index.ts`: Export `./plan-versions`.
  - **Validation**: `npm run typecheck` and `tests/integration/plan-versions-migration-backup.test.ts` (`T009`).

- [ ] **T007** `[US6]` Author additive migration `0016_plan_versioning_pi_commitment.sql` with PL/pgSQL immutability triggers and Drizzle metadata — *depends on `T006`*
  - **Target files**: `src/persistence/migrations/0016_plan_versioning_pi_commitment.sql`, `src/persistence/migrations/meta/_journal.json`, `src/persistence/migrations/meta/0016_snapshot.json`
  - **Expected behavior**:
    - Write purely additive SQL matching `data-model.md §§1–4` with zero `DROP` statements.
    - Install `prevent_immutable_record_mutation()` on `plan_locks` and `pi_commitments` and `guard_plan_version_mutation()` on `plan_versions`. Install `guard_sealed_snapshot_children()` on all 13 `plan_version_*` child tables (`data-model.md §4`).
    - Append entry `16` (`0016_plan_versioning_pi_commitment`) to `meta/_journal.json` and generate `meta/0016_snapshot.json`.
  - **Constraints**: Never alter migrations `0000–0015`.
  - **Validation**: `tests/integration/plan-versions-migration-backup.test.ts` (`T009`).

- [ ] **T008** `[P]` `[US1, US5]` Implement plan-version reference guards and closed-PI write guards — *depends on `T006`*
  - **Target files**: `src/application/plan-versions/version-guards.ts`, `src/application/organization/organization-service.ts`, `src/application/organization/cadence-service.ts`, `src/application/pi-brief/brief-guards.ts`
  - **Expected behavior**:
    - Export `assertPiNotClosed(pi)` returning `409 CONFLICT` when `pi.lifecycleStatus === 'closed'`.
    - Export `guardPlanVersionReferences(tx, scope)` to block ART, Team, PI, or Sprint deletes when referenced. Check `plan_versions`, `plan_locks`, `pi_commitments`, and `pi_carry_over_decisions` (`destination_pi_id`, `destination_iteration_id`, `pi_id`, `team_id`).
    - Wire `guardPlanVersionReferences` into `organization-service.ts` and `cadence-service.ts`, and wire `assertPiNotClosed` into `lockActiveBriefContext`.
  - **Validation**: `tests/integration/plan-versions-service.test.ts` (`T017`).

- [ ] **T009** `[US6]` Add `0015 → 0016` migration, trigger, constraint, and backup tests and update pinned migration assertions — *depends on `T007`*
  - **Target files**: `tests/integration/plan-versions-migration-backup.test.ts`, `tests/integration/pi-brief-migration-backup.test.ts`, `tests/integration/dependencies-migration-backup.test.ts`, `tests/integration/pi-board-migration-backup.test.ts`, `tests/integration/backlog-migration-backup.test.ts`, `tests/integration/work-item-migration-backup.test.ts`, `tests/integration/registry-migration-backup.test.ts`, `tests/integration/preferences-migration-backup.test.ts`, `tests/integration/settings-persistence.test.ts`
  - **Expected behavior**:
    - Upgrade a populated `0015` database to `0016` and confirm legacy rows survive intact.
    - Run raw-SQL constraint tests confirming rejection of `version_kind = 'saved'` with `version_number = NULL`. Confirm rejection of duplicate running PIs per ART. Also confirm rejection of `planning` PI with `started_at`, non-closed PI with `closed_at`, and `'not_decided'` on `pi_carry_over_decisions`.
    - Run direct raw-SQL immutability trigger tests confirming PostgreSQL rejects `UPDATE` and `DELETE` on `plan_locks` and `pi_commitments`. Confirm rejection of hard `DELETE` or unsealing on `plan_versions`. Confirm rejection of non-note `UPDATE` on sealed `draft` or `final` rows and any `UPDATE` on `pi_close`. Confirm rejection of `INSERT`, `UPDATE`, or `DELETE` on sealed `plan_version_*` child rows. Allow `note` updates on sealed `draft` and `final` rows. Confirm rejection of a raw SQL `UPDATE` moving a child row from a sealed to an unsealed version.
    - Confirm zero actor columns on `vote_comments`, `plan_version_votes`, and `plan_version_vote_comments`, and test full `db:backup` and `db:restore` round-trip.
    - Update pinned latest-migration tag (`0015 → 0016`) and count assertions in the eight existing suites.
  - **Validation**: Run all nine integration suites above.

- [ ] **T010** Phase Verification — Migration `0016`, Immutability Triggers, and Backup and Restore — *depends on `T006–T009`*
  - **Validation**: Run the nine migration, backup, and settings suites above, plus `npm run typecheck` and `npm run lint`.

### Phase Verification
- [ ] Run the nine migration, backup, and settings suites above, plus `npm run typecheck` and `npm run lint`.
- **Expected result**: The `0015 → 0016` upgrade, direct SQL constraint and trigger tests, anonymity checks, backup round-trip, and pinned migration tests pass.
- **Deferred verification**: Full repository regression suite is reserved for Phase 08.

**Checkpoint**: Additive migration `0016`, PL/pgSQL immutability triggers, normalized carry-over table, and reference guards work on real PGlite.

---

## Phase 03: Plan Versioning Backend: Snapshot Capture, Version CRUD, Five-Tab Compare, Historical Board, Guarded Restore and Undo, and API Tests

**Purpose**: Deliver transactional snapshot capture, version CRUD, five-tab Compare, historical and closed-PI board hydration, and guarded Restore and Undo (`D-1`). Add HTTP routes and real-PGlite integration and API tests (`FR-001`–`FR-006`, `FR-012`).

- [ ] **T011** `[US1]` Implement atomic snapshot capture and replacement service — *depends on `T001, T006`*
  - **Target files**: `src/application/plan-versions/snapshot-capture.ts`
  - **Expected behavior**:
    - Export `assembleLiveComparisonSnapshotInTx(tx, scope, options)` and `capturePlanVersionInTx(tx, params)` reading live state from canonical F009–F011 services. Because `readBoardInTx` omits version summary, zero recursion occurs.
    - Insert `plan_versions` with `is_sealed = false` and populate all 13 child tables. Set `is_sealed = true` for `draft`, `final`, and `pi_close` rows inside the same transaction.
    - Export `replaceSavedVersionSnapshotInTx(tx, versionId, params)` to replace child rows atomically for `saved` versions. Update `captured_at = now()` and increment `snapshot_revision` and `mutation_version`.
    - Allocate monotonic version numbers via `plan_version_counters`.
  - **Validation**: `tests/integration/plan-versions-service.test.ts` (`T017`).

- [ ] **T012** `[US1, US3]` Implement Plan Version CRUD, base tracking, and five-tab Compare services — *depends on `T001, T008, T011`*
  - **Target files**: `src/application/plan-versions/plan-version-service.ts`, `src/application/plan-versions/compare-service.ts`
  - **Expected behavior**:
    - `plan-version-service.ts`: Implement `listPlanVersions` (sole owner of `changeCountSinceBase`), `saveNewPlanVersion`, `replaceNumberedBaseVersion` (updating `captured_at`), and `editPlanVersionNote`. Implement `deletePlanVersion` with tombstone deletion and base fallback by `captured_at DESC, id DESC`. Block zero-change Save when a base exists, while permitting first save without a base, including empty boards (`A3`, `A4`). Enforce Draft and Final protection plus closed-PI and archived-context `409` guards.
    - `compare-service.ts`: implement `comparePlanVersions(db, query)` with optional `from` and `to`. Return `emptyState: true` when no versions exist, or return a default pair when versions exist. Return `400` when only one side is set or `from === to`. Implement `readSnapshotRecordDetail` with `openMode` classification.
  - **Validation**: `tests/integration/plan-versions-service.test.ts` (`T017`).

- [ ] **T013** `[P]` `[US1, US6]` Implement historical board hydration and extend Team PI Board for empty and closed-PI read models — *depends on `T008, T011, T012`*
  - **Target files**: `src/application/plan-versions/historical-board-service.ts`, `src/application/pi-board/pi-board-service.ts`, `src/application/pi-board/buffer-service.ts`
  - **Expected behavior**:
    - `historical-board-service.ts`: Hydrate read-only `TeamPiBoardView` strictly from `plan_version_*` tables (`FR-004`).
    - `pi-board-service.ts`: Add `piLifecycleStatus`, `piClosedAt`, and `isEmptyPlan` to `readBoardInTx` (do **not** add `versionSummary` `M2`). Hydrate closed-PI boards from sealed `pi_close` snapshots joined with normalized `pi_carry_over_decisions`, `pis`, and `iterations`. Reject all board and Buffer mutations on closed PIs (`assertPiNotClosed`).
  - **Validation**: `tests/integration/plan-versions-service.test.ts` (`T017`).

- [ ] **T014** `[US2]` Implement guarded Restore preview, atomic Restore execution, and safe Undo (`A2`, `D-1`) — *depends on `T002, T008, T011, T012`*
  - **Target files**: `src/application/plan-versions/restore-service.ts`
  - **Expected behavior**:
    - `previewRestorePlanVersion`: Compute impact preview (including deleted post-version Buffers and skipped hard-deleted snapshot Buffers `D-1`) and `previewFingerprint`.
    - `executeRestorePlanVersion`: lock Team and PI, check `previewFingerprint`, auto-save `vN+1`, and apply eligible unstarted work item and layout updates. Update surviving unstarted Buffers, atomically **delete** post-version unstarted Buffers (never mark `released`), and skip hard-deleted snapshot Buffers. Run only permitted derived recalculations: automatic undated external placement, planned SP, capacity load, and Plan Checks. Update automatic placement (`expected_date IS NULL` and `landing_sprint_manual = false`) via `reconcileUndatedExternalLandingSprintsInTx`. Set `base_plan_version_id = id`, and store `last_restore_safety_version_id`, `last_restore_source_version_id`, `last_restore_previous_base_version_id`, `last_restore_deleted_buffer_ids_json`, and `last_restore_post_fingerprint`. Compute `last_restore_post_fingerprint` as SHA-256 over all Team and PI work items, Buffers, `board_placements`, and `board_lane_layouts`.
    - `undoRestorePlanVersion`: Check `safetyVersionId === last_restore_safety_version_id`. Require both `expectedPostFingerprint` and the recomputed live fingerprint to match stored `last_restore_post_fingerprint`. Return `409` with a fresh preview on any mismatch or layout edit. Do **not** create a new version. Restore eligible work items, placements, lane heights, and surviving Buffers from `vN+1`. Recreate **only** the Buffers in `last_restore_deleted_buffer_ids_json` from `vN+1` preserving original Buffer IDs and valid associations (`D-1`). Recompute derived undated external placements and Plan Checks. Restore `base_plan_version_id` to `last_restore_previous_base_version_id`, falling back by `captured_at` if tombstoned. Clear all five `last_restore_*` columns so a second Undo returns `409`.
  - **Validation**: `tests/integration/plan-versions-service.test.ts` (`T017`).

- [ ] **T015** `[US1, US2, US3]` Add `/api/plan-versions*` HTTP routes and extend `/api/pi-board` — *depends on `T012, T013, T014`*
  - **Target files**: `src/app/api/plan-versions/route.ts`, `src/app/api/plan-versions/[id]/route.ts`, `src/app/api/plan-versions/[id]/note/route.ts`, `src/app/api/plan-versions/[id]/board/route.ts`, `src/app/api/plan-versions/[id]/records/[kind]/[recordId]/route.ts`, `src/app/api/plan-versions/[id]/restore-preview/route.ts`, `src/app/api/plan-versions/[id]/restore/route.ts`, `src/app/api/plan-versions/compare/route.ts`, `src/app/api/plan-versions/undo-restore/route.ts`, `src/app/api/pi-board/route.ts`
  - **Expected behavior**: Wire all routes in `contracts/api.md §1` and `§4.1` with `Cache-Control: no-store`, strict Zod validation, and consistent status codes.
  - **Validation**: `tests/integration/plan-versions-api.test.ts` (`T017`).

- [ ] **T016** `[P]` `[US1–US3]` Add closed-PI write guards to Work Item and Dependency write services — *depends on `T008`*
  - **Target files**: `src/application/work-items/work-item-store.ts`, `src/application/dependencies/dependency-service.ts`, `src/application/dependencies/external-dependency-service.ts`
  - **Expected behavior**: Reject scheduling work items into a closed PI's Sprint with `409 CONFLICT`. Reject closed-PI planning writes with `409 CONFLICT` while keeping historical reads active.
  - **Validation**: `tests/integration/plan-versions-service.test.ts` (`T017`).

- [ ] **T017** `[US1, US2, US3, US6]` Write real-PGlite integration and HTTP API tests for Plan Versions, Compare, Historical Board, and Restore and Undo — *depends on `T011–T016`*
  - **Target files**: `tests/integration/plan-versions-service.test.ts`, `tests/integration/plan-versions-api.test.ts`
  - **Expected behavior**:
    - Test capture isolation, Save, zero-change blocking vs. first save (including empty board), and Replace updating `captured_at`. Test 40-character notes, tombstone Delete, monotonic numbers, and `captured_at` base fallback.
    - Test `GET /api/pi-board` omitting `versionSummary` while returning `piLifecycleStatus`, `piClosedAt`, and `isEmptyPlan`. Test closed-PI board hydration joining `pi_carry_over_decisions` with `pis` and `iterations`.
    - Test Compare API with omitted `from` and `to` on empty and populated version lists. Test `from === to` `400` and single-side `400`. Test `At PI close`, `openMode`, and chip parity.
    - Test Restore and Undo (`D-1`): `vN+1` auto-save, post-version unstarted Buffer deletion (never `released`), and hard-deleted Buffer skipping. Test permitted automatic undated external placement update while keeping manual tracker placement untouched. Test fresh Undo: no new version, pre-Restore base restored, Restore-deleted Buffers recreated with original IDs, and second Undo `409`. Test stale Undo `409` after a layout-only placement edit or a forged `expectedPostFingerprint` mismatch against stored `last_restore_post_fingerprint`. Test mismatched `safetyVersionId` `409`, closed-PI `409` blocks, and `guardPlanVersionReferences`.
  - **Validation**: `npx vitest run tests/integration/plan-versions-service.test.ts tests/integration/plan-versions-api.test.ts`.

- [ ] **T018** Phase Verification — Plan Versioning, Compare, Historical Board, and Restore Backend — *depends on `T011–T017`*
  - **Validation**: Run `npx vitest run tests/integration/plan-versions-service.test.ts tests/integration/plan-versions-api.test.ts tests/integration/pi-board-service.test.ts`, `npm run typecheck`, and `npm run lint`.

### Phase Verification
- [ ] Run `npx vitest run tests/integration/plan-versions-service.test.ts tests/integration/plan-versions-api.test.ts tests/integration/pi-board-service.test.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: All versioning, Compare, historical board, Restore, Undo, and F009 board integration suites pass cleanly.
- **Deferred verification**: Full repository regression suite is reserved for Phase 08.

**Checkpoint**: Plan Version capture, CRUD, Compare, historical board, and guarded Restore and Undo backend and APIs pass on real PGlite.

---

## Phase 04: Team PI Brief Steps, Locks, Vote Comments, PI Results, ART Start PI, Commitment Trail, Glossary, Seed Data, and Integration Tests

**Purpose**: Complete Brief locks, per-step anonymous votes and comment edits, `"Live risks"` isolation, and live PI Results. Deliver ART-level Start PI, Work Item Commitment trail (`D-2`), Glossary additions, and canonical F012 seed fixtures (`FR-007`–`FR-011`, `FR-013`).

- [ ] **T019** `[US4]` Implement Draft and Final plan locks and extend Brief read, objective, risk, and vote services — *depends on `T003, T008, T011, T012`*
  - **Target files**: `src/application/pi-brief/lock-service.ts`, `src/application/pi-brief/pi-brief-read-service.ts`, `src/application/pi-brief/confidence-vote-service.ts`, `src/application/pi-brief/objective-service.ts`, `src/application/pi-brief/risk-service.ts`
  - **Expected behavior**:
    - `lock-service.ts`: atomically capture and seal Draft or Final `PlanVersion`, insert `plan_locks`, update `team_pi_plan_bases`, and allow `lockAnyway`. Reject duplicate locks, Draft lock after Final lock (`409`), and manual Final lock before Draft lock (`409`). Also reject archived contexts or closed PIs (`409`).
    - `confidence-vote-service.ts`: support `step: 'draft' | 'final'`, keep steps separate, and add `editVoteComment` and `deleteVoteComment` with `mutationVersion` checks. Reject writes on locked steps, on Draft once Final is locked (`409`), or on closed PIs (`409`). Store zero actor columns (`SR-004`).
    - `objective-service.ts`: Block objective create, edit, and delete once Final is locked or PI is closed (`409`).
    - `risk-service.ts`: Permit live risk CRUD on open PIs, including locked Final `"Live risks"` and `PI results`. Never mutate `plan_version_risks`, and reject writes once closed (`409`).
    - `pi-brief-read-service.ts`: return step states, snapshot-backed locked views, and `liveRisks` on locked Final (`A4`). Include `changesSinceDraft` with Feature span or total SP and Capacity Sprints Stretch mapping.
  - **Validation**: `tests/integration/pi-brief-steps-results.test.ts` (`T025`).

- [ ] **T020** `[P]` `[US6]` Implement live PI Results read model and Actual BV scoring service — *depends on `T003, T008, T019`*
  - **Target files**: `src/application/pi-brief/results-service.ts`, `src/application/pi-brief/pi-brief-read-service.ts`
  - **Expected behavior**:
    - `readPiResultsInTx`: assemble all six Results cards (`A5`). Include Final objectives with live `bv_actual` (or `bv_actual_at_close`) and live `calculatePiPredictability`. Include Features from the Final baseline plus active Team and PI Features absent from `plan_version_features`. Mark absent Features `isAdded: true` and `plannedSp: null` across `planning` or `in_progress` PIs. Include read-only Carry-over joining normalized `pi_carry_over_decisions` with `pis` and `iterations` (no row means `Not decided`). Include Dependencies with genuine evidence only and live or closed Risk outcomes.
    - `scoreFinalObjectiveActualBv`: Require Final lock, open PI Results, open PI, and membership in `plan_version_objectives`. Reject any objective absent from Final with `409`. Update `pi_objectives.bv_actual` and `scored_by` without mutating snapshots.
  - **Validation**: `tests/integration/pi-brief-steps-results.test.ts` (`T025`).

- [ ] **T021** `[US5]` Implement ART-level Start PI service and Work Item Commitment trail read (`D-2`) — *depends on `T008, T011, T012`*
  - **Target files**: `src/application/plan-versions/start-pi-service.ts`, `src/application/work-items/work-item-read-service.ts`
  - **Expected behavior**:
    - `start-pi-service.ts`:
      - `previewStartPi`: return ART, PI dates, active Teams, lock statuses, Planned SP vs. Forecast SP, and Load chips. Also return advisory plan issues and `blockingRunningPi`. Return a `reviewFingerprint` covering locked Final IDs plus each unlocked Team's Draft lock state. Also cover unlocked Teams' work items, Buffers, placements, and capacity inputs. Also cover unlocked Teams' objectives, risks, dependencies, current `confidence_votes`, `vote_comments`, and milestones.
      - `confirmStartPi`: Lock ART's active PIs (`FOR UPDATE`). Check `planning` status, zero overlapping running PIs, and `reviewFingerprint` (`409` on drift). Preserve locked Final snapshots. Capture and seal Final (`lock_origin = 'start_pi_auto'`) for unlocked Teams without Draft. Insert immutable `pi_commitments` storing captured `train_name`, `team_name`, and `pi_name`. Mark `pis.lifecycle_status = 'in_progress'` with non-null `started_at` and `started_by`. Update auto-locked base pointers. Create zero manual `vN` or `SprintCommitment` records (`A1`).
    - `work-item-read-service.ts`: Query the latest immutable `PICommitment` (`committed_at DESC, id DESC`) containing `work_item_id`. Use stable IDs for joins and read captured `pi_name`, `team_name`, and `train_name` directly from `pi_commitments`. Set `piCommitmentEstimateState` to `'none'` when absent and `'unestimated'` when committed with `size_sp = null`. Set it to `'estimated'` when committed with `0` or positive SP. Never backfill a missing commitment estimate from a later live estimate (`D-2`).
  - **Validation**: `tests/integration/start-pi-service.test.ts` and `tests/integration/work-item-service.test.ts` (`T025`).

- [ ] **T022** `[US4, US5, US6]` Add and extend Brief lock, vote comment, PI Results scoring, and ART Start PI HTTP routes — *depends on `T019, T020, T021`*
  - **Target files**: `src/app/api/pi-brief/locks/route.ts`, `src/app/api/pi-brief/vote-comments/[id]/route.ts`, `src/app/api/pi-brief/results/objectives/[objectiveId]/route.ts`, `src/app/api/pi-brief/route.ts`, `src/app/api/pi-brief/confidence-votes/route.ts`, `src/app/api/pi-brief/vote-comments/route.ts`, `src/app/api/program-board/start-pi/route.ts`
  - **Expected behavior**: Wire `GET /api/program-board/start-pi`, `POST /api/program-board/start-pi`, and all `/api/pi-brief/*` routes in `contracts/api.md §§2–3` with `Cache-Control: no-store` and strict Zod validation.
  - **Validation**: `tests/integration/pi-brief-steps-results.test.ts` and `tests/integration/start-pi-service.test.ts` (`T025`).

- [ ] **T023** `[P]` `[US6]` Add F012 Glossary entries and activate the `plan-versions` destination — *depends on `T003`*
  - **Target files**: `src/domain/glossary/data/glossary-data.json`, `src/domain/glossary/rendered-formulas.json`, `src/domain/glossary/destinations.ts`, `tests/unit/glossary-integrity.test.ts`
  - **Expected behavior**: Add `draft-plan`, `final-plan`, `pi-results`, and `plan-comparison` (running `npm run glossary:formulas` if needed), activate `plan-versions` → `/plan-compare`, and update `glossary-integrity.test.ts`.
  - **Validation**: `npx vitest run tests/unit/glossary-integrity.test.ts tests/unit/glossary-lookup.test.ts`.

- [ ] **T024** `[US6]` Extend canonical `db:seed` fixtures with F012 versions, locks, PI Commitments, Restore cases, and closed-PI data — *depends on `T012, T019, T021`*
  - **Target files**: `scripts/db/mock-data.ts`, `tests/integration/seed-mock-data.test.ts`
  - **Expected behavior**: Seed `Draft`, `Final`, `v1`, `v2`, `PICommitment` records, protected vs. unstarted Sprint restore fixtures (including Buffers), and empty `PI-2027.2`. Seed a closed-PI fixture (`lifecycle_status = 'closed'`, sealed `pi_close` snapshot, and normalized `pi_carry_over_decisions` with `destination_pi_id` and `destination_iteration_id`). Update `seed-mock-data.test.ts`.
  - **Validation**: `npx vitest run tests/integration/seed-mock-data.test.ts`.

- [ ] **T025** `[US4, US5, US6]` Write real-PGlite integration and API tests for Brief locks, vote comments, PI Results, Start PI, and Commitment trail — *depends on `T019–T024`*
  - **Target files**: `tests/integration/pi-brief-steps-results.test.ts`, `tests/integration/start-pi-service.test.ts`, `tests/integration/work-item-service.test.ts`
  - **Expected behavior**:
    - `pi-brief-steps-results.test.ts`: test Draft and Final locks, `Lock anyway`, and duplicate lock `409`. Test Draft lock and Draft vote or comment rejection (`409`) after Final lock. Test comment edit and delete with zero author columns and `"Live risks"` snapshot isolation. Test scoring rejection (`409`) for any objective absent from Final. Test `"Added"` Feature detection on both `planning` and `in_progress` PIs. Test normalized Carry-over join (missing row means `Not decided`) and closed-PI `409` guards.
    - `start-pi-service.test.ts`: test mixed locked, Draft-only, and unlocked Teams (`"Draft not captured"`, zero manual `vN`, zero `SprintCommitment`). Test duplicate Start PI `409` and running-PI overlap `409`. Test stale `reviewFingerprint` `409` after an unlocked Team's vote tally, vote comment, or Draft lock changes before confirmation.
    - `work-item-service.test.ts`: Test latest `PICommitment` trail (`D-2`) across re-estimation, soft-Removal, and transfers. Add a multiple-PI test: an item committed in PI-1 and PI-2 shows PI-2. Test an item committed in PI-1 and moved to PI-2 (started without it) still showing PI-1. Test historical label preservation: rename the ART, Team, and PI after Start PI and confirm trail labels stay unchanged. Test all three estimate states separately. Check absent commitment (`none` → `—`) and committed unestimated (`size_sp = null` → `unestimated`). Check explicit zero (`size_sp = 0` → `estimated`, `0 SP`). Test subsequent live estimation: estimate a committed unestimated item later to `5 SP` and confirm the trail stays `Unestimated`.
  - **Validation**: `npx vitest run tests/integration/pi-brief-steps-results.test.ts tests/integration/start-pi-service.test.ts tests/integration/work-item-service.test.ts`.

- [ ] **T026** Phase Verification — Brief Steps, Locks, PI Results, Start PI, Seed, and Glossary — *depends on `T019–T025`*
  - **Validation**: Run `npx vitest run tests/integration/pi-brief-steps-results.test.ts tests/integration/start-pi-service.test.ts tests/integration/work-item-service.test.ts tests/integration/seed-mock-data.test.ts tests/unit/glossary-integrity.test.ts`, `npm run typecheck`, and `npm run lint`.

### Phase Verification
- [ ] Run `npx vitest run tests/integration/pi-brief-steps-results.test.ts tests/integration/start-pi-service.test.ts tests/integration/work-item-service.test.ts tests/integration/seed-mock-data.test.ts tests/unit/glossary-integrity.test.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: All Brief lock, PI Results, Start PI, Commitment trail, seed, and Glossary tests pass.
- **Deferred verification**: Full repository regression suite is reserved for Phase 08.

**Checkpoint**: All F012 backend services, API routes, seed fixtures, and Glossary entries pass on real PGlite.

---

## Phase 05: Plan Versioning UI: Board Version Chip, Historical Board, Restore, Empty and Closed-PI Boards, `/plan-compare`, and Playwright Visual and E2E Suites

**Purpose**: Deliver the Team PI Board version chip, dialogs, historical board view, empty and closed-PI boards, and `/plan-compare`. Check Tier 1 geometry and Tier 2 prototype screenshots (`FR-002`–`FR-006`, `FR-012`, `SR-005`).

- [ ] **T027** `[US1, US2]` Build the Plan Version chip, grouped version menu, and version management dialogs
  - **Target files**: `src/ui/plan-versions/PlanVersionChip.tsx`, `src/ui/plan-versions/PlanVersionMenu.tsx`, `src/ui/plan-versions/PlanVersionDialogs.tsx`, `src/ui/plan-versions/RestoreVersionDialog.tsx`, `src/ui/plan-versions/plan-versions.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v8.0.zip → prototype/PlanVersionDialogs.dc.html#L1-L47`, `screenshots/01-team-pi-board.png`, `screenshots/11.1-plan-versions-menu-and-save.png`, `screenshots/11.2-plan-versions-edit-delete-restore.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: Support live unchanged (`Current plan`), live changed (`Current plan · N changes`), and no versions yet. Support historical dark lock chip and closed PI (`At PI close`). Support scrollable Saved list, `⋯` menu on hover and focus, and disabled Save tooltip. Support Save as `vN+1` (40-char counter) and Save to `vN` confirmation. Support Edit note and Delete confirmation (disabled on Draft and Final). Support Restore impact modal (showing deleted Buffers and skipped hard-deleted Buffers `D-1`) and Undo toast with stale-Undo re-preview handling.
  - **Provenance**: lifted from prototype CSS (adapted to CSS Modules and existing `MutationDialog`, `Hint`, and `RegistryToast`).
  - **Done when**: Tier 1 geometry checks pass (`T032`) and Tier 2 screenshots are reviewed against Boards `1`, `11.1`, and `11.2`.

- [ ] **T028** `[US1, US2, US6]` Integrate version chip, read-only historical board, empty overlay, and closed-PI board into Team PI Board (`/`) — *depends on `T013, T015, T027`*
  - **Target files**: `src/ui/plan-versions/HistoricalBoardBanner.tsx`, `src/ui/plan-versions/SnapshotReadOnlyDialogs.tsx`, `src/ui/pi-board/TeamPiBoardWorkspace.tsx`, `src/ui/pi-board/PiBoardCanvas.tsx`, `src/ui/pi-board/SprintHeaderRow.tsx`, `src/ui/pi-board/WorkItemBoardCard.tsx`, `src/ui/pi-board/pi-board.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v8.0.zip → prototype/PlanVersionView.dc.html#L1-L1092`, `prototype/PIBoardEmpty.dc.html#L1-L1087`, `prototype/PIBoardClosed.dc.html#L1-L1101`, `screenshots/11.3-team-pi-board-saved-version.png`, `screenshots/01.6-team-pi-board-empty.png`, `screenshots/01.7-team-pi-board-closed-pi.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: Fetch chip state from `GET /api/plan-versions` (never `GET /api/pi-board` `M2`). Render read-only historical board with dark banner and read-only dialogs. Render empty-board overlay with accessible version chip (`D3`, `A4`). Render closed-PI read-only board (`PI closed <date>`, `At PI close`, `CLOSED` Sprints, `Not done` carry-over strip).
  - **Provenance**: lifted from prototype CSS (documenting `D3`).
  - **Done when**: Tier 1 geometry checks pass (`T032`) and Tier 2 screenshots are reviewed against Boards `11.3`, `1.6`, and `1.7`.

- [ ] **T029** `[P]` `[US3]` Build the `/plan-compare` route, Planning Summary, five tabs, and in-place live or read-only dialogs — *depends on `T015, T027, T028`*
  - **Target files**: `src/app/plan-compare/page.tsx`, `src/ui/plan-versions/PlanCompareWorkspace.tsx`, `src/ui/plan-versions/PlanCompareSummary.tsx`, `src/ui/plan-versions/PlanCompareTabs.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v8.0.zip → prototype/PlanCompare.dc.html#L1-L276`, `prototype/PlanCompareDialogs.dc.html#L1-L48`, `screenshots/11-compare-plan-versions.png`, `screenshots/11a-compare-objectives.png`, `screenshots/11b-compare-risks.png`, `screenshots/11c-compare-dependencies.png`, `screenshots/11d-compare-capacity.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: Handle initial load with omitted `from` and `to` (empty state when no version exists, default pair otherwise). Render grouped pickers with opposite-side disable, Swap, return link to `/`, and `At PI close` on closed PI. Render per-Sprint Planning Summary and five tabs with filter chips and counts. Open live edit dialogs refreshing Compare, read-only snapshot dialogs, and plain-text deleted items. Support read-only cross-Team dependencies, `/capacity` link, and `plan-comparison` Glossary card.
  - **Provenance**: lifted from prototype CSS (adapted to CSS Modules and existing F007–F011 dialogs).
  - **Done when**: Tier 1 geometry checks pass (`T032`) and Tier 2 screenshots are reviewed against Boards `11`, `11a`–`11d`, and `11.1`.

- [ ] **T030** `[P]` `[US1, US2, US3]` Add Playwright visual regression suite for Version Chip, Historical Board, Empty and Closed-PI Boards, and `/plan-compare` — *depends on `T027–T029`*
  - **Target files**: `tests/visual/plan-versions.spec.ts`, `tests/visual/pi-board.spec.ts`
  - **Expected behavior**: Add Tier 1 geometry, alignment, and zero-overflow checks plus Tier 2 frozen-state screenshots at `1440px`, `1024px`, and `768px`. Cover Boards `1`, `1.6`, `1.7`, `11`, `11a`–`11d`, `11.1`, `11.2`, and `11.3`.
  - **Validation**: `npx playwright test tests/visual/plan-versions.spec.ts tests/visual/pi-board.spec.ts`.

- [ ] **T031** `[P]` `[US1, US2, US3]` Add Playwright E2E and `@axe-core/playwright` tests for Plan Versions, Restore, Empty and Closed Boards, and `/plan-compare` — *depends on `T027–T029`*
  - **Target files**: `tests/e2e/plan-versions.spec.ts`, `tests/e2e/pi-board.spec.ts`
  - **Expected behavior**: Run full US1–US3 Independent Tests, including Buffer Restore deletion and stale Undo after layout drag. Confirm Undo recreates deleted Buffers without creating a new version. Cover empty-board overlay with accessible chip, closed-PI board, and `/plan-compare` across all five tabs. Check keyboard navigation and `@axe-core/playwright` at `1440px`, `1024px`, and `768px`.
  - **Validation**: `npx playwright test tests/e2e/plan-versions.spec.ts tests/e2e/pi-board.spec.ts`.

- [ ] **T032** `[US1–US3]` Review Tier 2 screenshots for Phase 05 against Handoff v8.0 boards — *depends on `T030`*
  - **Expected behavior**: Compare captured `1440px` PNGs against Boards `1`, `1.6`, `1.7`, `11`, `11a`–`11d`, `11.1`, `11.2`, and `11.3`. Confirm only accepted deviations `D1`, `D3`, and `D5`.

- [ ] **T033** `[US1–US3]` Resolve visual, geometry, or accessibility findings from `T030–T032` — *depends on `T030–T032`*
  - **Target files**: Affected files in `src/ui/plan-versions/` or `src/ui/pi-board/`.

- [ ] **T034** Phase Verification — Plan Versioning and Compare UI Suites — *depends on `T030–T033`*
  - **Validation**: Run `npx playwright test tests/visual/plan-versions.spec.ts tests/visual/pi-board.spec.ts tests/e2e/plan-versions.spec.ts tests/e2e/pi-board.spec.ts`, `npm run typecheck`, and `npm run lint`.

### Phase Verification
- [ ] Run `npx playwright test tests/visual/plan-versions.spec.ts tests/visual/pi-board.spec.ts tests/e2e/plan-versions.spec.ts tests/e2e/pi-board.spec.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: All Plan Versioning, Historical Board, Restore, Empty and Closed-PI Board, and Compare visual, E2E, and accessibility checks pass.
- **Deferred verification**: Full repository regression suite is reserved for Phase 08.

**Checkpoint**: Team PI Board versioning, historical board, guarded Restore and Undo, empty and closed-PI boards, and `/plan-compare` match v8.0 targets.

---

## Phase 06: Brief Steps, Locks, Changes Since Draft, Live PI Results, `/program-board` Start PI, Work Item Commitment Trail UI, and Playwright Visual and E2E Suites

**Purpose**: Deliver `/pi-brief` steps, permanent locks, Changes since draft, vote comment edits, `"Live risks"`, and live PI Results. Deliver minimal ART Start PI on `/program-board` and Work Item Commitment trail (`D-2`). Check all flows with Playwright visual, E2E, and accessibility suites (`FR-007`–`FR-012`, `SR-005`).

- [ ] **T035** `[US4]` Add Brief steps, lock dialogs, Changes since draft, `"Live risks"`, empty states, and vote comment editing on `/pi-brief` — *depends on `T022, T023`*
  - **Target files**: `src/ui/pi-brief/PiBriefStepBar.tsx`, `src/ui/pi-brief/PlanLockDialog.tsx`, `src/ui/pi-brief/EditVoteCommentDialog.tsx`, `src/ui/pi-brief/PiBriefWorkspace.tsx`, `src/ui/pi-brief/PiObjectivesCard.tsx`, `src/ui/pi-brief/ConfidenceVoteCard.tsx`, `src/ui/pi-brief/FeaturesThisPiCard.tsx`, `src/ui/pi-brief/CapacityBriefCard.tsx`, `src/ui/pi-brief/DependenciesBriefCard.tsx`, `src/ui/pi-brief/RisksCard.tsx`, `src/ui/pi-brief/AddVoteCommentDialog.tsx`, `src/ui/pi-brief/pi-brief.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v8.0.zip → prototype/PIBrief.dc.html#L1-L748`, `prototype/PIBriefChanges.dc.html#L1-L802`, `prototype/PIBriefDialogs.dc.html#L1-L60`, `prototype/PIBriefEmpty.dc.html#L1-L705`, `screenshots/04-team-pi-brief.png`, `screenshots/04.1-team-pi-brief-changes-since-draft.png`, `screenshots/04.3-team-pi-brief-dialogs.png`, `screenshots/04.4-team-pi-brief-empty.png`, `screenshots/04a-team-pi-brief-lock-dialog.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: Render the step bar (`Draft plan`, `Final plan`, `PI results`, `"Draft not captured"`) and glossary hexagon. Render the Lock dialog (`Lock anyway`) and Board 4.4 empty states. Render `Draft → Final` tinting for Feature span or total SP and Capacity Sprints Stretch rows. Hold tinting 2s and fade 3s, or clear after 5s with `prefers-reduced-motion: reduce`, with zero persistent dots. Render collapsed `Removed since draft (N)`, replay button, and `"Live risks"` on locked Final (`D4`, `A4`). Support unlocked vote comment edit and delete, disabled on locked steps and Draft after Final lock.
  - **Provenance**: lifted from prototype CSS (documenting `D4`).
  - **Done when**: Tier 1 geometry checks pass (`T038`) and Tier 2 screenshots are reviewed against Boards `4`, `4.1`, `4.3`, `4.4`, and `4a`.

- [ ] **T036** `[P]` `[US6]` Build the six live PI Results cards and PI Predictability gauge on `/pi-brief` — *depends on `T022, T023, T035`*
  - **Target files**: `src/ui/pi-brief/PiResultsView.tsx`, `src/ui/pi-brief/PiPredictabilityCard.tsx`, `src/ui/pi-brief/CarryOverResultsCard.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v8.0.zip → prototype/PIBriefResults.dc.html#L1-L747`, `screenshots/04.2-team-pi-brief-pi-results.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: Support live PI Results (`Live until Close PI`, no Lock control). Support closed PI Results (`Final · PI closed <date>`, read-only). Render Final objectives with `0–10` nullable Actual BV and PI Predictability `0–150%` gauge with partial-score label and `—` fallback. Render Features with `Added` pill for any active Team and PI Feature absent from Final (`D6`). Render read-only Carry-over (`Next PI`, `Backlog`, `Remove`, or `Not decided`), Dependencies (genuine evidence only), and live Risks outcomes.
  - **Provenance**: lifted from prototype CSS (documenting `D5` and `D6`).
  - **Done when**: Tier 1 geometry checks pass (`T038`) and Tier 2 screenshots are reviewed against Board `4.2`.

- [ ] **T037** `[P]` `[US5]` Build minimal ART Start PI surface on `/program-board` and populate Work Item Commitment trail (`D-2`) — *depends on `T022, T023`*
  - **Target files**: `src/app/program-board/page.tsx`, `src/ui/program-board/ProgramBoardStartPiWorkspace.tsx`, `src/ui/program-board/StartPiDialog.tsx`, `src/ui/program-board/program-board.module.css`, `src/ui/work-items/WorkItemPlanning.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v8.0.zip → prototype/ProgramBoardDialogs.dc.html#L1-L49`, `screenshots/02.1-art-program-board-start-pi-milestone.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**:
    - `/program-board` (`D2`, `A1`): render ART and PI header plus `Start PI` button (or disabled `"Close <running PI> first"`). Render `PI started <date>` with `start-pi` Glossary card and `PI closed <date>`. Render per-Team readiness table and a note stating full ART Program Board ships in F019. Render the `600px` Start PI dialog (consuming `GET` and `POST /api/program-board/start-pi` with stale-review refresh) and toast.
    - `WorkItemPlanning.tsx`: Show latest `PICommitment` labelled with captured `piName`. Show captured ART and Team names when `matchesCurrentTeamPi` is `false` (`D-2`). Render `—` for `'none'`, `Unestimated` for `'unestimated'`, and `<N> SP` (including `0 SP`) for `'estimated'`. Never show a later live estimate as a commitment estimate. Show explicit unavailable labels for Sprint Commitment (F013) and Actual (F015).
  - **Provenance**: Start PI dialog lifted from prototype CSS; minimal `/program-board` wrapper recreated manually using Azusa shell tokens (`D2`).
  - **Done when**: Tier 1 geometry checks pass (`T038`) and Tier 2 screenshots are reviewed against Board `2.1`.

- [ ] **T038** `[P]` `[US4, US5, US6]` Add Playwright visual tests for Brief steps, PI Results, Start PI, and Commitment trail — *depends on `T035–T037`*
  - **Target files**: `tests/visual/pi-brief-steps-results.spec.ts`, `tests/visual/pi-brief.spec.ts`
  - **Expected behavior**: Add Tier 1 geometry, contrast, and zero-overflow checks plus Tier 2 screenshots at `1440px`, `1024px`, and `768px`. Cover Boards `4`, `4.1`, `4.2`, `4.3`, `4.4`, `4a`, and `2.1`.
  - **Validation**: `npx playwright test tests/visual/pi-brief-steps-results.spec.ts tests/visual/pi-brief.spec.ts`.

- [ ] **T039** `[P]` `[US4, US5, US6]` Add Playwright E2E and `@axe-core/playwright` tests for Brief locks, PI Results, Start PI, and Commitment trail — *depends on `T035–T037`*
  - **Target files**: `tests/e2e/start-pi-and-results.spec.ts`, `tests/e2e/pi-brief.spec.ts`, `tests/e2e/work-items.spec.ts`
  - **Expected behavior**: Run full US4–US6 Independent Tests covering reduced-motion tint, `"Live risks"` isolation, and PI Results scoring. Cover `/program-board` Start PI with stale refresh and running-PI block. Cover Commitment trail across transfers and ART, Team, and PI renames. Cover all three estimate states (`—`, `Unestimated`, `0 SP`) and later live estimation (`D-2`). Check keyboard operation and `@axe-core/playwright` at `1440px`, `1024px`, and `768px`.
  - **Validation**: `npx playwright test tests/e2e/start-pi-and-results.spec.ts tests/e2e/pi-brief.spec.ts tests/e2e/work-items.spec.ts`.

- [ ] **T040** `[US4–US6]` Review Tier 2 screenshots for Phase 06 against Handoff v8.0 boards — *depends on `T038`*
  - **Expected behavior**: Compare captured `1440px` PNGs against Boards `4`, `4.1`, `4.2`, `4.3`, `4.4`, `4a`, and `2.1`. Confirm only accepted deviations `D1`, `D2`, `D4`, `D5`, and `D6`.

- [ ] **T041** `[US4–US6]` Resolve visual, geometry, or accessibility findings from `T038–T040` — *depends on `T038–T040`*
  - **Target files**: Affected files in `src/ui/pi-brief/`, `src/ui/program-board/`, or `src/ui/work-items/`.

- [ ] **T042** Phase Verification — Brief Steps, PI Results, Start PI, and Commitment Trail UI Suites — *depends on `T038–T041`*
  - **Validation**: Run `npx playwright test tests/visual/pi-brief-steps-results.spec.ts tests/visual/pi-brief.spec.ts tests/e2e/start-pi-and-results.spec.ts tests/e2e/pi-brief.spec.ts tests/e2e/work-items.spec.ts`, `npm run typecheck`, and `npm run lint`.

### Phase Verification
- [ ] Run `npx playwright test tests/visual/pi-brief-steps-results.spec.ts tests/visual/pi-brief.spec.ts tests/e2e/start-pi-and-results.spec.ts tests/e2e/pi-brief.spec.ts tests/e2e/work-items.spec.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: All Brief steps, locks, Changes since draft, PI Results, Start PI, and Commitment trail visual, E2E, and accessibility checks pass.
- **Deferred verification**: Full repository regression suite is reserved for Phase 08.

**Checkpoint**: All F012 UI workflows match v8.0 visual and accessibility targets across `1440px`, `1024px`, and `768px`.

---

## Phase 07: Release Prep (MANDATORY)

**Purpose**: Synchronize release metadata (`0.15.0`) and update all affected living documentation per Constitution Principle VI and the Definition of Done.

- [ ] **T043** `[US6]` Synchronize application version to `0.15.0`
  - **Target files**: `package.json`, `package-lock.json` (root `version`), `src/persistence/version.ts` (and any tests pinning `0.14.0`)
  - **Expected behavior**: Update `APP_VERSION`, `package.json`, and root `package-lock.json` from `0.14.0` to `0.15.0`.

- [ ] **T044** `[US6]` Add `CHANGELOG.md` entry for `0.15.0` (F012 Plan Versioning and PI Commitment)
  - **Target files**: `CHANGELOG.md`
  - **Expected behavior**: Document all F012 additions and changes in ASD-STE100 prose.

- [ ] **T045** `[P]` `[US6]` Update architecture docs, add ADR `0014-plan-versioning-and-pi-commitment.md`, and register it in `docs-completeness.test.ts`
  - **Target files**: `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0014-plan-versioning-and-pi-commitment.md`, `tests/unit/docs-completeness.test.ts`
  - **Expected behavior**: Document F012 entities, normalized snapshot tables, PL/pgSQL immutability triggers, `0016` migration, and `APP_VERSION = 0.15.0`. Document decisions `A1`–`A5` and `D-1`–`D-2`, and register ADR `0014` in `docs-completeness.test.ts`.

- [ ] **T046** `[P]` `[US6]` Update `docs/REPO_MAP.md`, `README.md`, and `docs/operations/database-and-recovery.md`
  - **Target files**: `docs/REPO_MAP.md`, `README.md`, `docs/operations/database-and-recovery.md`
  - **Expected behavior**: Add all F012 module paths, update `README.md` for M1 completion, and update `database-and-recovery.md` if operational notes changed.

- [ ] **T047** `[US6]` Synchronize `docs/feature-roadmap.md` status text for F012
  - **Target files**: `docs/feature-roadmap.md`
  - **Expected behavior**: Describe F012 as implemented and pending operator UAT (noting Close PI deferred until after F015 `A1`).
  - **Constraints**: **Do NOT check the F012 or M1 completion checkboxes before explicit operator UAT acceptance.**

- [ ] **T048** `[US6]` Run Release Prep sanity checks — *depends on `T043–T047`*
  - **Expected behavior**: Check `0.15.0` consistency across `package.json`, `package-lock.json`, and `src/persistence/version.ts`. Inspect updated docs for ASD-STE100 compliance. Run `npx vitest run tests/unit/docs-completeness.test.ts tests/unit/glossary-integrity.test.ts`.

### Phase Verification
- [ ] Run `npx vitest run tests/unit/docs-completeness.test.ts tests/unit/glossary-integrity.test.ts` and inspect `git diff` across docs and version files.
- **Expected result**: Version `0.15.0` is synchronized everywhere, docs and Glossary tests pass, and F012 and M1 checkboxes stay unchecked pending operator UAT.

**Checkpoint**: Release metadata and living documentation are synchronized.

---

## Phase 08: Feature Verification (MANDATORY)

**Purpose**: Execute final verification against the completed F012 feature candidate AFTER Release Prep using `scripts/prompts/agent-07-feature-verification.md`.

- [ ] **T049** `[US1–US6]` Execute all standard repository quality gates
  - **Commands**: `npm run test:run`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build`
  - **Expected result**: All five commands exit `0` with zero failures.

- [ ] **T050** `[US1, US2, US5, US6]` Confirm migration `0015 → 0016`, immutability triggers, `db:backup` and `db:restore`, Restore and Undo, Start PI, and golden fixtures
  - **Expected result**: `tests/integration/plan-versions-migration-backup.test.ts`, `tests/integration/plan-versions-service.test.ts`, `tests/integration/start-pi-service.test.ts`, `tests/integration/pi-brief-steps-results.test.ts`, `tests/unit/plan-compare-domain.test.ts`, `tests/unit/plan-versions-domain.test.ts`, and `tests/unit/pi-results-domain.test.ts` pass on real PGlite.

- [ ] **T051** `[US1–US6]` Execute the full visual regression suite and review Tier 2 screenshots
  - **Commands**: `npm run test:visual`
  - **Expected result**: All visual specs pass. Tier 2 `1440px` PNGs match v8.0 Boards `1`, `1.6`, `1.7`, `2.1`, `4`, `4.1`–`4.4`, and `4a`. They also match Boards `11`, `11a`–`11d`, `11.1`, `11.2`, and `11.3`, confirming `D1`–`D6`.

- [ ] **T052** `[US1–US6]` Execute the full E2E and accessibility suite
  - **Commands**: `npm run test:e2e`
  - **Expected result**: All E2E specs and `@axe-core/playwright` checks across `1440px`, `1024px`, and `768px` pass with zero violations.

- [ ] **T053** `[US1–US6]` Walk every user story Independent Test (`US1`–`US6`) in a real browser against the production build
  - **Expected result**: Every step in `quickstart.md §3` passes at `1440px`, `1024px`, and `768px` with zero console or page errors.

- [ ] **T054** `[US6]` Populate `## Verification Record` below with date, branch, source commit SHA, and working-tree status. Record command results, workflows run, and any residual risks.

- [ ] **T055** `[US1–US6]` Write the ASD-STE100 Operator UAT Handoff procedure for `US1`–`US6` Independent Tests. Await operator acceptance before checking F012 or M1 in `docs/feature-roadmap.md`.

**Checkpoint**: All mandatory verification requirements pass and are recorded; F012 is ready for Operator UAT.

---

## Verification Record

### Verification Summary

- Status: NOT RUN
- Feature: F012 — Plan Versioning and PI Commitment (`0.15.0`)
- Branch: `012-plan-versioning-pi-commitment`
- Verified source SHA:
- Verification date:
- Working-tree status:

### Quality Gates

| Check | Result | Notes |
|---|---|---|
| Unit and domain tests (`npm run test:run`) | NOT RUN | |
| Lint (`npm run lint`) | NOT RUN | |
| Formatting (`npm run format:check`) | NOT RUN | |
| Type checking (`npm run typecheck`) | NOT RUN | |
| Production build (`npm run build`) | NOT RUN | |
| Integration | NOT RUN | |
| Visual (`npm run test:visual`) | NOT RUN | |
| E2E (`npm run test:e2e`) | NOT RUN | |
| Browser walkthrough | NOT RUN | |

### Additional Verification

| Workflow | Result | Evidence and Notes |
|---|---|---|
| Migration (`0015 → 0016`) and immutability triggers | NOT RUN | |
| Backup and recovery (`db:backup` and `db:restore`) | NOT RUN | |
| Golden fixtures (Compare, Restore, PI Predictability) | NOT RUN | |
| Accessibility (`@axe-core/playwright` 1440, 1024, 768) | NOT RUN | |

### Known Failures and Residual Risks

- None recorded.

### Skipped Checks

- None recorded.
