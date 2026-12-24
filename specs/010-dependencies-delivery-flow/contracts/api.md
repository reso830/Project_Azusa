# API & Service Contracts: Dependencies & Delivery Flow (F010)

**Feature Branch**: `010-dependencies-delivery-flow`  
**Date**: 2026-12-22

All routes below return JSON with `Cache-Control: no-store`, validate inputs strictly via Zod, attribute audit actors via `resolveWorkItemActor` / `resolveActor` (never accepting actor from HTTP body), resolve calendar `today` strictly on the server via `resolveOperatorToday(tx, tz)` (forwarding `?tz=` or `X-Azusa-Time-Zone` from browser clients), and map errors consistently:
- `400 VALIDATION_ERROR`: malformed UUID, unknown fields, blank required strings, invalid ISO date, self-dependency (`fromWorkItemId === toWorkItemId`), `piId`/`landingSprintId` belonging to a different ART than `trainId`, invalid enum, or `Features`-view External lane resize request.
- `404 NOT_FOUND`: missing work item, dependency, external dependency, ART, Team, PI, or Sprint.
- `409 CONFLICT`: duplicate directed dependency, cycle-creating dependency (`CYCLE_DETECTED`), stale `expectedMutationVersion`, stale/mismatched `expectedLinkedWorkItemIds` on Delete, cross-ART work-item link creation (`workItem.trainId !== externalDependency.trainId`), archived ART/PI/Sprint, `Removed` work item on link creation, cross-Sprint placement write (`iterationId !== landingSprintId`), direct placement write on a non-draggable cross-Team mirror, or ART/Sprint deletion blocked by external dependency references.
- `503 DB_UNAVAILABLE`: database lock/unavailable error (via `organizationResponse`).

---

## 1. Internal Dependencies API

### 1.1 `POST /api/dependencies`

Creates a canonical directed internal dependency (`fromWorkItemId → toWorkItemId`). Used identically by Work Item `+ Add link` and Team PI Board `Add dependency?` confirmation.

**Request Body**
```json
{
  "fromWorkItemId": "<uuid>",
  "toWorkItemId": "<uuid>",
  "name": "Optional custom name (max 160 chars) | null",
  "note": "Optional context (max 2000 chars) | null"
}
```

**Validation & Rules**
- Acquires transaction advisory lock `pg_advisory_xact_lock(hashtext('azusa:dependencies:graph'))`.
- Rejects `fromWorkItemId === toWorkItemId` (`400`), missing endpoints (`404`), `Removed` endpoint (`409`), duplicate pair (`409`), or cycle-creating edge including retained edges on `Removed` work items (`409` with cycle path explanation).
- Appends `'dependency_added'` entries to `work_item_history_events` on both endpoints.

**Response `201 Created`**
```json
{
  "dependency": {
    "id": "<uuid>",
    "fromWorkItemId": "<uuid>",
    "toWorkItemId": "<uuid>",
    "name": null,
    "displayName": "WI-12 Payment API integration",
    "note": null,
    "scope": "same_feature | cross_feature | cross_project | cross_team | cross_art",
    "timingStatus": "on_time | same_sprint | late | not_evaluable",
    "createdAt": "2027-02-05T10:00:00.000Z",
    "updatedAt": "2027-02-05T10:00:00.000Z"
  }
}
```

### 1.2 `PATCH /api/dependencies/[id]`

Updates optional `name` and/or `note` on an existing internal dependency. Does **not** alter endpoints or direction.

**Request Body**
```json
{
  "name": "Merchant certificates API | null",
  "note": "Needed before checkout integration | null"
}
```

**Response `200 OK`**: `{ "dependency": { ... } }`

### 1.3 `DELETE /api/dependencies/[id]`

Deletes the canonical internal dependency relationship from both endpoints and records `'dependency_removed'` (`reason: 'removed'`) in `work_item_history_events` on both work items.

**Response `200 OK`**
```json
{ "deletedId": "<uuid>" }
```

### 1.4 `GET /api/dependencies/candidates`

Searches eligible active Stories and Bugs across all Teams and ARTs for the Work Item **Add dependency** dialog.

**Query Parameters**
- `workItemId`: UUID of the item being edited (required; excluded from results)
- `direction`: `'needs' | 'needed_by'` (required; used to flag already-linked items and compute live advisory timing conflict preview)
- `q`: optional search string matching `work_item_key` (case-insensitive) or `title` (case-insensitive substring)
- `limit`: optional integer `1..50` (default `20`)
- `tz`: optional validated IANA timezone

**Response `200 OK`**
```json
{
  "candidates": [
    {
      "id": "<uuid>",
      "workItemKey": "WI-52",
      "itemType": "story",
      "title": "Merchant certificates",
      "trainId": "<uuid>",
      "trainName": "Payments ART",
      "teamId": "<uuid>",
      "teamName": "Bohol",
      "sprintId": "<uuid | null>",
      "sprintName": "2710 · IP",
      "stateName": "New",
      "alreadyLinked": false,
      "wouldCreateCycle": false,
      "timingPreview": "late",
      "timingAdvisory": "WI-80 (2708) depends on WI-52, which is delivered in a later Sprint (2710 · IP)."
    }
  ]
}
```
- Excludes `Removed` work items and `workItemId` itself.
- Marks items that are already linked in the chosen direction (`alreadyLinked: true`) or would create a cycle (`wouldCreateCycle: true`) so the dialog disables/explains them cleanly while the server still enforces both rules on `POST /api/dependencies`.

---

## 2. External Dependencies API (`A2`, `A5`, `OD1`, `OD2`, `OD3`)

### 2.1 `GET /api/external-dependencies`

Lists ART-scoped `ExternalDependency` records for search/reuse in **Add dependency** (`Type = External`). Includes records with zero active links so unlinked records remain reusable within the ART (`OD1`).

**Query Parameters**
- `trainId`: UUID (required)
- `q`: optional search string matching `title` or `provider` (case-insensitive)
- `workItemId`: optional UUID (marks `alreadyLinked: true` for records already linked to this item)
- `tz`: optional validated IANA timezone

**Response `200 OK`**
```json
{
  "externalDependencies": [
    {
      "id": "<uuid>",
      "trainId": "<uuid>",
      "title": "3DS sandbox access",
      "provider": "Acquirer",
      "contact": "sandbox-ops@acquirer.example",
      "expectedDate": "2027-02-19",
      "landingSprintId": "<uuid | null>",
      "landingSprintName": "2706",
      "status": "upcoming",
      "calendarStatus": { "state": "upcoming", "tone": "amber", "label": "Due Feb 19" },
      "note": "Waiting for merchant test credentials",
      "mutationVersion": 1,
      "linkedWorkItems": [
        { "id": "<uuid>", "workItemKey": "WI-71", "title": "Inline payment step", "teamId": "<uuid>", "teamName": "Palawan", "sprintName": "2706", "isRemoved": false }
      ],
      "alreadyLinked": false
    }
  ]
}
```

### 2.2 `POST /api/external-dependencies`

Creates a new ART-scoped `ExternalDependency` and links it to initial consuming work items in the same transaction. Used by both Work Item `+ Add link → External` and Team PI Board `+ Work item → External dependency` (`AddDependencyDialog` in External mode `OD1`).

**Request Body**
```json
{
  "trainId": "<uuid>",
  "piId": "<uuid | null>",
  "boardTeamId": "<uuid | null>",
  "title": "3DS sandbox access",
  "provider": "Acquirer",
  "contact": "sandbox-ops@acquirer.example | null",
  "expectedDate": "2027-02-19 | null",
  "landingSprintId": "<uuid | null>",
  "note": "Optional note | null",
  "workItemIds": ["<uuid>"]
}
```

**Validation & Rules (`A5`, `OD1`, `OD2`)**
- `trainId`: must exist (`404`) and be active (`409`).
- `title`, `provider`: required non-blank strings (`400`).
- `piId` (optional): if provided, must exist (`404`), belong to `trainId` (`400 VALIDATION_ERROR`), and be active (`409`).
- `landingSprintId` (optional): if provided, must exist (`404`), belong to a PI of `trainId` (`400 VALIDATION_ERROR`), and be active (`409`).
- `boardTeamId` (optional — always supplied when created from the Team PI Board `+ Work item → External dependency` `OD1`): must exist (`404`), belong to `trainId` (`400`), and be active (`409`); **requires `workItemIds.length >= 1`** (`400 VALIDATION_ERROR` if empty) and verifies at least one (and all) selected board consumers belong to `boardTeamId` (`400 VALIDATION_ERROR` if outside `boardTeamId`).
- `workItemIds` (optional array, default `[]` for non-board calls; always includes current work item from Work Item views): deduplicated; each item must exist (`404`), must NOT be `Removed` (`409`), and MUST satisfy **`workItem.trainId === trainId` (`409 CONFLICT`)** (`OD2`).
- If `landingSprintId` is omitted/null and `expectedDate` is provided, auto-initializes `landingSprintId` using `deriveInitialLandingSprintId(expectedDate, piSprints)` against the explicit `piId` (or the first linked work item's PI). If `expectedDate` falls outside that PI, leaves `landingSprintId = null`.
- Creates `work_item_external_dependencies` rows and appends `'external_dependency_linked'` history on each linked item.

**Response `201 Created`**: `{ "externalDependency": { ... } }`

### 2.3 `PATCH /api/external-dependencies/[id]`

Updates fields on an existing canonical `ExternalDependency` (shared Edit External Dependency modal, including `status: 'upcoming' | 'arrived'`).

**Request Body**
```json
{
  "expectedMutationVersion": 1,
  "title": "3DS sandbox access",
  "provider": "Acquirer",
  "contact": null,
  "expectedDate": "2027-02-26",
  "landingSprintId": "<uuid | null>",
  "status": "arrived",
  "note": "Credentials received"
}
```

**Rules (`A2`, `A5`, `OD2`, `OD3`)**
- Requires `expectedMutationVersion`; returns `409 CONFLICT` on mismatch.
- If `landingSprintId` is changed to non-null, verifies Sprint exists (`404`), belongs to a PI of `externalDependency.trainId` (`400 VALIDATION_ERROR`), and is active (`409 CONFLICT`).
- Changing `expectedDate` NEVER silently overwrites `landingSprintId`, and changing `landingSprintId` NEVER silently overwrites `expectedDate`.
- If `landingSprintId` changes, calls `invalidateExternalDependencyBoardPlacementsInTx(tx, [id])`.
- Changing `status` to `'arrived'` NEVER mutates any linked work item's `state_id` or `is_blocked`.
- Increments `mutation_version`.

**Response `200 OK`**: `{ "externalDependency": { ... } }`

### 2.4 `POST /api/external-dependencies/[id]/links`

Links an existing ART-scoped `ExternalDependency` to a work item (used by Work Item `+ Add link → External` reuse and Team PI Board drawing from an outside-Azusa tracker to a card `A4`).

**Request Body**
```json
{ "workItemId": "<uuid>" }
```

**Rules (`OD2`, Association Versioning)**
- Locks the `external_dependencies` row first.
- Rejects missing records (`404`), `Removed` work item (`409`), duplicate association (`409`), or cross-ART mismatch (`workItem.trainId !== externalDependency.trainId` → **`409 CONFLICT`** — pinned single error code).
- Inserts `work_item_external_dependencies`, **increments `external_dependencies.mutation_version`**, and appends `'external_dependency_linked'` to `work_item_history_events`.

**Response `201 Created`**: `{ "externalDependency": { ... } }`

### 2.5 `DELETE /api/external-dependencies/[id]/links/[workItemId]`

Unlinks one work item from an `ExternalDependency` without deleting the `ExternalDependency` record or other work items' associations (`A2`, `OD1`). Allowed even if the work item previously moved to another ART (`OD2`).

**Rules**
- Locks the `external_dependencies` row, deletes the join row (`404` if link not found), **increments `external_dependencies.mutation_version`**, and appends `'external_dependency_unlinked'` (`reason: 'unlinked'`) to `work_item_history_events`.

**Response `200 OK`**
```json
{ "externalDependencyId": "<uuid>", "workItemId": "<uuid>", "remainingLinkCount": 1, "mutationVersion": 2 }
```

### 2.6 `POST /api/external-dependencies/[id]/move-sprint`

Atomically updates `external_dependencies.landing_sprint_id` and persists the tracker's `board_placements` coordinates when dragged to another Sprint in the Team PI Board's External dependencies lane (`A5`).

**Request Body**
```json
{
  "teamId": "<uuid>",
  "piId": "<uuid>",
  "targetIterationId": "<uuid>",
  "xPx": 18,
  "yPx": 16,
  "expectedMutationVersion": 1
}
```

**Rules (`A5`, `OD1` Source Eligibility)**
- Locks the `external_dependencies` row first.
- Validates `expectedMutationVersion` (`409 CONFLICT` on mismatch).
- **Validates source board eligibility (`OD1`) before any materialization or mutation**:
  1. `teamId` exists (`404`), is active (`409`), and `team.trainId === external_dependency.train_id` (`409 CONFLICT`);
  2. `piId` exists (`404`), is active (`409`), and `pi.trainId === external_dependency.train_id` (`400 VALIDATION_ERROR`);
  3. the `ExternalDependency` currently has **at least one active (`!isRemoved`) linked work item owned by `teamId`** (`409 CONFLICT` otherwise);
  4. the `ExternalDependency`'s current `landing_sprint_id` is an active Sprint belonging to **`piId`** (`409 CONFLICT` otherwise — rejects requests from a different PI or when no visible tracker exists on `(teamId, piId)`, leaving `mutation_version`, `landing_sprint_id`, and all `board_placements` completely untouched).
- Allows moving to **any active Sprint of the selected PI, including Ended Sprints** (no F008 work-item Ended-Sprint/Closed-item guards).
- Validates `targetIterationId` is an active Sprint of `piId` belonging to `external_dependency.train_id` (`400` on wrong ART/PI, `409` if archived), and validates `xPx` lies within `[0, SPRINT_COL_WIDTH - CARD_WIDTH]` using `fence.ts` constants (`400` if out of range; no Stretch).
- Updates `landing_sprint_id` and increments `mutation_version` **without** touching `expected_date` or `status`.
- Materializes unplaced board subjects on first write, upserts the tracker's placement (`subjectType = 'external_dependency'`, `visualLaneKey = '__external_dependencies__'`), and invalidates stale `external_dependency` placements on other Team boards in the same PI.

**Response `200 OK`**
```json
{
  "externalDependency": { "id": "<uuid>", "landingSprintId": "<uuid>", "mutationVersion": 2 },
  "placement": { "visualLaneKey": "__external_dependencies__", "xPx": 18, "yPx": 16 }
}
```

### 2.7 `DELETE /api/external-dependencies/[id]`

Permanently deletes a canonical `ExternalDependency` and cascades all its `work_item_external_dependencies` associations (`A2`).

**Request Body**
```json
{
  "expectedMutationVersion": 2,
  "expectedLinkedWorkItemIds": ["<uuid-1>", "<uuid-2>"],
  "confirmed": true
}
```

**Rules (Atomic Association Confirmation)**
- Locks the `external_dependencies` row inside the transaction.
- Requires `confirmed: true` (`400` if false), matching `expectedMutationVersion` (`409 CONFLICT`), AND that the current set of `work_item_id`s in `work_item_external_dependencies` matches `expectedLinkedWorkItemIds` identically (order-insensitive set equality) — if any work item was linked or unlinked after the confirmation dialog opened, returns **`409 CONFLICT`** with `{ message, currentLinkedWorkItems }` so the modal refreshes the affected list without deleting anything.
- Records `'external_dependency_unlinked'` (`reason: 'deleted'`) on all linked work items, cleans up `board_placements`, and deletes the canonical record.

**Response `200 OK`**
```json
{ "deletedId": "<uuid>", "unlinkedWorkItemIds": ["<uuid-1>", "<uuid-2>"] }
```

---

## 3. Extended Existing APIs

### 3.1 `GET /api/pi-board` (Extended for `Stories` View)

Preserves all F009 fields unchanged. In `view = 'stories'`, adds:
- `lanes`: appends `{ laneKey: '__external_dependencies__', projectId: null, isFallbackBufferLane: false, isExternalDependenciesLane: true, name: 'External dependencies', color: '#786446', minHeightPx: >=200, savedHeightPx, effectiveHeightPx }`. (In `view = 'features'`, `lanes` is unchanged from F009 per `A4`.)
- `workItems[i]` adds:
  - `planIssueTooltips: string[]` (plain tooltips for late `Order` / `Cross-team` conflicts on this card)
  - `crossTeamBadge: { kind: 'cross_team' | 'external'; label: string; count: number } | null`
- `crossTeamMirrors: PiBoardCrossTeamMirrorCard[]`: deduplicated strictly non-draggable mirror cards placed in `__external_dependencies__` for active cross-Team predecessors mapping into this PI (`id`, `sourceWorkItemId`, `workItemKey`, `title`, `sourceTeamId`, `sourceTeamName`, `sourceTrainId`, `sourceSprintId`, `sourceSprintName`, `sprintIndex`, `consumingWorkItems: { id, workItemKey, title }[]`, `placement`).
- `externalTrackers: PiBoardExternalTrackerCard[]`: deduplicated outside-Azusa trackers placed in `__external_dependencies__`, strictly filtered by `OD1`/`OD2` (`external.trainId === board.team.trainId`, linked to ≥ 1 active work item of `board.team.id`, and `landingSprintId` in `board.sprints`) (`id`, `externalDependencyId`, `title`, `provider`, `contact`, `expectedDate`, `landingSprintId`, `landingSprintName`, `status`, `note`, `mutationVersion`, `sprintIndex`, `consumingWorkItems: { id, workItemKey, title }[]`, `placement` — **no tracker status icon / Arrived badge per `OD3`**).
- `dependencyLines: PiBoardDependencyLine[]`: canonical active edges between visible nodes on this board (`id`, `kind: 'internal' | 'external'`, `fromNodeType: 'work_item' | 'cross_team_mirror' | 'external_dependency'`, `fromNodeId`, `toWorkItemId`, `featureId: string | null`, `featureSwatchColor: string | null`, `style: 'same_feature' | 'cross_scope' | 'late'`, `timingStatus`).
- `planChecks: BoardPlanCheckIssue[]`: unified discriminated union of:
  - `{ kind: 'order', dependencyId, targetWorkItemId, targetWorkItemKey, predecessorWorkItemId, predecessorWorkItemKey, sprintIndex, message }`
  - `{ kind: 'cross_team', sourceKind: 'work_item' | 'external_dependency', dependencyId, targetWorkItemId, targetWorkItemKey, predecessorLabel, sprintIndex, message }`
  - `{ kind: 'load', sprintId, sprintIndex, sprintName, severity, loadPct, message }` *(unchanged from F009)*

### 3.2 `PUT /api/pi-board/placement` (Extended)

- Accepts `subjectType: 'work_item' | 'feature' | 'buffer' | 'external_dependency'` (plus rejects `'cross_team_mirror'` explicitly with **`409 CONFLICT`**: `"Cross-team mirrors are read-only and cannot be moved."`).
- For `subjectType: 'external_dependency'`:
  - **Requires `iterationId: uuid`** (the client's claimed Sprint column) alongside `visualLaneKey: '__external_dependencies__'`, `xPx`, `yPx`.
  - Compares submitted `iterationId` against authoritative `external_dependencies.landing_sprint_id`: if `iterationId !== external.landingSprintId`, rejects with **`409 CONFLICT`** (`"Use move-sprint to move an external tracker to another Sprint."`), preventing identical column-relative `xPx` values in different Sprints from bypassing `move-sprint`.
  - Validates `xPx` lies within `[0, SPRINT_COL_WIDTH - CARD_WIDTH]` via `fence.ts` constants (`400` if out of bounds).
- For `subjectType: 'buffer'`: continues restricting `visualLaneKey` strictly to eligible Project / `'__team_buffers__'` lanes (rejecting `'__external_dependencies__'` with `400 VALIDATION_ERROR`).

### 3.3 `PUT /api/pi-board/lanes` (Extended for External Dependencies Lane)

- Extends `SaveLaneHeightSchema`:
  - `view: 'stories'`: accepts `laneKey` matching active Project UUID, `'__team_buffers__'`, OR `'__external_dependencies__'` (`heightPx` in `120..10000`, with server enforcing `heightPx >= Math.max(200, minHeightPx)` for `'__external_dependencies__'`, returning `400 VALIDATION_ERROR` if `< 200`).
  - `view: 'features'`: strictly accepts active Project UUID only (rejects `'__external_dependencies__'` with `400 VALIDATION_ERROR` per `A4`).

### 3.4 `GET /api/work-items/[id]` & `POST /api/work-items/[id]/duplicate` (Extended)

- `WorkItemDetail` adds:
  ```json
  "dependencies": {
    "predecessors": [
      {
        "dependencyId": "<uuid>",
        "name": null,
        "displayName": "WI-38 List saved cards on pay step",
        "note": null,
        "workItem": { "id": "<uuid>", "workItemKey": "WI-38", "title": "...", "teamId": "<uuid>", "teamName": "Palawan", "trainId": "<uuid>", "trainName": "Payments ART", "sprintId": "<uuid | null>", "sprintName": "2704", "stateName": "Closed", "stateColor": "#2E7D46", "isRemoved": false },
        "scope": "same_feature",
        "timingStatus": "on_time"
      }
    ],
    "successors": [ /* same shape */ ],
    "external": [
      {
        "externalDependencyId": "<uuid>",
        "trainId": "<uuid>",
        "title": "3DS sandbox access",
        "provider": "Acquirer",
        "contact": null,
        "expectedDate": "2027-02-19",
        "landingSprintId": "<uuid | null>",
        "landingSprintName": "2706",
        "status": "upcoming",
        "calendarStatus": { "state": "upcoming", "tone": "amber", "label": "Due Feb 19" },
        "sprintTimingStatus": "same_sprint",
        "note": null,
        "mutationVersion": 1,
        "linkedWorkItemCount": 2
      }
    ]
  }
  ```
- `POST /api/work-items/[id]/duplicate` adds optional boolean `copyDependencies` (default `false`); copies active internal dependencies preserving direction and reuses existing same-ART `ExternalDependency` associations (skipping any retained foreign-ART external link per `OD2`, incrementing `mutation_version` on each linked `ExternalDependency`).

### 3.5 `GET /api/registry/features/[id]/page` (Extended)

Adds derived `dependencies` field computed from active (non-`Removed`) child work items:
```json
"dependencies": {
  "internal": [ /* FeatureDependencyRow[] */ ],
  "incoming": [ /* FeatureDependencyRow[] */ ],
  "outgoing": [ /* FeatureDependencyRow[] */ ],
  "external": [ /* FeatureExternalDependencyRow[] */ ]
}
```
Each `FeatureDependencyRow` includes `dependencyId`, `fromWorkItem` (`id`, `workItemKey`, `title`, `teamName`, `sprintName`, `featureKey`), `toWorkItem` (`id`, `workItemKey`, `title`, `teamName`, `sprintName`, `featureKey`), `displayName`, `timingStatus`. Each `FeatureExternalDependencyRow` represents **one `(externalDependencyId, consumingWorkItemId)` association** (emitting one row per active consuming child so multiple children in different Sprints each carry an unambiguous `sprintTimingStatus`) and includes `externalDependencyId`, owning `trainId`, `title`, `provider`, `expectedDate`, `landingSprintName`, `status`, `calendarStatus`, `sprintTimingStatus`, and `consumingWorkItem` (`id`, `workItemKey`, `title`, `sprintName`). The Feature page UI renders all rows as a single flat list matching `WorkItemFeature.dc.html` with a direction icon + descriptive tooltip (`Internal` / `Incoming` / `Outgoing` / `External`) and one timing pill (`On time` / `Same Sprint` / `Late` / `Arrived` / `Not evaluable`, per `D6`).
