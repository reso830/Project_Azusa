# Pre-Implementation Plan Review Checklist: Plan Versioning and PI Commitment (F012)

**Feature**: F012 — Plan Versioning and PI Commitment (`012-plan-versioning-pi-commitment`)  
**Gate**: Pre-Implementation Review (verifiable from `spec.md`, `plan.md`, `data-model.md`, `contracts/api.md`, `research.md`, `quickstart.md`, and `tasks.md`)  
**Created**: 2027-01-02  
**Review date**: 2027-01-02  
**Gate result**: PASS

---

## Cycle 6 Review (2027-01-02)

All three Cycle 5 findings are resolved. T021 and T037 distinguish the three estimate states. T025 and T039 cover renaming and later estimation. The revised instructions meet the sentence limits.

**INFO** T021 can use the same wording as the Start PI contract. Capture Final for every Team without a Final lock. Preserve existing Draft snapshots. Do not create missing Draft snapshots.

## Cycle 5 Remediation Notes (2027-01-02)

All Cycle 4 and Cycle 5 findings (`1.7`, `5.1`, and `5.3`) are remediated across the F012 specification and planning files:

- **Historical commitment labels (`1.7`, `5.1`)**: Capture `train_name`, `team_name`, and `pi_name` on `pi_commitments` at Start PI. Protect them with `prevent_immutable_record_mutation()`. Use stable IDs for relationships and reports. Add ART, Team, and PI rename regression tests in `T025` and `T039`.
- **Three Commitment trail estimate states (`1.7`, `5.1`)**: Use `piCommitmentEstimateState: 'none' | 'unestimated' | 'estimated'` in `T003`, `T021`, and `T037`. Render `—`, `Unestimated`, and `<N> SP` (including `0 SP`). Never backfill a missing commitment estimate from a later live estimate. Test all three states and later live estimation in `T025` and `T039`.
- **ASD-STE100 20-word procedural limit (`5.3`)**: Split all procedural and imperative sentences exceeding 20 words across all F012 files, including `tasks.md` and `checklists/plan-review.md`. Keep all descriptive sentences within 25 words with zero forbidden words.

## Cycle 5 Review (2027-01-02) (Historical — Remediated Above)

- **Resolved** The model captures all three names at Start PI. The contract uses those names and distinguishes all three estimate states.
- **MINOR (1.7)** T021 still permits null SP only for a missing commitment. Use `piCommitmentEstimateState` in T021 and T037. Show `Unestimated` for a captured null estimate. Keep explicit zero separate.
- **MINOR (5.1)** T025 omits the new SC-002 tests in `spec.md:365` and `plan.md:188`. Test all three renames and estimate states. Confirm that later live estimation leaves the captured null estimate unchanged.
- **MINOR (5.3)** The instructions in `spec.md:36`, `plan.md:30`, and `tasks.md:148` still exceed 20 words. Split them into shorter steps.

## Cycle 4 Review (2027-01-02) (Historical — Remediated Above)

All three findings remain open. The review found no new issues.

- **MAJOR (1.7)** The commitment table stores IDs but lacks the historical names (`data-model.md:135–141`). Capture all three names at Start PI. Test subsequent renaming.
- **MINOR (1.7)** The contract reserves null SP for a missing commitment (`contracts/api.md:297`). Use `hasPiCommitment` and the captured SP together. Test all three states and later estimation.
- **MINOR (5.3)** The instructions in `spec.md:36`, `plan.md:30`, and `tasks.md:148` still exceed the procedural limit. Split each instruction into steps of at most 20 words.

## Cycle 3 Operator Decisions (2027-01-02)

The operator resolved both questions for item 1.7. The package still needs to apply these decisions.

1. **Historical commitment labels**
   - Capture the PI, ART, and Team names at Start PI.
   - Keep these labels unchanged when an operator renames an entity.
   - Store the labels as historical metadata.
   - Use stable IDs to resolve relationships and produce reports.
2. **Commitment estimates**
   - Show `Unestimated` when the applicable PI Commitment contains the item without an SP estimate.
   - Show `0 SP` when the commitment records an explicit zero that existing validation permits.
   - Show `—` only when no applicable PI Commitment contains the item.
   - Never fill a missing commitment estimate from a later live estimate.

Keep item 1.7 open until the model, contract, and tasks reflect these decisions. Include tests for renaming and later estimation.

---

## Cycle 2 Review Remediation Notes (2027-01-02)

All Cycle 2 findings are resolved across all eight files in `specs/012-plan-versioning-pi-commitment/`:

- **Sealed child-table trigger `OLD` and `NEW` check (`data-model.md §4`, `T007`, `T009`)**: Updated `guard_sealed_snapshot_children()` to check `NEW.plan_version_id` on `INSERT`, `OLD.plan_version_id` on `DELETE`, and **both** `OLD` and `NEW` on `UPDATE`. Corrected the trigger function count from four to three. Added a raw-SQL test in `T009` attempting to move a child row from a sealed snapshot to an unsealed version.
- **Undo dual fingerprint validation (`contracts/api.md §1.9`, `plan.md`, `T014`, `T017`)**: Required both `expectedPostFingerprint` and `liveFingerprint` to equal stored `team_pi_plan_bases.last_restore_post_fingerprint`, returning `409` on mismatch or drift, with an explicit test in `T017`.
- **Multiple-PI Commitment trail test (`T025`)**: Added a multiple-PI test in `work-item-service.test.ts`. It checks that an item committed in `PI-1` and `PI-2` shows `PI-2`. It also checks that an item transferred to a `PI-2` started without it still shows `PI-1`.
- **Synchronized Cycle 1 fixes across `plan.md`, `tasks.md`, and `quickstart.md`**: Confirmed Buffer `D-1`, removal of `versionSummary` from `readBoardInTx`, and `captured_at` base fallback across all files. Also confirmed `AZUSA_DB_DIR` and `AZUSA_BACKUP_DIR`, `D-2`, `"Added"` Features, and ASD-STE100 sentence lengths.

---

## Cycle 1 Review Remediation Notes (2027-01-02)

All seven F012 documents resolve every Cycle 1 finding from both reviewers. Review A raised 2 MAJOR and 8 MINOR findings, and Review B raised 6 MAJOR and 4 MINOR findings. The documents also apply operator decisions `D-1` and `D-2`:

- **M1 and `D-1` (Buffer reconciliation in Restore and Undo)**: Removed all `released` Buffer repurposing and removed the `"OR"` alternative from `research.md §3.2`. Restore deletes post-version unstarted Buffers atomically after saving `vN+1`, and stores their IDs in `team_pi_plan_bases.last_restore_deleted_buffer_ids_json`. It skips user hard-deleted snapshot Buffers (reporting them in preview) and protects started, Ended, and Closed Sprints. Undo recreates only the Buffers deleted by that Restore from `vN+1`, preserving original Buffer IDs and valid associations.
- **M2 (Version count loop)**: Removed `versionSummary` from `readBoardInTx` and `GET /api/pi-board` (`contracts/api.md §4.1`, `plan.md`, `tasks.md` `T003`, `T013`, and `T028`). `changeCountSinceBase` is computed solely in `plan-version-service` (`GET /api/plan-versions`).
- **m1 (Post-Final objective scoring)**: Kept the `409` block on objective creation after Final lock. Updated `spec.md` US6, Edge Cases, and `FR-011` to state that an objective absent from the Final snapshot returns `409` when scored.
- **m2 (Undo exact semantics)**: Updated `spec.md` `FR-005`, `research.md §3.3`, `data-model.md §2.3`, `contracts/api.md §1.9`, and `tasks.md` `T014` and `T017`. Undo creates no new Plan Version, restores `last_restore_previous_base_version_id`, and clears all five `last_restore_*` columns so a second Undo returns `409`.
- **m3 (Base fallback and Replace `captured_at`)**: Updated `resolveFallbackBaseVersion` to select the next older surviving version by `captured_at DESC, id DESC`. Explicitly stated that `Save to vN` updates `captured_at = now()`.
- **m4 (`changes_since_draft` Feature and Stretch mapping)**: Defined Feature changes on `spanStartIndex`, `spanEndIndex`, or `totalSp` difference. Mapped work item Stretch changes to the affected **Capacity → Sprints** rows (`spec.md` `FR-008`, `research.md §2`, `tasks.md` `T001`, `T004`, and `T035`).
- **m5 (Normalized `pi_carry_over_decisions`)**: Removed duplicated item metadata and name columns (`work_item_key`, `title`, `feature_key`, `size_sp`, `was_blocked`, `blocked_reason`, `destination_pi_name`, `destination_sprint_name`) and removed `'not_decided'`. Kept `destination_pi_id` and `destination_iteration_id`; absence of a row means `Not decided` (`data-model.md §3.1`, `T006`, `T013`, and `T020`).
- **m6 (`pis` constraints cleanup)**: Removed drafting text `"(Wait: ...)"` from `data-model.md §1.1` and aligned exact constraint names (`pis_started_by_valid`, `pis_closed_by_valid`, `pis_started_lifecycle_valid`, `pis_closed_lifecycle_valid`) between `data-model.md` and `T006`.
- **m7 and `D-2` (Work Item Commitment trail)**: Show the latest immutable `PICommitment` (`committed_at DESC, id DESC`) containing the work item. Label it with original `piName` and original ART and Team context (`trainName`, `teamName`, `matchesCurrentTeamPi`) when moved. Show `—` only when no `PICommitment` contains the item. PI-level reporting continues to use the evaluated PI's commitment.
- **m8 (PI Results `"Added"` Feature)**: Redefined `"Added"` Features as any active Team and PI Feature absent from the locked Final snapshot (`plan_version_features`). This rule applies whether the PI is `planning` or `in_progress`.
- **Codex MAJOR #1 (Restore derived updates vs. `A2`)**: Defined permitted derived recalculations after Restore and Undo. Permitted updates cover automatic undated external placement (`expected_date IS NULL` and `landing_sprint_manual = false`), dependency timing, capacity load, and Plan Checks. Restore preserves all dependency links, directions, dates, and manual tracker placements.
- **Codex MAJOR #2 (Complete Undo fingerprint and safety version validation)**: Expanded `last_restore_post_fingerprint` to hash all restorable work items, Buffers, `board_placements`, and `board_lane_layouts`. Required `safetyVersionId === last_restore_safety_version_id` (`research.md §3.3`, `contracts/api.md §1.9`, `T014`, and `T017`).
- **Codex MAJOR #3 (Block Draft after Final lock)**: Rejected `POST /api/pi-brief/locks` (`step = 'draft'`) with `409` once Final is locked. Also rejected all Draft vote and comment writes with `409` (`contracts/api.md §§2.2–2.3`, `T019`, and `T025`).
- **Codex MAJOR #4 (Complete Start PI `reviewFingerprint`)**: Added unlocked Teams' `confidence_votes`, `vote_comments`, milestones, and Draft lock state to `reviewFingerprint`. Added explicit `409` integration tests in `T025`.
- **Codex MAJOR #5 (`pis` lifecycle check and `version_number IS NOT NULL`)**: Defined legacy-compatible `pis_started_lifecycle_valid` and `pis_closed_lifecycle_valid`. Updated `plan_versions_number_valid` to require `version_number IS NOT NULL AND version_number >= 1` for `saved` rows, and added raw-SQL tests in `T009`.
- **Codex MAJOR #6 (Structural DB immutability triggers)**: Added `is_sealed` and PL/pgSQL triggers (`prevent_immutable_record_mutation`, `guard_plan_version_mutation`, `guard_sealed_snapshot_children`) in `data-model.md §4` and `T007`. Added direct raw-SQL tests in `T009`.
- **Codex MINOR #1 (Empty Compare initial request)**: Made `from` and `to` optional on `GET /api/plan-versions/compare`. When zero versions exist, it returns `{ emptyState: true, ... }` (`contracts/api.md §1.7`, `T012`, and `T017`).
- **Codex MINOR #2 (Start PI preview path)**: Standardized on `GET /api/program-board/start-pi` and `POST /api/program-board/start-pi` across `research.md`, `plan.md`, `contracts/api.md`, and `tasks.md`.
- **Codex MINOR #3 (`db:seed` environment variables)**: Replaced invalid `--dir` flag in `quickstart.md` with `AZUSA_DB_DIR` and `AZUSA_BACKUP_DIR`.
- **Codex MINOR #4 (ASD-STE100 sentence lengths)**: Split long sentences across all F012 specification and planning files to meet Constitution Principle VI limits.

---

## 1. Scope Alignment

- [x] **1.1** Every functional requirement in [spec.md](../spec.md) (`FR-001`–`FR-013`) maps to concrete modules, tables, services, endpoints, and UI components across [plan.md](../plan.md), [data-model.md](../data-model.md), [contracts/api.md](../contracts/api.md), and [tasks.md](../tasks.md).
- [x] **1.2** Operator decision `A1` applies. Close PI stays deferred after F015, and Start PI lives on a minimal `/program-board` review surface. Start PI auto-locks Final without creating Draft (`"Draft not captured"`). It creates zero manual `vN` or Sprint Commitments and adds no Results lock.
- [x] **1.3** Operator decisions `A2` and `D-1` apply. Restore edits only eligible unstarted-Sprint work items, placements, and Buffers. It deletes post-version unstarted Buffers (never `released`) and skips hard-deleted snapshot Buffers. Restore permits only derived automatic undated external placement recalculation. Undo creates no new version and restores the pre-Restore base. It recreates only Restore-deleted Buffers with original IDs and clears Undo state.
- [x] **1.4** Operator decision `A3` applies. Compare follows Handoff v8.0 §13.22 exact change kinds. Changes since draft tracks Risk due date, Dependency status and target, Feature span or total SP, and Capacity Sprints Stretch rows. Manual Save stays disabled when tracked changes equal zero.
- [x] **1.5** Operator decision `A4` applies. Final snapshots stay immutable. The locked Final brief labels `"Live risks"` and disables edits after PI close. The version chip stays accessible on an empty Team PI Board.
- [x] **1.6** Operator decision `A5` applies. PI Results opens from the scheduled IP Sprint start (or final Sprint start when no IP Sprint exists) after Final lock. Actual BV is `0–10` nullable on Final objectives only (`409` for any objective not in Final). `"Added"` Features are active Team and PI Features absent from Final. PI Predictability retains unscored committed objectives in the denominator and shows `—` when zero scored or zero committed Planned BV.
- [x] **1.7** Operator decision `D-2` applies. Work Item Commitment trail shows the latest `PICommitment` containing the item, labelled with original `piName` and ART and Team context. It shows `—` only when no `PICommitment` contains the item.

## 2. Architecture Soundness

- [x] **2.1** Pure domain modules (`src/domain/plan-versions/`, `src/domain/pi-brief/results.ts`) have zero imports from React, `@xyflow/react`, Next.js, or database drivers (`SR-001`).
- [x] **2.2** Snapshot capture, Start PI preview, Compare, and PI Results reuse canonical F009–F011 services with no circular `readBoardInTx` version-count loop (`M2`).
- [x] **2.3** `GET /api/plan-versions` and `/plan-compare` share `comparePlanSnapshots(from, to, 'compare')`.
- [x] **2.4** Zero new npm dependencies are introduced.

## 3. Data-Model, Integrity, and Concurrency Risks

- [x] **3.1** Migration `0016_plan_versioning_pi_commitment.sql` is additive, uses legacy-compatible `pis` lifecycle checks, and requires `version_number IS NOT NULL AND version_number >= 1` for `saved` versions. It normalizes `pi_carry_over_decisions` without `'not_decided'` or duplicated item columns, and round-trips through `db:backup` and `db:restore`.
- [x] **3.2** PL/pgSQL triggers structurally enforce immutability of `plan_locks`, `pi_commitments`, sealed `plan_versions`, and all 13 sealed `plan_version_*` child tables, confirmed by direct raw-SQL tests (`T009`).
- [x] **3.3** `vote_comments`, `plan_version_votes`, and `plan_version_vote_comments` contain zero actor or author columns (`SR-004`).
- [x] **3.4** Concurrency guards are complete. `last_restore_post_fingerprint` covers all restorable work items, Buffers, `board_placements`, and `board_lane_layouts`, and `Undo` validates `safetyVersionId`. Start PI `reviewFingerprint` covers unlocked Teams' votes, comments, milestones, and Draft lock state. `Save to vN` updates `captured_at`, and base fallback orders by `captured_at DESC, id DESC`.
- [x] **3.5** `guardPlanVersionReferences` blocks raw FK errors on ART, Team, PI, and Sprint deletes.

## 4. Contract Correctness

- [x] **4.1** All endpoints in [contracts/api.md](../contracts/api.md) use consistent paths (`GET` and `POST /api/program-board/start-pi`), `Cache-Control: no-store`, strict Zod validation, and closed-PI or archived-context `409` guards.
- [x] **4.2** `GET /api/plan-versions/compare` supports optional `from` and `to` on initial load and returns `emptyState: true` when no version exists.
- [x] **4.3** `POST /api/pi-brief/locks` and all Draft vote and comment routes return `409` once Final is locked.
- [x] **4.4** `GET /api/pi-board` omits `versionSummary` and returns `piLifecycleStatus`, `piClosedAt`, and `isEmptyPlan`.

## 5. Test Strategy, Constitution Compliance, and Style

- [x] **5.1** Unit, integration, raw-SQL trigger, backup and restore, Playwright visual (`1440px`, `1024px`, `768px`), E2E, reduced-motion, and `@axe-core/playwright` tests cover `SC-001`–`SC-004`.
- [x] **5.2** `quickstart.md` sets `AZUSA_DB_DIR` and `AZUSA_BACKUP_DIR` before `npm run db:seed`.
- [x] **5.3** Principles I–VII, **High risk** proportionality, living documentation updates, and ASD-STE100 sentence-length rules are satisfied across all seven documents.
