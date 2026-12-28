# API & Service Contracts: Team PI Brief (F011)

**Feature**: F011 — Team PI Brief (`011-team-pi-brief`)  
**Date**: 2026-12-26  
**Conventions**: All JSON endpoints return `Cache-Control: no-store`. Request bodies and query params are strictly validated via Zod (`z.strictObject`). Standard error envelope: `{ error: { code, message, details? } }`. Standard HTTP statuses: `200`/`201` success, `400` validation error, `404` missing record, `409` conflict/stale version/guard/cycle, `503` DB lock/startup unavailable. Actor provenance is resolved server-side (never accepted as untrusted author input, and **strictly omitted** on anonymous confidence votes and vote comments `SR-003`). Server-side `today` resolves via `resolveOperatorToday(tx, tz)`.

---

## 1. Team PI Brief Read & Artefact Endpoints (New)

### 1.1 `GET /api/pi-brief`

Read-only aggregated read model for all six live cards of `/pi-brief`.

- **Query params**: `teamId: uuid` (required), `piId: uuid` (required), `tz?: IANA timezone`.
- **Validation**: Team and PI must exist (`404`) and belong to the same ART (`409`).
- **Response (`200`)**:
  ```ts
  {
    context: {
      train: { id: string; name: string; recordStatus: 'active' | 'archived' };
      team: { id: string; name: string; recordStatus: 'active' | 'archived' };
      pi: { id: string; name: string; startDate: string; endDate: string; recordStatus: 'active' | 'archived' };
      readOnly: boolean; // true when ART, Team, or PI is archived
      sprints: { id: string; name: string; kind: 'development' | 'ip'; scheduledStartDate: string; scheduledEndDate: string }[];
      teamMembers: { memberId: string; fullName: string; initials: string; role: string; avatarColor: string | null }[];
    };
    objectives: {
      committedBvTotal: number;
      uncommittedBvTotal: number;
      items: {
        id: string;
        text: string;
        commitment: 'committed' | 'uncommitted';
        bvPlanned: number;
        sortOrder: number;
        mutationVersion: number;
        features: { id: string; featureKey: string; name: string; colorToken: string }[];
      }[];
    };
    confidenceVote: {
      current: {
        id: string;
        counts: { 1: number; 2: number; 3: number; 4: number; 5: number };
        voteCount: number;
        average: number | null; // rounded to 1 decimal when voteCount > 0; null when 0
        recordedAt: string;
      } | null;
      historyCount: number;
      comments: { id: string; score: number | null; text: string; createdAt: string }[];
    };
    features: {
      sprints: { id: string; name: string; kind: 'development' | 'ip' }[];
      items: {
        id: string;
        featureKey: string;
        name: string;
        colorToken: string;
        rollupStatus: 'not_started' | 'in_progress' | 'done';
        totalSp: number;
        spanStartIndex: number | null;
        spanEndIndex: number | null;
      }[];
    };
    capacity: {
      development: {
        plannedSp: number;
        forecastSp: number | null;
        utilizationPct: number | null;
        band: 'amber' | 'green' | 'red' | 'none'; // overridden to 'none' whenever forecastSp is null or 0 (never calculateLoad's red)
        categories: {
          categoryId: string;
          name: string;
          color: string;
          plannedSp: number;
          budgetSp: number | null; // null for archivedPlannedCategories or unbudgeted categories
          overBudget: boolean;
          isArchived: boolean; // true for archivedPlannedCategories so rows sum strictly to plannedSp
        }[];
      };
      raw: {
        mode: 'planned_utilization' | 'available_capacity';
        label: string; // 'Capacity utilization' | 'Available capacity'
        grossFteDays: number;
        totalUsedDays: number;
        utilizationPct: number | null; // planned_utilization: totalUsedDays / grossFteDays * 100; available_capacity: availableDevDays / grossFteDays * 100
        band: 'amber' | 'green' | 'red' | 'none'; // always 'none' in available_capacity mode
        hasOverDeductedWarning: boolean;
        rows: {
          key: string; // 'dev_work' | 'overhead:<id>' | 'leaves' | 'holidays'
          label: string;
          color: string;
          days: number;
          sharePct: number | null; // always days / grossFteDays * 100 in both modes
        }[];
      };
      sprints: {
        velocitySummary: { value: number | null; source: string; label: string };
        rows: {
          iterationId: string;
          name: string;
          kind: 'development' | 'ip';
          devDaysDisplay: number;
          forecastSpDisplay: number | null;
          committedSp: number; // breakdown.committedBaseSp - breakdown.bufferSp (work-item Committed SP for tooltip)
          bufferSp: number; // breakdown.bufferSp
          nonStretchSp: number; // breakdown.committedBaseSp (already includes bufferSp — do NOT add bufferSp again)
          stretchSp: number; // breakdown.stretchSp
          plannedSp: number; // breakdown.plannedSp
          loadPct: number | null;
          band: 'amber' | 'green' | 'red' | 'none'; // overridden to 'none' whenever forecastSpDisplay is null or 0
        }[];
      };
    };
    dependencies: {
      items: {
        kind: 'internal' | 'external';
        dependencyId: string;
        trainId: string; // the record's own ART, for `EditDependencyDialog`
        direction: 'in' | 'out';
        displayName: string;
        workItem: { id: string; workItemKey: string; title: string };
        counterpartLabel: string; // other Team name or external provider
        targetSprintName: string | null; // for incoming external rows: consuming work item's Sprint (required Sprint), or null if unscheduled
        landingSprintName: string | null; // external landing Sprint (null for internal or unscheduled external)
        expectedDate: string | null; // external ISO expectedDate (null for internal or undated external)
        sprintTimingStatus: 'on_time' | 'same_sprint' | 'late' | 'not_evaluable' | 'arrived'; // planning-order timing status
        calendarStatus: {
          state: 'arrived' | 'late' | 'upcoming';
          tone: 'green' | 'red' | 'amber';
          label: string; // e.g. 'Arrived', 'Late · Feb 5', 'Due Feb 5', 'Upcoming'
        } | null; // populated for incoming external rows; null for internal and outgoing external rows
        statusKind: 'on_time' | 'same_sprint' | 'late' | 'not_evaluable' | 'upcoming' | 'arrived'; // resolved primary pill kind
        statusLabel: string; // resolved primary pill label (D-Q3 precedence for incoming external)
        statusTone: 'green' | 'amber' | 'red' | 'muted';
        statusTooltip: string | null; // incoming external tooltip: expected date (or 'No expected date') + landing vs. required Sprint + overdue/late details
        predecessorIsDone: boolean; // true only for completed internal predecessors (A3)
      }[];
    };
    risks: {
      items: {
        id: string;
        riskKey: string;
        title: string;
        description: string | null;
        roamStatus: 'unroamed' | 'resolved' | 'owned' | 'accepted' | 'mitigated';
        owner: { memberId: string; fullName: string; initials: string; role: string; avatarColor: string | null } | null;
        dueSprintId: string | null;
        dueSprintName: string | null;
        dueDate: string | null;
        planText: string | null;
        outcome: 'avoided' | 'happened' | null;
        outcomeNote: string | null;
        raisedAt: string;
        raisedBy: string;
        mutationVersion: number;
        links: {
          id: string;
          targetType: 'feature' | 'work_item' | 'internal_dependency' | 'external_dependency' | 'iteration';
          targetId: string;
          keyLabel: string;
          titleLabel: string;
          isRemovedTarget?: boolean;
        }[];
        history: { id: string; eventType: string; summary: string; createdAt: string; createdBy: string }[];
      }[];
    };
  }
  ```

- **Incoming external row primary pill precedence (`D-Q3`)**:
  1. `status === 'arrived'` → green `Arrived` (`statusKind: 'arrived'`, `statusTone: 'green'`).
  2. `sprintTimingStatus === 'late'` (landing Sprint is later than required Sprint, even if `expectedDate` is in the future) → red `Late · <LandingSprintName>` (`statusKind: 'late'`, `statusTone: 'red'`). When both Sprint-late AND calendar-overdue (`expectedDate < today`) apply, the primary pill remains red `Late · <LandingSprintName>` and `statusTooltip` explicitly reports **both** the overdue expected date and the late landing Sprint vs. required Sprint (e.g., `"Expected Feb 5 (overdue) · Landing Sprint 2710 is after required Sprint 2708"`).
  3. Else if `calendarStatus.state === 'late'` (`expectedDate < today`, not Sprint-late) → red `Late · <shortDate>` (`statusKind: 'late'`, `statusTone: 'red'`).
  4. Else → amber `Due <shortDate>` (if dated) or `Upcoming` (if undated) (`statusKind: 'upcoming'`, `statusTone: 'amber'`).
  - `statusTooltip` on every incoming external row includes the expected date (or `"No expected date"`) plus relevant Sprint information (landing Sprint vs. required Sprint and any overdue/late conflict).

---

### Active Same-ART Write Guard (Applies to ALL `/api/pi-brief/*` Mutations)

Every write endpoint under `/api/pi-brief/*` (`POST`/`PATCH`/`DELETE /api/pi-brief/objectives*`, `POST /api/pi-brief/confidence-votes`, `POST /api/pi-brief/vote-comments`, and `POST`/`PATCH`/`DELETE /api/pi-brief/risks*`) MUST verify under transaction lock that the owning ART, Team, and PI exist (`404`), share the same ART (`team.trainId === pi.trainId`), and are all active (`train.recordStatus === 'active' && team.recordStatus === 'active' && pi.recordStatus === 'active'`; otherwise `409 CONFLICT`). `PATCH` and `DELETE` by ID re-verify active ART, Team, and PI under lock after loading the target row so stale submissions made right before archival fail cleanly with `409 CONFLICT`.

---

### 1.2 PI Objectives (`/api/pi-brief/objectives`)

- **`POST /api/pi-brief/objectives`** (`201`):
  - Body: `{ teamId: uuid, piId: uuid, text: string(1..280), commitment: 'committed' | 'uncommitted', bvPlanned: int(1..10), featureIds?: uuid[] }`.
  - Validates active same-ART context (`404` if missing, `409` if ART/Team/PI archived or Team/PI ART mismatch) and every `featureId` belongs to `(teamId, piId)` (`409`).
  - Returns `{ objective }`.
- **`PATCH /api/pi-brief/objectives/[id]`** (`200`):
  - Body: `{ expectedMutationVersion: int>=1, text?, commitment?, bvPlanned?, featureIds?: uuid[] }` (at least one updatable field required).
  - Locks row, re-verifies active ART/Team/PI (`409` if archived), checks `expectedMutationVersion` (`409`), validates any updated `featureIds` belong to `(objective.teamId, objective.piId)` (`409`), atomically replaces `pi_objective_features` when `featureIds` provided, increments `mutationVersion`.
  - Returns `{ objective }`.
- **`DELETE /api/pi-brief/objectives/[id]`** (`200`):
  - Body: `{ confirmed: true, expectedMutationVersion: int>=1, expectedLinkedFeatureIds: uuid[] }`.
  - Locks row, re-verifies active ART/Team/PI (`409` if archived), verifies `expectedMutationVersion` and exact set equality against current linked `featureIds` (`409` with `currentLinkedFeatures` if changed concurrently), deletes objective (cascading `pi_objective_features`; Features stay untouched).
  - Returns `{ deletedId }`.

---

### 1.3 Confidence Votes & Comments (`/api/pi-brief/confidence-votes`, `/api/pi-brief/vote-comments`)

- **`POST /api/pi-brief/confidence-votes`** (`201`):
  - Body: `{ teamId: uuid, piId: uuid, counts: { 1: int>=0, 2: int>=0, 3: int>=0, 4: int>=0, 5: int>=0 } }` (rejects negative or non-integer counts `400`; rejects all-zero tally `400` `"Enter at least one vote."`).
  - Validates active same-ART context (`404` if missing, `409` if ART/Team/PI archived or ART mismatch). Transactionally sets `is_current = false` on prior current row for `(teamId, piId, step = 'draft')`, inserts new row with `is_current = true` and **zero actor columns** (`SR-003`).
  - Returns `{ tally: { id, counts, voteCount, average, recordedAt }, historyCount }` (no actor fields).
- **`POST /api/pi-brief/vote-comments`** (`201`):
  - Body: `{ teamId: uuid, piId: uuid, text: string(1..1000), score?: int(1..5) | null }`.
  - Validates active same-ART context (`404` if missing, `409` if ART/Team/PI archived or ART mismatch). Inserts into `vote_comments` with `step = 'draft'` and **zero actor columns** (`SR-003`).
  - Returns `{ comment: { id, score, text, createdAt } }` (no actor fields).

---

### 1.4 Team Risks (`/api/pi-brief/risks`, `/api/pi-brief/risk-link-candidates`)

- **`POST /api/pi-brief/risks`** (`201`):
  - Body: `{ teamId: uuid, piId: uuid, title: string(1..200), description?: string(0..4000) | null, roamStatus?: 'unroamed' | 'resolved' | 'owned' | 'accepted' | 'mitigated', ownerMemberId?: uuid | null, dueSprintId?: uuid | null, dueDate?: ISO date | null, planText?: string(0..4000) | null, links?: { targetType, targetId }[] }`.
  - Validates active same-ART context (`404` if missing, `409` if ART/Team/PI archived or ART mismatch).
  - **Only `title` is required (`A4`)**. Rejects providing both `dueSprintId` and `dueDate` (`400`). Validates `ownerMemberId` is an active member assigned to `teamId` during the PI (or currently assigned to `teamId`, `409`), `dueSprintId` is an active Sprint of `piId` (`409`), and every link target is valid for `(teamId, piId)` using the shared `isWorkItemInTeamPi` rule for work items and dependencies (`409`).
  - Atomically allocates next key from `risk_key_counters` (`R-01`, `R-02`, …), inserts `risks` (`scope_type = 'team'`), `risk_links`, and initial `'created'` `risk_history_events` row.
  - Returns `{ risk }`.
- **`PATCH /api/pi-brief/risks/[id]`** (`200`):
  - Body: `{ expectedMutationVersion: int>=1, title?, description?, roamStatus?, ownerMemberId?, dueSprintId?, dueDate?, planText?, outcome?: 'avoided' | 'happened' | null, outcomeNote?: string(0..500) | null, links?: { targetType, targetId }[] }`.
  - Locks row (rejecting non-Team `scope_type !== 'team'` risks with `404`/`409`), re-verifies active ART/Team/PI (`409` if archived), checks `expectedMutationVersion` (`409`), enforces mutually exclusive `dueSprintId`/`dueDate` (`400`), validates changed owner/due, and when `links` is provided validates **only newly added links** (links not already present on the risk) against `(risk.teamId, risk.piId)` using `isWorkItemInTeamPi` so a retained soft-`Removed` work item link never blocks saving unrelated edits (`D-Q4`). Updates `risks` & replaces `risk_links` atomically, appends structured `risk_history_events` for each meaningful change (`roam_changed`, `owner_changed`, `due_changed`, `plan_changed`, `outcome_changed`, `links_changed`, `details_updated`), increments `mutationVersion`.
  - Returns `{ risk }`.
- **`DELETE /api/pi-brief/risks/[id]`** (`200`):
  - Body: `{ confirmed: true, expectedMutationVersion: int>=1 }`.
  - Locks row (enforcing `scope_type === 'team'` — rejecting ART risk IDs), re-verifies active ART/Team/PI (`409` if archived), checks `expectedMutationVersion` (`409`), deletes risk (cascading `risk_links` and `risk_history_events`; leaving linked entities intact and **never decrementing `risk_key_counters`** `A4`).
  - Returns `{ deletedId }`.
- **`GET /api/pi-brief/risk-link-candidates`**:
  - Query: `teamId: uuid`, `piId: uuid`, `q?: string`, `kind?: 'all' | 'features' | 'stories' | 'dependencies' | 'sprints'`.
  - Returns Team/PI-scoped candidate Features, active Work Items satisfying `isWorkItemInTeamPi`, active canonical Internal & External Dependencies touching an item satisfying `isWorkItemInTeamPi`, and active PI Sprints.

---

## 2. Updated F010 Dependency Contracts (Slice 1)

### 2.1 `GET /api/dependencies/candidates` (Extended for v7.1 Open Search)

- **Query params**:
  - `q?: string`, `limit?: int(1..50)` (default `20`), `tz?: string`
  - Optional context params:
    - `workItemId?: uuid` & `role?: 'predecessor' | 'successor'` *(also accepts legacy `direction?: 'needs' | 'needed_by'` during Phase 03 so the shipped F010 dialog keeps working until Phase 04 replaces it)* — when one side is already chosen, computes `alreadyLinked`, `wouldCreateCycle`, `timingPreview`, `timingAdvisory`, and excludes self
    - `excludeDependencyId?: uuid` (when reselecting an endpoint in **Edit dependency**, excludes the edge being edited from self-duplicate/cycle checks)
    - `teamId?: uuid`, `piId?: uuid` (optional Team/PI boost/scoping for `/pi-brief`)
- **Response (`200`)**: `{ candidates: { id, workItemKey, itemType, title, featureId, featureKey, featureName, featureColorToken, trainId, trainName, teamId, teamName, piId, sprintId, sprintName, stateName, alreadyLinked, wouldCreateCycle, timingPreview, timingAdvisory }[] }`.

### 2.2 `POST /api/dependencies` (Extended for Brief Context Guard)

- **Body**: `{ fromWorkItemId: uuid, toWorkItemId: uuid, name?: string | null, note?: string | null, briefContext?: { teamId: uuid, piId: uuid } }`.
- When `briefContext` is provided, rejects (`400`) if neither `fromWorkItemId` nor `toWorkItemId` satisfies the shared `isWorkItemInTeamPi(workItem, briefContext.teamId, briefContext.piId)` membership predicate.
- Retains advisory-lock cycle check (including `Removed` items), duplicate check, and Work Item History recording.

### 2.3 `PATCH /api/dependencies/[id]` (Extended for Shared Edit Dependency — `A3`)

- **Body**: `{ expectedFromWorkItemId: uuid, expectedToWorkItemId: uuid, fromWorkItemId?: uuid, toWorkItemId?: uuid, name?: string | null, note?: string | null }` (at least one updatable field required; omitted `note` preserves existing stored DB note `A3`).
- Acquires `pg_advisory_xact_lock`, locks edge, verifies `edge.fromWorkItemId === expectedFromWorkItemId && edge.toWorkItemId === expectedToWorkItemId` (`409 CONFLICT` with `{ currentFromWorkItemId, currentToWorkItemId }` if concurrently retargeted or swapped), validates active endpoints & `from !== to`, runs duplicate/cycle checks against all edges **excluding `id`**, updates row in place preserving `id`, reconciles any `risk_links` (logging `'links_changed'` + bumping `risks.mutation_version`) if endpoints moved completely outside a linked risk's Team/PI, records Work Item History on all affected endpoints, invalidates mirror placements, and returns `{ dependency }`.

### 2.4 `DELETE /api/dependencies/[id]` (Extended for Endpoint & Risk-Link Concurrency Confirmation)

- **Body** *(required)*: `{ confirmed: true, expectedFromWorkItemId: uuid, expectedToWorkItemId: uuid, expectedLinkedRiskIds: uuid[] }`.
- Locks edge and queries linked `risk_links` (`target_type = 'internal_dependency'`). Always verifies under lock that `(edge.fromWorkItemId, edge.toWorkItemId)` matches `(expectedFromWorkItemId, expectedToWorkItemId)` AND exact set equality between `expectedLinkedRiskIds` and current linked risk IDs (**including drift to or from an empty set!**). Returns `409 CONFLICT` with `{ currentFromWorkItemId, currentToWorkItemId, currentLinkedRisks }` on any mismatch. Otherwise deletes matching `risk_links` (+ `'links_changed'` risk history + `risks.mutation_version++`), records counterpart Work Item History, and deletes the edge.

### 2.5 `GET /api/external-dependencies` & `POST /api/external-dependencies` (Extended for `direction` & Auto-Placement — `A2`, `D-Q1`, `D-Q2`)

- **`GET /api/external-dependencies`**: adds optional `direction?: 'predecessor' | 'successor'` query filter (filtering reusable ART records to the selected direction in Add dependency). Each returned record now includes `direction`, `landingSprintManual`, `lastArrivedAt`, and `linkedRisks: { id, riskKey, title }[]`.
- **`POST /api/external-dependencies`**:
  - Adds `direction?: 'predecessor' | 'successor'` (defaults to `'predecessor'`), optional `briefContext?: { teamId: uuid, piId: uuid }` (requiring at least one linked work item to satisfy `isWorkItemInTeamPi` when created from `/pi-brief`; `400` otherwise).
  - Placement derivation (`A2`, `D-Q1`, `D-Q2`):
    - If `landingSprintId` is explicitly supplied (backward compat for tests): validates & sets `landingSprintManual = true`.
    - Else if `expectedDate` is non-null: derives `landingSprintId` via `deriveLandingSprintIdAcrossArt(expectedDate, artActiveSprints, artArchivedSprints)` (`D-Q2`: archived Sprint → `null`; inside active Sprint of active PI → that Sprint; gap between consecutive active Sprints of same active PI → preceding Sprint; outside PI calendar or between PIs → `null`) and sets `landingSprintManual = false`.
    - Else (`expectedDate` null): derives `landingSprintId` direction-aware (`D-Q1`) from eligible active same-ART `workItemIds` (**earliest** `canonicalStartDate ASC, iterationId ASC` for `'predecessor'`; **latest** `canonicalStartDate DESC, iterationId DESC` for `'successor'`; else `null`) and sets `landingSprintManual = false`.

### 2.6 `PATCH /api/external-dependencies/[id]` (Extended for Shared Edit, Direction Swap & Staged Unlinks — `A2`, `D-Q1`, `D-Q2`)

- **Body**: `{ expectedMutationVersion: int>=1, title?, provider?, contact?, expectedDate?, direction?: 'predecessor' | 'successor', status?: 'upcoming' | 'arrived', unlinkWorkItemIds?: uuid[], expectedLinkedWorkItemIds?: uuid[] }`.
- **Rules**:
  - `status: 'arrived'` on an outgoing record (or combined with `direction: 'successor'`) returns `409 CONFLICT`.
  - When `direction` changes: requires `expectedMutationVersion` AND exact `expectedLinkedWorkItemIds` set equality under lock (`409` with `{ currentLinkedWorkItems }` on drift — matching `POST /api/external-dependencies/[id]/links`); sets `status = 'upcoming'` (preserving `lastArrivedAt`); invalidates tracker placements on all boards; if `expectedDate IS NULL && !landingSprintManual`, re-derives `landingSprintId` under the **new** direction (`D-Q1`, after applying any staged `unlinkWorkItemIds`).
  - When `status` transitions to `'arrived'` (incoming only): sets `lastArrivedAt = now()`.
  - When `expectedDate` is explicitly provided:
    - Non-null → derives `landingSprintId` via `deriveLandingSprintIdAcrossArt` (`D-Q2`) and sets `landingSprintManual = false`.
    - `null` → sets `landingSprintManual = false` and runs `reconcileUndatedExternalLandingSprintsInTx` (`D-Q1`, after applying any staged `unlinkWorkItemIds`).
  - When `unlinkWorkItemIds` is provided: removes those `work_item_external_dependencies` rows atomically, records `'external_dependency_unlinked'` history, cleans up any `risk_links` whose Team/PI no longer has an active link to this external dependency (logging `'links_changed'` + `risks.mutation_version++`), and runs `reconcileUndatedExternalLandingSprintsInTx` if `expectedDate IS NULL && !landingSprintManual`.
  - Omitted `note` preserves existing stored DB note untouched (`A3`).

### 2.7 `POST /api/external-dependencies/[id]/links` & `POST /api/external-dependencies/[id]/move-sprint`

- **`POST /api/external-dependencies/[id]/links`**:
  - Body: `{ workItemId: uuid, briefContext?: { teamId: uuid, piId: uuid }, flipDirectionConfirmed?: boolean, expectedMutationVersion?: int>=1, expectedLinkedWorkItemIds?: uuid[] }`.
  - When `briefContext` is provided (e.g., reusing an existing external dependency from `/pi-brief`), validates that `workItemId` satisfies `isWorkItemInTeamPi(workItem, briefContext.teamId, briefContext.piId)` (`400` otherwise).
  - When `flipDirectionConfirmed === true` (board line-draw **Swap** on an outside-Azusa tracker): **requires** `expectedMutationVersion` AND exact `expectedLinkedWorkItemIds` set equality under lock (`409` with `{ currentLinkedWorkItems }` on drift — identical to `PATCH /api/external-dependencies/[id]`), reverses `direction` atomically (`status = 'upcoming'`, preserving `lastArrivedAt`), and adds the new link in one transaction (`research.md §3`).
  - Triggers direction-aware `reconcileUndatedExternalLandingSprintsInTx` (`D-Q1`) whenever `expectedDate IS NULL && !landingSprintManual`.
- **`POST /api/external-dependencies/[id]/move-sprint`**: retains locked `OD1` source tracker check (for both incoming and outgoing trackers), updates `landingSprintId = targetIterationId` AND sets **`landingSprintManual = true`** (`A2`), preserving `expectedDate` and `status`.

### 2.8 `DELETE /api/external-dependencies/[id]` (Extended for Required Risk-Link Confirmation)

- **Body**: `{ confirmed: true, expectedMutationVersion: int>=1, expectedLinkedWorkItemIds: uuid[], expectedLinkedRiskIds: uuid[] }` (`expectedLinkedRiskIds` is **required**, never optional).
- Verifies under lock: `expectedMutationVersion`, exact set equality on `expectedLinkedWorkItemIds`, AND exact set equality on `expectedLinkedRiskIds` (**including drift to or from an empty set!**), returning `409 CONFLICT` with `{ currentLinkedWorkItems, currentLinkedRisks }` on any mismatch. Removes matching `risk_links` (+ `'links_changed'` risk history + `risks.mutation_version++`), records `'external_dependency_unlinked'` (`reason: 'deleted'`) on all linked work items, invalidates placements, and deletes the canonical record.

---

## 3. Extended Existing Contracts

- **`GET /api/registry/features/[id]/page`**: adds `linkedObjectives: { id, text, commitment, bvPlanned }[]` and `linkedRisks: { id, riskKey, title, roamStatus }[]` (direct Feature-linked risks only `A4`).
- **`GET /api/registry/features/[id]/impact`**:
  - Query (`FeatureImpactQuerySchema` extended): accepts optional `targetProjectId?: uuid`, `targetPiId?: uuid`, `targetTeamId?: uuid`, and `action?: 'move' | 'delete'` (preserving backward-compatible `projectId`/`piId` query aliases mapping to `targetProjectId`/`targetPiId`).
  - Response: adds `affectedObjectives: { id, text, commitment, bvPlanned }[]`, `affectedRisks: { id, riskKey, title, roamStatus }[]` (**including both direct Feature risk links AND risk links on inherited-PI `piId === null` child work items and their touching internal/external dependencies**), and includes them in the `previewRevision` SHA-256 hash for PI moves, Team changes, and `action = 'delete'` (empty for Project-only changes within the same Team/PI).
- **`PATCH /api/registry/features/[id]`** & **`DELETE /api/registry/features/[id]`**:
  - `DELETE /api/registry/features/[id]` accepts optional `{ expectedImpactPreviewRevision?: string }` and **requires** a matching `expectedImpactPreviewRevision` (`409` on drift, identical to `updateFeatureWithImpact`) whenever deleting the Feature impacts objectives, risks, or child work items.
  - Both atomically remove invalid `pi_objective_features`, direct `feature` `risk_links`, and (on PI/Team moves) invalid inherited-PI (`piId === null`) child work-item and touching dependency `risk_links` via `reconcileIrrelevantDependencyRiskLinksInTx` (recording `'links_changed'` risk history and bumping `risks.mutation_version`), leaving parent objectives/risks intact in their original Team/PI.
- **`GET /api/work-items/[id]` (`WorkItemDetail`)**:
  - Adds two live-derived arrays computed in `src/application/work-items/work-item-read-service.ts` (for `DeleteWorkItemDialog` and `MoveTeamDialog`):
    - `affectedRiskLinksOnDelete: { riskId: string; riskKey: string; title: string; roamStatus: 'unroamed' | 'resolved' | 'owned' | 'accepted' | 'mitigated'; linkTypes: ('work_item' | 'internal_dependency' | 'external_dependency')[] }[]`
    - `affectedRiskLinksOnTeamMove: { riskId: string; riskKey: string; title: string; roamStatus: 'unroamed' | 'resolved' | 'owned' | 'accepted' | 'mitigated'; linkTypes: ('work_item' | 'internal_dependency' | 'external_dependency')[] }[]`
- **`DELETE /api/work-items/[id]`**:
  - Accepts optional JSON body validated by strict `DeleteWorkItemSchema` (`src/domain/work-items/schemas.ts`): `{ expectedMutationVersion?: int>=0, expectedAffectedRiskIds?: uuid[] }` (`z.number().int().nonnegative()` — matching `MoveTeamSchema` and Work Items whose initial `mutation_version` is `0`; external dependency `expectedMutationVersion` stays `int>=1`). When `expectedAffectedRiskIds` is provided, verifies exact set equality under lock against current affected risks; on version or risk-set mismatch returns `409 CONFLICT` with refreshed `{ currentAffectedRisks }` so `DeleteWorkItemDialog` refreshes its preview.
- **`POST /api/work-items/[id]/move-team`**:
  - Extends strict `MoveTeamSchema` (`src/domain/work-items/schemas.ts`) with optional `expectedAffectedRiskIds: z.array(uuid).optional()` alongside existing `expectedMutationVersion` (`int>=0`). When provided, verifies exact set equality under lock against current affected risks; on mismatch returns `409 CONFLICT` with refreshed `{ currentAffectedRisks }`, triggering `MoveTeamDialog`'s existing `409` refresh-preview flow.
- **Direct non-modal work-item operations**: Sprint/Backlog PI changes (`D-Q4` via `updateLockedItem`) and toast Undo Duplicate (`POST /api/work-items/[id]/undo-duplicate`) perform atomic `risk_links` cleanup (+ `'links_changed'` + `risks.mutation_version++`) directly without adding a blocking confirmation modal.
- **`GET /api/pi-board?view=stories`**: returns outgoing external dependency lines (`fromNodeType: 'work_item'`, `toNodeType: 'external_dependency'`) alongside incoming lines, exposes `direction` on `externalTrackers` and `dependencyId` on every line for click-to-edit, and includes late outgoing external dependencies in `planChecks` (`kind: 'cross_team'`).
