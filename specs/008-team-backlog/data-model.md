# Data Model: Team Backlog (F008)

**Feature**: F008 — Team Backlog (`008-team-backlog`)  
**Date**: 2026-12-16  
**Migration**: `0011_team_backlog_ranking.sql` (upgrades from `0010_allow_unassigned_sprint_work_items.sql`)  
**App Version**: `0.11.0`

---

## 1. Schema Changes (`src/persistence/schema/work-items.ts`)

### Additive Column on `work_items`

| Column | SQL Type | Constraints | Semantics |
|---|---|---|---|
| `backlog_rank` | `integer` | `NOT NULL` | Authoritative Team-scoped priority rank for all work-item types (Full Story, Light Story, Bug). Lower value = higher priority. Gap-spaced with default step `1024`. No positive `CHECK` constraint so two-phase negative-shift rebalancing executes cleanly under PostgreSQL/PGlite per-row checks; settled ranks are always positive (`1024, 2048, ...`). |

### Indexes & Uniqueness on `work_items`

| Index Name | Definition | Purpose |
|---|---|---|
| `work_items_team_backlog_rank_unique` | `UNIQUE (team_id, backlog_rank)` | Guarantees no two work items on the same Team ever share a rank or produce nondeterministic display order. |
| `work_items_team_active_rank_idx` | `INDEX (team_id, is_removed, backlog_rank)` | Fast ordered Backlog reads for active Team items. |

---

## 2. Migration `0011_team_backlog_ranking.sql`

Additive, deterministic upgrade from `0010_allow_unassigned_sprint_work_items.sql`:

1. `ALTER TABLE work_items ADD COLUMN backlog_rank integer;`
2. Deterministic backfill partitioned by `team_id` (using numeric key suffix so `WI-2` precedes `WI-10` when `created_at` matches):
   ```sql
   WITH ranked AS (
     SELECT
       id,
       ROW_NUMBER() OVER (
         PARTITION BY team_id
         ORDER BY created_at ASC, CAST(substring(work_item_key FROM 4) AS INTEGER) ASC, id ASC
       ) * 1024 AS initial_rank
     FROM work_items
   )
   UPDATE work_items w
   SET backlog_rank = r.initial_rank
   FROM ranked r
   WHERE w.id = r.id;
   ```
3. Enforce constraints and indexes:
   - `ALTER TABLE work_items ALTER COLUMN backlog_rank SET NOT NULL;`
   - `CREATE UNIQUE INDEX work_items_team_backlog_rank_unique ON work_items (team_id, backlog_rank);`
   - `CREATE INDEX work_items_team_active_rank_idx ON work_items (team_id, is_removed, backlog_rank);`

**Data preservation guarantees**:
- Preserves 100% of existing `id`, `work_item_key`, `project_id`, `team_id`, `feature_id`, `pi_id`, `sprint_id`, `size_sp`, `state_id`, `is_removed`, `mutation_version`, `updated_at`, checklists, repro steps, Tags, comments, and History rows.

---

## 3. Domain Invariants & Lifecycle Rules

### 3.1 Ranking Invariants & Lock Ordering
- **Single rank per Team**: Stories (Full and Light) and Bugs share one `backlog_rank` space per `team_id`. No separate Priority field and no per-Sprint independent priority exist.
- **Canonical lock ordering & Team revalidation**: Every rank-writing transaction locks `teams` (`FOR UPDATE`) **before** locking `work_items` (`FOR UPDATE`).
  - For `moveWorkItemTeam` (which changes membership of two Teams' rank sets), lock both `fromTeamId` and `toTeamId` in ascending `id` order (`SELECT id FROM teams WHERE id IN ($1, $2) ORDER BY id ASC FOR UPDATE`) before locking `work_items`.
  - For `restoreWorkItem` and `updateWorkItem` (when `sprintId` is present), discover `teamId`, acquire `lockTeamForRanking(tx, teamId)`, acquire `lockWorkItem(tx, workItemId)`, and **revalidate `lockedItem.teamId === teamId`** (`lockItemWithTeamLock`); if a concurrent transfer changed `teamId` between discovery and the item lock, reject with `409 CONFLICT` so no rank is ever written under the wrong Team lock.
- **Bottom-append insertion (`A4`, `A7`)**: Every operation that introduces or reschedules an item without an explicit drop anchor calls `allocateNextBottomBacklogRank(tx, teamId)` (which rebalances automatically if `maxRank > 2_147_483_647 - 1024`, then returns `COALESCE(MAX(backlog_rank), 0) + 1024`):
  - `createWorkItem` (new item)
  - `duplicateWorkItem` (duplicated copy)
  - `restoreWorkItem` (restored `Removed` item — never restores its pre-removal rank)
  - `moveWorkItemTeam` (transferred-in item — receives bottom rank in destination `toTeamId`)
  - `updateWorkItem` (`PATCH /api/work-items/[id]` when `sprintId` actually changes — `A7`; selecting the same Sprint changes neither rank nor Stretch)
  - `moveBacklogItem` with `{ mode: 'end' }` (`⋯` menu move, collapsed/empty section drop)
- **Within-section reorder**: Updates `backlog_rank`, `updated_at`, `updated_by`, and `mutation_version` on the moved item only. Never mutates `size_sp`, `state_id`, `owner_id`, `commitment_type`, `stretch_reason`, `pi_id`, or `sprint_id`.
- **Collision-free rebalancing**: When `nextRank - prevRank <= 1` (or inserting before `rank <= 1`, or `maxRank > 2_147_483_647 - 1024`), re-space all items in `team_id` in ascending `backlog_rank` order inside the Team-locked transaction using raw SQL two-phase shift (`SET backlog_rank = -row_num` → `SET backlog_rank = row_num * 1024`). Raw SQL bypasses Drizzle `$onUpdate` so unrelated Team rows keep their exact `updated_at`, `updated_by`, and `mutation_version`.

### 3.2 Shared Sprint-Change, Ended/Started Guards & Stretch Reset (`v4.1 §1.1–§1.2`, `A1`, `A2`, `A3`, `A6`, `A7`)
When `nextSprintId !== item.sprintId`:
- **Team-scoped started-Sprint guard (`A3`)**: Check `assertSprintMutableForBacklog(tx, item.teamId, sprintId, options)` on source Sprint (if non-null) and destination Sprint (if non-null). Reject with `409 CONFLICT` if that Team's Sprint is officially started (F013 hook; injectable `isSprintStarted(tx, teamId, sprintId)` in F008).
- **Ended-Sprint guard (`A6`)**: When setting/changing `sprintId` to a non-null Sprint (in `createWorkItem`, `updateWorkItem`, or `moveBacklogItem`), check `assertSprintNotEndedForAssignment(sprint, team.sprintOffsetWorkdays, today)` (`scheduledEndDate < today` → `409 CONFLICT`). Unrelated edits to items already in an ended Sprint do not trigger this check.
- **Closed-item guard**: Changing a `Closed` item's Sprint (including moving to Backlog) is rejected with `409 CONFLICT` (`"Reopen the work item before changing its Sprint."`). Same-section rank-only reorder of a `Closed` item is allowed.
- **Move to Sprint (`nextSprintId !== null`)**:
  - Destination Sprint must exist, have `record_status = 'active'`, belong to an `active` PI with `pi.train_id === item.train_id`, and not be ended.
  - Sets `sprint_id = nextSprintId` and derives `pi_id = sprint.piId`.
  - Returns non-blocking advisory warning if `item.feature_id` belongs to a different PI.
- **Move to Backlog (`nextSprintId === null`)**:
  - Clears `sprint_id = null` and **preserves `pi_id`** (`A1`) (except `moveWorkItemTeam` which explicitly clears `pi_id = null`, and `PATCH` when an explicit `piId` — `null` or another active PI in the same ART — is sent).
- **Automatic Stretch reset (`A2`)**:
  - If `item.commitment_type === 'stretch'`, sets `commitment_type = 'committed'` and `stretch_reason = null` (winning over any simultaneous `commitmentType: 'stretch'` sent in the same `PATCH` payload).
  - Writes **one** `work_item_history_events` row per Sprint change whose human-readable `summary` explicitly names the automatic Stretch → Committed reset (so `HistoryTimeline` renders it visibly).
- **Commitment boundary (Principle III)**: Never writes or mutates `PlanVersion`, `PICommitment`, `SprintCommitment`, or `Actuals`.

### 3.3 Read-Model Contracts (`src/domain/backlog/read-models.ts`)

```ts
export type BacklogSectionKind =
  | 'ended_sprint'
  | 'current_sprint'
  | 'upcoming_sprint'
  | 'backlog';

export type BacklogFlagSummary = {
  blockedCount: number;
  missedTargetCount: number;
  agingCount: number;
};

export type BacklogRowFlags = {
  isBlocked: boolean;
  blockedReason: string | null;
  aging: { days: number; severity: 'amber' | 'red'; stateName: string } | null;
  missedTarget: { targetDate: string; daysLate: number } | null;
};

export type BacklogCarryOverInfo = {
  isCarriedOver: boolean;
  carriedOverFromSprintId: string | null;
  carriedOverFromSprintName: string | null;
};

export type BacklogRow = {
  id: string;
  workItemKey: string;
  itemType: 'story' | 'bug';
  title: string;
  backlogRank: number;
  mutationVersion: number;
  piId: string | null;
  sprintId: string | null;
  sizeSp: number | null;
  commitmentType: 'committed' | 'stretch' | 'unplanned';
  category: { id: string; name: string; color: string; semanticRole: string | null };
  feature: { id: string; featureKey: string; name: string; color: string; piId: string | null } | null;
  state: { id: string; slug: string; name: string; stateType: 'waiting' | 'active' | 'done'; color: string };
  owner: { id: string; fullName: string; initials: string; avatarColor: string } | null;
  flags: BacklogRowFlags;
  carryOver: BacklogCarryOverInfo; // Defaults to { isCarriedOver: false, ... } until F015 supplies authoritative SprintClose data
  hasFeaturePiMismatch: boolean;
};

export type BacklogSection = {
  key: string; // iterationId for Sprint sections, 'backlog' for Backlog
  kind: BacklogSectionKind;
  sprintId: string | null;
  name: string;
  scheduledStartDate: string | null;
  scheduledEndDate: string | null;
  sprintGoal: string | null; // null until F013 persists Sprint goals
  isSprintStarted: boolean; // false until F013 persists started Sprint lifecycle
  acceptsIncomingMoves: boolean; // false for ended_sprint and started Sprints (within-section reorder stays enabled)
  totalCount: number;
  totalSp: number;
  filteredCount: number;
  filteredSp: number;
  flags: BacklogFlagSummary;
  items: BacklogRow[];
};
```

### 3.4 Section Visibility, Flag Rules & Carry-Over Contract
- **Ended Sprint visibility (`A6`)**: Included only when `scheduledEndDate < today` AND the section has at least one active item with `state.slug !== 'closed'` (evaluated before filters). `acceptsIncomingMoves = false` (never accepts incoming moves from other sections, while within-section drag, keyboard, and menu reordering remains enabled). Rows display `State`, `Blocked`, `Aging`, and `Missed target`, with header flag counters (same as Current Sprint).
- **Section ordering**: Within each section, items sort by `(carryOver.isCarriedOver DESC, backlogRank ASC)` — in F008 `isCarriedOver` is always `false`, so order is strictly `backlogRank ASC`.
