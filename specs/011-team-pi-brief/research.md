# Technical Research & Decisions: Team PI Brief (F011)

**Feature**: F011 — Team PI Brief (`011-team-pi-brief`)  
**Date**: 2026-12-26

---

## 1. Reconciling Capacity `Raw` View with `src/domain/capacity/engine.ts` (`A5`)

**Context**: Prototype `PIBrief.dc.html` displays a `Raw` capacity tab with a static sample gauge (`92.3%`, "Capacity utilization") and five rows (`Dev work 263.0`, `General work 37`, `Training 18.8`, `Leaves 18`, `Holidays 9.5`) summing to `346.3`, where `263.0 = 288.0 × (242 / 265)` (available dev days scaled by `plannedSp / forecastSp`). Note that under exact engine reconciliation (`availableDevDays = 288.0`, `General work = 37`, `Training = 18.8`, `Leaves = 18`, `Holidays = 9.5`), exact `fteGrossDays = 288.0 + 37 + 18.8 + 18 + 9.5 = 371.3` and `rawUsedDays = 263.0 + 37 + 18.8 + 18 + 9.5 = 346.3`, producing **`93.3%`** (`346.3 / 371.3`); the prototype's static `92.3%` (`346.3 / 375`) was an inconsistent prototype rounding/denominator artifact (`375` did not equal the sum of the component days). Meanwhile, Azusa's canonical capacity engine (`src/domain/capacity/engine.ts`) supports arbitrary active overhead categories, per-member `fteFactor` (`0 < fte <= 1`), holiday/absence overlap clamping, planned overtime, and over-deduction clamping (`devMinutes = max(0, postFteAvailableMinutes - overheadMinutes) + overtimeMinutes`).

**Decision**:
- Add pure function `computePiBriefRawCapacity(view: TeamPiCapacityView)` in `src/domain/capacity/raw.ts` so the brief never recomputes capacity math inside React components and never hardcodes overhead categories or prototype numbers.
- Denominator is **FTE-adjusted gross member-days** across all eligible member-iteration cells (`exclusionReason === null`):
  ```text
  fteGrossDays = Σ_cells ((scheduledMinutes × fteFactor) + overtimeMinutes) / workdayMinutes
  ```
- Deductions scale identically to the engine's post-FTE basis:
  - `holidaysDays = Σ_cells (holidayMinutes × fteFactor) / workdayMinutes`
  - `leavesDays = Σ_cells (absenceMinutes × fteFactor) / workdayMinutes`
  - Overhead rows come dynamically from `view.overheadCategories` (`piTotalDaysRaw`, already post-FTE in `engine.ts`).
- Note the exact identity on non-over-deducted cells:
  ```text
  availableDevDays + Σ(overheadDays) + leavesDays + holidaysDays === fteGrossDays
  ```
  Therefore, when `plannedSp === forecastSp` (100% dev utilization), `Raw` utilization is cleanly `100.0%`; when `plannedSp < forecastSp`, unused dev capacity is the gap below `100%`; when `plannedSp > forecastSp`, Planned Development exceeds Available Development proportionally and pushes the gauge above `100%`. Because fixed overhead, leaves, and holidays remain constant in the numerator and dilute over-allocation relative to gross FTE days, `Raw` enters the red band (`> 115%`) only once `totalUsedDays / fteGrossDays > 1.15` (for example, on the exact `371.3` gross FTE-day fixture — `288.0` available dev days + `83.3` fixed overhead/leaves/holidays — a `115%` Development plan yields `414.5 / 371.3 = 111.6%` in `Raw` [green], demonstrating dilution below the 115% red threshold, whereas a `120%` Development plan yields `428.9 / 371.3 = 115.5%` in `Raw` [red]).
- **Over-deducted cells**: Because `engine.ts` clamps negative dev days to `0` while keeping configured `overheadCategories.piTotalDaysRaw` visible on Capacity Planner, `computePiBriefRawCapacity` preserves each overhead category's canonical `piTotalDaysRaw` so numbers match `/capacity` identically, while exposing `hasOverDeductedWarning` so no hidden discrepancy arises.
- **Zero / unset forecast fallback (`A5`)**: When `piForecastSpRaw === null || piForecastSpRaw <= 0 || plannedSp === null`, `mode = 'available_capacity'` uses `availableDevDays` (`piDevDaysRaw`) for the development row, sets the gauge value to **`availableDevDays / fteGrossDays * 100`** (Available development share of gross FTE days — NOT the sum of all categories, which would trivially read `100%`), sets `band = 'none'`, and explicitly labels the gauge and row **Available capacity** / **Available development** (never `NaN`/`Infinity` or a misleading utilization band), while the table still shows every category's days and `%` share of gross FTE days.

**Alternatives considered**:
- *Static 5-row hardcoding (`General work` + `Training`)*: Rejected — breaks when an ART renames, adds, or archives overhead categories.
- *Unscaled pre-FTE gross denominator*: Rejected — causes FTE `< 1` part-time slack to masquerade as unused dev capacity and breaks reconciliation with post-FTE overhead deductions.

---

## 2. Undated External Landing Sprint Auto-Placement vs. Manual Drag Override (`A2`, `D-Q1`, `D-Q2`)

**Context**: F010 kept `expected_date` and `landing_sprint_id` as independent form fields. Handoff v7.1 removes `Landing Sprint` from Add/Edit dialogs and derives it from `expected_date` or from linked work items, while F010 allows manually dragging outside-Azusa trackers across Sprints on the Team PI Board.

**Decision**:
- Add `landing_sprint_manual boolean NOT NULL DEFAULT false` to `external_dependencies`.
- Migration `0015` backfills `landing_sprint_manual = true` for every existing F010 row with `landing_sprint_id IS NOT NULL` so existing user-chosen placements survive untouched.
- Place both placement-reconciliation helpers (`reconcileUndatedExternalLandingSprintsInTx` and `reconcileDatedExternalLandingSprintsForArtInTx`) in a dedicated leaf module **`src/application/dependencies/external-placement-reconcile.ts`** (importing only Drizzle schema + pure domain helpers + `placement-store.ts`), so `work-item-store.ts`, `work-item-lifecycle-service.ts`, `cadence-service.ts`, and `external-dependency-service.ts` all import it cleanly with zero circular dependency between `work-item-store.ts` and `external-dependency-service.ts`.
- `reconcileUndatedExternalLandingSprintsInTx(tx, externalIds, actor, excludeWorkItemId?)`:
  - Operates **only** on locked rows matching `expected_date IS NULL AND landing_sprint_manual = false`.
  - Derives `landing_sprint_id` **direction-aware (`D-Q1`)** across all active (`is_removed = false`), same-ART (`work_items.train_id = ext.train_id`) linked work items scheduled into active Sprints (`iterations.record_status = 'active'`, `pis.record_status = 'active'`, `pis.train_id = ext.train_id`):
    - `direction === 'predecessor'` (incoming): **earliest** Sprint (`iterations.start_date ASC, iterations.id ASC`).
    - `direction === 'successor'` (outgoing): **latest** Sprint (`iterations.start_date DESC, iterations.id DESC`).
  - Updates `landing_sprint_id` (to that Sprint ID, or `null` if none exists), increments `mutation_version` only if `landing_sprint_id` actually changed, and invalidates stale `board_placements` for that tracker.
- **Date-derived placement (`D-Q2`)**: Pure helper `deriveLandingSprintIdAcrossArt(expectedDate, artActiveSprints, artArchivedSprints)` plus transactional helper `reconcileDatedExternalLandingSprintsForArtInTx(tx, trainId, actor)` (skipping rows with `landing_sprint_manual = true`):
  1. If `expectedDate` falls inside an **archived Sprint** of the owning ART → `null`.
  2. If `expectedDate` falls inside an active Sprint of an active PI (`startDate <= expectedDate <= endDate`) → that Sprint's ID.
  3. If `expectedDate` falls in a gap between two consecutive active Sprints of the **same active PI** (`prev.piId === next.piId && prev.endDate < expectedDate && expectedDate < next.startDate`, and not inside any archived Sprint) → the **preceding Sprint** (`prev.id`).
  4. If `expectedDate` is before the first Sprint of a PI, after the last Sprint of a PI, or in a gap between two PIs → `null`.
  - Setting `expectedDate` to a non-null ISO date calls `deriveLandingSprintIdAcrossArt` and clears `landing_sprint_manual = false`.
- **Trigger coverage (verified against actual repository functions)**:
  1. `external-dependency-service.ts`: `createExternalDependency`, `updateExternalDependency` (when `direction` changes, `expectedDate` is explicitly cleared, or `unlinkWorkItemIds` changes links), `linkExternalDependency` (including atomic `flipDirectionConfirmed`), `unlinkExternalDependency`.
  2. `work-item-store.ts`: `applySprintChangeInTx` (`src/application/backlog/sprint-change.ts`) only computes and returns a patch — callers write it later through **`updateLockedItem`**. Therefore, reconcile undated external landing Sprints **after** the DB `UPDATE work_items` write inside `updateLockedItem` whenever `patch.sprintId !== undefined` (covering Backlog moves, Work Item Sprint edits, and Team PI Board card drops in one post-write chokepoint).
  3. `work-item-lifecycle-service.ts`: explicit post-write calls in `removeWorkItem`, `restoreWorkItem`, `moveWorkItemTeam`, and pre-cascade call in `deleteLockedItem` (used by both `deleteWorkItem` and `undoDuplicateWorkItem`, passing `excludeWorkItemId = item.id`).
  4. `cadence-service.ts`:
     - Run `reconcileDatedExternalLandingSprintsForArtInTx(tx, trainId, actor)` (skipping `landing_sprint_manual = true`) post-write after: **`createIteration`** (a date entered before its Sprint existed or sitting in a same-PI gap now lands in the new Sprint), **`updateIteration`** (archive, reactivate, AND **Sprint start/end date edits**), **`deleteIteration`** (after existing reference guards pass — deleting an unreferenced trailing Sprint can turn a former same-PI inter-Sprint gap into post-PI, unsetting `landing_sprint_id` to `null` per `D-Q2`), and **`updatePi`** (PI archive/reactivate).
     - Run `reconcileUndatedExternalLandingSprintsInTx` post-write after **`updateIteration`** and **`updatePi`** for undated auto-placed external dependencies in the owning ART. Manual overrides (`landing_sprint_manual = true`) remain untouched across all cadence edits.
- **Manual drag precedence**: `moveExternalDependencySprint` sets `landing_sprint_manual = true` and `landing_sprint_id = targetIterationId`, protecting the user's explicit placement from all subsequent association, Sprint, and cadence reevaluations until an explicit `expectedDate` change.

---

## 3. Outgoing External Dependencies & Bidirectional Board Connectors

**Context**: Adding `direction = 'successor'` means an outside-Azusa tracker can now be the **target** (`work_item → external_dependency`) rather than only the source (`external_dependency → work_item`).

**Decision**:
- Generalize `PiBoardDependencyLine` in `src/domain/dependencies/read-models.ts`:
  - `fromNodeType: 'work_item' | 'cross_team_mirror' | 'external_dependency'`, `fromNodeId: string`
  - `toNodeType: 'work_item' | 'external_dependency'`, `toNodeId: string`
  - `dependencyId: string` (canonical `work_item_dependencies.id` for internal, `external_dependencies.id` for external) so clicking any rendered SVG connector directly opens `EditDependencyDialog` for that canonical record.
- Board drawing (`PiBoardCanvas.tsx` + `BoardAddDependencyConfirmDialog.tsx`):
  - **Outside-Azusa trackers** can be dragged *from* OR dropped *onto* (bidirectional), and **Swap** is enabled in **Add dependency?** when one side is an outside-Azusa tracker:
    - **Same-direction draw** (dragging from a `predecessor` tracker onto a work item, or dragging from a work item onto a `successor` tracker): opens **Add dependency?** and adds the association directly with no direction change (`POST /api/external-dependencies/[id]/links`).
    - **Opposite-direction draw** (dragging from a work item onto a `predecessor` tracker, or dragging from a `successor` tracker onto a work item) **or clicking Swap** in **Add dependency?**: because `direction` is shared across the external record and every visible tracker has ≥ 1 active linked work item under `OD1`, **Add dependency?** clearly lists every affected existing linked work item before confirming, then atomically reverses direction and adds the new association in one request (`POST /api/external-dependencies/[id]/links` with `flipDirectionConfirmed: true`, `expectedMutationVersion`, and exact `expectedLinkedWorkItemIds`, verified identically to `PATCH /api/external-dependencies/[id]`).
  - **Cross-Team mirrors** remain strictly predecessor-only (Swap disabled, dropping onto a mirror disallowed).
- Board SVG line clicking:
  - Add an invisible `12px`-wide hit-target `<path>` per connector inside **`src/ui/pi-board/PiBoardCanvas.tsx`** with `cursor: pointer`, keyboard-accessible focus/label or paired list access, opening `EditDependencyDialog` on click (`< 4px` pointer movement). Keep hit-targets behind card/anchor DOM layers so card drag and anchor drawing always win on overlap.

---

## 4. Internal Dependency Endpoint Editing & Concurrency Safety

**Context**: F010 only allowed editing `name` and `note` on `PATCH /api/dependencies/[id]`. V7.1 Board 1.4.2 allows clearing and reselecting `fromWorkItemId` / `toWorkItemId` and clicking **Swap**, plus our operator decision `A3` retains optional editable `name` (Display name).

**Decision**:
- Extend `PATCH /api/dependencies/[id]` to require `expectedFromWorkItemId` and `expectedToWorkItemId` and accept optional `fromWorkItemId`, `toWorkItemId`, and `name` (while preserving `note` untouched).
- Inside `updateInternalDependency`:
  1. Acquire `pg_advisory_xact_lock(hashtext('azusa:dependencies:graph'))`.
  2. Lock current edge, verify `(edge.fromWorkItemId, edge.toWorkItemId)` matches `(expectedFromWorkItemId, expectedToWorkItemId)` (`409 CONFLICT` if concurrently retargeted or swapped), and lock all involved work items (old `from`, old `to`, new `from`, new `to`) in deterministic sorted ID order.
  3. Validate new endpoints are active (`!isRemoved`) and `nextFrom !== nextTo`.
  4. Filter the full persisted edge graph to **exclude** the current edge (`e.id !== id`), then run `validateInternalDependency(otherEdges, { fromWorkItemId: nextFrom, toWorkItemId: nextTo })` so Swapping `A → B` to `B → A` or changing an endpoint checks true duplicates and true cycles (including cycles through `Removed` items) without falsely tripping over the edge's own previous direction.
  5. Update the existing `work_item_dependencies` row in place (preserving its UUID `id` so any `risk_links` targeting `('internal_dependency', id)` remain valid when the edge stays relevant to that risk's Team/PI; if an endpoint edit moves the edge completely outside a linked risk's Team/PI, reconcile/remove that now-irrelevant `risk_link` atomically, logging `'links_changed'` and bumping `risks.mutation_version`).
  6. Record `work_item_history_events` on all affected work items (removed/updated/added as appropriate) and invalidate `cross_team_mirror` placements for affected items.
- For `DELETE /api/dependencies/[id]`, require `{ confirmed: true, expectedFromWorkItemId, expectedToWorkItemId, expectedLinkedRiskIds }` and verify exact endpoint and risk-set equality under lock (including drift to or from an empty set).

---

## 5. Polymorphic `risk_links` Integrity & Anonymous Confidence Votes

**Context**: Risks link to five entity types (`feature`, `work_item`, `internal_dependency`, `external_dependency`, `iteration`), which cannot share a single PostgreSQL foreign key. Meanwhile, `confidence_votes` and `vote_comments` must remain strictly anonymous (`SR-003`).

**Decision**:
- **Polymorphic `risk_links`**:
  - Use a single normalized `risk_links(id, risk_id, target_type, target_id, created_at, created_by)` table with `UNIQUE (risk_id, target_type, target_id)` and index `(target_type, target_id)`.
  - Enforce Team/PI scoping on every write in `risk-service.ts` using `isWorkItemInTeamPi` (`src/domain/pi-brief/scoping.ts`, which excludes `isRemoved`). On `PATCH /api/pi-brief/risks/[id]`, validate **only newly added links** (links not already present on the risk) so a retained soft-`Removed` work item link does not block saving unrelated edits (`D-Q4`).
  - When reconciling **existing** risk links after moves/edits, use `isWorkItemRetainedInTeamPi(workItem, teamId, piId)` (`workItem.teamId === teamId && (workItem.piId ?? workItem.featurePiId) === piId`, **ignoring `isRemoved`**) so soft-`Removed` work items retain both direct and dependency risk links across unrelated edits and `Restore`.
  - Centralize cleanup in two cohesive helpers in `src/application/pi-brief/brief-guards.ts`, each deleting now-invalid `risk_links`, appending `'links_changed'` to `risk_history_events`, AND **incrementing `risks.mutation_version`** on every affected risk (`D-Q4`):
    1. `reconcileRiskLinksForTargetsInTx(tx, targetType, targetIds, actor, summary, scopeFilter?)` for direct deleted/out-of-scope targets (`feature`, `work_item`, deleted `internal_dependency` / `external_dependency`).
    2. **`reconcileIrrelevantDependencyRiskLinksInTx(tx, internalDepIds, externalDepIds, actor, summary, excludeWorkItemId?)`** — one shared relevance helper enforcing:
       - An `'internal_dependency'` risk link on risk `(teamId, piId)` remains relevant iff at least one endpoint satisfies `isWorkItemRetainedInTeamPi(endpoint, teamId, piId)` (preserving links across soft-`Remove`/`Restore`).
       - An `'external_dependency'` risk link on risk `(teamId, piId)` remains relevant iff at least one linked work item satisfies `isWorkItemRetainedInTeamPi(item, teamId, piId)` (preserving links across soft-`Remove`/`Restore`).
  - Invoked atomically across ALL move/edit/delete paths:
    - `registry-service.ts` (`updateFeatureWithImpact` on PI/Team change: direct `feature` risk links + `pi_objective_features` + for every child work item with `piId === null` inheriting the Feature's PI, its direct `work_item` risk links via `isWorkItemRetainedInTeamPi` AND touching internal/external dependency risk links via `reconcileIrrelevantDependencyRiskLinksInTx`; `deleteFeature`),
    - `work-item-store.ts` (`updateLockedItem` — comparing **effective PI `piId ?? featurePiId` before vs. after the write** and triggering ONLY when effective PI actually changed, never merely because `patch.piId !== undefined` since `updateWorkItem` always includes `piId`; covers both explicit PI/Sprint moves and reassigning a `piId = null` item to a Feature in another PI — reconciling direct `work_item` links via `isWorkItemRetainedInTeamPi` AND touching internal/external dependency links via `reconcileIrrelevantDependencyRiskLinksInTx`, while keeping same-PI Sprint moves and `Removed`-item edits intact `D-Q4`),
    - `work-item-lifecycle-service.ts` (`moveWorkItemTeam` reconciling direct `work_item` links AND touching internal/external dependency links via `reconcileIrrelevantDependencyRiskLinksInTx`; `deleteLockedItem` — used by both `deleteWorkItem` and `undoDuplicateWorkItem` — BEFORE `DELETE FROM work_items` cascades FKs, cleaning up touching `'internal_dependency'` links, affected `'external_dependency'` links via `reconcileIrrelevantDependencyRiskLinksInTx` excluding `item.id`, and direct `'work_item'` links),
    - `dependency-service.ts` (`deleteInternalDependency`, and `updateInternalDependency` calling `reconcileIrrelevantDependencyRiskLinksInTx`),
    - `external-dependency-service.ts` (`deleteExternalDependency`, and `unlinkExternalDependency`/`updateExternalDependency` calling `reconcileIrrelevantDependencyRiskLinksInTx`).
  - Add `guardPiBriefReferences(tx, scope)` in `brief-guards.ts` called from `organization-service.ts` (`deleteTrain`, `deleteTeam`) and `cadence-service.ts` (`deletePi`, `deleteIteration`) covering `pi_objectives`, `confidence_votes`, `vote_comments`, `risks`, and `risk_links (target_type = 'iteration')` (`risk_key_counters` uses `ON DELETE CASCADE` on `team_id`/`pi_id` and is not guarded).
- **Anonymous Confidence Votes (`SR-003`)**:
  - Physically omit `created_by` and `updated_by` columns on `confidence_votes` and `vote_comments`.
  - Never call `resolveWorkItemActor` / `resolveActor` for vote or comment persistence, and never return actor metadata in vote/comment API responses.
  - Maintain tally history via `is_current boolean` + partial unique index `UNIQUE (team_id, pi_id, step) WHERE is_current = true`; saving a new tally sets `is_current = false` on the previous row and inserts a new row with `is_current = true` inside one transaction.
