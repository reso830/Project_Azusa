# Data Model: Team PI Board & Allocation (F009)

**Feature Branch**: `009-team-pi-board-allocation`  
**Migration**: `0012_team_pi_board_allocation.sql` (upgrades from `0011_team_backlog_ranking.sql`)  
**App Version**: `0.12.0`

---

## 1. Conceptual Separation (Constitution Principle III)

F009 preserves four strict domain boundaries:

1. **Planning Data vs. Visual Layout**: Work Item scheduling (`sprint_id`, `pi_id`, `commitment_type`, `stretch_reason`), ownership (`project_id`, `team_id`, `feature_id`), and Backlog priority (`backlog_rank`) live on `work_items`. Freehand canvas coordinates and lane heights live exclusively in `board_instances`, `board_placements`, and `board_lane_layouts` and never affect capacity, forecast, category budgets, rank, or future plan comparisons.
2. **Buffers vs. Work Items**: `buffers` is a standalone planning table with **no `project_id`**, no `work_item_key`, no `state_id`, no `feature_id`, no `backlog_rank`, and no `commitment_type` (`A1`). Visual Project-lane grouping on the Team PI Board is presentation-only metadata in `board_placements.visual_lane_key`.
3. **Mutable PI Plan vs. Commitments/Versions/Actuals**: F009 creates zero `PlanVersion`, `PICommitment`, `SprintCommitment`, or `SprintClose`/`Actuals` records.
4. **Feature Discussion vs. Feature Audit History**: Basic operator comments live in `feature_comments`; traceable Feature metadata/planning changes live in `feature_history_events` and merge at read time with Feature creation metadata, `feature_estimate_revisions`, and child `work_item_state_changes` (`A3`, Brief §17.6).

---

## 2. New Tables (`0012_team_pi_board_allocation.sql`)

All six tables include Azusa's standard `id` (`text PRIMARY KEY`, UUIDv4 generated in ORM) and `auditColumns()` (`created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`, `created_by text NOT NULL DEFAULT 'local:sm'`, `updated_by text NOT NULL DEFAULT 'local:sm'`), except `feature_history_events` which uses append-only `recorded_at` / `recorded_by` matching `work_item_history_events`.

### 2.1 `board_instances`

Represents one scoped board layout container (separating Team PI Board `Stories` view from `Features` view per `A4`, and ready for `'art_program'` in F019).

| Column | SQL Type | Constraints & Meaning |
|---|---|---|
| `id` + audit | standard | UUIDv4 text PK + `auditColumns()` |
| `view_type` | `text NOT NULL` | `CHECK (view_type IN ('team_pi_stories', 'team_pi_features'))` |
| `train_id` | `text NOT NULL` | `REFERENCES trains(id) ON DELETE CASCADE` |
| `team_id` | `text` | `REFERENCES teams(id) ON DELETE CASCADE`; `CHECK (view_type NOT IN ('team_pi_stories', 'team_pi_features') OR team_id IS NOT NULL)` |
| `pi_id` | `text NOT NULL` | `REFERENCES pis(id) ON DELETE CASCADE` |

*(Cascade on `board_instances` ensures presentation-only layout rows never block deleting an otherwise empty ART, Team, or PI per `M4`.)*

- **Unique index**: `board_instances_team_view_pi_unique` on `(view_type, team_id, pi_id)` `WHERE team_id IS NOT NULL`.
- **Index**: `board_instances_train_pi_idx` on `(train_id, pi_id)`.

### 2.2 `board_placements`

Stores freehand canvas coordinates per board instance and subject.

| Column | SQL Type | Constraints & Meaning |
|---|---|---|
| `id` + audit | standard | UUIDv4 text PK + `auditColumns()` |
| `board_instance_id` | `text NOT NULL` | `REFERENCES board_instances(id) ON DELETE CASCADE` |
| `subject_type` | `text NOT NULL` | `CHECK (subject_type IN ('work_item', 'buffer', 'feature'))` |
| `subject_id` | `text NOT NULL` | UUIDv4 of the referenced `work_items.id`, `buffers.id`, or `features.id` |
| `visual_lane_key` | `text NOT NULL` | `CHECK (length(trim(visual_lane_key)) > 0)` — Project ID used strictly for visual swimlane placement (especially presentation-only Buffer lane placement per `A1`; or reserved sentinel `'__team_buffers__'` exclusively for Buffers when a Team has 0 Project swimlanes so existing Buffers stay accessible for edit/move/delete) |
| `x_px` | `integer NOT NULL` | `CHECK (x_px >= -232 AND x_px <= 1000)` — Horizontal coordinate **relative to the owning Sprint column's left edge** in unscaled `100%` board canvas pixels (negative allowed if a card begins slightly left of its column; `0` for `feature` bars whose horizontal span is strictly derived). Board-absolute `x = sprintIndex * 530 + x_px`, keeping placements immune when Sprints are inserted or archived (`M3`). |
| `y_px` | `integer NOT NULL` | `CHECK (y_px >= 0)` — Y coordinate relative to the top of its visual swimlane in unscaled `100%` board pixels |

- **Unique index**: `board_placements_instance_subject_unique` on `(board_instance_id, subject_type, subject_id)`.
- **Indexes**:
  - `board_placements_subject_lookup_idx` on `(subject_type, subject_id)` for transactional invalidation when external mutations change Sprint/Project/Team or remove/delete subjects.
  - `board_placements_lane_idx` on `(visual_lane_key)` for cleanup when a Project is deleted.

### 2.3 `board_lane_layouts`

Stores operator-resized swimlane heights per board instance.

| Column | SQL Type | Constraints & Meaning |
|---|---|---|
| `id` + audit | standard | UUIDv4 text PK + `auditColumns()` |
| `board_instance_id` | `text NOT NULL` | `REFERENCES board_instances(id) ON DELETE CASCADE` |
| `lane_key` | `text NOT NULL` | `CHECK (length(trim(lane_key)) > 0)` — Project ID or `__team_buffers__` for the Stories fallback lane |
| `height_px` | `integer NOT NULL` | `CHECK (height_px >= 120 AND height_px <= 10000)` — Operator-preferred lane height in unscaled `100%` pixels; rendered height is always `max(height_px, contentMinHeight)` |

- **Unique index**: `board_lane_layouts_instance_lane_unique` on `(board_instance_id, lane_key)`.

### 2.4 `buffers`

PI-planned Story Point placeholder for unknown work, completely distinct from `work_items` (`A1`, Brief §7).

| Column | SQL Type | Constraints & Meaning |
|---|---|---|
| `id` + audit | standard | UUIDv4 text PK + `auditColumns()` |
| `train_id` | `text NOT NULL` | `REFERENCES trains(id) ON DELETE RESTRICT` |
| `team_id` | `text NOT NULL` | `REFERENCES teams(id) ON DELETE RESTRICT` |
| `iteration_id` | `text NOT NULL` | `REFERENCES iterations(id) ON DELETE RESTRICT` |
| `category_id` | `text NOT NULL` | `REFERENCES categories(id) ON DELETE RESTRICT` (application enforces same ART and `kind = 'development'`, never `overhead`) |
| `holder_member_id` | `text NULL (0013)` | `REFERENCES members(id) ON DELETE RESTRICT` (application enforces active Team Member on create/reassignment) |
| `size_sp` | `integer NOT NULL` | `CHECK (size_sp > 0 AND size_sp <= 1000)` — Reserved Story Points |
| `title` | `text NOT NULL` | `CHECK (length(trim(title)) > 0 AND length(title) <= 160)` — Defaulted from category role/name, operator-editable |
| `note` | `text` | Optional explanation (`CHECK (note IS NULL OR length(note) <= 2000)`) |
| `status` | `text NOT NULL` | `DEFAULT 'reserved' CHECK (status IN ('reserved', 'released'))` (`released` reserved for F015 Sprint closure; F009 always creates `'reserved'` and renders released veil if present) |
| `mutation_version` | `integer NOT NULL` | `DEFAULT 1 CHECK (mutation_version >= 1)` — Optimistic concurrency guard for edits and cross-Sprint moves |

- **Indexes**:
  - `buffers_team_iteration_idx` on `(team_id, iteration_id)` for fast Team PI Board and Capacity Planner reads.
  - `buffers_train_idx` on `(train_id)`.
- **Explicitly absent columns**: No `project_id`, `feature_id`, `work_item_key`, `state_id`, `backlog_rank`, or `commitment_type`.
- **Parent Deletion & Category Reclassification Guards (`M4`, Pass 2 Blocking #2)**: Because `buffers` uses `ON DELETE RESTRICT` on `train_id`, `team_id`, `iteration_id`, `category_id`, and `holder_member_id`, application delete services (`deleteTrain`, `deleteTeam`, `deleteMember`, `deleteIteration`, `deleteCategory`) MUST run an explicit `guardBufferReferences(tx, scope, entity)` check before deleting, returning a clear `409 CONFLICT` message (e.g., `"This Member holds 2 Buffers."`, `"This Sprint is referenced by 1 Buffer."`) rather than falling through to a misleading fallback error. Additionally, `updateCategory` (`src/application/categories/category-service.ts`) MUST invoke `guardBufferReferences(tx, eq(buffers.categoryId, id), 'Category')` whenever `changingKind` flips a category from `'development'` to `'overhead'` so Buffers can never end up on an overhead category (Domain Invariant #15 / Brief §7.2).

### 2.5 `feature_comments`

Persistent basic Discussion comments on `/features/[id]` (`A3`, Brief §11.4).

| Column | SQL Type | Constraints & Meaning |
|---|---|---|
| `id` + audit | standard | UUIDv4 text PK + `auditColumns()` |
| `feature_id` | `text NOT NULL` | `REFERENCES features(id) ON DELETE CASCADE` |
| `body` | `text NOT NULL` | `CHECK (length(trim(body)) > 0 AND length(body) <= 4000)` |

- **Index**: `feature_comments_feature_created_idx` on `(feature_id, created_at, id)`.

### 2.6 `feature_history_events`

Minimal append-only Feature-level planning/metadata audit trail (Brief §§11.7, 17.6).

| Column | SQL Type | Constraints & Meaning |
|---|---|---|
| `id` | `text PRIMARY KEY` | UUIDv4 text PK |
| `feature_id` | `text NOT NULL` | `REFERENCES features(id) ON DELETE CASCADE` |
| `event_type` | `text NOT NULL` | `CHECK (event_type IN ('created', 'target_date_changed', 'project_changed', 'pi_changed', 'team_changed', 'details_updated'))` |
| `summary` | `text NOT NULL` | `CHECK (length(trim(summary)) > 0)` |
| `payload_json` | `jsonb NOT NULL` | `DEFAULT '{}'::jsonb` (structured before/after metadata, e.g., `{ previousProjectName, nextProjectName, movedWorkItemCount }`) |
| `recorded_at` | `timestamptz NOT NULL` | `DEFAULT now()` |
| `recorded_by` | `text NOT NULL` | `DEFAULT 'local:sm'` |

- **Index**: `feature_history_events_feature_recorded_idx` on `(feature_id, recorded_at, id)`.
- **Read-time History Assembly**: The `/features/[id]` **History** tab merges newest-first:
  1. Synthetic `created` fallback entry from `features.created_at` / `features.created_by` for pre-`0012` Features that have no `'created'` row in `feature_history_events`.
  2. All `feature_history_events` rows for `feature_id`.
  3. All `feature_estimate_revisions` rows for `feature_id` (emits a revision-added event at `created_at` and, when `updated_at > created_at`, a revision-edited event at `updated_at`).
  4. All `work_item_state_changes` rows joined to child `work_items` currently parented by `feature_id` (State transition events affecting Feature progress).

---

## 3. Existing Entities Reused & Extended Rules

### 3.1 `work_items` (Unchanged Schema; Extended Transactional Rules)

- **Atomic Board Drop (`applySprintChangeInTx` extension)**:
  - Preserves existing behavior for all non-board callers (`POST /api/backlog/move`, `PATCH /api/work-items/[id]`, `moveWorkItemTeam`): any actual Sprint change silently resets `commitment_type` to `'committed'`, clears `stretch_reason`, writes one visible History event, and appends to bottom of `backlog_rank`.
  - Adds an explicit board-drop path (`dropBoardWorkItem`):
    - **Move (`action = 'move'`)**: Changes `sprint_id` (and derived `pi_id`), enforces Ended-Sprint destination guard (`A5`), Team-scoped started-Sprint guard `(teamId, sprintId)`, Closed-item guard (`409`), resets any existing Stretch to Committed with `stretch_reason = null`, writes one History event, preserves `backlog_rank`, and upserts `board_placements` in the same transaction.
    - **Make Stretch (`action = 'make_stretch'`)**: Validates **source Sprint** (if assigned) is NOT Ended (`A5`), `targetSprintId` is active, non-Ended, non-started, **not the PI's final active Sprint**, and that the immediately following active Sprint in the PI is also non-Ended (`A5`); rejects Closed items (`409`); verifies submitted `x_px` classifies as Stretch in `targetSprintId` via pure geometry; if `targetSprintId !== item.sprintId`, validates source started-Sprint guard, updates `sprint_id` + derived `pi_id`, clears prior `stretch_reason`, sets `commitment_type = 'stretch'`, and writes **one** coherent History event (`"Sprint changed and designated as Stretch"`); if same Sprint, sets `commitment_type = 'stretch'`, clears stale `stretch_reason`, and writes `"Designated as Stretch"`; preserves `backlog_rank` and upserts `board_placements` (materializing unplaced board cards first per `M1`) atomically.
    - **Commit (`action = 'commit'`)**: Validates non-started Sprint and non-Closed item (`409`); verifies submitted `x_px` classifies as Committed inside `item.sprintId`; sets `commitment_type = 'committed'` and `stretch_reason = null`; writes `"Stretch cleared; returned to Committed"`; preserves `backlog_rank` and upserts `board_placements` (materializing unplaced board cards first per `M1`) atomically.
- **Placement Invalidation Triggers**:
  - `backlog-service.ts` (`moveBacklogItem`): when `sprint_id` changes → `invalidateWorkItemBoardPlacementsInTx(tx, [id])`.
  - `work-item-service.ts` (`updateWorkItem`): when `sprint_id`, `project_id`, **or `commitment_type`** changes → `invalidateWorkItemBoardPlacementsInTx(tx, [id])` (`M2`).
  - `work-item-lifecycle-service.ts` (`moveWorkItemTeam`, `removeWorkItem`, `deleteWorkItem`): → `invalidateWorkItemBoardPlacementsInTx(tx, [id])`.
  - `registry-service.ts` (`updateFeature`, `moveProjectFeatures`): when `project_id` changes → `invalidateFeatureBoardPlacementsInTx(tx, featureIds)` and `invalidateWorkItemBoardPlacementsInTx(tx, movedWorkItemIds)`; on `deleteFeature` → `invalidateFeatureBoardPlacementsInTx(tx, [id])`.
- **First-Write Materialization (`M1`)**: `GET /api/pi-board` stays strictly read-only. Whenever a board instance receives a layout write (`saveBoardPlacement`, `saveLaneHeight`) or drop (`dropBoardWorkItem`, `moveBufferSprint`) in either `Stories` or `Features` view, the same transaction first persists the deterministic auto-placed positions of any currently unplaced cards/bars in that board instance (`materializeUnplacedBoardSubjectsInTx`) before saving the moved subject, preventing later unplaced cards from shifting into the vacated slot on reload.

### 3.2 `team_category_allocations` & `teams.deduction_mode` (Unchanged Schema; Live Planned SP Read Model)

- `readTeamPiPlannedSp(tx, teamId, iterationIds)` queries:
  1. `work_items`: `WHERE team_id = teamId AND is_removed = false AND sprint_id IN (iterationIds)` — sums `COALESCE(size_sp, 0)` per `sprint_id` (and separately for `commitment_type = 'stretch'` vs. base) and per `(category_id, sprint_id)`.
  2. `buffers`: `WHERE team_id = teamId AND status = 'reserved' AND iteration_id IN (iterationIds)` — sums `size_sp` per `iteration_id` (included in base planned SP, distinct from committed Work Items) and per `(category_id, iteration_id)`.
- Feeds directly into F004's existing `CapacityEngineInput.plannedSpByIteration` and `plannedSpByCategoryAndIteration` (`src/domain/capacity/engine.ts`). Any **archived** development category that still has non-zero Planned SP in the selected PI is returned in a read-only `archivedPlannedCategories` breakdown so `TeamAllocationMatrix` displays it outside the editable 100% total and rows always reconcile with the `Planned SP` footer (`m6`).
- `teams.deduction_mode` toggled via existing `PATCH /api/capacity/team-settings` changes only `teams.deduction_mode` (`A2`); `overhead_deductions` and `team_overhead_defaults` values remain completely untouched.

---

## 4. Derived Domain Rules (Never Stored as Truth)

### 4.1 Feature Status Roll-Up (`A3`, `src/domain/registry/feature-rollup.ts`)

Given all active (`is_removed = false`) child `work_items` of a Feature and each item's `workflow_states.state_type` (`'waiting' | 'active' | 'done'`):

| Condition on active child Work Items | Derived Status | Icon |
|---|---|---|
| `count === 0` | `not_started` (`"Not started"`) | `status-not-started` |
| Every item has `state_type === 'done'` | `done` (`"Done"`) | `status-done` |
| At least one item has `state_type === 'active'`, **or** at least one item has `state_type === 'done'` while others are `'waiting'` | `in_progress` (`"In progress"`) | `status-in-progress` |
| Every item has `state_type === 'waiting'` | `not_started` (`"Not started"`) | `status-not-started` |

`Removed` work items (`is_removed = true`) are always excluded from status roll-up, SP totals, Story counts, and Sprint spans.

### 4.2 Derived Feature Sprint Span (`A4`)

For a Team PI Board (`teamId`, `piId`) with chronological active Sprints `[S_0, S_1, ..., S_{k-1}]`:
- Filter the Feature's active non-`Removed` child Work Items to those whose `sprint_id` is in `[S_0 .. S_{k-1}]`.
- If none match → Feature is **unscheduled** on this PI board (counted in the quiet unscheduled-Features notice; not rendered as a timeline bar).
- Otherwise: `startSprintIndex = min(index(item.sprint_id))`, `endSprintIndex = max(index(item.sprint_id))`.
- Horizontal span is `[startSprintIndex .. endSprintIndex]` inclusive, strictly derived and never persisted or manually edited.
- Total SP and Done/In-Progress/Total counts shown on the Feature bar aggregate **all** active non-`Removed` child Work Items belonging to the Feature (including unscheduled items with `sprint_id IS NULL`).

### 4.3 Sprint Fence Stretch Classification (`A5`, `M2`, `M3`, `src/domain/pi-board/fence.ts`)

Geometry classification and lifecycle eligibility are intentionally split into **two pure functions** so persisted Stretch placements never become falsely "stale" when a Sprint ends over time (`M2`):

1. **Pure geometry (`classifyBoardGeometryX(boardX, sprintCount, subjectType)`)** — used for read-time validity checks and same-state repositioning:
   - Given unscaled geometry (`CARD_WIDTH = 232`, `SPRINT_COL_WIDTH = 530`, `N` active Sprints `0..N-1`) and board-absolute `boardX = sprintIndex * SPRINT_COL_WIDTH + xPx`, return `null` for non-finite coordinates or positions outside `[0, N * SPRINT_COL_WIDTH - CARD_WIDTH]`.
   - `leftCol = floor(boardX / SPRINT_COL_WIDTH)`, `rightCol = floor((boardX + CARD_WIDTH - 1) / SPRINT_COL_WIDTH)`.
   - If `leftCol === rightCol`: `{ sprintIndex: leftCol, isStretch: false }`.
   - If `leftCol !== rightCol` (crossing fence at `fenceX = (leftCol + 1) * SPRINT_COL_WIDTH`, `leftOverlap = fenceX - boardX`, `rightOverlap = boardX + CARD_WIDTH - fenceX`):
     - **Work Items**: If `leftOverlap >= CARD_WIDTH * 0.25 && rightOverlap >= CARD_WIDTH * 0.25`, returns `{ sprintIndex: leftCol, isStretch: true }`; otherwise majority Sprint `{ sprintIndex: leftOverlap >= rightOverlap ? leftCol : rightCol, isStretch: false }`.
     - **Buffers**: Never Stretch; always returns majority Sprint `{ sprintIndex: leftOverlap >= rightOverlap ? leftCol : rightCol, isStretch: false }`.
2. **Drop validation & coordinate normalization (`classifyBoardDrop(boardX, sprints, subjectType, sourceSprint)` & `normalizeCommittedColumnX(xPx)`)** — invoked on client drop preview AND authoritatively on the server in `POST /api/pi-board/drop` (`m1`):
   - For pointer input, round finite `boardX` with `Math.round`, then clamp to the board before classifying. The server first validates the submitted integer coordinates with strict `classifyBoardGeometryX` and rejects off-board writes.
   - If `subjectType === 'work_item'` and geometry yields `isStretch: true`, enforces `A5` eligibility: `sourceSprint` (if any) must NOT be Ended, `sprints[leftCol]` must NOT be Ended, `leftCol < sprints.length - 1`, and `sprints[leftCol + 1]` must NOT be Ended.
   - When Stretch is disallowed on a fence (Ended Sprint on either side, or right edge of PI's final Sprint) and the majority Sprint is an eligible active Sprint, `normalizeCommittedColumnX(xPx)` clamps column-relative `xPx` into `[0, SPRINT_COL_WIDTH - CARD_WIDTH]` (`0..298`) of that majority Sprint for preview, drop submission, persistence, and reload — ensuring submitted coordinates always agree with Committed geometry on the server. (If the majority Sprint is Ended, drop is rejected cleanly and card returns to origin.)

*(Note: `work_items.commitment_type` is always the truth; geometry is interpreted only on drop. A persisted Stretch card in the PI's final Sprint or a Sprint that has since ended keeps its saved placement.)*

---

## 5. Locking, Concurrency & Migration Safety

- **Canonical Lock Order**:
  - `dropBoardWorkItem` & `moveBacklogItem`: lock `work_items` row (`FOR UPDATE`); because `dropBoardWorkItem` does not mutate `backlog_rank`, it does not need to reorder Team ranks (and still checks `expectedMutationVersion`, returning `409 CONFLICT` if modified concurrently).
  - `updateBuffer` / `moveBufferSprint` / `deleteBuffer`: lock `buffers` row (`FOR UPDATE`), require and verify `expectedMutationVersion` (`409 CONFLICT` on mismatch), increment `mutation_version` on every `updateBuffer` and `moveBufferSprint`, and update/delete placements atomically.
  - `updateFeature` / `updateFeatureWithImpact` (Change Project / Move PI): lock `features` row (`FOR UPDATE`), lock affected child `work_items` rows (`ORDER BY id ASC FOR UPDATE` via `reconcileFeatureWorkItems`), verify optional `expectedImpactPreviewRevision` (SHA-256 over Feature `id`/`projectId`/`piId`/`updatedAt`, sorted child Work Items' `id`/`projectId`/`piId`/`sprintId`/`isRemoved`/`mutationVersion`, and sorted matching `board_placements` rows' `id`/`boardInstanceId`/`subjectType`/`subjectId`/`visualLaneKey`/`xPx`/`yPx`/`updatedAt` — returning `409 CONFLICT` if Feature, child items, OR card placements changed since preview), apply updates, write history events, and invalidate `board_placements` atomically. Keep `updateFeature(...)` returning `Promise<FeatureDetail>` for backward compatibility with existing F006/F007 callers and export sibling `updateFeatureWithImpact(...)` returning `{ feature, impactSummary }` for the HTTP PATCH adapter.
- **Migration `0011 → 0012`**: Purely additive (`CREATE TABLE` + `CREATE INDEX`). Zero existing tables altered; zero risk of breaking existing rows. `db:backup` / `db:restore` automatically snapshots and verifies all PGlite cluster files including the six new tables.
