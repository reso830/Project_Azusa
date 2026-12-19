# Research & Technical Decisions: Team Backlog (F008)

**Feature**: F008 — Team Backlog (`008-team-backlog`)  
**Date**: 2026-12-16  
**Spec**: [spec.md](./spec.md)

---

## 1. Persistent Ranking Representation (`work_items.backlog_rank`)

### Decision
Use a Team-scoped **gap-spaced integer** column `work_items.backlog_rank INTEGER NOT NULL` with default step **`1024`**, enforced by `UNIQUE (team_id, backlog_rank)` (**without** a positive `CHECK` constraint), and serialized per Team via `SELECT id FROM teams WHERE id = $teamId FOR UPDATE` inside write transactions.

### Why No Positive `CHECK` Constraint
- PostgreSQL/PGlite evaluates `CHECK` constraints per row immediately. Staging rows at `-row_number` during a two-phase unique-safe rebalance violates `CHECK (backlog_rank > 0)` (reproduced with SQLSTATE `23514`).
- Dropping the positive `CHECK` keeps the two-phase shift (`SET backlog_rank = -row_number` → `SET backlog_rank = row_number * 1024`) collision-free, simple, and native to Drizzle + PGlite while `UNIQUE (team_id, backlog_rank)` + `NOT NULL` still guarantees a strict total order. All settled ranks remain positive (`1024, 2048, 3072, ...`).

### Preserving Unrelated Rows & Handling Overflow
- **Single-row update on ordinary moves**: Moving an item between neighbors `(prevRank, nextRank)` computes `Math.floor((prevRank + nextRank) / 2)`. Only the moved item's row is updated; unrelated items keep their `backlog_rank`, `updated_at`, and `mutation_version` untouched.
- **Preserving `updated_at` on rebalance**: Because `src/persistence/schema/common.ts` attaches Drizzle `$onUpdate` to `updatedAt`, `rebalanceTeamBacklogRanks` MUST execute raw SQL (`tx.execute(sql`...`)`) updating **only** `backlog_rank` so unrelated Team rows keep their exact `updated_at`, `updated_by`, and `mutation_version`.
- **Bounded `INT4` arithmetic on both midpoint and bottom-append**:
  - Bottom-append (`allocateNextBottomBacklogRank(tx, teamId)`): checks if `maxRank > 2_147_483_647 - 1024`; if so, runs `rebalanceTeamBacklogRanks(tx, teamId)` first, then returns `newMax + 1024`.
  - Midpoint insertion: triggers `rebalanceTeamBacklogRanks(tx, teamId)` whenever `nextRank - prevRank <= 1` or inserting before `rank <= 1`.
- **Two-Team transfer locking & post-lock Team revalidation**:
  - `moveWorkItemTeam` locks both source `fromTeamId` and destination `toTeamId` in ascending UUID order (`SELECT id FROM teams WHERE id IN ($1, $2) ORDER BY id ASC FOR UPDATE`) before locking `work_items` `FOR UPDATE`, preventing deadlocks with concurrent rebalances on either Team.
  - `restoreWorkItem` and `updateWorkItem` (when `sprintId` is in payload) must discover `teamId` before acquiring `lockTeamForRanking(tx, teamId)`. After acquiring `lockWorkItem(tx, workItemId)`, they MUST verify `lockedItem.teamId === teamId` via a shared helper `lockItemWithTeamLock(tx, workItemId)` and throw `ConflictError` (`409 CONFLICT`) if a concurrent Team transfer changed `teamId` in between, preventing any stale-Team rank write.

---

## 2. Filtered-List Reorder & Destination-Scoped Anchor Semantics

### Decision
Express Backlog reorder/move placement using **destination-validated neighbor anchors**:
- `targetSprintId: string | null` (`null` = Backlog)
- `piId?: string | null` (the active PI context for Backlog section membership validation)
- `placement`:
  - `{ mode: 'end' }` — append to the bottom of the Team's rank order (used by `⋯` menu moves, collapsed/empty section drops, and modal/page Sprint changes).
  - `{ mode: 'before', anchorItemId: string, expectedAnchorMutationVersion: number }` — place immediately before `anchorItemId` (`expectedAnchorMutationVersion` required).
  - `{ mode: 'after', anchorItemId: string, expectedAnchorMutationVersion: number }` — place immediately after `anchorItemId` (`expectedAnchorMutationVersion` required).

### Validation Rules
- `anchorItemId` must exist (`404`), belong to `teamId` (`400`), not equal `workItemId` (`400`), and not be `Removed` (`409`).
- **Destination-section binding**: `anchorItemId` MUST currently belong to the intended destination section:
  - When `targetSprintId !== null`: `anchor.sprintId === targetSprintId` (`409 CONFLICT` otherwise).
  - When `targetSprintId === null` and `piId` is provided: `anchor.sprintId === null && (anchor.piId === null || anchor.piId === piId)` (`409 CONFLICT` otherwise).
  - When `targetSprintId === null` and `piId` is omitted or `null` (no-PI view): `anchor.sprintId === null && anchor.piId === null` (matching `GET /api/backlog` with no PI; `409 CONFLICT` otherwise).
- **Stale-anchor detection**: `expectedAnchorMutationVersion` is **required** for `'before'` and `'after'` placements; mismatch returns `409 CONFLICT`. Under relative-to-anchor semantics, concurrent moves touching disjoint items/anchors in the same section remain valid, while any concurrent edit or move to either the moved item or the anchor item is rejected with `409 CONFLICT`.
- **Client recovery**: On `409 CONFLICT` or `404 NOT_FOUND` (e.g. deleted anchor), roll back optimistic UI state and immediately refetch authoritative `GET /api/backlog` so the client never restores a stale pre-drag list.

---

## 3. Shared Sprint-Change Operation, Ended Sprints & Stretch Reset (`v4.1 §1.1–§1.2`, `A2`, `A3`, `A6`, `A7`)

### Decision
Consolidate all Sprint assignment validation, PI derivation, ended-Sprint blocking, Team-scoped started-Sprint blocking, Stretch auto-reset, and History logging into **one** authoritative helper `applySprintChangeInTx(tx, item, nextSprintId, actor, options)` called by:
1. `moveBacklogItem` (`POST /api/backlog/move`)
2. `updateWorkItem` (`PATCH /api/work-items/[id]`) — replacing duplicate Sprint validation and History logging in `checkLinks` / `recordPatchHistory` so each Sprint change writes **exactly one** History event whose `summary` visibly names any automatic Stretch → Committed reset, and appends the item to the bottom of its target section (`A7`).
3. `moveWorkItemTeam` (`POST /api/work-items/[id]/move-team`) — when clearing a non-null `sprintId`, enforcing the Team-scoped started-Sprint guard on `(item.teamId, item.sprintId)` and resetting Stretch + recording it visibly in History while retaining the transfer's explicit `piId = null` clearing and `work_item_team_changes` audit.
4. Future F009 Team PI Board move service.

### Precedence & Guards
- **Team-scoped started-Sprint guard**: `assertSprintMutableForBacklog(tx, teamId, sprintId, options)` takes `(tx, teamId, sprintId)` because Teams share ART Sprint IDs (`iterations.id`) while starting Sprints independently.
- **Ended-Sprint guard (`A6`)**: `assertSprintNotEndedForAssignment(sprint, teamOffsetWorkdays, today)` rejects setting/changing `sprintId` to any Sprint whose Team-offset `scheduledEndDate < today` with `409 CONFLICT` across `POST /api/work-items`, `PATCH /api/work-items/[id]`, and `POST /api/backlog/move`. Unrelated edits to items already in an ended Sprint bypass this check because `sprintId` is unchanged.
- **PATCH simultaneous Sprint + Stretch**: If a single `PATCH` changes `sprintId` and also sends `commitmentType: 'stretch'`, the Sprint-change Stretch reset wins (`commitmentType = 'committed'`, `stretchReason = null`).

---

## 4. Drag-and-Drop Library Selection (Constitution Principle IV & Handoff v4.0 §13.17)

### Decision
Adopt **`@dnd-kit/core`**, **`@dnd-kit/sortable`**, and **`@dnd-kit/utilities`** (MIT-licensed, local-only, explicitly designated by Handoff v4.0 §13.17 & v4.1 §2), paired with `Move up` / `Move down` actions in the `⋯` menu (`D8`, moving past the adjacent visible row and disabled at visible section ends).

---

## 5. Single Server-Derived Clock, Ended/Current Sprint Classification, Aging & Missed Target

### Decision
All Backlog reads, Sprint pickers, and scheduling writes use **one server-derived `today` + `timeZone`** resolved by `resolveOperatorToday(tx, viewerTz?, options?)`:
1. If `options.today` is supplied (tests only), use `options.today` (and `options.timeZone ?? serverTz`).
2. Otherwise, determine the authoritative timezone:
   - Linked F021 local operator's saved **home timezone** (`member_preferences.home_time_zone`) when present (matching `OrganizationContext`).
   - Otherwise, validated IANA `tz` supplied by the caller (e.g. browser timezone), or server-local timezone as fallback.
3. Compute `today = formatLocalDate(new Date(), timeZone).replaceAll('/', '-')` **on the server**.

**Why**:
- Clients never supply a raw `today` date on write endpoints (`POST /api/backlog/move`, `POST /api/work-items`, `PATCH /api/work-items/[id]`), so an overnight stale browser tab cannot bypass the ended-Sprint guard (`A6`).
- Backlog `GET`, F007 `readPickerOptions`, and all Sprint writes resolve `today` from the exact same timezone precedence (home timezone → validated viewer `tz` → server-local), eliminating midnight drift between screens.
- Aging converts `work_item_state_changes.changed_at` (fallback `work_items.created_at`) to `YYYY-MM-DD` in that exact same `timeZone` (`formatLocalDate(ts, timeZone)`), so pre-08:00 local timestamps never drift a day early via UTC.

### Sprint Classification & Flag Rules
- **Ended Sprints** (`scheduledEndDate < today`): Rendered above Current Sprint in calendar order **only while containing ≥ 1 non-`Removed`, non-`Closed` item** (evaluated before filters; while shown, `Closed` items stay listed and counted; `acceptsIncomingMoves = false`, while within-section drag/keyboard/menu reordering remains enabled). Temporary until F015 (`A6`).
- **Current Sprint** (`scheduledStartDate <= today <= scheduledEndDate`, or officially started once F013 exists).
- **Upcoming Sprints** (`scheduledStartDate > today`, chronological order).
- **Aging flag** (Ended Sprints & Current Sprint, per v4.0 §12.4): `done`-type states (`Verification`, `Closed`) never age; `≥ 5d` red, `≥ 3d` amber, `< 3d` none. *(Note: v4.0 §12.4 uses `≥ 3`; prototype `TeamBacklog.dc.html` used `> 3` — implementation follows v4.0 §12.4.)*
- **Missed target flag** (Ended Sprints & Current Sprint, per v4.0 §12.4): `target_date !== null` and `today > target_date` and `currentState.stateType !== 'done'` and `currentStateSortOrder < targetStateSortOrder`.
- **Blocked flag** (all sections): Shown whenever `is_blocked === true`.
