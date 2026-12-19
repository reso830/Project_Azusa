# API & Service Contracts: Team Backlog (F008)

**Feature**: F008 — Team Backlog (`008-team-backlog`)  
**Date**: 2026-12-16  
**Conventions**: All JSON responses include `Cache-Control: no-store`. Validation errors return `400 { error: { code: 'VALIDATION_ERROR', message, issues? } }`; missing records return `404 { error: { code: 'NOT_FOUND', message } }`; stale versions/anchors, archived targets, ended/started Sprints, or Closed Sprint moves return `409 { error: { code: 'CONFLICT', message } }`; unavailable DB returns `503 { error: { code: 'DB_UNAVAILABLE', message } }`.

---

## 1. Read Team Backlog

### `GET /api/backlog`

Returns the grouped Team Backlog read model for the selected Team and PI, with optional non-destructive filters and viewer-local date alignment.

#### Query Parameters

| Parameter | Type | Required | Description |
|---|---|---|---|
| `teamId` | UUID string | Yes | Owning Team ID (must exist). |
| `piId` | UUID string | No | Selected PI ID (if provided, must exist and belong to the Team's ART). When omitted, no Sprint sections are returned and Backlog shows fully unscheduled (`pi_id IS NULL, sprint_id IS NULL`) active Team items. |
| `tz` | IANA timezone string | No | Optional validated viewer IANA timezone (e.g. `Asia/Manila`). Server resolves the authoritative timezone as: saved F021 local operator home timezone → validated `tz` → server-local timezone, then derives `today` (`YYYY-MM-DD`) on the server for Ended/Current/Upcoming Sprint classification, Aging, and Missed target. |
| `search` | string | No | Case-insensitive substring match against `work_item_key` (`WI-N`) or `title`. |
| `type` | `'story' \| 'bug'` | No | Filter by work-item type. |
| `featureId` | UUID string \| `'none'` | No | Filter by specific Feature ID or `'none'` for items without a Feature. |
| `ownerId` | UUID string \| `'unassigned'` | No | Filter by Owner Member ID or `'unassigned'`. |
| `stateId` | UUID string | No | Filter by canonical workflow State ID (evaluated across all sections, including Upcoming Sprints and Backlog). |
| `blockedOnly` | `'true' \| 'false'` | No | When `'true'`, return only items with `is_blocked = true`. |

#### Response `200 OK`

```json
{
  "team": { "id": "...", "name": "Palawan", "trainId": "...", "trainName": "Payments ART", "sprintOffsetWorkdays": 0 },
  "pi": { "id": "...", "name": "PI-2027.1", "startDate": "2027-01-04", "endDate": "2027-03-12" },
  "today": "2027-02-08",
  "hasActiveFilters": false,
  "sections": [
    {
      "key": "<iteration-id>",
      "kind": "ended_sprint | current_sprint | upcoming_sprint | backlog",
      "sprintId": "<iteration-id-or-null>",
      "name": "Sprint 2706",
      "scheduledStartDate": "2027-02-01",
      "scheduledEndDate": "2027-02-12",
      "sprintGoal": null,
      "isSprintStarted": false,
      "acceptsIncomingMoves": true,
      "totalCount": 11,
      "totalSp": 55,
      "filteredCount": 11,
      "filteredSp": 55,
      "flags": { "blockedCount": 1, "missedTargetCount": 2, "agingCount": 2 },
      "items": [
        {
          "id": "...",
          "workItemKey": "WI-1",
          "itemType": "story",
          "title": "Default card selection",
          "backlogRank": 1024,
          "mutationVersion": 2,
          "piId": "...",
          "sprintId": "<iteration-id>",
          "sizeSp": 8,
          "commitmentType": "committed",
          "category": { "id": "...", "name": "Feature development", "color": "#2E8B57", "semanticRole": "feature" },
          "feature": { "id": "...", "featureKey": "F-1", "name": "Saved cards", "color": "#4A7FD4", "piId": "..." },
          "state": { "id": "...", "slug": "active", "name": "Active", "stateType": "active", "color": "#2F62C8" },
          "owner": { "id": "...", "fullName": "Andrea Santos", "initials": "AS", "avatarColor": "#2F62C8" },
          "flags": {
            "isBlocked": false,
            "blockedReason": null,
            "aging": { "days": 3, "severity": "amber", "stateName": "Active" },
            "missedTarget": null
          },
          "carryOver": { "isCarriedOver": false, "carriedOverFromSprintId": null, "carriedOverFromSprintName": null },
          "hasFeaturePiMismatch": false
        }
      ]
    }
  ],
  "filterOptions": {
    "features": [{ "id": "...", "featureKey": "F-1", "name": "Saved cards", "color": "#4A7FD4" }],
    "owners": [{ "id": "...", "fullName": "Andrea Santos", "initials": "AS", "avatarColor": "#2F62C8" }],
    "states": [{ "id": "...", "slug": "new", "name": "New", "color": "#8A847C" }]
  }
}
```

#### Error Responses
- `400 VALIDATION_ERROR`: Missing/invalid `teamId`, invalid UUIDs, invalid `tz`, or `piId` belonging to a different ART.
- `404 NOT_FOUND`: `teamId` or `piId` does not exist.
- `503 DB_UNAVAILABLE`: Local database unavailable.

---

## 2. Reorder or Move Work Item in Backlog

### `POST /api/backlog/move`

Atomically updates a work item's `backlog_rank` and/or `sprint_id` within its Team using the shared `applySprintChangeInTx` operation. Used by drag-and-drop, keyboard reordering, `⋯` `Move up`/`Move down`, and the row `⋯` move menu.

**Cross-PI API boundary**: The API permits moving to any active, non-ended, non-started Sprint belonging to the item's active ART (matching `PATCH /api/work-items/[id]`), deriving `pi_id` from the destination Sprint and returning any advisory Feature/PI mismatch warning. The Backlog UI scopes rendered destination sections to the currently selected PI.

#### Request Body

```json
{
  "workItemId": "<uuid>",
  "teamId": "<uuid>",
  "piId": "<selected-pi-uuid-or-null>",
  "tz": "Asia/Manila",
  "expectedMutationVersion": 2,
  "targetSprintId": "<iteration-uuid-or-null>",
  "placement": {
    "mode": "before",
    "anchorItemId": "<uuid>",
    "expectedAnchorMutationVersion": 1
  }
}
```

*(Note: `POST /api/backlog/move` NEVER accepts a client-supplied `today` date. The server always computes `today` via `resolveOperatorToday(tx, tz)` — saved F021 home timezone → validated `tz` → server-local — so a stale overnight browser tab cannot bypass the ended-Sprint check.)*

Allowed `placement` variants (discriminated union):
- `{ "mode": "end" }` — append to bottom of the Team's rank order (used by `⋯` menu moves and drops onto empty/collapsed sections).
- `{ "mode": "before", "anchorItemId": "<uuid>", "expectedAnchorMutationVersion": <non-negative integer> }` — place immediately before `anchorItemId` (`expectedAnchorMutationVersion` **required**).
- `{ "mode": "after", "anchorItemId": "<uuid>", "expectedAnchorMutationVersion": <non-negative integer> }` — place immediately after `anchorItemId` (`expectedAnchorMutationVersion` **required**).

#### Behavioral Rules
1. Acquires Team row lock (`SELECT id FROM teams WHERE id = $teamId FOR UPDATE`) **before** locking target `work_items` row `FOR UPDATE`.
2. Verifies `item.teamId === teamId` (`400 VALIDATION_ERROR` if mismatch), `!item.isRemoved` (`409 CONFLICT`), and `item.mutationVersion === expectedMutationVersion` (`409 CONFLICT` if stale).
3. When `placement.mode` is `'before'` or `'after'`:
   - Rejects `anchorItemId === workItemId` (`400 VALIDATION_ERROR`).
   - Loads `anchor` (`404 NOT_FOUND` if missing/deleted), verifies `anchor.teamId === teamId` (`400 VALIDATION_ERROR`), `!anchor.isRemoved` (`409 CONFLICT`), and `anchor.mutationVersion === expectedAnchorMutationVersion` (`409 CONFLICT` if stale).
   - **Destination-section check**: Verifies `anchor` currently resides in the intended destination section:
     - When `targetSprintId !== null`: `anchor.sprintId === targetSprintId` (`409 CONFLICT` otherwise).
     - When `targetSprintId === null` and `piId` is provided (UUID): `anchor.sprintId === null && (anchor.piId === null || anchor.piId === piId)` (`409 CONFLICT` otherwise).
     - When `targetSprintId === null` and `piId` is omitted or `null` (no-PI view): `anchor.sprintId === null && anchor.piId === null` (matching `GET /api/backlog` with no PI; `409 CONFLICT` otherwise).
   - *Relative-to-anchor concurrency semantics*: Concurrent moves touching disjoint items and anchors in the same section remain valid (relative order to the unchanged anchor is preserved), whereas any concurrent edit or move to either the moved item or the anchor item is rejected with `409 CONFLICT`.
4. If `targetSprintId !== item.sprintId`:
   - Rejects `Closed` items with `409 CONFLICT` (`"Reopen the work item before changing its Sprint."`). *(Same-section rank-only reorder of a Closed item, and within-section reorder inside an Ended or started Sprint, are permitted.)*
   - Invokes shared `applySprintChangeInTx(tx, item, targetSprintId, actor, options)`:
     - Enforces Team-scoped `assertSprintMutableForBacklog(tx, item.teamId, sprintId, options)` on source and target Sprints (`409 CONFLICT` if started for this Team).
     - Moving to a Sprint validates Sprint is active, belongs to an active PI in `item.trainId`, and is **not ended** against server-derived `today` (`scheduledEndDate < today` → `409 CONFLICT`, per `A6`), sets `sprint_id = targetSprintId`, and derives `pi_id = sprint.piId`.
     - Moving to Backlog (`targetSprintId = null`) clears `sprint_id = null` and **preserves `pi_id`** (`A1`).
     - If `item.commitmentType === 'stretch'`, silently resets `commitment_type = 'committed'`, clears `stretch_reason = null`, and writes **one** `work_item_history_events` row whose summary visibly names both the Sprint change and the automatic Stretch → Committed reset (`A2`).
5. Computes new `backlog_rank` from `placement` (rebalancing Team ranks via raw SQL two-phase shift without touching `updated_at` or `mutation_version` on unrelated items when gap `<= 1` or `INT4` overflow is reached).
6. Increments `mutation_version` on the moved item only and commits atomically.

#### Response `200 OK`

```json
{
  "workItem": {
    "id": "...",
    "workItemKey": "WI-4",
    "sprintId": "<target-sprint-id-or-null>",
    "piId": "<derived-or-preserved-pi-id-or-null>",
    "backlogRank": 2048,
    "commitmentType": "committed",
    "mutationVersion": 3
  },
  "stretchWasReset": true,
  "advisoryWarnings": [
    {
      "code": "FEATURE_PI_MISMATCH",
      "message": "Feature F-1 is planned in PI-2027.1."
    }
  ]
}
```

#### Error Responses
- `400 VALIDATION_ERROR`: Invalid payload, self-anchor, `item.teamId !== teamId`, anchor in different Team, or Sprint in different ART.
- `404 NOT_FOUND`: Work item, anchor item, or destination Sprint not found.
- `409 CONFLICT`: Stale `expectedMutationVersion`, stale `expectedAnchorMutationVersion`, wrong-section anchor, item or anchor is `Removed`, Closed item Sprint change blocked, destination Sprint/PI archived, destination Sprint ended (`A6`), or source/destination Sprint started for this Team (`A3`).
- `503 DB_UNAVAILABLE`: Local database unavailable.

---

## 3. Updated Existing F007 Contracts

All F007 Sprint-aware endpoints (`POST /api/work-items`, `PATCH /api/work-items/[id]`, `GET /api/work-items/draft-options`, `GET /api/work-items/[id]`) accept an optional validated viewer timezone (`tz` query parameter or `X-Azusa-Time-Zone` header) and derive `today` on the server through the **same** `resolveOperatorToday(tx, tz)` helper (saved F021 home timezone → validated `tz` → server-local), ensuring reads, pickers, and writes never disagree around midnight. The detail-returning lifecycle POST routes (`close`, `reopen`, `remove`, `restore`, `duplicate`, `change-type`, `move-team`) accept the same timezone and return consistent Sprint picker options after mutation. If both timezone inputs are present they must agree.

### `POST /api/work-items`
- Enforces `assertSprintNotEndedForAssignment` (`409 CONFLICT`) against server-derived `today` when `sprintId` is provided (`A6`).
- Allocates bottom `backlog_rank` via `allocateNextBottomBacklogRank(tx, teamId)` under Team lock (`A4`).

### `PATCH /api/work-items/[id]`
- Acquires Team lock before item lock and revalidates `lockedItem.teamId === lockedTeamId` (`lockItemWithTeamLock`, `409 CONFLICT` on intervening Team transfer) whenever `sprintId` is present in the payload.
- Delegates any actual `sprintId` change through the **exact same** `applySprintChangeInTx` operation (`A2`, `A3`, `A6`, `A7`):
  - Enforces ended-Sprint (`409 CONFLICT` against server-derived `today`) and Team-scoped started-Sprint (`409 CONFLICT`) guards.
  - Preserves existing F007 explicit-PI validation: `{ sprintId: <Sprint in PI-1>, piId: <PI-2> }` is rejected with `400 VALIDATION_ERROR` (`"PI must match the selected Sprint."`); `{ sprintId: null, piId: <different active PI in same ART> }` clears Sprint (resetting Stretch if Sprint was non-null) and applies the explicit active PI; `{ sprintId: null, piId: null }` clears both.
  - Silently resets `stretch → committed`, clears `stretch_reason`, and writes **one** History event whose summary visibly names the Sprint change and Stretch reset (no duplicate History event).
  - If the same `PATCH` changes `sprintId` and simultaneously sends `commitmentType: 'stretch'`, the Stretch reset **wins**.
  - Appends the item to the **bottom** of its Team's rank order via `allocateNextBottomBacklogRank` (`A7`). Selecting the same Sprint changes neither rank nor Stretch.
  - Preserves `piId` when clearing `sprintId` unless explicit `piId` is also included in the payload (preserving F007 FR-002).
  - Unrelated edits to items already in an ended Sprint bypass the ended-Sprint check (`A6`).

### `POST /api/work-items/[id]/move-team`
- Locks both `fromTeamId` and `toTeamId` in ascending `id` order before locking `work_items`.
- When clearing a non-null `sprintId`: explicitly calls **`applySprintChangeInTx(tx, item, null, actor, { ...options, skipHistoryWrite: true })`** to enforce the Team-scoped started-Sprint guard (`409`) and compute the `stretch → committed` + `stretch_reason = null` reset, naming the Stretch reset in the transfer History summary (`A2`), while retaining explicit `piId = null` clearing and `work_item_team_changes`.
- Allocates bottom `backlog_rank` in `toTeamId` (`A4`).

### `GET /api/work-items/draft-options` & `GET /api/work-items/[id]` (`readPickerOptions`)
- Excludes ended Sprints (`scheduledEndDate < server-derived today`) from selectable Sprint picker options (`A6`), while preserving an existing item's own already-assigned ended Sprint as its current value.
