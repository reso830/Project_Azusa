# Implementation Plan: Plan Versioning and PI Commitment (F012)

**Branch**: `012-plan-versioning-pi-commitment` | **Date**: 2027-01-02 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification `/specs/012-plan-versioning-pi-commitment/spec.md`, Feature Brief `/docs/features/012-plan-versioning-pi-commitment.md` (v0.1), and Design Handoff `/docs/handoffs/azusa-handoff-v8.0.zip`

---

## Summary

Deliver complete Team PI Plan Versioning, guarded Restore and Undo, and five-tab Plan Comparison. Deliver Team PI Brief step locks and ART-level **Start PI** with immutable PI Commitments. Also deliver the Work Item PI Commitment trail, live **PI results**, and empty and closed-PI board states. This completes Milestone M1 (`APP_VERSION = '0.15.0'`) while deferring Close PI until after F015 (`A1`).

Key architectural pillars:

1. **Pure Domain Layer (`src/domain/plan-versions/`, extended `src/domain/pi-brief/`)**:
   - Build one shared comparison engine (`src/domain/plan-versions/compare.ts`) matching records by stable ID.
   - Support two explicit field sets (`A3`). In `compare` mode, use Handoff v8.0 §13.22 exact kinds and emit endpoint or direction changes as `Removed` and `Added`. In `changes_since_draft` mode, add Risk due date and Dependency status and target. Also add Feature span or total SP changes, and Capacity Sprints Stretch row changes.
   - Exclude board layout and category budgets from both comparison modes.
   - Build pure Restore impact classification (`src/domain/plan-versions/restore.ts`) to enforce `A2` and `D-1`. Restore eligible local unstarted-Sprint work items, board layout, and surviving unstarted Buffers. Delete post-version unstarted Buffers, and skip hard-deleted items and hard-deleted Buffers.
   - Build pure base fallback (`resolveFallbackBaseVersion` by `captured_at DESC, id DESC`), PI Predictability, and PI Results availability rules (`src/domain/pi-brief/results.ts`, `A5`).
2. **Persistence and Migration `0016` (`src/persistence/schema/plan-versions.ts`, `0016_plan_versioning_pi_commitment.sql`)**:
   - Store `plan_versions` with `is_sealed` and non-null positive `version_number` on `saved` rows. Store `plan_version_counters`, `plan_locks`, `pi_commitments`, and `team_pi_plan_bases` (base pointer plus five `last_restore_*` Undo fields). Store normalized `pi_carry_over_decisions` (`destination_pi_id`, `destination_iteration_id`, no duplicated item columns, no `'not_decided'` value) and 13 normalized `plan_version_*` snapshot child tables.
   - Install `PL/pgSQL` immutability triggers (`SR-004`). Block `UPDATE` or `DELETE` on `plan_locks` and `pi_commitments`, and block unsealing or hard deletion of `plan_versions`. Block `INSERT`, `UPDATE`, or `DELETE` on sealed snapshot child tables.
   - Extend `pis` with nullable `started_at`, `started_by`, `closed_at`, `closed_by`, legacy-compatible lifecycle checks, and `pis_train_single_in_progress_unique`. Extend `vote_comments` with `updated_at` and `mutation_version` while keeping zero actor columns (`SR-004`).
3. **Transactional Application Services (`src/application/plan-versions/`, extended `pi-brief`, `pi-board`, `work-items`, `organization`)**:
   - Capture snapshots using canonical F009–F011 read services inside one database transaction, sealing `draft`, `final`, and `pi_close` rows before commit.
   - Compute `changeCountSinceBase` solely inside `plan-version-service` (`GET /api/plan-versions`), never inside `readBoardInTx`, preventing any capture loop.
   - Orchestrate Save, confirmed Replace (`Save to vN`, updating `captured_at`), Edit note, and Tombstone Delete with `captured_at` base fallback. Orchestrate atomic Restore and Undo (`D-1`) and irreversible locks that block Draft locks and Draft votes after Final lock. Support anonymous comment edits, live Actual BV scoring, and ART-level Start PI with complete `reviewFingerprint` checks.
   - Extend `GET /api/work-items/[id]` to read the latest `PICommitment` containing that work item. Label it with original `piName` and ART and Team context (`D-2`).
4. **UI Surfaces (`src/ui/plan-versions/`, `src/ui/program-board/`, extended `src/ui/pi-board/`, `src/ui/pi-brief/`, `src/ui/work-items/`)**:
   - Add the version chip (reading `GET /api/plan-versions`), version menu, and version dialogs to `/`. Also add the Restore modal, Undo toast, historical banner, empty-board overlay (`A4`), and closed-PI board.
   - Build `/plan-compare` (`PlanCompareWorkspace`) with optional initial `from` and `to`, empty state, grouped pickers, and Swap. Include Planning Summary, five tabs, and in-place live or read-only dialogs.
   - Extend `/pi-brief` with the step bar, glossary hexagon, and lock dialogs (`Lock anyway`). Add `Draft → Final` tinting, `Removed since draft (N)`, and the replay button. Add comment edit and delete, `"Live risks"` on locked Final (`A4`), empty states, and live PI Results.
   - Replace `/program-board`'s placeholder with the minimal ART Start PI surface (`A1`), and populate **Commitment trail** in `WorkItemPlanning.tsx` (`D-2`).

---

## Technical Context

- **Language and Version**: TypeScript 5.x (`strict: true`, `noUncheckedIndexedAccess: true`), Node.js 22.12+ or 24.x.
- **Primary Dependencies**: Next.js 16 (App Router), React 19, Drizzle ORM (`0.45.x`), PGlite (`0.5.x`), Zod (`4.x`), `@xyflow/react` (`12.x`), `@dnd-kit/*`, KaTeX (`0.16.x`). **Zero new npm dependencies are added in F012.**
- **Storage**: Embedded local PGlite (`0016_plan_versioning_pi_commitment.sql`, `APP_VERSION = '0.15.0'`).
- **Testing**: Use Vitest for pure unit tests plus real-PGlite migration, trigger, backup, concurrency, service, API, and seed tests. Use Playwright for E2E, visual fidelity at `1440px`, narrow desktop checks at `1024px` and `768px`, and `@axe-core/playwright`.
- **Target Platform**: Localhost web application (`127.0.0.1`), `NEXT_TELEMETRY_DISABLED=1`, offline-capable.
- **Performance Goals**: Pure-domain comparison and PI predictability under `5ms`; `GET /api/plan-versions` and `GET /api/plan-versions/compare` under `200ms`; atomic capture and Start PI under `400ms` locally.
- **Constraints**: Local-only single-user operation, zero paid APIs, database-enforced historical immutability, atomic writes, and recoverable errors.
- **Prototype and Design Reference**: `docs/handoffs/azusa-handoff-v8.0.zip` — Boards `1`, `1.6`, `1.7`, `2.1`, `4`, `4.1`, `4.2`, `4.3`, `4.4`, `4a`, `11`, `11a`–`11d`, `11.1`, `11.2`, `11.3`, and `DESIGN.md`.
- **Visual-Fidelity Mode**: **`Visual-fidelity`** at `1440px`. Narrower desktop widths (`1024px`, `768px`) stay usable, collision-free, and accessible under Constitution Principle VII.
  - **Planned Deviations (`D1`–`D6`)**: Documented and accepted in [spec.md](./spec.md#intentional-justified-deviations-from-prototype-v80-in-f012).

---

## Constitution Check

- [x] **I. Purpose and Scope** — Local-only M1 completion. Excludes Close PI (`A1`), F013–F015 Sprint execution and closure, F016–F018 dashboards and PI report, F019 full ART Program Board, RBAC, Export PDF, and Present.
- [x] **II. Spec-Driven and Prototype Fidelity** — `Visual-Fidelity Mode: Visual-fidelity` targeting v8.0 boards at `1440px` with six justified deviations (`D1`–`D6`).
- [x] **III. Domain and Historical Integrity** — All comparison, restore, fallback, and predictability rules live in `src/domain/`. Canonical F009–F011 services supply capture and live comparison inputs. `PlanVersion`, `PlanLock`, `PICommitment`, `SprintCommitment`, `Actuals`, and `StateChange` stay distinct.
- [x] **IV. Architecture and Data Safety** — Ship additive migration `0016` with SQL constraints, `PL/pgSQL` immutability triggers, unique indexes, and transaction boundaries. Include optimistic concurrency, delete reference guards, `db:backup` and `db:restore` tests, and zero new npm dependencies.
- [x] **V. Deterministic Testing** — Pure domain unit tests, real-PGlite integration, trigger, migration, backup, concurrency, API, and seed tests, plus Playwright E2E, visual, and accessibility tests covering `SC-001`–`SC-004`.
- [x] **VI. Documentation** — Updates `README.md`, `CHANGELOG.md`, `docs/REPO_MAP.md`, `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/feature-roadmap.md`, and adds ADR `0014`. All prose follows ASD-STE100.
- [x] **VII. UX and Accessibility** — Warm Kumiko visual language, full keyboard navigation and focus restoration, `prefers-reduced-motion` support, accessible tooltips, non-colour cues, and zero `@axe-core/playwright` violations.

---

## Risk and Verification Profile

1. **Risk Classification**: **High risk**
   - **Rationale**: F012 ships an additive 19-table persistence migration (`0016_plan_versioning_pi_commitment.sql`) with `PL/pgSQL` immutability triggers affecting `db:backup` and `db:restore`. It introduces permanent locks, immutable ART-wide PI Commitments, atomic Restore with Buffer deletion and Undo recreation (`D-1`), and closed-PI write guards across existing routes.
2. **Affected High-Risk Components and Integration Boundaries**:
   - Migration `0016`: add `pis` lifecycle columns and checks, `vote_comments` concurrency columns, and `plan_versions` sealing and non-null version number checks. Add 13 snapshot child tables, `team_pi_plan_bases`, `plan_locks`, `pi_commitments`, normalized `pi_carry_over_decisions`, and `PL/pgSQL` immutability triggers.
   - `src/domain/plan-versions/compare.ts` (parity between `GET /api/plan-versions` chip count, `/plan-compare`, and `/pi-brief` Changes since draft `A3`).
   - `src/application/plan-versions/restore-service.ts`: protect started Sprints, delete post-version Buffers, and recreate Restore-deleted Buffers on Undo (`D-1`). Permit only derived automatic undated external placement. Cover placements and lane heights in the Undo fingerprint, and restore the pre-Restore base.
   - `src/application/plan-versions/start-pi-service.ts` (ART PI row locks, complete `reviewFingerprint` covering unlocked Teams' votes, comments, and Draft lock state, atomic auto-lock without Draft, and immutable `pi_commitments` `A1`).
   - `src/application/pi-brief/`: enforce permanent locks, block Draft locks and Draft votes after Final lock, and support anonymous comment edits. Isolate `"Live risks"` (`A4`), restrict Actual BV scoring to Final objectives (`A5`), and enforce closed-PI blocks.
   - `src/application/work-items/work-item-read-service.ts` (latest `PICommitment` Commitment trail labelled with original `piName` and ART and Team context `D-2`).
3. **Recommended Review Depth**:
   - Run independent architecture and implementation reviews covering migration `0016` constraints and triggers. Also review capture-loop avoidance (`M2`) and Buffer Restore and Undo semantics (`D-1`). Check Undo and Start PI fingerprint completeness, Draft rejection after Final lock, normalized carry-over joins, and F001–F011 regression safety.
4. **Required Verification by Implementation Phase**:
   - **Phase 01 (Pure Domain Modules)**: `tests/unit/plan-compare-domain.test.ts`, `tests/unit/plan-versions-domain.test.ts`, `tests/unit/pi-results-domain.test.ts`, `typecheck`, `lint`.
   - **Phase 02 (Persistence, Migration `0016`, Triggers, Guards, Backup)**: Run `tests/integration/plan-versions-migration-backup.test.ts` (direct SQL immutability trigger tests and null saved-number rejection). Also run updated pinned migration suites, `typecheck`, and `lint`.
   - **Phase 03 (Versioning, Compare, Historical Board, Restore and Undo Backend)**: `tests/integration/plan-versions-service.test.ts`, `tests/integration/plan-versions-api.test.ts`, `tests/integration/pi-board-service.test.ts`, `typecheck`, `lint`.
   - **Phase 04 (Brief Locks, Vote Comments, Results, Start PI, Commitment Trail, Glossary, Seed)**: `tests/integration/pi-brief-steps-results.test.ts`, `tests/integration/start-pi-service.test.ts`, `tests/integration/work-item-service.test.ts`, `tests/integration/seed-mock-data.test.ts`, `tests/unit/glossary-integrity.test.ts`, `typecheck`, `lint`.
   - **Phase 05 (Board Chip, Historical Board, Restore, Empty and Closed Boards, `/plan-compare` UI)**: `tests/visual/plan-versions.spec.ts`, `tests/visual/pi-board.spec.ts`, `tests/e2e/plan-versions.spec.ts`, `tests/e2e/pi-board.spec.ts`, `typecheck`, `lint`.
   - **Phase 06 (Brief Steps, Results, `/program-board` Start PI, Commitment Trail UI)**: `tests/visual/pi-brief-steps-results.spec.ts`, `tests/visual/pi-brief.spec.ts`, `tests/e2e/start-pi-and-results.spec.ts`, `tests/e2e/pi-brief.spec.ts`, `tests/e2e/work-items.spec.ts`, `typecheck`, `lint`.
   - **Phase 07 (Release Prep — `0.15.0` and Living Docs)**: `tests/unit/docs-completeness.test.ts`, `tests/unit/glossary-integrity.test.ts`, `typecheck`, `lint`, `format:check`.
5. **Final Verification Requirements (Phase 08)**:
   - Run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, and `npm run build`. Run `npm run test:visual` and `npm run test:e2e`, then complete a `1440px` browser walkthrough and Verification Record.
6. **Checks Intentionally Unnecessary**:
   - *Close PI mutation and carry-over execution*: Deferred until after F015 (`A1`).
   - *Sprint Commitment, Iteration Board, and Close Sprint*: Owned by F013–F015.
   - *Full ART Program Board (Feature bars, ART lines, milestones, ART risks)*: Owned by F019.
   - *RBAC enforcement, Export PDF, Present mode, Estimation, Retrospectives, and visual ghost overlays*: Out of scope.

---

## Architecture

```mermaid
flowchart TD
  subgraph UI["F012 UI Surfaces"]
    BoardUI["Team PI Board (/, src/ui/pi-board/)\nVersionChip (reads /api/plan-versions) · VersionMenu · Dialogs\nHistoricalVersionBanner · EmptyOverlay · ClosedPiBoard"]
    CompareUI["Compare Plan Versions (/plan-compare, src/ui/plan-versions/)\nFrom/To pickers + Swap · PlanningSummary · 5 Tabs\nIn-place live or read-only snapshot dialogs"]
    BriefUI["Team PI Brief (/pi-brief, src/ui/pi-brief/)\nStepBar + GlossaryHexagon · LockDialog · ChangesSinceDraft\nVoteComment Edit/Delete · Live risks · PI Results 6 cards"]
    StartPiUI["ART Start PI (/program-board, src/ui/program-board/)\nMinimal ART PI review surface + StartPiDialog (Board 2.1)"]
    TrailUI["Work Item Commitment Trail (src/ui/work-items/WorkItemPlanning.tsx)\nLatest PI Commitment + origin PI/Team · Sprint/Actual unavailable"]
  end

  subgraph API["HTTP Adapters (src/app/api/)"]
    VerApi["/api/plan-versions*\nGET list · POST save · PUT replace · PATCH note · DELETE tombstone\nGET board · GET compare · POST restore-preview/restore/undo-restore"]
    BriefApi["/api/pi-brief* (Extended)\nGET step-aware · POST locks · PATCH/DELETE vote-comments/[id]\nPATCH results/objectives/[objectiveId]"]
    StartApi["/api/program-board/start-pi\nGET preview · POST confirm"]
    ExistApi["Extended Existing Routes\nGET /api/pi-board (no versionSummary) · GET /api/work-items/[id]"]
  end

  subgraph DomainApp["Pure Domain and Application Services"]
    VerDom["src/domain/plan-versions/ (Pure)\ncompare.ts · restore.ts · summary.ts · schemas.ts · read-models.ts"]
    ResDom["src/domain/pi-brief/results.ts (Pure)\nPI Predictability · Results availability · Scoring rules"]
    VerSvc["src/application/plan-versions/\nsnapshot-capture.ts · plan-version-service.ts · compare-service.ts\nhistorical-board-service.ts · restore-service.ts · start-pi-service.ts\nversion-guards.ts"]
    BriefSvc["src/application/pi-brief/ (Extended)\npi-brief-read-service.ts · lock-service.ts · results-service.ts\nconfidence-vote-service.ts · objective-service.ts · risk-service.ts"]
    ExistSvc["Extended Existing Services\npi-board-service.ts · work-item-read-service.ts\norganization-service.ts · cadence-service.ts"]
  end

  subgraph DB["Persistence (0016 + Immutability Triggers)"]
    CoreTbl["plan_versions (is_sealed) · plan_version_counters · team_pi_plan_bases\nplan_locks · pi_commitments · pi_carry_over_decisions"]
    SnapTbl["13 normalized plan_version_* snapshot child tables"]
    ModTbl["pis (+ started_at, started_by, closed_at, closed_by) · vote_comments (+ updated_at, mutation_version)"]
  end

  BoardUI --> VerApi & ExistApi
  CompareUI --> VerApi
  BriefUI --> BriefApi
  StartPiUI --> StartApi
  TrailUI --> ExistApi
  VerApi --> VerSvc
  BriefApi --> BriefSvc
  StartApi --> VerSvc
  ExistApi --> ExistSvc
  VerSvc --> VerDom & DB & ExistSvc
  BriefSvc --> ResDom & VerDom & VerSvc & DB
  ExistSvc --> VerSvc & DB
```

### Data Flow

1. **Snapshot Capture (`snapshot-capture.ts`)**:
   - Inside one transaction, reads live state from canonical F009–F011 services (`readTeamPiCapacityInput`, `calculateTeamPiCapacity`, `readBoardInTx` for `stories` and `features`, `readTeamPiBriefDependenciesInTx`, `readPiObjectivesInTx`, `readTeamRisksInTx`, `readConfidenceVoteInTx`, and Team milestones).
   - Inserts `plan_versions` (`is_sealed = false`), populates all 13 child tables, and seals `is_sealed = true` for `draft`, `final`, and `pi_close` rows before commit.
   - `Save to vN` deletes old child rows, inserts fresh child rows, sets `captured_at = now()`, and increments `snapshot_revision` and `mutation_version`.
2. **Version Chip and Compare (`plan-version-service.ts`, `compare-service.ts`)**:
   - `GET /api/plan-versions` is the sole service computing `changeCountSinceBase` (never called from `readBoardInTx`, avoiding any capture loop).
   - `GET /api/plan-versions/compare` supports optional `from` and `to` (returning `emptyState: true` when no versions exist) and calls `comparePlanSnapshots(from, to, 'compare')`.
   - Deleting a base version falls back to the next older surviving version by `captured_at DESC, id DESC`.
3. **Guarded Restore and Undo (`restore-service.ts`, `A2`, `D-1`)**:
   - `previewRestore` classifies eligible unstarted-Sprint work items and Buffers, flags hard-deleted items and hard-deleted Buffers as skipped, computes projected Sprint capacity warnings, and generates `previewFingerprint`.
   - `executeRestore` checks `previewFingerprint`, saves `vN+1` automatically, and applies eligible work item and layout updates. It updates surviving unstarted Buffers and deletes post-version unstarted Buffers, recording their IDs in `last_restore_deleted_buffer_ids_json`. It recomputes only permitted derived outputs: automatic undated external placement (`expected_date IS NULL` and `landing_sprint_manual = false`), dependency timing, capacity load, and Plan Checks. It sets `base_plan_version_id` to the restored source and stores `last_restore_previous_base_version_id`. It also stores `last_restore_post_fingerprint` covering all work items, Buffers, `board_placements`, and `board_lane_layouts`.
   - `undoRestore` validates `safetyVersionId` and checks that both `expectedPostFingerprint` and `liveFingerprint` match stored `last_restore_post_fingerprint`. It creates **no** new Plan Version and restores eligible work items, placements, lane heights, and surviving Buffers from `vN+1`. It recreates **only** the Buffers deleted by this Restore with their original IDs, and recomputes derived placements and Plan Checks. It restores the pre-Restore base and clears all `last_restore_*` columns so a second Undo returns `409`.
4. **Brief Steps, Locks, Live Risks, and PI Results (`lock-service.ts`, `results-service.ts`)**:
   - Locking Draft or Final captures and seals the snapshot, inserts `plan_locks`, and updates `team_pi_plan_bases`. Once Final is locked, Draft locks and Draft vote or comment writes return `409`.
   - On a locked Final brief while the PI is open, `pi-brief-read-service.ts` returns `liveRisks` alongside Final-captured `risks` (`A4`).
   - Once Final is locked and `today >= resultsOpenDate`, `PI results` opens live. `"Added"` Features are active Team and PI Features absent from `plan_version_features`. Carry-over joins normalized `pi_carry_over_decisions` with `pis` and `iterations` (no row means `Not decided`).
5. **ART Start PI and Commitment Trail (`start-pi-service.ts`, `work-item-read-service.ts`)**:
   - `GET /api/program-board/start-pi` computes `reviewFingerprint` over locked Final IDs plus every unlocked Team's live plan, vote tallies, vote comments, milestones, and Draft lock state.
   - `POST /api/program-board/start-pi` locks the ART's active PIs and checks `reviewFingerprint`. It auto-locks and seals Final for unlocked Teams without creating Draft, and inserts immutable `pi_commitments`. It then marks `pis.lifecycle_status = 'in_progress'` with non-null `started_at` and `started_by`.
   - `work-item-read-service.ts` reads the latest `PICommitment` (`committed_at DESC, id DESC`) containing `work_item_id`. It reads captured `pi_name`, `team_name`, and `train_name` directly from `pi_commitments`, and sets `piCommitmentEstimateState` (`none`, `unestimated`, or `estimated`) (`D-2`).

---

## Risks and Tradeoffs

| Risk or Tradeoff | Mitigation |
|---|---|
| **Circular read loop if `readBoardInTx` computes chip count** | Never compute `versionSummary` inside `readBoardInTx` or `GET /api/pi-board`. Compute `changeCountSinceBase` solely in `GET /api/plan-versions` (`M2`). |
| **Buffer Restore abusing `released` status or losing Undo identity** | Delete post-version unstarted Buffers atomically after saving `vN+1`, and store their IDs in `last_restore_deleted_buffer_ids_json`. Skip user-deleted snapshot Buffers. On Undo, recreate only Restore-deleted Buffers with original IDs (`D-1`). |
| **Undo silently overwriting subsequent layout drags** | Hash all restorable work items, Buffers, `board_placements`, and `board_lane_layouts` in `last_restore_post_fingerprint`, validate `safetyVersionId`, and clear `last_restore_*` after Undo. |
| **Direct SQL or buggy service mutating sealed snapshots, locks, or commitments** | Install `PL/pgSQL` `BEFORE INSERT OR UPDATE OR DELETE` triggers on sealed `plan_version_*`, `plan_versions`, `plan_locks`, and `pi_commitments`. Confirm them with direct SQL tests in `T009`. |
| **Draft locks or votes sneaking in after Start PI auto-locks Final** | Enforce `hasFinalLock` rejection (`409`) on Draft lock and all Draft vote and comment routes (`contracts/api.md §§2.2–2.3`). |
| **Start PI committing stale vote tallies, comments, or Draft locks** | Include vote tallies, vote comments, milestones, and Draft lock state in `reviewFingerprint` for every unlocked Team, tested in `T025`. |
| **SQL three-valued NULL allowing `saved` versions with `version_number = NULL`** | Write explicit `version_number IS NOT NULL AND version_number >= 1` in `plan_versions_number_valid` and test raw SQL insertion in `T009`. |

---

## Validation Approach

1. **Pure Domain Unit Tests (Phase 01 — Vitest)**:
   - Run `tests/unit/plan-compare-domain.test.ts`, `tests/unit/plan-versions-domain.test.ts`, and `tests/unit/pi-results-domain.test.ts`. Test every numeric fixture in `SC-001`, `changes_since_draft` Feature and Stretch mapping, and `captured_at` base fallback. Also test Restore Buffer classification (`D-1`) and zero UI or DB imports.
2. **Real-PGlite Integration, Trigger, Migration, Backup, and API Tests (Phases 02–04 — Vitest)**:
   - `tests/integration/plan-versions-migration-backup.test.ts`: test the `0015 → 0016` upgrade and direct SQL triggers blocking mutation of sealed snapshots, `plan_locks`, and `pi_commitments`. Also test null saved `version_number` rejection, single running PI index, anonymous schema checks, and `db:backup` and `db:restore`.
   - `tests/integration/plan-versions-service.test.ts` and `tests/integration/plan-versions-api.test.ts`: test capture isolation, Replace updating `captured_at`, and base fallback by `captured_at`. Also test optional `from` and `to` empty Compare requests. Test Buffer deletion, hard-deleted Buffer skipping (`D-1`), permitted derived undated external placement after Restore, and closed-PI `409` guards. Test Undo: no new version, pre-Restore base restored, and deleted Buffers recreated with original ID. Also test second Undo `409` and stale Undo `409` on layout edits.
   - Run `tests/integration/pi-brief-steps-results.test.ts`, `tests/integration/start-pi-service.test.ts`, `tests/integration/work-item-service.test.ts`, `tests/integration/seed-mock-data.test.ts`, and `tests/unit/glossary-integrity.test.ts`. Test Draft lock and Draft vote `409` after Final lock. Test Start PI stale `409` on vote, comment, or Draft lock changes. Test latest `PICommitment` trail across transfers (`D-2`) and ART, Team, and PI rename immunity. Test three estimate states (`—`, `Unestimated`, `0 SP`). Test `"Added"` Features on a `planning` PI and canonical F012 seed checks.
3. **Playwright E2E, Visual Fidelity, and Accessibility Tests (Phases 05–06)**:
   - `tests/e2e/plan-versions.spec.ts`, `tests/visual/plan-versions.spec.ts`, `tests/e2e/start-pi-and-results.spec.ts`, `tests/visual/pi-brief-steps-results.spec.ts`, plus updated `pi-board`, `pi-brief`, and `work-items` suites at `1440px`, `1024px`, and `768px` with `@axe-core/playwright`.
4. **Release Prep and Final Gates (Phases 07–08)**:
   - Version sync (`0.15.0`), living docs, ADR `0014`, and all seven repository quality gates exiting `0`.

---

## Affected Areas

### Files and Components Likely to Be Inspected (Inspect Only)
- `src/persistence/schema/common.ts`, `registry.ts`, `work-items.ts`, `workflows.ts`, `categories.ts`, `capacity.ts`, `pi-board.ts`, `dependencies.ts`
- `src/domain/capacity/engine.ts`, `src/domain/capacity/raw.ts`, `src/domain/capacity/load.ts`, `src/domain/registry/feature-rollup.ts`, `src/domain/dependencies/timing.ts`, `src/domain/dependencies/plan-checks.ts`, `src/domain/pi-board/buffers.ts`, `src/domain/pi-board/plan-checks.ts`
- `src/application/capacity/capacity-service.ts`, `src/application/pi-board/planned-sp.ts`, `src/application/pi-board/placement-store.ts`, `src/application/backlog/sprint-change.ts`, `src/application/dependencies/dependency-read-service.ts`, `src/application/dependencies/external-placement-reconcile.ts`
- `src/ui/shell/OrganizationContext.tsx`, `src/ui/shell/nav-config.ts`, `src/ui/icons/kumiko-icons.ts`, `src/ui/glossary/GlossaryTerm.tsx`, `src/ui/hint/Hint.tsx`, `src/ui/registry/RegistryToast.tsx`, `src/ui/organization/controls.tsx`

### Files and Components Likely to Be Added or Modified
- **Persistence and Migrations**: `src/persistence/schema/plan-versions.ts`, `organization.ts`, `pi-brief.ts`, `index.ts`; `src/persistence/migrations/0016_plan_versioning_pi_commitment.sql`, `meta/_journal.json`, `meta/0016_snapshot.json`; `src/persistence/version.ts` (`0.15.0`); `package.json` (`0.15.0`).
- **Domain**: `src/domain/plan-versions/` (`index.ts`, `schemas.ts`, `read-models.ts`, `compare.ts`, `restore.ts`, `summary.ts`); `src/domain/pi-brief/results.ts`, `schemas.ts`, `read-models.ts`, `index.ts`; `src/domain/pi-board/read-models.ts`; `src/domain/work-items/read-models.ts`; `src/domain/glossary/data/glossary-data.json`, `rendered-formulas.json`, `destinations.ts`.
- **Application Services**: `src/application/plan-versions/` (`snapshot-capture.ts`, `plan-version-service.ts`, `compare-service.ts`, `historical-board-service.ts`, `restore-service.ts`, `start-pi-service.ts`, `version-guards.ts`). Also `src/application/pi-brief/` (`lock-service.ts`, `results-service.ts`, `pi-brief-read-service.ts`, `confidence-vote-service.ts`, `objective-service.ts`, `risk-service.ts`, `brief-guards.ts`). Also `src/application/pi-board/` (`pi-board-service.ts`, `buffer-service.ts`), `src/application/work-items/` (`work-item-read-service.ts`, `work-item-store.ts`), `src/application/dependencies/` (`dependency-service.ts`, `external-dependency-service.ts`), and `src/application/organization/` (`organization-service.ts`, `cadence-service.ts`).
- **HTTP API Routes**: `src/app/api/plan-versions/*`, `src/app/api/pi-brief/*`, `src/app/api/program-board/start-pi/route.ts`, `src/app/api/pi-board/route.ts`.
- **Pages and UI**: `src/app/plan-compare/page.tsx`, `src/ui/plan-versions/*`, `src/ui/pi-board/*`, `src/ui/pi-brief/*`, `src/app/program-board/page.tsx`, `src/ui/program-board/*`, `src/ui/work-items/WorkItemPlanning.tsx`.
- **Seed Data and Living Docs**: `scripts/db/mock-data.ts`, `README.md`, `CHANGELOG.md`, `docs/REPO_MAP.md`, `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/feature-roadmap.md`, `docs/architecture/decisions/0014-plan-versioning-and-pi-commitment.md`.

### Tests Likely to Be Added or Updated
- Add `tests/unit/plan-versions-domain.test.ts`, `tests/unit/plan-compare-domain.test.ts`, `tests/unit/pi-results-domain.test.ts`.
- Add `tests/integration/plan-versions-migration-backup.test.ts`, `tests/integration/plan-versions-service.test.ts`, `tests/integration/plan-versions-api.test.ts`, `tests/integration/pi-brief-steps-results.test.ts`, `tests/integration/start-pi-service.test.ts`.
- Add `tests/e2e/plan-versions.spec.ts`, `tests/e2e/start-pi-and-results.spec.ts`, `tests/visual/plan-versions.spec.ts`, `tests/visual/pi-brief-steps-results.spec.ts`.
- Update `tests/unit/glossary-integrity.test.ts`, `tests/unit/docs-completeness.test.ts`, `tests/integration/seed-mock-data.test.ts`, `tests/integration/work-item-service.test.ts`, eight pinned migration suites, `tests/e2e/pi-board.spec.ts`, `tests/e2e/pi-brief.spec.ts`, `tests/e2e/work-items.spec.ts`, `tests/visual/pi-board.spec.ts`, `tests/visual/pi-brief.spec.ts`.

### Areas Explicitly Out of Scope
- `src/app/sprint-planning/`, `src/app/iteration/`, `src/app/dashboard/` (F013, F014, F017).
- Close PI mutation, IP Sprint force-closure, and carry-over execution (after F015).
- Full ART Program Board features (F019), ART PI Report (F018), Metrics Engine (F016).
- Authentication, RBAC enforcement, Export PDF, Present mode, Estimation, and Retrospectives.
