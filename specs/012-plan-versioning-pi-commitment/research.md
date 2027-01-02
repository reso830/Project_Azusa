# Technical Research: Plan Versioning and PI Commitment (F012)

**Branch**: `012-plan-versioning-pi-commitment` | **Date**: 2027-01-02 | **Spec**: [spec.md](./spec.md)

This document records the technical design decisions for F012. Every decision reuses existing Azusa modules and adds zero new npm packages.

---

## 1. Snapshot Storage Strategy (Queryable Rows, Replace Timestamp, and Sealing)

**Question**: How should Azusa persist complete Team and PI snapshots so historical boards, five-tab Compare, and the Commitment trail stay fast, queryable, and structurally immutable?

**Decision**: Store `plan_versions` metadata alongside 13 normalized, queryable per-entity snapshot tables keyed by `plan_version_id`.

- **Indexed query paths**:
  - `plan_version_work_items` indexed on `(plan_version_id, work_item_id)` and `(work_item_id)` lets `GET /api/work-items/[id]` find the latest `PICommitment` containing the item via one indexed join.
  - All 13 child tables let Compare and historical board rendering query structured rows directly without parsing one opaque JSON blob.
- **Self-contained presentation fields**: Each snapshot row captures the names, keys, colours, dates, and roll-up values present at capture time. Historical views never read mutable live records.
- **Atomic replacement for `Save to vN`**: Replacing a numbered `saved` version runs inside one transaction. It locks the `plan_versions` row, checks `mutation_version`, deletes the old child rows, and inserts the new child rows. It then sets `captured_at = now()` and increments `mutation_version` and `snapshot_revision`.
- **Structural immutability via `is_sealed` and triggers**:
  - During `capturePlanVersionInTx`, Azusa inserts `plan_versions` with `is_sealed = false` and populates all 13 child tables. Inside the same transaction, it sets `is_sealed = true` for `draft`, `final`, and `pi_close` rows.
  - PostgreSQL triggers reject `INSERT`, `UPDATE`, or `DELETE` on any child table referencing a sealed `plan_version_id`.
  - PostgreSQL triggers reject `UPDATE` or `DELETE` on `plan_locks` and `pi_commitments`, and reject unsealing `is_sealed`. On sealed `draft` and `final` metadata rows, triggers permit `UPDATE` on `note`, `updated_at`, `updated_by`, and `mutation_version` only. Triggers reject all updates on `pi_close` metadata rows.

**Rejected alternative**: Storing the entire plan in one opaque JSON column on `plan_versions`. That breaks indexed Commitment trail queries and violates Handoff v8.0 §11.6.

---

## 2. Shared Comparison Engine and Dual Field Sets (`A3`)

**Question**: How should Azusa keep the version chip count (`Current plan · N changes`), `/plan-compare`, and `/pi-brief` Changes since draft aligned? Each view tracks distinct field sets.

**Decision**: Build one pure comparison module (`src/domain/plan-versions/compare.ts`) with zero React, React Flow, Next.js, or database imports.

- **Normalized input (`PlanComparisonSnapshot`)**: Both stored `PlanVersion` rows and the live plan assemble into the same `PlanComparisonSnapshot` structure using canonical F009–F011 services.
- **Two explicit modes**:
  - **`compare` mode** (drives `/plan-compare` and `GET /api/plan-versions` chip count `N`):
    - **Work items** (`workItemId`): `Added`, `Removed`, `Moved`, `Re-estimated`, `Commitment`.
    - **Objectives** (`objectiveId`): `Added`, `Removed`, `Business value`, `Commitment`.
    - **Risks** (`riskId`): `Added`, `Removed`, `ROAM`, `Owner`.
    - **Dependencies**: Internal edges match by `sourceDependencyId`; endpoint changes emit `Removed` and `Added`. External links match by `(externalDependencyId, linkedWorkItemId)`; direction changes emit `Removed` and `Added`; `expectedDate` changes emit `Expected date`.
    - **Capacity** (`iterationId`): `Forecast`, one row per Sprint whose `forecastSpDisplay` changed, showing `teamDevDaysDisplay` `From → To`.
    - **Never counted**: Board placements, lane heights, and category budget percentages.
  - **`changes_since_draft` mode** (drives `/pi-brief` Draft → Final tinting and `Removed since draft (N)`):
    - Reuses stable-ID matching and adds Risk `due` (`dueSprintId` or `dueDate`), Dependency `status`, and Dependency `target` (`landingSprintId` or target Sprint).
    - Tracks Feature rows as `Added`, `Removed`, or `Changed` when `spanStartIndex`, `spanEndIndex`, or `totalSp` differs.
    - Maps work item `commitmentType` Stretch changes to the **Capacity → Sprints** view. That updates `stretchSp` and `nonStretchSp` on the affected Sprint row, which tints amber on `Draft → Final`.
- **No duplicate counting**: `Added` and `Removed` records emit only one row. Existing records emit one row per distinct changed kind.
- **No circular board read**: `changeCountSinceBase` is computed exclusively in `plan-version-service` (`GET /api/plan-versions`), never inside `readBoardInTx` (which snapshot capture calls).

---

## 3. Unstarted-Sprint Restore, Buffer Reconciliation, Derived Updates, and Stale Undo (`A2`, `D-1`)

**Question**: How does F012 define protected Sprints, reconcile Buffers without abusing `released`, handle derived dependency updates, and detect stale Undo including layout edits?

**Decision**:

### 3.1 Unstarted-Sprint Protection and Permitted Derived Updates

- A Sprint is **protected** if the PI is `closed`, the Sprint is archived, or `isSprintStarted(tx, teamId, iterationId)` returns `true`. A Sprint is also protected if `scheduledEndDate < today` (Ended) or `scheduledStartDate <= today` (Current).
- Only Sprints where `scheduledStartDate > today` and none of the protected conditions hold are eligible for Restore.
- Azusa protects a work item if its live or restored Sprint is protected, or if its live `stateType === 'done'`. Azusa also protects a work item if a user hard-deleted it or transferred it out of the Team. Protection also applies when its required Feature was deleted or moved to another PI.
- **Permitted derived updates under `A2`**: Restore never creates, deletes, edits, or reverses internal dependency edges or external dependency records. It never modifies external associations or manual tracker placements (`landing_sprint_manual = true`). Moving work items changes schedule inputs. Restore therefore recomputes `landing_sprint_id` on automatic undated external dependencies (`expected_date IS NULL` and `landing_sprint_manual = false`) using `reconcileUndatedExternalLandingSprintsInTx`. It also recomputes read-time dependency timing, capacity load, and Plan Checks.

### 3.2 Buffer Reconciliation (`D-1`)

- Never repurpose `released` or add another Buffer status. The `released` status belongs strictly to Close Sprint (Handoff v8.0 §11.5); the board does not filter released Buffers and `updateBuffer` rejects them.
- For unstarted Sprints during Restore:
  - **Post-version live Buffers**: Delete them atomically inside the Restore transaction after capturing them in `vN+1`. Store their IDs in `team_pi_plan_bases.last_restore_deleted_buffer_ids_json`.
  - **Hard-deleted snapshot Buffers**: Skip them and report them in the impact preview. Never recreate a user-deleted Buffer (Brief §6.2).
  - **Surviving reserved snapshot Buffers in unstarted Sprints**: Restore `iterationId`, `sizeSp`, `categoryId`, `holderMemberId`, `title`, `note`, and placement. If the holder is inactive, fall back `holderMemberId` to `null` with a preview note.
  - **Buffers in started, Ended, or Closed Sprints (or already `released`)**: Protect and skip them; report them in the preview.

### 3.3 Exact Undo Semantics and Complete Fingerprint

- Undo does **not** create a new Plan Version (`vN+2`).
- Undo validates that `safetyVersionId === teamPiPlanBases.lastRestoreSafetyVersionId` and recomputes a deterministic SHA-256 fingerprint over **all restorable live fields**:
  - Team and PI work items (`id`, `mutation_version`, `sprint_id`, `size_sp`, `commitment_type`, `stretch_reason`, `is_removed`);
  - Team and PI Buffers (`id`, `mutation_version`, `iteration_id`, `size_sp`, `category_id`, `holder_member_id`, `title`, `note`, `status`);
  - Team and PI `board_placements` (`view_type`, `subject_type`, `subject_id`, `visual_lane_key`, `x_px`, `y_px`) and `board_lane_layouts` (`view_type`, `lane_key`, `height_px`).
- If the fingerprint differs (including after a layout-only drag) or `last_restore_safety_version_id` is null or mismatched, Undo returns `409 CONFLICT` with a fresh Restore preview.
- When fresh, Undo restores eligible work items, placements, lane heights, and surviving Buffers from `vN+1`. It recreates **only** the Buffers listed in `last_restore_deleted_buffer_ids_json` from `vN+1` with their original Buffer IDs and valid associations. It recomputes automatic undated external placements, planned SP, capacity load, and Plan Checks. It restores `base_plan_version_id` to `last_restore_previous_base_version_id` (falling back by `captured_at` if tombstoned), and clears all `last_restore_*` columns so a second Undo returns `409`.

---

## 4. ART-Level Start PI Surface and Complete Freshness Fingerprint (`A1`)

**Question**: How should `/program-board` host Start PI without building F019, and what must `reviewFingerprint` cover?

**Decision**:

- **Minimal `/program-board` surface**: Replace `PlaceholderScreen` on `/program-board` with `ProgramBoardStartPiWorkspace`. It reads `GET /api/program-board/start-pi` and confirms through `POST /api/program-board/start-pi`. It shows the ART, PI dates, lifecycle status, per-Team readiness table, and a note that the full ART Program Board ships in F019. It also includes **Start PI**, which disables with `"Close <running PI> first"` when another PI of the ART is `in_progress`.
- **Complete `reviewFingerprint`**: `GET /api/program-board/start-pi` hashes `pis.lifecycle_status`, active Team IDs, and for each active Team:
  - Locked Final Team: its `plan_locks(step='final').plan_version_id`.
  - Unlocked Team: its Draft lock ID (or `null`), live work items, Buffers, board placements, lane layouts, and capacity inputs. The hash also includes PI objectives, risks, dependencies, current `confidence_votes` tally, `vote_comments`, and Team milestones.
- Any edit to an unlocked Team's plan, vote tally, comment, or Draft lock between preview and confirmation changes `reviewFingerprint`. That causes `POST /api/program-board/start-pi` to return `409 CONFLICT` with a refreshed preview.

---

## 5. Closed-PI Read Models and Dependencies Check

- Closed-PI historical views read a sealed `plan_versions` row (`version_kind = 'pi_close'`) joined with normalized `pi_carry_over_decisions`. Those rows join `destination_pi_id` and `destination_iteration_id` to `pis` and `iterations`. Absence of a carry-over row means `Not decided` (Brief §11.2).
- F012 introduces **zero new npm dependencies**. Existing packages (Next.js 16, React 19, Drizzle ORM `0.45.x`, PGlite `0.5.x`, Zod `4.x`, `@xyflow/react` `12.x`, Node `node:crypto`) cover every requirement.
