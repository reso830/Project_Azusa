# API Contracts: Plan Versioning and PI Commitment (F012)

**Branch**: `012-plan-versioning-pi-commitment` | **Date**: 2027-01-02 | **Spec**: [spec.md](./spec.md)

All endpoints return JSON with `Cache-Control: no-store`. Every route validates inputs with strict Zod schemas (`400`) and derives `today` server-side via `resolveOperatorToday`. Routes map errors consistently: `400` for validation, `404` for missing records, and `503` when the database is unavailable. Lifecycle, archived, closed-PI, and concurrency conflicts return `409`.

---

## 1. Plan Versions, Historical Viewing, Compare, and Restore (`/api/plan-versions`)

### 1.1 `GET /api/plan-versions?teamId=<uuid>&piId=<uuid>&tz=<iana>`

Returns the version chip summary, grouped version list, and live change count against the active base. This endpoint owns `changeCountSinceBase`. `readBoardInTx` never computes it.

- **Response (`200`)**:
  ```ts
  {
    teamId: string;
    piId: string;
    piLifecycleStatus: 'planning' | 'in_progress' | 'closed';
    piClosedAt: string | null;
    baseVersion: {
      id: string;
      versionKind: 'draft' | 'final' | 'saved';
      versionNumber: number | null;
      label: string; // "Draft", "Final", "v2"
      capturedAt: string;
    } | null;
    changeCountSinceBase: number; // Equals compare(base, live).totalChanges; 0 when no base
    canSaveNew: boolean;          // True if open PI && (no base || changeCountSinceBase > 0)
    canReplaceBase: boolean;      // True if open PI && base?.versionKind === 'saved' && changeCountSinceBase > 0
    saveDisabledReason: string | null;
    hasDraftLock: boolean;
    hasFinalLock: boolean;
    draftNotCaptured: boolean;    // True when Final locked by Start PI without Draft
    versions: Array<{
      id: string;
      versionKind: 'draft' | 'final' | 'saved';
      versionNumber: number | null;
      label: string;
      note: string | null;
      isPiCommitment: boolean;
      capturedAt: string;
      mutationVersion: number;
      canDelete: boolean;         // False for draft, final, or closed PI
      canEditNote: boolean;       // False for closed PI
      canRestore: boolean;        // False for closed PI
    }>;
  }
  ```

### 1.2 `POST /api/plan-versions` — Save as New Version

Creates the next unused monotonic numbered version (`v1`, `v2`, …) from the live Team and PI plan. It sets that version as the live base.

- **Request**: `{ teamId: uuid, piId: uuid, note?: string | null (max 40), tz?: string }`
- **Guards**: Rejects closed PIs (`409`) and archived ARTs, Teams, or PIs (`409`). Also rejects zero tracked changes when a base exists (`409`, `"No changes since <base>"`). Permits the first save when no base exists, including on an empty board (`A3`, `A4`).
- **Response (`201`)**: `{ version, previousBaseLabel: string | null, summary }`.

### 1.3 `PUT /api/plan-versions/[id]` — Replace Numbered Base Version (`Save to vN`)

Atomically replaces an existing `saved` base version's snapshot rows with the live plan and updates `captured_at = now()` (`FR-003`).

- **Request**: `{ teamId: uuid, piId: uuid, expectedMutationVersion: int>=1, confirmed: true, tz?: string }`
- **Guards**: Rejects non-`saved` versions, non-base versions, zero tracked changes, stale `expectedMutationVersion`, archived context, or closed PI (`409`).
- **Response (`200`)**: `{ version, summary }`.

### 1.4 `PATCH /api/plan-versions/[id]/note` — Edit Version Note

Updates `note` (nullable, trimmed, max 40 characters) on any surviving `saved`, `draft`, or `final` version without modifying captured snapshot content (`FR-003`).

- **Request**: `{ note: string | null (max 40), expectedMutationVersion: int>=1 }`
- **Guards**: Rejects tombstoned versions (`404`), `pi_close` (`409`), closed PI (`409`), archived context (`409`), or stale `expectedMutationVersion` (`409`).
- **Response (`200`)**: `{ version }`.

### 1.5 `DELETE /api/plan-versions/[id]` — Tombstone Numbered Version

Soft-deletes a `saved` version after confirmation without reusing its number or modifying live data. If the deleted version was the base, Azusa moves `base_plan_version_id` to the next older surviving version by `captured_at DESC, id DESC`. If none remains, it sets `base_plan_version_id` to `null` (`FR-003`).

- **Request**: `{ confirmed: true, expectedMutationVersion: int>=1 }`
- **Guards**: Rejects `draft`, `final`, and `pi_close` (`409`), closed PI (`409`), archived context (`409`), and stale `expectedMutationVersion` (`409`).
- **Response (`200`)**: `{ deletedVersionId, summary }`.

### 1.6 `GET /api/plan-versions/[id]/board?view=stories|features` — Read-Only Historical Team PI Board

Returns a complete `TeamPiBoardView` hydrated strictly from the specified `PlanVersion`'s snapshot tables, with `readOnly: true` and `viewingVersion` banner metadata (`FR-004`). Never reads mutable live records.

### 1.7 `GET /api/plan-versions/compare?teamId=<uuid>&piId=<uuid>&from=<versionId|live>&to=<versionId|live>&tz=<iana>`

Runs the pure comparison engine (`mode = 'compare'`) between two distinct versions, including `'live'` (`FR-006`). On open PIs, `'live'` reads the live plan. On closed PIs, `'live'` reads the `pi_close` snapshot as `At PI close`.

- **Initial request and empty version list**:
  - `from` and `to` are **both optional** on initial page load.
  - When the request omits both `from` and `to` and zero surviving non-`pi_close` versions exist, the route returns `200` with an empty state. The payload is `{ emptyState: true, teamId, piId, piLifecycleStatus, versions: [], from: null, to: null, summary: null, totalChanges: 0, tabs: null }`.
  - When the request omits both `from` and `to` and at least one version exists, the route resolves the default pair. It picks `Final → live`, or falls back to `Draft` or the latest saved version `→ live`. It returns `emptyState: false` with full comparison data.
  - When the request provides only one of `from` or `to`, the route returns `400`.
  - When the request provides both `from` and `to`, the route rejects `from === to` (`400`). It also rejects tombstoned IDs and IDs from another Team or PI (`404`).
- **Populated response (`200`)**:
  ```ts
  {
    emptyState: false;
    teamId: string;
    piId: string;
    piLifecycleStatus: 'planning' | 'in_progress' | 'closed';
    from: VersionRef;
    to: VersionRef; // label is "Current plan" or "At PI close" when side is live
    versions: VersionPickerItem[];
    summary: {
      fromTotals: { plannedSp: number; forecastSp: number | null; loadPct: number | null; band: LoadBand };
      toTotals: { plannedSp: number; forecastSp: number | null; loadPct: number | null; band: LoadBand };
      plannedSpDelta: number;
      forecastSpDelta: number | null;
      sprints: Array<{
        iterationId: string;
        sprintName: string;
        sprintKind: 'development' | 'ip';
        from: SprintSummarySlice;
        to: SprintSummarySlice;
        plannedSpDelta: number;
        forecastSpDelta: number | null;
        loadPctPointDelta: number | null;
      }>;
    };
    totalChanges: number;
    tabs: {
      workItems: CompareTabResult<WorkItemChangeRow>;
      objectives: CompareTabResult<ObjectiveChangeRow>;
      risks: CompareTabResult<RiskChangeRow>;
      dependencies: CompareTabResult<DependencyChangeRow>;
      capacity: CompareTabResult<CapacityChangeRow>;
    };
  }
  ```
- Each row includes `openMode: 'live_edit' | 'snapshot_readonly' | 'plain_text' | 'capacity_link'`. `GET /api/plan-versions/[id]/records/[kind]/[recordId]` returns the captured read-only dialog payload.

### 1.8 `POST /api/plan-versions/[id]/restore-preview` and `POST /api/plan-versions/[id]/restore`

- **`POST /api/plan-versions/[id]/restore-preview`**: `{ teamId: uuid, piId: uuid, tz?: string }`
  - Computes the live impact preview without writing (`FR-005`, `A2`, `D-1`).
  - Returns `previewFingerprint`, grouped eligible work item changes (`moved`, `restored`, `toBacklog`, `reEstimated`, `commitmentChanged`), and eligible unstarted-Sprint `bufferChanges` (`restored`, `deletedPostVersion`, `skippedHardDeleted`). The response also includes `capacityWarnings`, `protectedItems`, `skippedItems`, and `nonRestoredDifferences`.
- **`POST /api/plan-versions/[id]/restore`**: `{ teamId: uuid, piId: uuid, previewFingerprint: string, confirmed: true, tz?: string }`
  - Runs atomically inside a transaction that locks the Team and PI and checks `previewFingerprint` (`409` with a fresh preview on drift).
  - Auto-saves the pre-restore live plan as `vN+1` and applies eligible unstarted-Sprint work item and layout changes.
  - Updates surviving unstarted Buffers and deletes post-version unstarted Buffers, skipping hard-deleted snapshot Buffers (`D-1`).
  - Recomputes automatic undated external placements (`expected_date IS NULL` and `landing_sprint_manual = false`) and Plan Checks.
  - Updates `team_pi_plan_bases` with `base_plan_version_id = id`, `last_restore_safety_version_id = vN+1`, `last_restore_source_version_id = id`, `last_restore_previous_base_version_id`, `last_restore_deleted_buffer_ids_json`, and `last_restore_post_fingerprint`.
  - Returns `{ safetyVersion, restoredVersion, summary, undoToken: lastRestorePostFingerprint }`.

### 1.9 `POST /api/plan-versions/undo-restore`

- **Request**: `{ teamId: uuid, piId: uuid, safetyVersionId: uuid, expectedPostFingerprint: string, tz?: string }`
- **Guards**:
  - Rejects closed PI or archived context (`409`).
  - Validates that `team_pi_plan_bases.last_restore_safety_version_id === safetyVersionId` (`409` if null or mismatched, including any second Undo attempt).
  - Validates that `expectedPostFingerprint` equals the stored `team_pi_plan_bases.last_restore_post_fingerprint` (`409` if null or mismatched).
  - Recomputes the complete live fingerprint across all restorable work items, Buffers, `board_placements`, and `board_lane_layouts`.
  - Requires `liveFingerprint` to equal the stored `last_restore_post_fingerprint` as well, returning `409` with a fresh Restore preview on drift.
- **Behavior**:
  - Does **not** create a new Plan Version.
  - Restores eligible unstarted-Sprint work items, placements, lane heights, and surviving Buffers from `safetyVersionId`.
  - Recreates **only** the Buffers recorded in `last_restore_deleted_buffer_ids_json` from `safetyVersionId` (`D-1`), preserving their original Buffer IDs and valid associations.
  - Recomputes automatic undated external placements, planned SP, capacity load, and Plan Checks.
  - Restores `base_plan_version_id` to `last_restore_previous_base_version_id` (falling back by `captured_at` if that version was tombstoned).
  - Clears all five `last_restore_*` columns so a second Undo returns `409`.
- **Response (`200`)**: `{ restoredFromSafetyVersionId, summary }`.

---

## 2. Team PI Brief Steps, Locks, Comment Editing, and PI Results (`/api/pi-brief`)

### 2.1 Extended `GET /api/pi-brief?teamId=<uuid>&piId=<uuid>&step=draft|final|results&tz=<iana>`

Extends F011's response with:
- `piLifecycleStatus`: `'planning' | 'in_progress' | 'closed'`, `piStartedAt`, `piClosedAt`.
- `steps`:
  - `draft`: `{ status: 'in_progress' | 'locked' | 'not_captured', lockedAt, lockedBy, versionId }`
  - `final`: `{ status: 'not_started' | 'in_progress' | 'locked', lockedAt, lockedBy, lockOrigin, versionId }`
  - `results`: `{ status: 'unavailable' | 'live' | 'final', opensOnDate: string | null, reasonIfUnavailable: string | null }`
- `activeStep`: resolved step (`draft`, `final`, or `results`).
- `missingForLock`: `{ objectives, features, dependencies, risks, votes }` booleans.
- `changesSinceDraft`: `{ totalCount, newIds, changedIds, removedGroups }` computed in `'changes_since_draft'` mode. It includes Feature `spanStartIndex`, `spanEndIndex`, and `totalSp` changes, plus Capacity Sprints Stretch row changes.
- `liveRisks`: returned alongside locked Final's captured `risks` so locked Final exposes `"Live risks"` while preserving Final-captured risks (`A4`).
- `results`: populated when `activeStep === 'results'`:
  - `objectives`: Final baseline objectives with live `bvActual` (or `bvActualAtClose` on closed PIs).
  - `predictability`: live ratio, band, `scoredCount`, `totalCount`, and `null` (`—`) when unscored or zero committed Planned BV.
  - `features`: Final baseline Features plus every active Team and PI Feature absent from the Final snapshot (`isAdded: true`, `plannedSp: null`). Delivery fields report honest provisional or unavailable values.
  - `carryOver`: read-only unfinished items joined with `pi_carry_over_decisions`. Each item returns `decision` (or `'not_decided'` when no row exists) and destination PI and Sprint names from `pis` and `iterations`.
  - `dependencies`: genuine execution evidence only.
  - `risks`: live or closed outcomes.

### 2.2 `POST /api/pi-brief/locks` — Lock Draft or Final Plan

- **Request**: `{ teamId: uuid, piId: uuid, step: 'draft' | 'final', confirmed: true, lockAnyway?: boolean, tz?: string }`
- **Guards**: Rejects archived context (`409`), closed PIs (`409`), and duplicate locks for that step (`409`). Rejects locking `draft` after `final` is locked (`409`, `"Final plan is already locked."`). Also rejects locking `final` manually before `draft` is locked (`409`).
- **Behavior**: Atomically captures and seals the `draft` or `final` `PlanVersion` and inserts `plan_locks` (`lock_origin = 'brief_manual'`). Updates `team_pi_plan_bases` and returns `{ lock, version, brief }`.

### 2.3 Extended Confidence Vote and Comment Endpoints (`FR-008`)

- `POST /api/pi-brief/confidence-votes` and `POST /api/pi-brief/vote-comments`: accept `step: 'draft' | 'final'`. Both routes return `409` when that step is locked or when the PI is closed. They also return `409` for `draft` after `final` is locked, or for `final` before `draft` is locked. Both keep zero actor columns (`SR-004`).
- `PATCH /api/pi-brief/vote-comments/[id]`: `{ score?: int 1..5 | null, text: string (1..1000), expectedMutationVersion: int>=1 }`. Rejects locked step, Draft after Final lock, closed PI, or stale `expectedMutationVersion` (`409`).
- `DELETE /api/pi-brief/vote-comments/[id]`: `{ confirmed: true, expectedMutationVersion: int>=1 }`. Same guards. Never alters vote tallies.

### 2.4 `PATCH /api/pi-brief/results/objectives/[objectiveId]` — Score Actual BV (`FR-011`, `A5`)

- **Request**: `{ teamId: uuid, piId: uuid, bvActual: int 0..10 | null, expectedMutationVersion: int>=1 }`
- **Guards**: Returns `409` unless Final is locked, PI Results is available, and the PI is open. Also returns `409` if `objectiveId` is absent from the sealed Final snapshot (`plan_version_objectives`).
- **Behavior**: Updates `pi_objectives.bv_actual`, `scored_by` (`null` when `bvActual === null`), and `mutation_version` without touching `plan_version_objectives`.

### 2.5 Existing Brief Write Guards After Final Lock (`A4`)

- `POST`, `PATCH`, and `DELETE /api/pi-brief/objectives*`: return `409` once Final is locked or the PI is closed.
- `POST`, `PATCH`, and `DELETE /api/pi-brief/risks*`: stay open on open PIs, including after Final lock for `"Live risks"` and `PI results`. These routes never mutate `plan_version_risks`, and they return `409` once the PI is closed.

---

## 3. ART-Level Start PI (`/api/program-board/start-pi`)

### 3.1 `GET /api/program-board/start-pi?trainId=<uuid>&piId=<uuid>&tz=<iana>`

Returns the minimal `/program-board` ART PI overview and Start PI review preview (`FR-009`, `A1`).

- **Response (`200`)**:
  ```ts
  {
    train: { id: string; name: string };
    pi: {
      id: string;
      name: string;
      startDate: string;
      endDate: string;
      lifecycleStatus: 'planning' | 'in_progress' | 'closed';
      startedAt: string | null;
      closedAt: string | null;
      firstSprint: { name: string; startDate: string } | null;
    };
    blockingRunningPi: { id: string; name: string } | null;
    canStartPi: boolean;
    startDisabledReason: string | null;
    reviewFingerprint: string; // Covers all locked Final IDs + unlocked Teams' full plan, votes, comments, and Draft lock state
    totalPlanIssues: number;
    unlockedTeamCount: number;
    teams: Array<{
      teamId: string;
      teamName: string;
      finalLockStatus: 'locked' | 'in_progress';
      finalLockedAt: string | null;
      hasDraftLock: boolean;
      plannedSp: number;
      forecastSp: number | null;
      loadPct: number | null;
      loadBand: 'green' | 'amber' | 'red' | 'none';
      planIssueCount: number;
      planIssues: Array<{ kind: string; severity: string; summary: string }>;
    }>;
  }
  ```

### 3.2 `POST /api/program-board/start-pi` — Confirm Start PI

- **Request**: `{ trainId: uuid, piId: uuid, reviewFingerprint: string, confirmed: true, tz?: string }`
- **Guards**: Locks the ART's active `pis` rows. Rejects an archived ART or PI (`409`), or a PI not in `planning` status (`409`). Also rejects another `in_progress` PI on the same ART (`409`) or a stale `reviewFingerprint` (`409` with a fresh preview).
- **Behavior**: Runs atomically across all participating Teams:
  - Preserves locked Final snapshots, and captures and seals Final (`lock_origin = 'start_pi_auto'`) for unlocked active Teams without creating Draft.
  - Inserts one `pi_commitments` row per participating Team and updates auto-locked Teams' `team_pi_plan_bases`.
  - Sets `pis.lifecycle_status = 'in_progress'` with non-null `started_at` and `started_by`.
  - Creates zero `saved` `vN` versions and zero `SprintCommitment` records.
- **Response (`200`)**: `{ pi, commitmentCount: number, commitments: Array<{ teamId, planVersionId, committedAt }> }`.

---

## 4. Extended Existing Read Contracts

### 4.1 `GET /api/pi-board`

Extends `TeamPiBoardView` with:
- `piLifecycleStatus: 'planning' | 'in_progress' | 'closed'`.
- `piClosedAt: string | null`.
- `isEmptyPlan: boolean` (true when zero active scheduled work items and zero reserved Buffers appear on the board).
- Omits `versionSummary` to prevent circular calls during snapshot capture. The board UI fetches chip state from `GET /api/plan-versions`.
- When `piLifecycleStatus === 'closed'`, the route hydrates cards, spans, headers, and `carryOverStrip` from the sealed `pi_close` snapshot. It joins `pi_carry_over_decisions`, `pis`, and `iterations`, and sets `readOnly: true`.

### 4.2 `GET /api/work-items/[id]`

Extends `WorkItemDetail` with `commitmentTrail` (`FR-010`, `D-2`), selected from the **latest immutable `PICommitment` (`committed_at DESC, id DESC`) containing this `work_item_id`**:

```ts
commitmentTrail: {
  hasPiCommitment: boolean;
  trainId: string | null;
  trainName: string | null;       // Captured on pi_commitments at Start PI (rename-safe)
  teamId: string | null;
  teamName: string | null;        // Captured on pi_commitments at Start PI (rename-safe)
  piId: string | null;
  piName: string | null;          // Captured on pi_commitments at Start PI (rename-safe)
  matchesCurrentTeamPi: boolean;  // False when item moved away; UI labels origin clearly
  piCommittedAt: string | null;
  piCommitmentEstimateState: 'none' | 'unestimated' | 'estimated';
  // 'none' -> "—" (no PICommitment contains this item)
  // 'unestimated' -> "Unestimated" (committed with size_sp = null; never backfilled from live estimate)
  // 'estimated' -> "<N> SP" (committed with size_sp = 0 or positive SP)
  piCommitmentSp: number | null;  // Non-null iff piCommitmentEstimateState === 'estimated'
  piCommitmentType: 'committed' | 'stretch' | 'unplanned' | null;
  piCommitmentSprintName: string | null;
  sprintCommitmentStatus: 'unavailable'; // Reserved for F013
  actualStatus: 'unavailable';           // Reserved for F015
}
```
