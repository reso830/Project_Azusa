# API & Service Contracts: Team PI Board & Allocation (F009)

**Feature Branch**: `009-team-pi-board-allocation`  
**Date**: 2026-12-19

All routes below return JSON with `Cache-Control: no-store`, validate inputs strictly via Zod, attribute audit actors via `resolveWorkItemActor` / `resolveActor` (never accepting actor from HTTP body), resolve calendar `today` strictly on the server via `resolveOperatorToday(tx, tz)` (forwarding `?tz=` or `X-Azusa-Time-Zone` from browser clients; never trusting a client-supplied `today` date), and map errors consistently:
- `400 VALIDATION_ERROR`: malformed UUID, unknown fields, out-of-range numbers, invalid enums, or business input validation failure.
- `404 NOT_FOUND`: missing ART, Team, PI, Sprint, Project, Feature, Work Item, or Buffer.
- `409 CONFLICT`: stale `expectedMutationVersion` / `expectedImpactPreviewRevision`, Ended-Sprint assignment/move/Stretch violation, Team-scoped started-Sprint violation, Closed-item Sprint change, archived parent/ART, duplicate key, or reference guard violation.
- `503 DB_UNAVAILABLE`: database lock/unavailable error (via existing `organizationResponse` / `localApiResponse`).

---

## 1. Team PI Board API

For Work Item and Buffer placements, drops and moves, round the pointer's board X to the nearest integer and clamp it to the board before classifying the drop. On the server, reject submitted coordinates if the card extends beyond either outer board edge. Validate the reconstructed board X before any normalization, since a negative column-relative offset can be valid at an interior fence.

### 1.1 `GET /api/pi-board`

Reads the complete Team PI Board view for one Team and PI in either `stories` or `features` mode. Purely read-only (never mutates `board_instances` or `board_placements` on GET).

**Query Parameters**
- `teamId`: UUID (required)
- `piId`: UUID (required)
- `view`: `'stories' | 'features'` (optional, default `'stories'`)
- `tz`: optional validated IANA timezone string (or `X-Azusa-Time-Zone` header)

**Response `200 OK`**
```json
{
  "today": "2027-02-05",
  "timeZone": "Asia/Manila",
  "view": "stories",
  "boardInstanceId": "<uuid | null>",
  "team": { "id": "<uuid>", "name": "Palawan", "trainId": "<uuid>", "trainName": "Payments ART", "sprintOffsetWorkdays": 0 },
  "pi": { "id": "<uuid>", "name": "PI-2027.1", "startDate": "2027-01-04", "endDate": "2027-03-12", "lifecycleStatus": "planning" },
  "sprints": [
    {
      "iterationId": "<uuid>",
      "name": "2706",
      "kind": "development",
      "scheduledStartDate": "2027-02-01",
      "scheduledEndDate": "2027-02-12",
      "isCurrent": true,
      "isEnded": false,
      "isStarted": false,
      "committedBaseSp": 50,
      "bufferSp": 8,
      "stretchSp": 0,
      "plannedSp": 58,
      "forecastSp": 55,
      "load": { "plannedSp": 58, "forecastSp": 55, "loadPct": 105.45, "band": "green" }
    }
  ],
  "/* note */": "`forecastSp` and `load` are nullable (`number | null`, `LoadResult | null`) when the Team has no seed velocity, PI/Sprint override, or rolling history (`m5`); when `forecastSp === null`, Sprint headers render `—` and no Load Plan Check is raised.",
  "lanes": [
    {
      "laneKey": "<projectId | '__team_buffers__'>",
      "projectId": "<uuid | null>",
      "isFallbackBufferLane": false,
      "name": "Saved Payments",
      "color": "#4A7FD4",
      "minHeightPx": 317,
      "savedHeightPx": 340,
      "effectiveHeightPx": 340
    }
  ],
  "categories": [
    { "id": "<uuid>", "name": "Feature development", "shortLabel": "Feature", "color": "#2E8B57", "semanticRole": "feature", "recordStatus": "active" }
  ],
  "features": [
    {
      "id": "<uuid>",
      "featureKey": "F-1",
      "name": "Saved cards",
      "projectId": "<uuid>",
      "colorToken": "sky",
      "status": "in_progress",
      "totalActiveSp": 41,
      "doneSp": 24,
      "inProgressSp": 8,
      "totalActiveStories": 7,
      "doneStories": 4,
      "startSprintIndex": 0,
      "endSprintIndex": 3,
      "isScheduledInPi": true,
      "placementY": 16
    }
  ],
  "unscheduledFeatureCount": 1,
  "workItems": [
    {
      "id": "<uuid>",
      "workItemKey": "WI-14",
      "itemType": "story",
      "title": "Inline payment step",
      "projectId": "<uuid>",
      "sprintId": "<uuid>",
      "sprintIndex": 2,
      "featureId": "<uuid | null>",
      "featureKey": "F-3",
      "featureName": "One-page checkout",
      "featureColorToken": "sand",
      "categoryId": "<uuid>",
      "categoryColor": "#2E8B57",
      "categoryName": "Feature development",
      "sizeSp": 13,
      "commitmentType": "committed",
      "stateId": "<uuid>",
      "stateName": "Active",
      "stateType": "active",
      "isClosed": false,
      "isBlocked": true,
      "blockedReason": "waiting on 3DS sandbox access",
      "owner": { "id": "<uuid>", "fullName": "Carlo Reyes", "initials": "CR", "avatarColor": "#7A4CC2" },
      "taskProgress": null,
      "mutationVersion": 3,
      "placement": { "visualLaneKey": "<projectId>", "xPx": 20, "yPx": 25, "boardXPx": 1080, "isAutoPlaced": false }
    }
  ],
  "buffers": [
    {
      "id": "<uuid>",
      "teamId": "<uuid>",
      "iterationId": "<uuid>",
      "sprintIndex": 3,
      "categoryId": "<uuid>",
      "categoryName": "SW maintenance",
      "categoryShortLabel": "Bugs",
      "categoryColor": "#C93A3A",
      "holder": { "id": "<uuid>", "fullName": "Hana Villanueva", "initials": "HV", "avatarColor": "#5F6F86", "recordStatus": "active" },
      "sizeSp": 8,
      "title": "Bugfix buffer",
      "note": "Triage reserve",
      "status": "reserved",
      "mutationVersion": 1,
      "placement": { "visualLaneKey": "<projectId>", "xPx": 30, "yPx": 27, "boardXPx": 1620, "isAutoPlaced": false }
    }
  ],
  "members": [
    { "id": "<uuid>", "fullName": "Andrea Santos", "initials": "AS", "avatarColor": "#2F62C8", "recordStatus": "active" }
  ],
  "planChecks": [
    {
      "kind": "load",
      "sprintId": "<uuid>",
      "sprintIndex": 4,
      "sprintName": "2710 · IP",
      "severity": "underutilized",
      "loadPct": 72,
      "message": "2710 · IP is underutilized at 72% of capacity (below 85%)."
    }
  ]
}
```

**Errors**: `400` invalid query, `404` Team or PI missing, `409` Team and PI belong to different ARTs, `503` DB unavailable.

---

### 1.2 `PUT /api/pi-board/placement`

Persists layout-only repositioning (same-Sprint Story/Bug drag, same-Sprint Buffer drag including presentation-only Project lane change `A1`, or vertical-only Feature bar drag in `features` view `A4`). Never mutates Work Item scheduling, Stretch, Backlog rank, or Buffer Sprint. Inside the same transaction, materializes any currently unplaced cards/bars on that board instance before saving the moved subject (`M1`, see `data-model.md §3.1`).

**Request Body** (`xPx` is relative to the owning Sprint column's left edge per `M3`; `0` for Feature bars)
```json
{
  "teamId": "<uuid>",
  "piId": "<uuid>",
  "view": "stories",
  "subjectType": "work_item",
  "subjectId": "<uuid>",
  "visualLaneKey": "<projectId>",
  "xPx": 60,
  "yPx": 44
}
```
- When `subjectType === 'work_item'`: `visualLaneKey` MUST equal the item's `projectId` (`409` otherwise); server runs pure geometry (`classifyBoardGeometryX` on `sprintIndex * 530 + xPx`, without Ended-Sprint rules per `M2`) and verifies the coordinates stay in the item's current Sprint and commitment geometry (`409` if caller attempts a Sprint/Stretch change through layout-only endpoint; Stretch items in the PI's final Sprint stay valid inside the column).
- When `subjectType === 'buffer'`: `visualLaneKey` MUST match an active swimlane on that Team's PI board (a Project participating in that Team, or `'__team_buffers__'` when the Team has 0 Project lanes; `409 CONFLICT` if another Team's Project ID is passed); `classifyBoardGeometryX` MUST keep the Buffer inside its current Sprint (`409` otherwise).
- When `subjectType === 'feature'`: `view` MUST be `'features'`; `visualLaneKey` MUST equal the Feature's `projectId`; `xPx` is stored as `0` (horizontal span is derived).

**Response `200 OK`**: `{ "placement": { "boardInstanceId", "subjectType", "subjectId", "visualLaneKey", "xPx", "yPx" } }`

---

### 1.3 `PUT /api/pi-board/lanes`

Persists operator-resized lane height for a `(view, teamId, piId)` board instance (also materializing unplaced cards in the same transaction on first write per `M1`).

**Request Body**
```json
{
  "teamId": "<uuid>",
  "piId": "<uuid>",
  "view": "stories",
  "laneKey": "<projectId | '__team_buffers__'>",
  "heightPx": 420
}
```
- Server validates `heightPx` (`120..10000`) and active Team/PI in the same ART. A Project ID must reference an active Project in that ART. Only the Stories view accepts `__team_buffers__`, and only while the fallback lane is present. Upsert `board_lane_layouts` and return `{ "laneLayout": { "boardInstanceId", "laneKey", "heightPx" } }`.

---

### 1.4 `POST /api/pi-board/drop`

Atomic board-drop transaction for Work Item Sprint changes, Stretch creation, and Stretch re-commitment (`FR-007`, Brief §17.3, `A5`).

**Request Body** (`xPx` is relative to `targetSprintId`'s column left edge per `M3`)
```json
{
  "teamId": "<uuid>",
  "piId": "<uuid>",
  "workItemId": "<uuid>",
  "expectedMutationVersion": 3,
  "action": "move",
  "targetSprintId": "<uuid>",
  "xPx": 282,
  "yPx": 170
}
```
- `action`: `'move' | 'make_stretch' | 'commit'`
- Optional `X-Azusa-Time-Zone` header / `?tz=` for `resolveOperatorToday`.
- **Server-side enforcement (all in one transaction)**:
  1. Locks `work_items` row (`FOR UPDATE`), verifies ownership (`teamId`), `!isRemoved`, and `expectedMutationVersion` (`409` on stale version).
  2. Rejects `Closed` items (`409`: `"Reopen the work item before changing its Sprint."`).
  3. Validates `targetSprintId` belongs to `piId` and is active (`400`/`404`/`409`).
  4. **Server-side geometry verification (`m1`, `Codex Major #3`, Pass 2 New #1)**: Computes `boardX = targetSprintIndex * 530 + xPx` and runs pure `classifyBoardGeometryX(boardX, sprints.length, 'work_item')`. Rejects with `400 VALIDATION_ERROR` if submitted coordinates do not match `targetSprintId` and `action` (`move` and `commit` require `isStretch === false` in `targetSprintIndex` — client normalizes disallowed-fence fallbacks via `normalizeCommittedColumnX` into `[0, 298]` before preview and submission; `make_stretch` requires `isStretch === true` in `targetSprintIndex`).
  5. Calls extended `applySprintChangeInTx`:
     - `move`: Enforces Ended-Sprint destination guard (`409`), Team-scoped started-Sprint guard on source & destination (`409`), resets Stretch → Committed, clears `stretch_reason`, derives `piId`, writes one History event. Ordinary moves **out** of an Ended Sprint into an eligible active Sprint are permitted (`A5`).
     - `make_stretch`: Validates **source Sprint** (if assigned) is NOT Ended (`409`, `A5`), `targetSprintId` is NOT Ended, NOT started, NOT the PI's final active Sprint, and the immediately following active Sprint in `piId` is NOT Ended (`409`); if `targetSprintId !== item.sprintId`, also checks source started-Sprint guard, derives `piId`, clears prior `stretch_reason`, sets `commitment_type = 'stretch'`, and writes **one** coherent History event; if same Sprint, sets `commitment_type = 'stretch'`, clears stale `stretch_reason`, and writes one History event.
     - `commit`: Validates `targetSprintId === item.sprintId`, Sprint not started, sets `commitment_type = 'committed'` and `stretch_reason = null`, writes one History event.
  6. Preserves `work_items.backlog_rank` untouched.
  7. Materializes unplaced cards on the board (`M1`) and upserts `board_placements` (`visualLaneKey = item.projectId`, column-relative `xPx`, `yPx`) in `team_pi_stories`.

**Response `200 OK`** *(UI immediately refetches `GET /api/pi-board` to refresh Sprint headers, edge gauges, and Plan Checks authoritatively)*:
```json
{
  "workItem": { "id": "<uuid>", "sprintId": "<uuid>", "piId": "<uuid>", "commitmentType": "committed", "mutationVersion": 4 },
  "placement": { "visualLaneKey": "<projectId>", "xPx": 282, "yPx": 170 },
  "advisoryWarnings": []
}
```

---

## 2. PI-Planned Buffer API (`A1`, `A5`)

### 2.1 `POST /api/pi-board/buffers`

On create and edit, trim `note` and normalize blank text to `null`. Omitting `note` on PATCH preserves the current value.

Creates a PI-planned Buffer and optional initial presentation-only `BoardPlacement`.

**Request Body**
```json
{
  "teamId": "<uuid>",
  "piId": "<uuid>",
  "iterationId": "<uuid>",
  "categoryId": "<uuid>",
  "holderMemberId": "<uuid>",
  "sizeSp": 8,
  "title": "Bugfix buffer",
  "note": "Triage reserve",
  "visualLaneKey": "<projectId>"
}
```
- **Validation**: Active ART/Team/PI/Sprint; `iterationId` belongs to `piId` and is **not Ended** (`409`) and **not started** (`409`); `categoryId` is active `development` category in ART (`400`/`409` if overhead or archived); Optional `holderMemberId` accepts null for Unassigned. A non-null holder is an active Member assigned to `teamId`; `sizeSp` integer `1..1000`; `title` trimmed nonblank (max 160); `note` optional (max 2000); `visualLaneKey` optional — when supplied, MUST match one of the Team's active board swimlanes (or `'__team_buffers__'` when the Team has 0 Project lanes; `409 CONFLICT` if another Team's Project ID is supplied), stored only in `board_placements`, never on `buffers`.
- **Response `201 Created`**: `{ "buffer": { ... }, "placement": { ... } | null }`

### 2.2 `PATCH /api/pi-board/buffers/[id]`

Edits non-Sprint Buffer metadata (`categoryId`, `holderMemberId`, `sizeSp`, `title`, `note`) with **required** `expectedMutationVersion` optimistic lock (`409` on mismatch). Strictly rejects `iterationId` (`400 VALIDATION_ERROR`: all Buffer Sprint changes MUST go through the confirmed atomic `POST /api/pi-board/buffers/[id]/move` endpoint per `A5` / Codex Major #2). Omit holderMemberId to preserve the holder or send null to clear it. Increments `buffers.mutation_version` on every successful update.
- **Response `200 OK`**: `{ "buffer": { ... } }`

### 2.3 `POST /api/pi-board/buffers/[id]/move`

Atomic board-confirmed cross-Sprint Buffer move (`A5`).

**Request Body** (`xPx` is relative to `targetIterationId`'s column left edge per `M3`)
```json
{
  "teamId": "<uuid>",
  "piId": "<uuid>",
  "expectedMutationVersion": 1,
  "targetIterationId": "<uuid>",
  "visualLaneKey": "<projectId>",
  "xPx": 32,
  "yPx": 25
}
```
- Enforces required `expectedMutationVersion` (`409`), `status !== 'released'` (`409`), `visualLaneKey` matching an active swimlane on that Team's PI board (or `'__team_buffers__'` when 0 Project lanes exist; `409` otherwise), server-side geometry check confirming `xPx` lands cleanly in `targetIterationId` as non-Stretch (`400` on mismatch), source/destination Team-scoped started-Sprint guards (`409`), and destination Ended-Sprint guard (`409`: Buffers may move **out** of an Ended Sprint, never **into** one).
- Updates `buffers.iteration_id`, increments `buffers.mutation_version`, materializes unplaced board cards (`M1`), and upserts `board_placements` (`visualLaneKey`, column-relative `xPx`, `yPx`) in one transaction.
- **Response `200 OK`**: `{ "buffer": { ... }, "placement": { ... } }`

### 2.4 `DELETE /api/pi-board/buffers/[id]?expectedMutationVersion=<int>`

Deletes a mistakenly planned Buffer (`status === 'reserved'`) and removes its `board_placements` rows atomically. **Requires** `expectedMutationVersion` query param (`400 VALIDATION_ERROR` if missing; `409 CONFLICT` on version mismatch or if already released/committed in future features).
- **Response `200 OK`**: `{ "deletedId": "<uuid>" }`

---

## 3. Capacity Planner API Updates (`A2`)

### 3.1 `GET /api/capacity?teamId=<uuid>&piId=<uuid>&tz=<iana>`

**Existing contract extended backward-compatibly**:
- Uses `resolveOperatorToday(tx, tz)` for `today`.
- Populates `plannedSpByIteration` and `plannedSpByCategoryAndIteration` from `readTeamPiPlannedSp(tx, teamId, activeSprintIds)` (active non-`Removed` `work_items` + `reserved` `buffers`).
- Existing `TeamPiCapacityView` fields now return live values instead of `null`:
  - `kpi.plannedSp`: total PI planned SP (integer `>= 0`).
  - `kpi.plannedSpStatus`: `'available'`.
  - `iterations[].plannedSp` & `iterations[].load`: live Sprint planned SP and `{ plannedSp, forecastSp, loadPct, band }` via F004 `calculateLoad`.
  - `allocation.rows[].piPlannedSp` & `allocation.rows[].byIteration[].plannedSp` / `.load`: live category planned SP vs. category budget.
  - `allocation.archivedPlannedCategories`: optional read-only rows for any **archived** development category carrying Planned SP in the selected PI (rendered outside the editable 100% total so rows reconcile visibly with the `Planned SP` footer per `m6`).

### 3.2 `PATCH /api/capacity/team-settings` (Existing — Reused Unchanged)

- Called by Board 3's title-row **Deduction mode** segmented switch with `{ "teamId": "<uuid>", "deductionMode": "fixed_hours" | "percent" }`.
- Updates only `teams.deduction_mode`; leaves `overhead_deductions` and `team_overhead_defaults` completely untouched (`A2`).

---

## 4. Feature Page, Impact Preview & Discussion API (`A3`)

### 4.1 `GET /api/registry/features/[id]/page`

Returns the complete Board `5w-f` Feature Page read model. Accepts optional `?tz=` / `X-Azusa-Time-Zone` header.

**Response `200 OK`**
```json
{
  "today": "2027-02-05",
  "feature": { "...FeatureDetail (existing F006 fields)...", "artName": "Payments ART" },
  "status": "in_progress",
  "progress": {
    "totalSp": 48,
    "doneSp": 8,
    "inProgressSp": 13,
    "notStartedSp": 27,
    "totalStories": 6,
    "doneStories": 1,
    "inProgressStories": 1,
    "sprintTiles": [
      { "iterationId": "<uuid>", "name": "2706", "kind": "development", "isCurrent": true, "sp": 21, "storyCount": 2 }
    ]
  },
  "stories": [
    {
      "id": "<uuid>",
      "workItemKey": "WI-14",
      "itemType": "story",
      "title": "Inline payment step",
      "sprintId": "<uuid | null>",
      "sprintName": "2706",
      "piId": "<uuid | null>",
      "piName": "PI-2027.1",
      "hasPiMismatch": false,
      "sizeSp": 13,
      "stateName": "Active",
      "stateType": "active",
      "stateColor": "#2F62C8",
      "owner": { "id": "<uuid>", "fullName": "Carlo Reyes", "initials": "CR", "avatarColor": "#7A4CC2" }
    }
  ],
  "comments": [
    { "id": "<uuid>", "body": "PSP review added integration work.", "authorName": "Sam Morales", "authorInitials": "SM", "authorAvatarColor": "#1A1B22", "createdBy": "local:sm", "createdAt": "2027-02-03T09:15:00.000Z" }
  ],
  "history": [
    { "id": "<string>", "source": "work_item_state_change", "eventType": "state_changed", "summary": "moved WI-14 Inline payment step to Active.", "actor": "local:sm", "actorName": "Sam Morales", "recordedAt": "2027-02-08T10:00:00.000Z" }
  ],
  "pickerOptions": {
    "projects": [],
    "teams": [],
    "pis": []
  }
}
```

### 4.2 `GET /api/registry/features/[id]/impact`

Computes exact bulk-change impact and a deterministic transactional `previewRevision` before confirming **Change project** or **Move to another PI** (`A3`, Brief §17.5, Codex Major #1, `m3`).

**Query Parameters**: optional `projectId` (UUID) and/or `piId` (UUID) (at least one required).

**Response `200 OK`**
```json
{
  "featureId": "<uuid>",
  "featureKey": "F-3",
  "previewRevision": "<sha256-hex>",
  "projectChange": {
    "fromProjectId": "<uuid>",
    "fromProjectName": "Checkout Revamp",
    "toProjectId": "<uuid>",
    "toProjectName": "Saved Payments",
    "affectedWorkItemCount": 6,
    "activeAffectedWorkItemCount": 5,
    "removedAffectedWorkItemCount": 1,
    "boardPlacementResetCount": 4,
    "sampleItems": [{ "id": "<uuid>", "workItemKey": "WI-14", "title": "Inline payment step", "isRemoved": false }]
  },
  "piChange": {
    "fromPiId": "<uuid>",
    "fromPiName": "PI-2027.1",
    "toPiId": "<uuid>",
    "toPiName": "PI-2027.2",
    "mismatchedWorkItemCount": 5,
    "sampleItems": [{ "id": "<uuid>", "workItemKey": "WI-14", "title": "Inline payment step", "sprintName": "2706", "piName": "PI-2027.1" }]
  }
}
```
- `projectChange.affectedWorkItemCount` counts **all** child `work_items` where `feature_id = id AND project_id <> toProjectId` (including `Removed` items reconciled by `reconcileFeatureWorkItems`, broken down into `activeAffectedWorkItemCount` and `removedAffectedWorkItemCount`).
- `piChange.mismatchedWorkItemCount` counts **all** active non-`Removed` child `work_items` where `item.pi_id IS NOT NULL AND item.pi_id <> toPiId` (covering both Sprint-scheduled Stories AND PI-only unscheduled Stories created via `+ Story`).
- `previewRevision` is computed deterministically (SHA-256) over `(feature.id, feature.projectId, feature.piId, feature.updatedAt)` plus the sorted list of all child `work_items` `(id, projectId, piId, sprintId, isRemoved, mutationVersion)` AND the sorted list of all matching `board_placements` rows `(id, boardInstanceId, subjectType, subjectId, visualLaneKey, xPx, yPx, updatedAt)` so concurrent card drags between preview and confirm are caught (`409 CONFLICT`).

### 4.3 `PATCH /api/registry/features/[id]` (Existing Route Adapter Updated — Backward-Compatible)

- Accepts existing `UpdateFeatureSchema` fields plus optional `expectedImpactPreviewRevision?: string` (SHA-256 hex string from `GET .../impact`; excluded from `hasChanges` refinement so a body containing only `expectedImpactPreviewRevision` with no Feature field returns `400 VALIDATION_ERROR`). Both `/features/[id]` and `FeatureDetailModal` ALWAYS fetch `/impact` and submit `expectedImpactPreviewRevision` on Project/PI changes (even when affected counts are `0`), while legacy F006/F007 callers omitting it continue working unchanged.
- Route handler calls `updateFeatureWithImpact(...)` (while `updateFeature(...)` continues returning `Promise<FeatureDetail>` for existing internal/test callers). Under the transaction lock (`features FOR UPDATE` + child `work_items ORDER BY id ASC FOR UPDATE`):
  - If `expectedImpactPreviewRevision` is supplied and differs from the freshly recomputed revision, returns `409 CONFLICT` (`"Feature or associated work items changed since preview. Review the updated impact before confirming."`).
  - When `projectId` changes: atomically updates `features.project_id`, calls `reconcileFeatureWorkItems` (moving all child items including `Removed`), calls `invalidateWorkItemBoardPlacementsInTx` + `invalidateFeatureBoardPlacementsInTx`, and writes a `'project_changed'` row to `feature_history_events`.
  - When `piId` changes: updates `features.pi_id` only (NEVER modifies child `work_items.sprint_id`, `work_items.pi_id`, or `board_placements`), writes a `'pi_changed'` row to `feature_history_events`, and returns advisory `mismatchedPiWorkItemCount` (counted by `item.pi_id`) in `impactSummary`.
  - Records `'target_date_changed'` / `'team_changed'` / `'details_updated'` in `feature_history_events` when those fields change.
- **Route Adapter (`src/app/api/registry/features/[id]/route.ts`)**: Update handler to return `{ feature, impactSummary }` directly as sibling top-level properties (instead of wrapping the entire service result under `feature`).
- **Response `200 OK`**: `{ "feature": { ...FeatureDetail }, "impactSummary": { "movedWorkItemCount": 6, "resetPlacementCount": 4, "mismatchedPiWorkItemCount": 0 } }`

### 4.4 `POST /api/registry/features/[id]/comments`

Creates a persistent Feature Discussion comment (`A3`).

**Request Body**: `{ "body": "PSP review added integration scope." }` (trimmed nonblank, `1..4000` chars).  
**Response `201 Created`**: `{ "comment": { "id", "body", "authorName", "authorInitials", "authorAvatarColor", "createdBy", "createdAt" } }`
