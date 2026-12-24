# Data Model & Domain Rules: Dependencies & Delivery Flow (F010)

**Feature Branch**: `010-dependencies-delivery-flow`  
**Date**: 2026-12-22  
**Migration**: `0014_dependencies_delivery_flow.sql` (additive from `0013_optional_buffer_holder.sql`, `APP_VERSION = '0.13.0'`)

---

## 1. Conceptual Entity Relationships

```mermaid
erDiagram
  trains ||--o{ external_dependencies : "scopes (ART)"
  iterations ||--o{ external_dependencies : "landing_sprint (optional)"
  work_items ||--o{ work_item_dependencies : "from_work_item (predecessor)"
  work_items ||--o{ work_item_dependencies : "to_work_item (successor)"
  external_dependencies ||--o{ work_item_external_dependencies : "linked to"
  work_items ||--o{ work_item_external_dependencies : "needs"
  board_instances ||--o{ board_placements : "layout (extended subject_type)"
  board_instances ||--o{ board_lane_layouts : "lane heights (__external_dependencies__)"
```

Key separation invariants (Constitution Principle III):
- **`work_item_dependencies`** is the single canonical table for all internal `Predecessor → Successor` links between Stories and Bugs across Features, Projects, Teams, and ARTs. No separate Feature-to-Feature or Cross-Team dependency table exists.
- **`external_dependencies`** represents deliverables originating outside Azusa, scoped to an ART (`train_id`) for ownership and reuse (`A2`, `OD1`, `OD2`). It has **no** `work_item_key`, `size_sp`, `project_id`, `feature_id`, `state_id`, `backlog_rank`, or `commitment_type` and never participates in Planned SP, Capacity, Velocity, Throughput, Feature progress, or Backlog lists.
- **`board_placements` / `board_lane_layouts`** remain strictly presentation metadata. Moving a work item card or resizing a lane never mutates dependencies; moving an outside-Azusa tracker across Sprints calls the canonical domain operation (`moveExternalDependencySprint`), which updates `external_dependencies.landing_sprint_id` and persists layout atomically.

---

## 2. Persistence Schema (`0014_dependencies_delivery_flow.sql`)

All new entity tables include Azusa's shared `auditColumns()` (`id` UUIDv4 text PK, `created_at`, `created_by`, `updated_at`, `updated_by`).

### 2.1 `work_item_dependencies`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `text` | `PRIMARY KEY` (UUIDv4) | Internal ID |
| `from_work_item_id` | `text` | `NOT NULL REFERENCES work_items(id) ON DELETE CASCADE` | **Predecessor** (must finish first) |
| `to_work_item_id` | `text` | `NOT NULL REFERENCES work_items(id) ON DELETE CASCADE` | **Successor** (depends on predecessor) |
| `name` | `text` | `NULL`, `CHECK (name IS NULL OR (length(trim(name)) > 0 AND length(name) <= 160))` | Optional custom label; display defaults to `"<predecessorKey> <predecessorTitle>"` |
| `note` | `text` | `NULL`, `CHECK (note IS NULL OR length(note) <= 2000)` | Optional additional context |
| `created_at`, `created_by`, `updated_at`, `updated_by` | `timestamptz` / `text` | `NOT NULL` | Standard audit provenance |

**Constraints & Indexes**:
- `CHECK (from_work_item_id <> to_work_item_id)` (`work_item_dependencies_no_self`)
- `UNIQUE (from_work_item_id, to_work_item_id)` (`work_item_dependencies_pair_unique`)
- `INDEX work_item_dependencies_from_idx (from_work_item_id)`
- `INDEX work_item_dependencies_to_idx (to_work_item_id)`

**Deliberate Exclusions**: No `delivery_date`, no `timing_status`, no `is_cross_team` column — all are derived authoritatively from the two endpoints' current Team, Feature, Project, ART, and Sprint schedules.

### 2.2 `external_dependencies`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `text` | `PRIMARY KEY` (UUIDv4) | Never shown as a `WI-N` key |
| `train_id` | `text` | `NOT NULL REFERENCES trains(id) ON DELETE RESTRICT` | ART scope for ownership & reuse (`A2`, `OD1`, `OD2`) |
| `title` | `text` | `NOT NULL`, `CHECK (length(trim(title)) > 0 AND length(title) <= 160)` | Deliverable being tracked ("What") |
| `provider` | `text` | `NOT NULL`, `CHECK (length(trim(provider)) > 0 AND length(provider) <= 120)` | External org, vendor, department, or person ("Who owns it") |
| `contact` | `text` | `NULL`, `CHECK (contact IS NULL OR length(contact) <= 200)` | Optional contact details |
| `expected_date` | `text` | `NULL`, `CHECK (expected_date IS NULL OR expected_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')` | Calendar expected availability; drives Work Item overdue pill (`A5`) |
| `landing_sprint_id` | `text` | `NULL REFERENCES iterations(id) ON DELETE RESTRICT` | Anticipated delivery Sprint; drives PI Board column & Sprint timing (`A5`) |
| `status` | `text` | `NOT NULL DEFAULT 'upcoming'`, `CHECK (status IN ('upcoming', 'arrived'))` | Lifecycle status (`Late` is derived, never stored) |
| `note` | `text` | `NULL`, `CHECK (note IS NULL OR length(note) <= 2000)` | Optional context |
| `mutation_version` | `integer` | `NOT NULL DEFAULT 1`, `CHECK (mutation_version >= 1)` | Optimistic concurrency token incremented on every field edit, Sprint move, and association add/remove (including Duplicate and work-item hard delete / Undo Duplicate before FK cascade) |
| `created_at`, `created_by`, `updated_at`, `updated_by` | `timestamptz` / `text` | `NOT NULL` | Standard audit provenance |

**Indexes**:
- `INDEX external_dependencies_train_status_idx (train_id, status)`
- `INDEX external_dependencies_landing_sprint_idx (landing_sprint_id)`

**Application Integrity Rules**:
- When `landing_sprint_id` is provided or changed, verify the referenced `iterations` row belongs to a PI in `external_dependencies.train_id` (`400 VALIDATION_ERROR` on ART mismatch) and has `record_status = 'active'` (`409 CONFLICT` if archived). Existing rows referencing a later-archived Sprint stay readable and are omitted from active board columns until reassigned.
- `deleteTrain` and `deleteIteration` call `guardExternalDependencyReferences` (in `src/application/pi-board/placement-store.ts`, beside `guardBufferReferences`) and return `409 CONFLICT` with a clear count message when referenced by any `external_dependencies` row.
- Same-ART validation (`workItem.trainId === externalDependency.trainId`, `409 CONFLICT`) is enforced strictly when creating or adding a link (`POST /api/external-dependencies`, `POST /api/external-dependencies/[id]/links`, and `duplicateWorkItem`). Existing links survive a cross-ART `moveWorkItemTeam` with `external_dependencies.train_id` unchanged (`OD2`).
- **Dual delete-concurrency guard rationale**: `DELETE /api/external-dependencies/[id]` validates both `expectedMutationVersion` (which protects against concurrent edits, moves, and association changes — including work-item hard delete / Undo Duplicate) and exact `expectedLinkedWorkItemIds` set equality (which binds operator confirmation directly to the exact displayed list of affected work items and remains safe even if any future path removes a join row via cascade). Keep both checks; neither is redundant.

### 2.3 `work_item_external_dependencies`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `external_dependency_id` | `text` | `NOT NULL REFERENCES external_dependencies(id) ON DELETE CASCADE` | Prerequisite deliverable |
| `work_item_id` | `text` | `NOT NULL REFERENCES work_items(id) ON DELETE CASCADE` | Consuming Story or Bug |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Link creation timestamp |
| `created_by` | `text` | `NOT NULL` | Actor who created the link |

**Constraints & Indexes**:
- `PRIMARY KEY (external_dependency_id, work_item_id)`
- `INDEX work_item_external_dependencies_item_idx (work_item_id)`

### 2.4 `board_placements` & `board_lane_layouts` Extensions

- **`board_placements`**:
  - Replace CHECK constraint `board_placements_subject_valid` with:
    `subject_type IN ('work_item', 'buffer', 'feature', 'external_dependency', 'cross_team_mirror')`.
  - No existing placement rows are modified or deleted.
  - External trackers store `subject_type = 'external_dependency'`, `subject_id = external_dependencies.id`, `visual_lane_key = '__external_dependencies__'`.
  - Cross-Team mirrors store `subject_type = 'cross_team_mirror'`, `subject_id = predecessor_work_item.id`, `visual_lane_key = '__external_dependencies__'` **exclusively via board materialization** so auto-placement remains stable; direct placement writes for mirrors are rejected (`409 CONFLICT`).
- **`board_lane_layouts`**:
  - Already accepts any non-empty `lane_key` (`height_px BETWEEN 120 AND 10000`). External dependencies lane uses reserved `lane_key = '__external_dependencies__'` with mandatory persistent resizing in `Stories` view (`height_px >= 200`, rejected in `Features` view with `400 VALIDATION_ERROR`).

### 2.5 Work Item History Event Types (No Schema Change)

Extend `WorkItemHistoryEntry['eventType']` in `src/domain/work-items/read-models.ts`:
- `'dependency_added'` — payload: `{ dependencyId, role: 'predecessor' | 'successor', counterpartId, counterpartKey, counterpartTitle, name }`
- `'dependency_updated'` — payload: `{ dependencyId, counterpartKey, name, note }`
- `'dependency_removed'` — payload: `{ dependencyId, role: 'predecessor' | 'successor', counterpartId, counterpartKey, counterpartTitle, reason?: 'removed' | 'work_item_deleted' }`
- `'external_dependency_linked'` — payload: `{ externalDependencyId, title, provider }`
- `'external_dependency_unlinked'` — payload: `{ externalDependencyId, title, provider, reason: 'unlinked' | 'deleted' }`

---

## 3. Pure Domain Rules (`src/domain/dependencies/`)

All rules below are pure TypeScript functions with zero imports from React, `@xyflow/react`, Next.js, or Drizzle/PGlite.

### 3.1 Graph Integrity, Cycle Detection, Hard Delete & `Removed` Items (`A3`, `OD2`)

- **Directionality**: Canonical edge is `(fromWorkItemId, toWorkItemId)` = **Predecessor → Successor**.
  - On item `B`: selecting `Needs` + item `A` maps to `(A, B)`. Selecting `Needed by` + item `C` maps to `(B, C)`.
- **Rejection rules**:
  1. Self-link: `fromWorkItemId === toWorkItemId` → `VALIDATION_ERROR`.
  2. Duplicate: `(fromWorkItemId, toWorkItemId)` already exists → `CONFLICT`.
  3. Cycle: adding `(u, v)` creates a cycle iff `u` is reachable from `v` in the directed graph of **all persisted `work_item_dependencies` rows (including edges incident to `Removed` work items)** → `CONFLICT` (with cycle path keys for clear error messaging, e.g., `"Adding WI-14 → WI-10 would create a circular dependency (WI-10 → WI-12 → WI-14 → WI-10)."`).
- **`Removed` work item lifecycle (`A3`)**:
  - Removing a work item (`is_removed = true`) retains all its `work_item_dependencies` and `work_item_external_dependencies` rows.
  - Active views (Team PI Board lines/mirrors/trackers, Feature page `Linked → Dependencies`, derived Delivery Flow topological sort, and live Plan Checks) filter strictly to `!from.isRemoved && !to.isRemoved` (and `!item.isRemoved` for external links).
  - Work Item detail views still list links whose counterpart is `Removed` (badged `Removed` / muted) so users can inspect or unlink them.
  - Restoring a `Removed` work item immediately restores its participation in active views without risking a cycle (because retained edges participated in cycle checks while Removed).
- **Hard Delete of a work item (including Undo Duplicate)**:
  - Before `DELETE FROM work_items`, `deleteLockedItem`:
    1. reads all `work_item_dependencies` referencing the deleted item and writes `'dependency_removed'` (`reason: 'work_item_deleted'`) to `work_item_history_events` on each surviving counterpart work item, AND
    2. queries all `external_dependency_id`s referencing the deleted item in `work_item_external_dependencies`, locks those surviving `external_dependencies` rows in deterministic ID order, and increments `mutation_version = mutation_version + 1` (updating `updated_at` and `updated_by`) before the FK cascade removes the join rows so concurrent external edits/moves/deletes fail cleanly with `409 CONFLICT`.
- **Duplicate Work Item (`A4`, `OD2`)**:
  - When `DuplicateWorkItemSchema.copyDependencies === true` (default `false`): copy all internal dependencies where the counterpart is active (`!counterpart.isRemoved`), preserving direction (`(pred, copy)` for each predecessor `pred`, `(copy, succ)` for each successor `succ`), and copy all **same-ART** (`externalDependency.trainId === copy.trainId`) `work_item_external_dependencies` associations pointing to the existing `external_dependencies` IDs (never cloning `external_dependencies`; incrementing `external_dependencies.mutation_version` on each added link; skipping any foreign-ART external link retained from a prior cross-ART transfer so duplication respects `OD2`). Run inside the graph advisory lock through the same engine validation.

### 3.2 Traversal & Derived Delivery Flow

- **Transitive Chain (`getTransitiveChain(selectedNodeId, edges)`)**:
  - Given a work item node, mirror node, or tracker node on the board, performs reverse BFS for all upstream ancestors and forward BFS for all downstream descendants. Returns `{ nodeIds: Set<string>, edgeIds: Set<string> }` powering `Selected card` mode.
- **Topological Delivery Flow (`computeDeliveryFlowOrder(nodes, edges)`)**:
  - Minimal deterministic Kahn's topological sort over active acyclic internal edges (tie-breaking by Sprint schedule, then `workItemKey` numeric order) returning ordered waves/levels (`level 0` = items with no active predecessors, `level k` = max predecessor level + 1) so branching, converging, and parallel independent chains stay faithful without fabricating artificial linear edges.

### 3.3 Timing Evaluation (`A1`, `A2`, `A5`, `OD2`, `OD3`)

#### Internal Dependency Timing (`evaluateInternalDependencyTiming`)
Inputs: predecessor `{ trainId, sprint: { iterationId, canonicalStartDate, scheduledStartDate, scheduledEndDate } | null }` and successor `{ trainId, sprint: { iterationId, canonicalStartDate, scheduledStartDate, scheduledEndDate } | null }` (where `scheduledStartDate`/`scheduledEndDate` are Team-offset dates from `computeTeamIterationSchedule`). **Stretch designation (`commitment_type`) does NOT alter `sprint` (`A1`).**

| Condition | Result (`DependencyTimingStatus`) |
|---|---|
| `predecessor.sprint === null \|\| successor.sprint === null` | `'not_evaluable'` |
| Same ART (`P.trainId === S.trainId`) and `P.iterationId === S.iterationId` | `'same_sprint'` |
| Same ART and `P.canonicalStartDate < S.canonicalStartDate` | `'on_time'` |
| Same ART and `P.canonicalStartDate > S.canonicalStartDate` | `'late'` |
| Cross-ART (`P.trainId !== S.trainId`) and `P.scheduledEndDate < S.scheduledStartDate` | `'on_time'` |
| Cross-ART (`P.trainId !== S.trainId`) and `P.scheduledEndDate > S.scheduledEndDate` | `'late'` |
| Cross-ART (`P.trainId !== S.trainId`) and `P.scheduledEndDate >= S.scheduledStartDate && P.scheduledEndDate <= S.scheduledEndDate` (overlapping window where `P` finishes no later than `S` ends) | `'same_sprint'` |

*(Within a single ART, active Sprints never overlap per `validateIterationInPi` / `validatePiNoOverlap`, so identical `iterationId` → `same_sprint` and canonical `startDate` comparison → `on_time` / `late` is unambiguous even under ±1 workday Team stagger.)*

#### External Dependency Timing & Pill Status (`A2`, `A5`, `OD2`, `OD3`)

1. **Sprint-based timing (`evaluateExternalSprintTiming`)** — governs Team PI Board connector colour, Feature page timing pill, & `Cross-team` Plan Check:
   - If `external.status === 'arrived'` → `'arrived'` (clears `late` and `Cross-team` Plan Checks `A2`/`OD3`).
   - Else if `external.landingSprint === null || consumer.sprint === null` → `'not_evaluable'`.
   - Else if same ART (`external.trainId === consumer.trainId`): identical `iterationId` → `'same_sprint'`, `external.landingSprint.canonicalStartDate < consumer.sprint.canonicalStartDate` → `'on_time'`, `external.landingSprint.canonicalStartDate > consumer.sprint.canonicalStartDate` → `'late'`.
   - Else (cross-ART, e.g. retained link after cross-ART `moveWorkItemTeam` `OD2`): because `ExternalDependency` has no owning Team, use the external landing Sprint's **canonical calendar bounds** (`offsetWorkdays = 0`: `canonicalStartDate`..`canonicalEndDate`) against the consuming work item's **Team-offset Sprint schedule** (`consumer.sprint.scheduledStartDate`..`consumer.sprint.scheduledEndDate`):
     - `external.landingSprint.canonicalEndDate < consumer.sprint.scheduledStartDate` → `'on_time'`
     - `external.landingSprint.canonicalEndDate > consumer.sprint.scheduledEndDate` → `'late'`
     - `external.landingSprint.canonicalEndDate >= consumer.sprint.scheduledStartDate && external.landingSprint.canonicalEndDate <= consumer.sprint.scheduledEndDate` → `'same_sprint'`
2. **Calendar-date pill status (`evaluateExternalCalendarStatus`)** — governs Work Item expected-date pill and Edit modal only (never shown on board trackers `OD3`):
   - If `external.status === 'arrived'` → `{ state: 'arrived', tone: 'green', label: 'Arrived' }`.
   - Else if `external.expectedDate !== null && external.expectedDate < today` → `{ state: 'late', tone: 'red', label: 'Late · <formattedDate>' }`.
   - Else if `external.expectedDate !== null` → `{ state: 'upcoming', tone: 'amber', label: 'Due <formattedDate>' }`.
   - Else → `{ state: 'upcoming', tone: 'amber', label: 'Upcoming' }`.
3. **Auto-initialization (`deriveInitialLandingSprintId`)** (`A5`):
   - On creation only, if `landingSprintId` is unset and `expectedDate` is provided, find an active Sprint in the applicable PI satisfying `sprint.startDate <= expectedDate && expectedDate <= sprint.endDate`. If found, initialize `landingSprintId = sprint.id`; if `expectedDate` falls outside the PI (or outside active Sprint bounds), leave `landingSprintId = null`. Never auto-overwrite `landingSprintId` or `expectedDate` on subsequent edits.

### 3.4 Classification, Tracker Visibility & Mirror Alignment (`A3`, `OD1`, `OD2`)

- **Internal dependency scope (`classifyInternalDependency`)**:
  - `cross_art`: `P.trainId !== S.trainId`
  - `cross_team`: `P.trainId === S.trainId && P.teamId !== S.teamId`
  - `same_feature`: `P.teamId === S.teamId && P.featureId !== null && P.featureId === S.featureId`
  - `cross_feature`: `P.teamId === S.teamId && P.projectId === S.projectId && (P.featureId === null || P.featureId !== S.featureId)`
  - `cross_project`: `P.teamId === S.teamId && P.projectId !== S.projectId`
- **Feature page classification (`classifyFeatureDependency`)** (active children only):
  - `internal`: one row per edge where both `from` and `to` belong to `featureId`
  - `incoming`: one row per edge where `to.featureId === featureId && from.featureId !== featureId`
  - `outgoing`: one row per edge where `from.featureId === featureId && to.featureId !== featureId`
  - `external`: **one row per `(externalDependencyId, consumingWorkItemId)` association** where `consumingWorkItem.featureId === featureId && !consumingWorkItem.isRemoved` (so two children of the same Feature in different Sprints sharing one external dependency each receive their own exact `sprintTimingStatus` pill without ambiguous aggregation)
- **Outside-Azusa Tracker Board Visibility (`OD1`, `OD2`)**:
  - Shown on Team PI Board `(teamId, piId)` in `Stories` view **if and only if**:
    1. `external.trainId === board.team.trainId`,
    2. `external` has ≥ 1 linked active (`!isRemoved`) work item with `workItem.teamId === board.team.id`, AND
    3. `external.landingSprintId` is in `board.sprints` (active Sprints of `piId`).
- **Cross-Team Mirror Sprint Column (`resolveMirrorSprintIndex`)** (`A3`):
  - If `source.sprint === null`: return `null` (omitted from Sprint grid).
  - If `source.trainId === board.team.trainId`: return index `i` where `board.sprints[i].iterationId === source.sprint.iterationId`, or `null` if not in displayed PI.
  - If `source.trainId !== board.team.trainId`: find all `i` where `dateRangesOverlap(source.sprint, board.sprints[i])`. If empty → `null` (out-of-PI). If ≥ 1 → prefer the `i` containing `source.sprint.scheduledEndDate`, else the highest overlapping index `i`.

### 3.5 Unified Live Plan Checks (`Order`, `Cross-team`, `Load`)

`evaluateAllBoardPlanChecks(sprints, internalDeps, externalLinks)` produces a single sorted `BoardPlanCheckIssue[]`:
1. **`kind: 'order'`**: For every active same-Team internal dependency where the successor is on the displayed Team PI Board and `timing === 'late'` (even if the predecessor is in a later PI):
   - `message`: `"${succKey} (${succSprintName}) depends on ${predKey}, which is delivered in a later Sprint (${predSprintName})."`
   - `targetWorkItemId`: `successor.id`, `sprintIndex`: `successor.sprintIndex`.
2. **`kind: 'cross_team'`**:
   - For every active cross-Team (or cross-ART) internal dependency where the successor is on the displayed Team PI Board and `timing === 'late'` (regardless of whether the predecessor's mirror is on-board or in a later PI `A3`):
     - `message`: `"${succKey} (${succSprintName}) depends on ${predTeamName} · ${displayName}, which is delivered in a later Sprint (${predSprintName})."`
   - For every active external dependency association where the consuming item is on the displayed Team PI Board, `external.status === 'upcoming'`, and `timing === 'late'` (regardless of whether a tracker is rendered on-board — including later-PI `landing_sprint_id` `OD1` or foreign-ART retained links `OD2`):
     - `message`: `"${succKey} (${succSprintName}) depends on ${provider} · ${title}, which is delivered in a later Sprint (${landingSprintName})."`
   - `targetWorkItemId`: `consumer.id`, `sprintIndex`: `consumer.sprintIndex`.
3. **`kind: 'load'`**: Existing F009 `evaluateBoardPlanChecks(sprints)` unchanged.

**Display order**: `order` issues (sorted by successor Sprint, key) → `cross_team` issues (sorted by consumer Sprint, key) → `load` issues (sorted by Sprint index).

---

## 4. Board Placement, Tracker Drop & Invalidation Matrix

- **Tracker drop rule (`fence.ts`)**: `classifyTrackerDrop(boardX, sprintCount)` clamps `Math.round(boardX)` to `[0, sprintCount * SPRINT_COL_WIDTH - CARD_WIDTH]`, delegates to `classifyBoardGeometryX(x, sprintCount, 'external_dependency')` (majority-width Sprint, tie to earlier Sprint, zero Stretch zone, zero Ended-Sprint block), and returns `{ sprintIndex, xPx: normalizeCommittedColumnX(toColumnRelativeX(x, sprintIndex)) }` where `xPx ∈ [0, SPRINT_COL_WIDTH - CARD_WIDTH]`.
- **Buffer lane isolation**: `isBufferEligibleLane(lane)` returns `!lane.isExternalDependenciesLane` — unplaced Buffer auto-placement, `BufferDialog`, `createBuffer`, `moveBufferSprint`, and `saveBoardPlacement` for Buffers strictly exclude `'__external_dependencies__'`.

| Trigger | Action on `board_placements` / `board_lane_layouts` |
|---|---|
| Work item Sprint, Project, Commitment, Team change, Remove, Restore, or Delete | `invalidateWorkItemBoardPlacementsInTx(tx, [id])` deletes rows for **both** `subject_type = 'work_item'` AND `subject_type = 'cross_team_mirror'` matching `subject_id = id`. |
| Outside-Azusa tracker dragged within same Sprint | `PUT /api/pi-board/placement` (`subjectType: 'external_dependency'`, required `iterationId` validated against authoritative `landing_sprint_id`) upserts `visual_lane_key = '__external_dependencies__'`. |
| Outside-Azusa tracker dragged to another Sprint | `POST /api/external-dependencies/[id]/move-sprint` updates `external_dependencies.landing_sprint_id`, increments `mutation_version`, and upserts `board_placements` for that board atomically; invalidates stale `external_dependency` placements on other Team boards in the same ART/PI. |
| `ExternalDependency` `landing_sprint_id` changed via Edit modal | Calls `invalidateExternalDependencyBoardPlacementsInTx(tx, [id])` so trackers auto-place in the new Sprint column on every affected Team PI Board. |
| `ExternalDependency` deleted | Deletes `board_placements` where `subject_type = 'external_dependency' AND subject_id = id` inside the delete transaction. |
| Cross-Team mirror placement | Materialized automatically via `materializeBoard` to preserve stable auto-placement; **all direct `PUT /api/pi-board/placement` writes for `cross_team_mirror` are rejected (`409 CONFLICT`)** because mirrors are strictly non-draggable. |
| External dependencies lane resized | `PUT /api/pi-board/lanes` (`view: 'stories'`, `laneKey: '__external_dependencies__'`, `heightPx >= 200`) persists height in `board_lane_layouts`; rejected in `view: 'features'` (`400 VALIDATION_ERROR`). |
