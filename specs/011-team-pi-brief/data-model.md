# Data Model: Team PI Brief (F011)

**Feature**: F011 — Team PI Brief (`011-team-pi-brief`)  
**Date**: 2026-12-26  
**Migration**: `0015_team_pi_brief.sql` (upgrades cleanly from `0014_dependencies_delivery_flow.sql`; `APP_VERSION = '0.14.0'`)

---

## 1. Entity Relationship Overview

```mermaid
erDiagram
  TRAINS ||--o{ EXTERNAL_DEPENDENCIES : scopes
  ITERATIONS ||--o{ EXTERNAL_DEPENDENCIES : "landing_sprint (nullable)"
  WORK_ITEMS ||--o{ WORK_ITEM_EXTERNAL_DEPENDENCIES : links
  EXTERNAL_DEPENDENCIES ||--o{ WORK_ITEM_EXTERNAL_DEPENDENCIES : links

  TEAMS ||--o{ PI_OBJECTIVES : owns
  PIS ||--o{ PI_OBJECTIVES : scopes
  PI_OBJECTIVES ||--o{ PI_OBJECTIVE_FEATURES : links
  FEATURES ||--o{ PI_OBJECTIVE_FEATURES : supports

  TEAMS ||--o{ CONFIDENCE_VOTES : records
  PIS ||--o{ CONFIDENCE_VOTES : scopes
  TEAMS ||--o{ VOTE_COMMENTS : holds
  PIS ||--o{ VOTE_COMMENTS : scopes

  TEAMS ||--o{ RISK_KEY_COUNTERS : sequences
  PIS ||--o{ RISK_KEY_COUNTERS : sequences
  TRAINS ||--o{ RISKS : scopes
  TEAMS ||--o{ RISKS : "owns (scope=team)"
  PIS ||--o{ RISKS : scopes
  MEMBERS ||--o{ RISKS : "owns (optional)"
  ITERATIONS ||--o{ RISKS : "due_sprint (optional)"
  RISKS ||--o{ RISK_LINKS : references
  RISKS ||--o{ RISK_HISTORY_EVENTS : logs
```

---

## 2. Schema Changes (`0015_team_pi_brief.sql`)

### 2.1 Altered Table: `external_dependencies` (`src/persistence/schema/dependencies.ts`)

Additive columns added to F010's `external_dependencies`:

| Column | Type | Constraints / Default | Purpose |
|---|---|---|---|
| `direction` | `text` | `NOT NULL DEFAULT 'predecessor'`, `CHECK (direction IN ('predecessor', 'successor'))` | Shared record direction: `'predecessor'` = outside party delivers to Azusa work item(s); `'successor'` = outside party waits on Azusa work item(s) (`A2`). All existing F010 rows migrate as `'predecessor'`. |
| `landing_sprint_manual` | `boolean` | `NOT NULL DEFAULT false` | Explicit manual tracker-drag override flag (`A2`). Migration backfills `true` for existing rows where `landing_sprint_id IS NOT NULL` so existing F010 placements are never silently overwritten; `false` where `landing_sprint_id IS NULL`. |
| `last_arrived_at` | `timestamptz` | `NULL` | Preserves historical arrival timestamp recorded on post-`0015` arrival transitions across direction reversals (`predecessor → successor → predecessor` `A2`). Left `NULL` for pre-`0015` migrated rows (not approximated from `updated_at`). |

Additional invariant constraint:
- `CHECK (direction = 'predecessor' OR status = 'upcoming')` (`external_dependencies_outgoing_status_valid`) — guarantees at the DB layer that an outgoing external dependency (`direction = 'successor'`) can never hold `status = 'arrived'` (`A2`).

Preserved columns (untouched by migration `0015`):
- `external_dependencies.note`, `work_item_dependencies.name`, `work_item_dependencies.note` remain intact (`A3`).

### 2.2 New Table: `pi_objectives` (`src/persistence/schema/pi-brief.ts`)

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | `text` | `PRIMARY KEY` (UUIDv4) | Stable objective identity (F012 snapshot reference). |
| `team_id` | `text` | `NOT NULL`, FK `teams(id) ON DELETE RESTRICT` | Owning Team. |
| `pi_id` | `text` | `NOT NULL`, FK `pis(id) ON DELETE RESTRICT` | Owning PI. |
| `text` | `text` | `NOT NULL`, `CHECK (length(trim(text)) > 0 AND length(text) <= 280)` | Objective outcome statement. |
| `commitment` | `text` | `NOT NULL`, `CHECK (commitment IN ('committed', 'uncommitted'))` | Independent of Story/Bug commitment or Stretch. |
| `bv_planned` | `integer` | `NOT NULL`, `CHECK (bv_planned BETWEEN 1 AND 10)` | Planned Business Value (1–10). |
| `bv_actual` | `integer` | `NULL`, `CHECK (bv_actual IS NULL OR bv_actual BETWEEN 0 AND 10)` | Reserved for F012 PI Results (unexposed in F011). |
| `scored_by` | `text` | `NULL`, `CHECK (scored_by IS NULL OR length(trim(scored_by)) > 0)` | Reserved for F012 PI Results (unexposed in F011). |
| `sort_order` | `integer` | `NOT NULL DEFAULT 0`, `CHECK (sort_order >= 0)` | Deterministic display order within `(team_id, pi_id)`. |
| `mutation_version` | `integer` | `NOT NULL DEFAULT 1`, `CHECK (mutation_version >= 1)` | Optimistic concurrency guard for edits and confirmed delete. |
| `created_at`, `updated_at`, `created_by`, `updated_by` | `auditColumns()` | Standard Azusa audit columns | Actor provenance. |

Indexes:
- `pi_objectives_team_pi_order_idx` on `(team_id, pi_id, sort_order, created_at)`.

### 2.3 New Table: `pi_objective_features` (`src/persistence/schema/pi-brief.ts`)

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `objective_id` | `text` | `NOT NULL`, FK `pi_objectives(id) ON DELETE CASCADE` | Objective side. |
| `feature_id` | `text` | `NOT NULL`, FK `features(id) ON DELETE CASCADE` | Feature side (many-to-many `A4`). |
| `created_at`, `created_by` | `timestamptz`, `text` | `NOT NULL` | Association audit. |

Constraints & Indexes:
- `PRIMARY KEY (objective_id, feature_id)`.
- `pi_objective_features_feature_idx` on `(feature_id)` (fast Feature page `Linked → PI objective` lookups).
- Domain/application invariant: `feature.owningTeamId === objective.teamId && feature.piId === objective.piId`. Zero linked rows is valid (UI displays `No feature · Platform Hygiene`).

### 2.4 New Table: `confidence_votes` *(Strictly Anonymous — `SR-003`)*

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | `text` | `PRIMARY KEY` (UUIDv4) | Tally record identity. |
| `team_id` | `text` | `NOT NULL`, FK `teams(id) ON DELETE RESTRICT` | Owning Team. |
| `pi_id` | `text` | `NOT NULL`, FK `pis(id) ON DELETE RESTRICT` | Owning PI. |
| `step` | `text` | `NOT NULL DEFAULT 'draft'`, `CHECK (step IN ('draft', 'final'))` | F012 step discriminator; F011 writes `'draft'` and hides step labels in UI. |
| `count_1` .. `count_5` | `integer` | `NOT NULL`, `CHECK (count_n >= 0)` | Hand counts per score 1–5. |
| `is_current` | `boolean` | `NOT NULL DEFAULT true` | Marks active tally; prior tallies stay persisted with `is_current = false` for F012 history. |
| `recorded_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Tally timestamp. |

**Deliberate exclusions**: No `created_by`, no `updated_by`, no `voter_member_id` (`SR-003`).

Indexes:
- `confidence_votes_current_unique`: `UNIQUE (team_id, pi_id, step) WHERE is_current = true`.
- `confidence_votes_history_idx` on `(team_id, pi_id, step, recorded_at DESC)`.

### 2.5 New Table: `vote_comments` *(Strictly Anonymous — `SR-003`)*

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | `text` | `PRIMARY KEY` (UUIDv4) | Comment identity. |
| `team_id` | `text` | `NOT NULL`, FK `teams(id) ON DELETE RESTRICT` | Owning Team. |
| `pi_id` | `text` | `NOT NULL`, FK `pis(id) ON DELETE RESTRICT` | Owning PI. |
| `step` | `text` | `NOT NULL DEFAULT 'draft'`, `CHECK (step IN ('draft', 'final'))` | F012 step discriminator (`'draft'` in F011). |
| `score` | `integer` | `NULL`, `CHECK (score IS NULL OR score BETWEEN 1 AND 5)` | Optional score chip (1–5). |
| `text` | `text` | `NOT NULL`, `CHECK (length(trim(text)) > 0 AND length(text) <= 1000)` | Comment body. |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Chronological ordering. |

**Deliberate exclusions**: No `created_by`, no `updated_by`, no author columns (`SR-003`).

Indexes:
- `vote_comments_scope_idx` on `(team_id, pi_id, step, created_at ASC, id ASC)`.

### 2.6 New Table: `risk_key_counters`

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `team_id` | `text` | `NOT NULL`, FK `teams(id) ON DELETE CASCADE` | Team scope (cascades cleanly if a Team with no live PI Brief artefacts is deleted). |
| `pi_id` | `text` | `NOT NULL`, FK `pis(id) ON DELETE CASCADE` | PI scope (cascades cleanly if a PI with no live PI Brief artefacts is deleted). |
| `next_number` | `integer` | `NOT NULL DEFAULT 1`, `CHECK (next_number >= 1)` | Next monotonic key integer (`1 → R-01`, `100 → R-100`). Never decremented on risk deletion (`A4`). |

Constraints:
- `PRIMARY KEY (team_id, pi_id)`.

### 2.7 New Table: `risks`

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | `text` | `PRIMARY KEY` (UUIDv4) | Stable risk identity. |
| `scope_type` | `text` | `NOT NULL DEFAULT 'team'`, `CHECK (scope_type IN ('team', 'art'))` | `'team'` in F011; `'art'` reserved for F019 (excluded from `/pi-brief`). |
| `train_id` | `text` | `NOT NULL`, FK `trains(id) ON DELETE RESTRICT` | Owning ART. |
| `team_id` | `text` | `NULL`, FK `teams(id) ON DELETE RESTRICT` | Owning Team (required when `scope_type = 'team'`). |
| `pi_id` | `text` | `NOT NULL`, FK `pis(id) ON DELETE RESTRICT` | Owning PI. |
| `risk_key` | `text` | `NOT NULL`, `CHECK (risk_key ~ '^R-[0-9]{2,}$')` | Monotonic per-Team/PI human key (`R-01`, `R-02`, …). |
| `title` | `text` | `NOT NULL`, `CHECK (length(trim(title)) > 0 AND length(title) <= 200)` | Only mandatory user field on Raise a risk (`A4`). |
| `description` | `text` | `NULL`, `CHECK (description IS NULL OR length(description) <= 4000)` | Optional risk context. |
| `roam_status` | `text` | `NOT NULL DEFAULT 'unroamed'`, `CHECK (roam_status IN ('unroamed', 'resolved', 'owned', 'accepted', 'mitigated'))` | ROAM classification (independent of `outcome`). |
| `owner_member_id` | `text` | `NULL`, FK `members(id) ON DELETE SET NULL` | Optional owner (eligible Team member). |
| `due_sprint_id` | `text` | `NULL`, FK `iterations(id) ON DELETE RESTRICT` | Optional due Sprint (belonging to `pi_id`). |
| `due_date` | `text` | `NULL`, `CHECK (due_date IS NULL OR due_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')` | Optional ISO due date. |
| `plan_text` | `text` | `NULL`, `CHECK (plan_text IS NULL OR length(plan_text) <= 4000)` | Mitigation plan / Resolution / Rationale. |
| `outcome` | `text` | `NULL`, `CHECK (outcome IS NULL OR outcome IN ('avoided', 'happened'))` | Actual PI outcome (strictly independent of `roam_status`; required by F012 results lock). |
| `outcome_note` | `text` | `NULL`, `CHECK (outcome_note IS NULL OR length(outcome_note) <= 500)` | Optional one-line outcome explanation. |
| `mutation_version` | `integer` | `NOT NULL DEFAULT 1`, `CHECK (mutation_version >= 1)` | Optimistic concurrency guard for edits and confirmed delete. |
| `created_at`, `updated_at`, `created_by`, `updated_by` | `auditColumns()` | Standard Azusa audit columns | Raised date & actor provenance. |

Additional table constraints & indexes:
- `risks_scope_team_valid`: `CHECK ((scope_type = 'team' AND team_id IS NOT NULL) OR (scope_type = 'art' AND team_id IS NULL))`.
- `risks_due_exclusive`: `CHECK (NOT (due_sprint_id IS NOT NULL AND due_date IS NOT NULL))`.
- `risks_team_pi_key_unique`: `UNIQUE (team_id, pi_id, risk_key) WHERE scope_type = 'team'`.
- `risks_team_pi_created_idx` on `(team_id, pi_id, created_at, id)`.
- `risks_owner_idx` on `(owner_member_id)`.
- `risks_due_sprint_idx` on `(due_sprint_id)`.

### 2.8 New Table: `risk_links`

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | `text` | `PRIMARY KEY` (UUIDv4) | Link row ID. |
| `risk_id` | `text` | `NOT NULL`, FK `risks(id) ON DELETE CASCADE` | Parent Risk. |
| `target_type` | `text` | `NOT NULL`, `CHECK (target_type IN ('feature', 'work_item', 'internal_dependency', 'external_dependency', 'iteration'))` | Canonical target entity type. |
| `target_id` | `text` | `NOT NULL` | Target UUID (validated on write; reconciled on target move/delete). |
| `created_at`, `created_by` | `timestamptz`, `text` | `NOT NULL` | Association audit. |

Constraints & Indexes:
- `risk_links_unique`: `UNIQUE (risk_id, target_type, target_id)`.
- `risk_links_target_idx` on `(target_type, target_id)` (fast Feature page `Linked → Risks` and lifecycle cleanup).

### 2.9 New Table: `risk_history_events`

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | `text` | `PRIMARY KEY` (UUIDv4) | History entry ID. |
| `risk_id` | `text` | `NOT NULL`, FK `risks(id) ON DELETE CASCADE` | Parent Risk. |
| `event_type` | `text` | `NOT NULL`, `CHECK (event_type IN ('created', 'roam_changed', 'owner_changed', 'due_changed', 'plan_changed', 'outcome_changed', 'links_changed', 'details_updated'))` | Event kind. |
| `summary` | `text` | `NOT NULL`, `CHECK (length(trim(summary)) > 0)` | Human-readable dated line (e.g., `"Owned by Sam Morales"`). |
| `payload_json` | `text` | `NULL` | Optional structured before/after JSON payload. |
| `created_at`, `created_by` | `timestamptz`, `text` | `NOT NULL` | Timestamp & actor. |

Indexes:
- `risk_history_events_risk_idx` on `(risk_id, created_at DESC, id DESC)`.

---

## 3. Domain Rules & State Transitions

### 3.1 External Dependency Direction & Placement State Machine (`A2`, `D-Q1`, `D-Q2`)

Date-derived placement (`deriveLandingSprintIdAcrossArt(expectedDate, artActiveSprints, artArchivedSprints)` — `D-Q2`):
1. Inside an archived Sprint of the owning ART → `null`.
2. Inside an active Sprint of an active PI (`startDate <= expectedDate <= endDate`) → that Sprint's ID.
3. In a gap between two consecutive active Sprints of the **same active PI** (`prev.piId === next.piId && prev.endDate < expectedDate && expectedDate < next.startDate`, and not inside any archived Sprint) → preceding Sprint (`prev.id`).
4. Before the first Sprint of a PI, after the last Sprint of a PI, or in a gap between two PIs → `null`.

Undated automatic placement (`expectedDate IS NULL && !landing_sprint_manual` — `D-Q1`):
- `direction === 'predecessor'`: **earliest** active Sprint (`canonicalStartDate ASC, iterationId ASC`) among eligible active (`!isRemoved`) same-ART linked work items, else `null`.
- `direction === 'successor'`: **latest** active Sprint (`canonicalStartDate DESC, iterationId DESC`) among eligible active (`!isRemoved`) same-ART linked work items, else `null`.

| Trigger | `direction` | `status` | `last_arrived_at` | `landing_sprint_manual` | `landing_sprint_id` |
|---|---|---|---|---|---|
| **Migrate from `0014`** | `'predecessor'` | unchanged | `null` *(post-`0015` arrivals only)* | `true` if `landing_sprint_id IS NOT NULL`, else `false` | unchanged |
| **Create with `expectedDate`** | chosen | `'upcoming'` | `null` | `false` | `deriveLandingSprintIdAcrossArt(expectedDate, ...)` (`D-Q2`) |
| **Create without `expectedDate`** | chosen | `'upcoming'` | `null` | `false` | Direction-aware (`D-Q1`): earliest (`predecessor`) or latest (`successor`) eligible same-ART active linked item's Sprint, else `null` |
| **Drag tracker on board (`move-sprint`)** | unchanged | unchanged | unchanged | **`true`** | `targetIterationId` (including Ended Sprints) |
| **Edit `expectedDate` → non-null date** | unchanged | unchanged | unchanged | **`false`** | `deriveLandingSprintIdAcrossArt(expectedDate, ...)` (`D-Q2`) |
| **Edit `expectedDate` → `null` (cleared)** | unchanged | unchanged | unchanged | **`false`** | Direction-aware re-derivation (`D-Q1`), else `null` |
| **Unrelated edit (title, provider, contact, arrive/reopen, reuse)** | unchanged | toggled on arrive/reopen | set `now()` on arrive | **unchanged** | **unchanged** (except reuse if undated & `!landing_sprint_manual`, which runs direction-aware auto-reconciliation) |
| **Linked item Sprint (`updateLockedItem`) / Remove / Restore / Move / Delete / Unlink** | unchanged | unchanged | unchanged | **unchanged** | If `expectedDate IS NULL && !landing_sprint_manual`, direction-aware re-derivation (`D-Q1`), else `null`; otherwise unchanged |
| **Cadence edit (`createIteration`, `updateIteration` archive/reactivate/date edit, `deleteIteration` after reference guards pass, `updatePi` archive/reactivate)** | unchanged | unchanged | unchanged | **unchanged** | `createIteration`, `updateIteration`, `deleteIteration`, and `updatePi` reevaluate dated non-manual external dependencies (`expectedDate IS NOT NULL && !landing_sprint_manual` via `D-Q2`); `updateIteration` and `updatePi` also reevaluate undated auto-placed external dependencies (`expectedDate IS NULL && !landing_sprint_manual` via `D-Q1`) in the owning ART; manual overrides (`landing_sprint_manual = true`) stay unchanged |
| **Swap `predecessor → successor`** | `'successor'` | forced `'upcoming'` | **preserved** | unchanged | If `expectedDate IS NULL && !landing_sprint_manual`, **re-derive to latest** eligible same-ART active linked item (`D-Q1`, after applying any staged unlinks); otherwise unchanged |
| **Swap `successor → predecessor`** | `'predecessor'` | initialized `'upcoming'` | **preserved** | unchanged | If `expectedDate IS NULL && !landing_sprint_manual`, **re-derive to earliest** eligible same-ART active linked item (`D-Q1`, after applying any staged unlinks); otherwise unchanged |

### 3.2 Bidirectional External Timing Rules (`src/domain/dependencies/timing.ts`)

- **`direction === 'predecessor'`** (outside party delivers to Azusa item `S`):
  - If `status === 'arrived'` → `'arrived'` (clears lateness).
  - Else if `!landingSprint || !S.sprint` → `'not_evaluable'`.
  - Else compare `P = landingSprint` (canonical bounds, `offsetWorkdays = 0`) vs. `S = consumer.sprint` (Team-offset bounds if cross-ART):
    - Same ART: `P.iterationId === S.iterationId` → `'same_sprint'`; `P.canonicalStartDate < S.canonicalStartDate` → `'on_time'`; else `'late'`.
    - Cross ART: `P.canonicalEndDate < S.scheduledStartDate` → `'on_time'`; `P.canonicalEndDate > S.scheduledEndDate` → `'late'`; else `'same_sprint'`.
- **`direction === 'successor'`** (outside party waits on Azusa item `P`):
  - Never returns `'arrived'`.
  - If `!P.sprint || !landingSprint` → `'not_evaluable'`.
  - Else compare `P = providerWorkItem.sprint` (Team-offset bounds if cross-ART) vs. `S = landingSprint` (canonical bounds, `offsetWorkdays = 0`):
    - Same ART: `P.iterationId === S.iterationId` → `'same_sprint'`; `P.canonicalStartDate < S.canonicalStartDate` → `'on_time'`; else `'late'`.
    - Cross ART: `P.scheduledEndDate < S.canonicalStartDate` → `'on_time'`; `P.scheduledEndDate > S.canonicalEndDate` → `'late'`; else `'same_sprint'`.
  - `Cross-team` Plan Check flags `P` whenever `evaluateExternalSprintTiming(external, P) === 'late'`, messaging `"<WI-N> (<Sprint>) is needed by <Provider> · <Title> in an earlier Sprint (<LandingSprint>)."`

### 3.3 Capacity Reconciliation (`src/domain/capacity/raw.ts` & `pi-brief-read-service.ts` — `A5`)

Given canonical `readTeamPiCapacityInput` + `calculateTeamPiCapacity` (`TeamPiCapacityView`):
- **Development view**:
  - Uses `capacityView.allocation.items` plus `input.archivedPlannedCategories` (marked `isArchived: true`, `budgetSp: null`) so visible category rows always sum strictly to `Total plannedSp`, matching Capacity Planner.
  - Zero/unset forecast override: when `forecastSp === null || forecastSp === 0`, `/pi-brief` overrides `calculateLoad`'s `plannedSp > 0 ? 'red' : 'none'` band to `'none'` (displaying `—` with neutral gauge/track, never a misleading red band).
- **Sprints view (`breakdownByIteration` from `src/domain/pi-board/buffers.ts`)**:
  - `computePlannedSpBreakdown` already includes `bufferSp` inside `committedBaseSp`. Therefore map strictly:
    - `nonStretchSp = breakdown.committedBaseSp` *(do NOT add `bufferSp` again)*
    - `bufferSp = breakdown.bufferSp`
    - `committedSp = breakdown.committedBaseSp - breakdown.bufferSp` *(work-item Committed SP for tooltip)*
    - `stretchSp = breakdown.stretchSp`
    - `plannedSp = breakdown.plannedSp`
  - When a Sprint's `forecastSp === null || forecastSp === 0`, `/pi-brief` overrides `calculateLoad`'s band to `'none'` and renders `—`.
- **Raw view (`computePiBriefRawCapacity`)**:
  - Across eligible member-iteration cells (`exclusionReason === null`):
    - `workdayMinutes = hoursPerDay * 60`
    - `fteGrossDays = Σ ((cell.scheduledMinutes * member.fteFactor) + cell.overtimeMinutes) / workdayMinutes`
    - `holidaysDays = Σ (cell.holidayMinutes * member.fteFactor) / workdayMinutes`
    - `leavesDays = Σ (cell.absenceMinutes * member.fteFactor) / workdayMinutes`
  - Dynamic active overhead categories: `capacityView.overheadCategories.map(c => ({ id: c.categoryId, name: c.name, color: c.color, days: c.piTotalDaysRaw }))`
  - `availableDevDays = capacityView.kpi.piDevDaysRaw`
  - `forecastSp = capacityView.kpi.piForecastSpRaw`, `plannedSp = capacityView.kpi.plannedSp`
  - Mode selection:
    - If `forecastSp !== null && forecastSp > 0 && plannedSp !== null`:
      - `mode = 'planned_utilization'`, `label = 'Capacity utilization'`
      - `devDays = availableDevDays * (plannedSp / forecastSp)` (planning estimate; `0` if `plannedSp === 0`)
      - `totalUsedDays = devDays + Σ(overhead.days) + leavesDays + holidaysDays`
      - `utilizationPct = fteGrossDays > 0 ? (totalUsedDays / fteGrossDays) * 100 : null`
      - `band`: `< 85` amber, `85..115` green, `> 115` red (`'none'` if `utilizationPct === null`)
    - Else (`forecastSp === null || forecastSp <= 0`):
      - `mode = 'available_capacity'`, `label = 'Available capacity'`
      - `devDays = availableDevDays`
      - `totalUsedDays = availableDevDays + Σ(overhead.days) + leavesDays + holidaysDays`
      - **Gauge percentage**: `utilizationPct = fteGrossDays > 0 ? (availableDevDays / fteGrossDays) * 100 : null` *(Available development share of gross FTE days — NOT the sum of all categories)*
      - `band = 'none'` (explicitly labelled **Available capacity**, never a misleading green/red utilization verdict)
  - Category share (in both modes): `sharePct = fteGrossDays > 0 ? (days / fteGrossDays) * 100 : null`.

### 3.4 Shared Team/PI Membership Rule & Cross-Entity Lifecycle Matrix (`D-Q4`)

**Authoritative Team/PI Membership Predicates (`src/domain/pi-brief/scoping.ts`)**:
```ts
// Retained scope check (ignores isRemoved — used when deciding whether EXISTING direct or dependency risk_links survive moves/edits)
export function isWorkItemRetainedInTeamPi(
  workItem: { teamId: string; piId: string | null; featurePiId: string | null },
  teamId: string,
  piId: string,
): boolean {
  return workItem.teamId === teamId && (workItem.piId ?? workItem.featurePiId) === piId;
}

// Active scope check (excludes isRemoved — used for briefContext, /pi-brief Dependencies card, risk-link candidates, and newly added risk_links)
export function isWorkItemInTeamPi(
  workItem: { isRemoved: boolean; teamId: string; piId: string | null; featurePiId: string | null },
  teamId: string,
  piId: string,
): boolean {
  return !workItem.isRemoved && isWorkItemRetainedInTeamPi(workItem, teamId, piId);
}
```
`isWorkItemInTeamPi` governs `briefContext` checks (`POST /api/dependencies`, `POST /api/external-dependencies`, `POST /api/external-dependencies/[id]/links`), `/pi-brief` Dependencies card (`readTeamPiBriefDependenciesInTx`), `GET /api/pi-brief/risk-link-candidates`, and newly added `risk_links` validation. `isWorkItemRetainedInTeamPi` governs existing direct `work_item` risk-link retention and dependency risk-link retention during lifecycle reconciliation (`D-Q4`), ensuring soft-`Removed` items never lose their risk links on unrelated edits or before `Restore`.

**Shared Dependency Risk-Link Relevance Rule (`reconcileIrrelevantDependencyRiskLinksInTx` in `src/application/pi-brief/brief-guards.ts`)**:
- An `'internal_dependency'` risk link on risk `(teamId, piId)` remains relevant iff at least one endpoint satisfies `isWorkItemRetainedInTeamPi(endpoint, teamId, piId)` (preserving links across soft-`Remove`/`Restore`).
- An `'external_dependency'` risk link on risk `(teamId, piId)` remains relevant iff at least one linked work item satisfies `isWorkItemRetainedInTeamPi(item, teamId, piId)` (preserving links across soft-`Remove`/`Restore`).

**Concurrency invariant**: Every lifecycle cleanup (`reconcileRiskLinksForTargetsInTx` and `reconcileIrrelevantDependencyRiskLinksInTx`) that removes one or more `risk_links` from a risk records `'links_changed'` in `risk_history_events` AND **increments `risks.mutation_version`** so stale concurrent risk edits fail cleanly with `409 CONFLICT`.

| Operation | `pi_objective_features` | `risk_links` | Parent `PIObjective` / `Risk` | Confirmation Preview |
|---|---|---|---|---|
| **Feature move to another PI** | Delete links for `featureId` | Delete direct `target_type = 'feature'` links; for every child work item with `piId === null` (inheriting Feature's PI), reconcile direct `work_item` links AND touching `internal_dependency` & `external_dependency` links via `reconcileIrrelevantDependencyRiskLinksInTx` (+ `'links_changed'` history + `mutation_version++`) | Preserved in original Team/PI | Direct + inherited-PI child risks listed in `FeatureImpactConfirmModal` & `/projects` registry modals |
| **Feature change owning Team** | Delete links for `featureId` | Delete direct `target_type = 'feature'` links; if any child work item (`piId === null`) loses Team/PI membership, reconcile direct `work_item` & touching dependency links via `reconcileIrrelevantDependencyRiskLinksInTx` (+ `'links_changed'` history + `mutation_version++`) | Preserved in original Team/PI | All affected risks listed in `FeatureImpactConfirmModal` & `/projects` registry modals |
| **Feature change Project (same Team & PI)** | **Preserved** | **Preserved** | Preserved | Not affected |
| **Feature hard delete** | Cascade delete | Delete `target_type = 'feature'` links (+ `'links_changed'` history + `mutation_version++`) | Preserved in original Team/PI | Listed in `FeatureImpactConfirmModal` & `/projects` registry modals (`expectedImpactPreviewRevision` verified) |
| **Work item soft-Remove / Restore** | N/A | **Preserved** across Remove & Restore (`PATCH /api/pi-brief/risks/[id]` validates only newly added links so retained soft-Removed items do not block unrelated edits) | Preserved | None |
| **Work item Sprint move within same PI** | N/A | **Preserved** | Preserved | None |
| **Work item effective-PI change (`updateLockedItem` when `piId ?? featurePiId` differs before vs. after — `D-Q4`)** | N/A | Triggered ONLY when effective PI (`piId ?? featurePiId`) actually changed (covering explicit PI/Sprint moves AND reassigning a `piId = null` item to a Feature in another PI, without misfiring when `updateWorkItem` echoes an unchanged `piId`). Reconcile direct `work_item` links via `isWorkItemRetainedInTeamPi` (ignoring `isRemoved`) AND touching `internal_dependency` & `external_dependency` links via `reconcileIrrelevantDependencyRiskLinksInTx` (+ `'links_changed'` history + `mutation_version++`) | Preserved | Direct non-modal atomic cleanup |
| **Work item Move to another Team (`moveWorkItemTeam`)** | N/A | Reconcile direct `work_item` links AND touching `internal_dependency` & `external_dependency` links via `reconcileIrrelevantDependencyRiskLinksInTx` (+ `'links_changed'` history + `mutation_version++`) | Preserved | Listed in **`MoveTeamDialog`** (`expectedAffectedRiskIds` verified; `409` refreshes preview) |
| **Work item hard delete (`deleteWorkItem`) / Undo Duplicate (`undoDuplicateWorkItem`) via `deleteLockedItem`** | N/A | Before `DELETE FROM work_items` cascades FKs: (1) reconcile `'internal_dependency'` links for all touching `work_item_dependencies` edge IDs, (2) reconcile `'external_dependency'` links via `reconcileIrrelevantDependencyRiskLinksInTx` (excluding `item.id`), (3) reconcile direct `'work_item'` links for `item.id` — each logging `'links_changed'` + `mutation_version++` | Preserved | Hard Delete: listed in **`DeleteWorkItemDialog`** (`expectedAffectedRiskIds` verified; `409` refreshes preview). Toast Undo Duplicate: direct non-modal atomic cleanup |
| **Internal dependency hard delete** | N/A | Delete `target_type = 'internal_dependency'` links (+ `'links_changed'` history + `mutation_version++`) | Preserved | Listed in `DeleteDependencyDialog` (`409` on endpoint or risk-link drift, including drift to/from empty) |
| **External dependency hard delete** | N/A | Delete `target_type = 'external_dependency'` links (+ `'links_changed'` history + `mutation_version++`) | Preserved | Listed in `DeleteDependencyDialog` (`409` on work-item or risk-link drift, including drift to/from empty) |
| **Sprint hard delete (`deleteIteration`)** | N/A | Blocked (`409`) if referenced by `risks.due_sprint_id` or `risk_links(target_type='iteration')` | Guarded | `guardPiBriefReferences` |
| **Team / PI / ART hard delete** | Blocked (`409`) if referenced by `pi_objectives`, `confidence_votes`, `vote_comments`, `risks` (`risk_key_counters` cascades on Team/PI delete) | Guarded | Guarded | `guardPiBriefReferences` |
