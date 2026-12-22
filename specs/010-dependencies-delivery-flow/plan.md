# Implementation Plan: Dependencies & Delivery Flow (F010)

**Branch**: `010-dependencies-delivery-flow` | **Date**: 2026-12-22 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification `/specs/010-dependencies-delivery-flow/spec.md`, Feature Brief `/docs/features/010-dependencies-delivery-flow.md` (v0.2), and Design Handoff `/docs/handoffs/azusa-handoff-v7.0.zip`

---

## Summary

Deliver Azusa's canonical **Dependencies & Delivery Flow** system across the domain engine, database, Work Item pages/modals, Feature pages, and Team PI Board `Stories` view — enabling directed internal work-item dependencies, ART-scoped reusable external dependencies (outside Azusa), derived delivery-flow ordering and transitive chains, interactive 8-anchor board connection drawing, the resizable bottom External dependencies swimlane (strictly non-draggable cross-Team mirrors + directly draggable outside-Azusa trackers), and live advisory `Order` and `Cross-team` Plan Checks.

Key architectural pillars:
1. **Pure, React-Flow-Free Dependency Engine (`src/domain/dependencies/`)**: Zero UI/React/database dependencies. Owns canonical directed semantics (`from_work_item_id → to_work_item_id`), endpoint & duplicate validation, full-graph cycle detection (including retained links on `Removed` work items `A3`), direct & transitive upstream/downstream traversal, minimal deterministic topological delivery-flow ordering (`computeDeliveryFlowOrder`), scope & Feature-level classification, timing evaluation (single-Sprint Stretch `A1`, same-ART canonical `startDate`, cross-ART Team-offset calendar boundaries `A1`/`OD2`, external `landing_sprint_id` vs. `expected_date` vs. `Arrived` clearance `A2`/`A5`/`OD3`), mirror Sprint-column alignment (`A3`), and live `Order` & `Cross-team` Plan Check generation. Phase 01 introduces standalone dependency domain types without breaking existing Phase 03/04 consumers so every phase boundary passes `typecheck`.
2. **Additive Persistence (`0014_dependencies_delivery_flow.sql`, `APP_VERSION = '0.13.0'`)**: Add three normalized tables — `work_item_dependencies`, `external_dependencies` (ART-scoped, no `WI-N` key or SP, `mutation_version` incremented on every edit, Sprint move, AND association change), and `work_item_external_dependencies` — and extend `board_placements_subject_valid` to include `'external_dependency'` and `'cross_team_mirror'`. Upgrades cleanly from `0013_optional_buffer_holder.sql` with full `db:backup`/`db:restore` round-trip integrity.
3. **Transactional Application Services (`src/application/dependencies/` + focused integrations)**:
   - Serialize internal dependency writes (`createInternalDependency`, `copyWorkItemDependenciesInTx`) under a PostgreSQL transaction advisory lock (`pg_advisory_xact_lock`) before cycle validation.
   - Enforce `guardExternalDependencyReferences` (in `src/application/pi-board/placement-store.ts`, beside `guardBufferReferences`) on ART (`deleteTrain`) and Sprint (`deleteIteration`) deletion.
   - Enforce same-ART validation (`409 CONFLICT`) on link creation/reuse while preserving existing external links across cross-ART `moveWorkItemTeam` (`OD2`); require transactional validation of both `expectedMutationVersion` and `expectedLinkedWorkItemIds` on canonical Delete (`409 CONFLICT` on concurrent association drift); before hard-deleting a work item (`deleteLockedItem`, covering Delete and Undo Duplicate), append `'dependency_removed'` (`reason: 'work_item_deleted'`) history to surviving counterparts AND increment `mutation_version` on surviving affected `external_dependencies` rows prior to FK cascade; verify `OD1` source tracker eligibility (`teamId` has ≥ 1 active consumer and current `landing_sprint_id` belongs to `piId`) under lock in `moveExternalDependencySprint` before materialization or mutation.
   - Extend `invalidateWorkItemBoardPlacementsInTx` to invalidate both `'work_item'` and `'cross_team_mirror'` placements; keep Buffer lane options and unplaced Buffer fallback strictly restricted to eligible Project/`__team_buffers__` lanes via `isBufferEligibleLane`; require claimed `iterationId` on `PUT /api/pi-board/placement` for `external_dependency` and reject `cross_team_mirror` placement writes (`409`); extend `PUT /api/pi-board/lanes` for persistent `__external_dependencies__` resizing (`Stories` view only, `heightPx >= 200`).
4. **v7.0 Visual-Fidelity UI (`src/ui/dependencies/`, `src/ui/work-items/`, `src/ui/features/`, `src/ui/pi-board/`)**:
   - Work Item pages & modals (`WorkItemPlanning.tsx`): activate **Dependencies** (`Predecessors`, `Successors`, `External`, `+ Add link`), shared `AddDependencyDialog` (reused by both Work Item views and Team PI Board `+ Work item → External dependency` with required Team consumer picker `OD1`), shared `EditExternalDependencyModal` (`Mark arrived`, atomic confirmed `Delete` listing affected items `A2`), and `DuplicateWorkItemDialog` **Dependencies** checkbox (unchecked by default `A4`, skipping foreign-ART external links `OD2`).
   - Feature page (`FeaturePageWorkspace.tsx`): activate right-column **Linked → Dependencies** flat list matching `WorkItemFeature.dc.html` (direction icon + tooltip + timing pill per row; continuing to omit unshipped F011 PI Objective and Risks).
   - Team PI Board `Stories` view (`TeamPiBoardWorkspace.tsx`, `PiBoardCanvas.tsx`, `PlanChecksModal.tsx`, `BoardLegendPopover.tsx`, `BufferDialog.tsx`): add `Lines` dropdown (`All` / `Selected card` / `None`), Legend `Lines` row, `+ Work item` dropdown (`Work item` · `External dependency` reusing `AddDependencyDialog`, keeping `+ Buffer` separate `A2`/`OD1`), resizable bottom **External dependencies** swimlane (`200px` minimum, strictly non-draggable cross-Team mirrors + directly draggable majority-width outside-Azusa trackers with no status icon `OD1`/`OD3`/`A5`), SVG dynamic 8-anchor curved dependency connectors + `Selected card` transitive chain highlighting (uniform body-click vs. title-click rules across cards, mirrors, and trackers), interactive 8-anchor drawing (`≥ 75%` zoom) + **Add dependency?** confirmation modal with Swap disabled for mirrors and outside-Azusa trackers (`A4`), and live `Order` + `Cross-team` Plan Checks with card crosshair locate. Retain F009 `Features` view line-free (`A4`).

---

## Technical Context

- **Language / Version**: TypeScript 5.x (`strict: true`, `noUncheckedIndexedAccess: true`), Node.js 22.12+ / 24.x
- **Primary Dependencies**: Next.js 16 (App Router), React 19, Drizzle ORM (`0.45.x`), PGlite (`0.5.x`), Zod (`4.x`), `@xyflow/react` (`12.x`, already adopted in F009), `@dnd-kit/*` (retained for Backlog). **No new third-party npm dependencies are introduced in F010.**
- **Storage**: Embedded local PGlite (`0014_dependencies_delivery_flow.sql`, `APP_VERSION = '0.13.0'`).
- **Testing**: Vitest (pure domain unit tests + real-PGlite service, concurrency, API, migration `0013 → 0014`, and `db:backup`/`db:restore` tests) + Playwright (E2E, visual fidelity at `1440px`, and `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px`).
- **Target Platform**: Localhost web app (`127.0.0.1`), `NEXT_TELEMETRY_DISABLED=1`, offline-capable.
- **Performance Goals**: Pure-domain cycle detection and graph traversal execute in `< 5ms` for typical ART graphs (≤ 2,000 items / ≤ 5,000 edges); board read + Plan Check evaluation `< 150ms` locally; SVG connector recalculation during card drag runs synchronously at 60fps without server round-trips.
- **Prototype / Design Reference**: `docs/handoffs/azusa-handoff-v7.0.zip` — Boards `1`, `1.5` (`Main.dc.html`, `PIBoardDependency.dc.html`, `01-team-pi-board.png`, `01a-team-pi-board-100.png`, `01f-team-pi-board-selected-card.png`), Boards `5w`, `5w-m`, `5w-b`, `5w-l`, `5w.1` (`WorkItem*.dc.html`, `WorkItemDialogs.dc.html`, `05w-work-item-page.png`, `05w.1-work-item-dialogs.png`), Board `5w-f` (`WorkItemFeature.dc.html`), and `DESIGN.md`.
- **Visual-Fidelity Mode**: **`Visual-fidelity`** (guaranteed at `1440px` baseline width; narrower widths `1024px` and `768px` adapt cleanly without horizontal page overflow under Constitution Principle VII).
  - **Planned Deviations from Prototype v7.0 (Operator Accepted in Spec `D1–D6`)**:
    - See [spec.md](./spec.md#intentional-justified-deviations-from-prototype-v70-in-f010) for the authoritative `D1–D6` table (`WI-N` keys, omitted unshipped F011/F012 controls, `+ Work item` dropdown menu opening `AddDependencyDialog` for External dependencies `A2`/`OD1`, External dependency reuse/edit/`Arrived` modal & independent Expected date vs. Landing Sprint `A2`/`A5`, single-Sprint Stretch + Cross-ART calendar boundary evaluation `A1`, and brief-mandated Work Item row details + External Contact/Landing Sprint fields `D6`).

---

## Constitution Check

- [x] **I. Purpose & Scope** — Local-only Team/ART dependency modeling, delivery flow, and visualization. Explicitly excludes F011 PI Brief, F012 Plan Versions/PI Commitment, F013 Tasks, F019 ART Program Board (and rolled-up Feature board lines `A4`), automated scheduling, critical path, lead/lag offsets, Buffer dependencies, external integrations, and retired multi-Sprint Stretch slices (`A1`).
- [x] **II. Spec-Driven / Prototype Fidelity** — `Visual-Fidelity Mode: Visual-fidelity` targeting v7.0 Boards `1`, `1.5`, `5w*`, `5w.1`, and `5w-f` at `1440px` with all six deviations (`D1–D6`) explicitly documented and operator-accepted (Feature page flat list matches `WorkItemFeature.dc.html`; trackers have no Arrived icon per `OD3`).
- [x] **III. Domain & Historical Integrity** — All dependency validation, cycle detection, classification, delivery flow, timing evaluation, and `Order`/`Cross-team` Plan Checks live strictly in `src/domain/dependencies/` and `src/application/dependencies/`; canonical records live once in DB; React Flow and Feature views never act as competing sources of truth; `ExternalDependency` never contaminates SP/capacity/velocity; dependency mutations and hard-delete counterpart removals record `work_item_history_events`; zero `PlanVersion`, `PICommitment`, `SprintCommitment`, or `Actuals` records are created.
- [x] **IV. Architecture & Data Safety** — Additive Drizzle migration `0014_dependencies_delivery_flow.sql` with strict CHECK/UNIQUE/FK constraints, transactional advisory locking for cycle safety, optimistic `mutationVersion` checks + atomic confirmed `expectedLinkedWorkItemIds` validation (`409 CONFLICT`) on `ExternalDependency` mutations, `guardExternalDependencyReferences` on ART/Sprint delete, full `db:backup`/`db:restore` verification, and zero new npm dependencies.
- [x] **V. Deterministic Testing** — Pure domain unit tests (zero React/React Flow imports), real-PGlite integration/concurrency/migration/backup/API tests, and Playwright E2E/visual/a11y tests covering every acceptance criterion (`AC-01`–`AC-35`, `FR-001`–`FR-012`, `SC-001`–`SC-004`).
- [x] **VI. Documentation** — Updates `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/REPO_MAP.md`, `README.md`, `CHANGELOG.md`, and adds ADR `docs/architecture/decisions/0012-dependencies-delivery-flow.md`.
- [x] **VII. UX & Accessibility** — Warm Kumiko visual system (`DESIGN.md`), non-colour cues (solid vs. dashed lines, arrowheads, lock & outside-Azusa icons, warning triangles, pills), keyboard-accessible dependency authoring/editing/locating/resizing, F022 deep-linked `GlossaryTerm` cards, advisory-only Plan Checks, and zero `@axe-core/playwright` violations at `1440px`, `1024px`, and `768px`.

---

## Risk & Verification Profile

1. **Risk Classification**: **High risk**
   - **Rationale**: F010 introduces a 3-table schema migration (`0014_dependencies_delivery_flow.sql`) plus a `board_placements` constraint extension affecting `db:backup`/`db:restore`; adds cross-ART/cross-Team graph integrity and cycle prevention with concurrency locking; integrates into shared F007 (`readWorkItemDetail`, `duplicateWorkItem`, `removeWorkItem`/`restoreWorkItem`/`deleteWorkItem`/`moveWorkItemTeam`), F006/F009 (`getFeaturePage`), and F009 (`readTeamPiBoard`, `BufferDialog`, `PiBoardCanvas`, `PlanChecksModal`, `placement-store`) boundaries; and adds reference guards to ART and Sprint deletion.
2. **Affected High-Risk Components & Integration Boundaries**:
   - Migration `0014_dependencies_delivery_flow.sql` (`work_item_dependencies`, `external_dependencies`, `work_item_external_dependencies`, `board_placements_subject_valid` constraint update) and existing pinned migration-count/tag tests.
   - `src/domain/dependencies/` pure graph & timing engine (cycle detection including `Removed` items `A3`, same-ART canonical `startDate`, cross-ART Team-offset calendar boundaries `A1`/`OD2`, single-Sprint Stretch `A1`, `Arrived` clearance `A2`/`OD3`, off-board later-PI `Cross-team` checks `A3`/`OD1`/`OD2`).
   - Transaction-level cycle-race serialization (`pg_advisory_xact_lock`) in `dependency-service.ts` and `work-item-lifecycle-service.ts` (`duplicateWorkItem`), plus atomic `mutationVersion` + `expectedLinkedWorkItemIds` validation on `deleteExternalDependency`.
   - `placement-store.ts` (`invalidateWorkItemBoardPlacementsInTx` extended for `'cross_team_mirror'`; `invalidateExternalDependencyBoardPlacementsInTx`; `guardExternalDependencyReferences`), `pi-board-service.ts` (`Stories`-only External lane, `isBufferEligibleLane` isolation, `PUT /lanes` External height `>= 200`, `PUT /placement` claimed `iterationId` & mirror `409`), and `BufferDialog.tsx` eligible-lane filtering.
   - `organization-service.ts` (`deleteTrain`) and `cadence-service.ts` (`deleteIteration`) `guardExternalDependencyReferences` checks.
   - `PiBoardCanvas.tsx` interactive pointer disambiguation (anchor drag vs. card/tracker drag vs. `Selected card` body click vs. title/edit modal click).
3. **Recommended Review Depth**:
   - Independent architecture and implementation reviews focusing on migration constraints and `board_placements` constraint evolution, advisory-lock cycle safety, atomic Delete confirmation, `Removed`-item retention & cycle inclusion (`A3`), `OD1` tracker visibility & `OD2` cross-ART transfer rules, Buffer lane isolation, persistent External lane resizing, claimed-Sprint placement validation, and zero regression to F007/F008/F009.
4. **Required Verification by Implementation Phase** *(aligned strictly with `tasks.md` phases)*:
   - *Phase 01 (Pure Dependency Domain Engine & 8-Anchor Routing)*: `tests/unit/dependencies-domain.test.ts`, `tests/unit/dependency-routing.test.ts`, `tests/unit/pi-board-domain.test.ts` (zero React/React Flow/DB imports verified), `typecheck`, `lint`.
   - *Phase 02 (Persistence, Migration `0014` & Placement/Reference Guards)*: Real-PGlite `0013 → 0014` upgrade, SQL constraints, `db:backup`/`db:restore` round-trip (`tests/integration/dependencies-migration-backup.test.ts`), and updated pinned migration integration tests, `typecheck`, `lint`.
   - *Phase 03 (Application Services, Cross-Feature Integrations, HTTP APIs & Canonical Seed)*: `tests/integration/dependencies-service.test.ts`, `tests/integration/dependencies-api.test.ts`, `tests/integration/seed-mock-data.test.ts`, plus F004/F007/F008/F009 integration regression suites (`pi-board-service`, `pi-board-api`, `feature-page-service`, `work-item-service`, `backlog-service`, `capacity-persistence`), `typecheck`, `lint`.
   - *Phase 04 (UI: Work Item Views, Feature Page, Team PI Board Lines/Drawing/Lane/Plan Checks & Playwright Suites)*: Playwright visual (`1440px`, `1024px`, `768px` — `tests/visual/dependencies.spec.ts` + updated `pi-board`, `feature-page`, `work-items`) and E2E + `@axe-core/playwright` (`tests/e2e/dependencies.spec.ts` + updated `pi-board`, `work-items`), `typecheck`, `lint`.
   - *Phase 05 (Release Prep)*: Version sync (`0.13.0`), living docs, ADR `0012`, and `tests/unit/docs-completeness.test.ts`.
5. **Final Verification Requirements (Phase 06)**:
   - All repository quality gates (`npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, `npm run test:e2e`) exiting `0`, plus real-browser walkthrough and Verification Record.
6. **Checks Intentionally Unnecessary**:
   - *F004 Capacity Engine formula re-derivation*: External dependencies never enter Planned SP, budgets, or forecast math; verifying Planned SP invariance with External dependencies present is sufficient.
   - *F019 ART Program Board / F011 PI Brief / F012 Plan Version snapshot UI*: Explicitly out of scope; only clean domain/service reusability is verified.
   - *Graph database / external sync / RBAC*: Local-first single-operator architecture; PGlite relational tables + advisory lock + `mutationVersion` optimistic concurrency are sufficient.

---

## Architecture

```mermaid
flowchart TD
  subgraph UI["F010 UI Surfaces"]
    WIV["Work Item Page & Modal (src/ui/work-items/)\nDependencies section (Predecessors / Successors / External)\nAddDependencyDialog · EditExternalDependencyModal\nDuplicateWorkItemDialog (+ Dependencies checkbox)"]
    FeatV["Feature Page (/features/[id], src/ui/features/)\nLinked → Dependencies flat list (direction icon + tooltip + timing pill)"]
    BoardV["Team PI Board Stories View (/, src/ui/pi-board/)\nLines dropdown · Legend Lines row · + Work item dropdown (reusing AddDependencyDialog)\nBufferDialog (eligible Project/Team buffers lanes only)\nSVG 8-Anchor Dependency Lines + Interactive Drawing Overlay\nBoardAddDependencyConfirmDialog (Swap disabled for mirrors & external trackers)\nResizable External Dependencies Lane (non-draggable Mirrors + majority-drop Trackers)\nPlanChecksModal (Order / Cross-team / Load + Card Locate)"]
    SharedUI["Shared Dependency Dialogs (src/ui/dependencies/)\nAddDependencyDialog (Work Item & Board External modes)\nEditExternalDependencyModal · DeleteExternalDependencyDialog\nEditInternalDependencyPopover · WorkItemDependenciesSection · FeatureDependenciesSection"]
  end

  subgraph API["HTTP Adapters (src/app/api/)"]
    DepApi["POST /api/dependencies · PATCH/DELETE /api/dependencies/[id]\nGET /api/dependencies/candidates"]
    ExtApi["GET/POST /api/external-dependencies\nPATCH/DELETE /api/external-dependencies/[id]\nPOST /api/external-dependencies/[id]/links\nDELETE /api/external-dependencies/[id]/links/[workItemId]\nPOST /api/external-dependencies/[id]/move-sprint"]
    ExistApi["Extended Existing Routes\nGET /api/pi-board · PUT /api/pi-board/placement (claimed iterationId) & /lanes (External >= 200px)\nGET /api/work-items/[id] · POST /api/work-items/[id]/duplicate · DELETE /api/work-items/[id]\nGET /api/registry/features/[id]/page"]
  end

  subgraph DomainApp["Domain & Application"]
    DepDom["src/domain/dependencies/ (Pure — Zero React/React Flow/DB)\ngraph.ts · timing.ts · classification.ts · plan-checks.ts\nschemas.ts · read-models.ts · index.ts"]
    DepSvc["src/application/dependencies/\ndependency-service.ts · external-dependency-service.ts\ndependency-read-service.ts"]
    BoardSvc["Extended Existing Services\npi-board-service.ts · buffer-service.ts · placement-store.ts (+ guardExternalDependencyReferences)\nwork-item-read-service.ts · work-item-lifecycle-service.ts\nregistry-service.ts · organization-service.ts · cadence-service.ts"]
  end

  subgraph DB["Persistence (0014_dependencies_delivery_flow.sql)"]
    NewTbl["work_item_dependencies\nexternal_dependencies\nwork_item_external_dependencies"]
    ModTbl["board_placements (subject_type + external_dependency, cross_team_mirror)\nboard_lane_layouts (__external_dependencies__ >= 200px)\nwork_item_history_events (new event types)"]
    ExistTbl["work_items · features · projects · teams · trains · pis · iterations"]
  end

  WIV & BoardV --> SharedUI
  WIV & SharedUI --> DepApi & ExtApi & ExistApi
  FeatV --> ExistApi
  BoardV --> DepApi & ExtApi & ExistApi
  DepApi & ExtApi --> DepSvc
  ExistApi --> BoardSvc
  BoardSvc --> DepSvc & DepDom
  DepSvc --> DepDom & DB
  BoardSvc --> DB
```

### Data Flow

1. **Create / Update / Remove Internal Dependency (`POST /api/dependencies`, `PATCH/DELETE /api/dependencies/[id]`)**:
   - Single transactional write in `dependency-service.ts`: acquires `pg_advisory_xact_lock(hashtext('azusa:dependencies:graph'))`, locks both endpoint `work_items` in deterministic ID order, validates both exist and are active (`!isRemoved`) and `fromWorkItemId !== toWorkItemId`, checks duplicate pair, loads the adjacency list of all persisted `work_item_dependencies` (including links touching `Removed` items `A3`), delegates cycle validation to `detectDependencyCycle(...)` in `src/domain/dependencies/graph.ts`, inserts/updates/deletes the canonical row, appends `work_item_history_events` on both endpoints, and returns the enriched dependency record + derived timing status.
2. **Create / Reuse / Edit / Arrive / Unlink / Delete External Dependency (`/api/external-dependencies*`)**:
   - Creating: validates `trainId` active (`409`/`404`), required `title` and `provider`, optional `piId`/`landingSprintId` (belonging to `trainId` `400`, active `409`), optional `boardTeamId` (requiring `workItemIds.length >= 1` from `boardTeamId` when created from Team PI Board `OD1`), and same-ART active `workItemIds` (`409` on cross-ART or `Removed` `OD2`). Auto-initializes `landingSprintId` via `deriveInitialLandingSprintId` when omitted and `expectedDate` falls in the target PI (`A5`).
   - Linking / Unlinking: locks `external_dependencies`, validates same-ART (`409`) on link creation (`OD2`), increments `external_dependencies.mutation_version` on every association change (including `duplicateWorkItem`), and appends Work Item History.
   - Editing (`PATCH`) / Moving tracker (`POST .../move-sprint`): validates `expectedMutationVersion` (`409`); `move-sprint` additionally verifies `OD1` source tracker eligibility (`teamId` has ≥ 1 active consumer and current `landing_sprint_id` belongs to `piId`, returning `409` with zero writes otherwise) before materialization or mutation; increments `mutationVersion`, keeps `expectedDate`, `landingSprintId`, and `status` strictly independent (`A5`), updates/invalidates `board_placements`, and never mutates linked work items on `Arrived` (`OD3`).
   - Deleting (`DELETE`): locks `external_dependencies`, verifies `confirmed: true`, `expectedMutationVersion`, AND exact set equality against `expectedLinkedWorkItemIds` (`409` if associations changed concurrently), records `'external_dependency_unlinked'` (`reason: 'deleted'`) on all linked work items, deletes `board_placements`, and deletes the canonical record.
3. **Read Work Item (`GET /api/work-items/[id]`) & Feature Page (`GET /api/registry/features/[id]/page`)**:
   - Read-only queries call `readWorkItemDependenciesInTx` / `readFeatureDependenciesInTx` in `dependency-read-service.ts`, computing same-ART (`canonicalStartDate`) / cross-ART (`computeTeamIterationSchedule`) timing and server-derived `today` (`resolveOperatorToday`) via `src/domain/dependencies/`.
4. **Read Team PI Board (`GET /api/pi-board?view=stories`)**:
   - In `Stories` view, `readBoardInTx` appends the default bottom `__external_dependencies__` lane (`minHeightPx >= 200`), ensures unplaced Buffers only fall back to `isBufferEligibleLane` Project/`__team_buffers__` lanes, loads all active internal dependencies touching on-board items (including off-board/later-PI and cross-ART predecessors `A3`) and external dependencies (rendering trackers strictly per `OD1`/`OD2` while evaluating Plan Checks for all linked active consumers including later-PI and retained foreign-ART links), auto-places mirrors and trackers, and returns unified `Order`, `Cross-team`, and `Load` Plan Checks.
   - In `Features` view, `readBoardInTx` skips dependency lines, trackers, and the External dependencies lane completely (`A4`).
5. **Interactive Board Drawing, Tracker Movement & Lane Resizing**:
   - Drawing from an anchor (`≥ 75%` zoom) runs purely in client presentation state until release on an eligible target work item card (mirrors & outside-Azusa trackers are strictly predecessor-only, never valid snap targets, with `Swap` disabled in `BoardAddDependencyConfirmDialog` `A4`).
   - Dragging an outside-Azusa tracker within its current Sprint saves visual placement via `PUT /api/pi-board/placement` (`subjectType: 'external_dependency'`, required `iterationId` verified against `landing_sprint_id` `409` on mismatch). Dragging it across Sprints uses `classifyTrackerDrop` (majority-width Sprint, no Stretch, including Ended Sprints `A5`) and calls `POST /api/external-dependencies/[id]/move-sprint` directly with no confirmation dialog.
   - Resizing the External dependencies lane persists via `PUT /api/pi-board/lanes` (`view: 'stories'`, `laneKey: '__external_dependencies__'`, `heightPx >= 200`).

---

## Risks & Tradeoffs

| Risk / Tradeoff | Mitigation |
|---|---|
| **Appending External dependencies lane breaking F009 Buffer default lane (`lanes.at(-1)`)** | Introduce shared `isBufferEligibleLane(lane)` (`!lane.isExternalDependenciesLane`), apply it in `pi-board-service.ts`, `buffer-service.ts`, and `BufferDialog.tsx`, and test Buffer creation/reload both with Projects and with 0 Projects (`Team buffers` fallback). |
| **Phase 01 type-widening breaking `typecheck` before Phase 03/04 consumers update** | Keep Phase 01 dependency types standalone in `src/domain/dependencies/`; stage `WorkItemDetail` / `TeamPiBoardView` / `BoardPlanCheckIssue` extensions in Phase 03 (`T013`/`T014`) alongside a minimal type-safe narrow in `PlanChecksModal.tsx` so every phase boundary exits `0` on `npm run typecheck`. |
| **Concurrent association addition slipping past Delete confirmation** | Increment `external_dependencies.mutation_version` on every link/unlink/Duplicate association change AND verify exact set equality against `expectedLinkedWorkItemIds` under the row lock in `DELETE /api/external-dependencies/[id]` (`409` on mismatch). |
| **Column-relative `xPx` ambiguity on `PUT /api/pi-board/placement` for external trackers** | Require `iterationId` (claimed Sprint) on `subjectType: 'external_dependency'` and compare against authoritative `landing_sprint_id` (`409` on mismatch); reject all direct `cross_team_mirror` placement writes (`409`). |
| **Concurrent TOCTOU cycle creation** | Acquire PostgreSQL transaction advisory lock `pg_advisory_xact_lock(hashtext('azusa:dependencies:graph'))` inside `createInternalDependency` and `copyWorkItemDependenciesInTx` before reading edges and running `detectDependencyCycle(...)` (see [research.md](./research.md)). |
| **SVG overlay vs. React Flow built-in edges for 8-anchor routing** | Use pure `src/ui/pi-board/dependency-routing.ts` rendered in a synchronized SVG layer inside the scaled board canvas rather than React Flow edge state — zero competing state (Brief §14.4), pixel-exact `Main.dc.html` 8-anchor curves, live drag tracking, and clean `Selected card` / `Highlight` dimming. |
| **Pointer gesture collisions on cards, mirrors, and trackers** | Enforce uniform event precedence across cards, mirrors, and trackers: (1) anchor `onPointerDown` starts connector drawing; (2) title/open/edit button opens modal in every mode; (3) `< 4px` body click toggles chain in `Selected card` mode only (no-op in `All`/`None`); (4) `≥ 4px` drag moves cards/Buffers/outside-Azusa trackers (disabled on mirrors). |
| **Cross-ART transfer retaining existing external links (`OD2`)** | Enforce same-ART (`409`) strictly at link creation/reuse/Duplicate; preserve existing links across `moveWorkItemTeam` with original `train_id`, evaluate timing via calendar boundaries, and omit trackers whose `train_id !== board.team.trainId`. |
| **Dropping/updating `board_placements_subject_valid` CHECK constraint in migration `0014`** | Use explicit `ALTER TABLE board_placements DROP CONSTRAINT board_placements_subject_valid; ALTER TABLE board_placements ADD CONSTRAINT board_placements_subject_valid CHECK (...);` preserving 100% of existing F009 placement rows, verified in `dependencies-migration-backup.test.ts`. |

---

## Validation Approach

1. **Pure Domain Unit Tests (Vitest — zero React/React Flow/DB imports)**:
   - `tests/unit/dependencies-domain.test.ts`: Directionality, self-link/duplicate rejection, direct & transitive cycle detection (including `Removed` items `A3`), upstream/downstream chains, minimal deterministic topological delivery flow, default vs. custom display name, same-ART timing (identical iteration vs. canonical `startDate`), single-Sprint Stretch timing (`A1`), cross-ART Team-offset calendar boundaries (`A1`), `deriveInitialLandingSprintId` (`A5`), external Sprint timing vs. `expectedDate` pill vs. `Arrived` clearance (`A2`/`OD3`), Feature classification, `resolveMirrorSprintIndex`, unified `Order` / `Cross-team` (including off-board later-PI & retained foreign-ART external links `A3`/`OD2`) / `Load` Plan Checks, and Zod schemas.
   - `tests/unit/dependency-routing.test.ts`: 8-anchor coordinates, normal-aligned routing, shared-anchor spreading, arrowhead orientation, nearest-anchor snapping.
   - `tests/unit/pi-board-domain.test.ts` (extended): `classifyTrackerDrop` majority-width rule (using `SPRINT_COL_WIDTH`/`CARD_WIDTH`, tie-break, zero Stretch, Ended Sprints allowed) and `isBufferEligibleLane`.
2. **Real-PGlite Integration, Migration, Seed & API Tests (Vitest)**:
   - *Phase 02*: `tests/integration/dependencies-migration-backup.test.ts` (`0013 → 0014` upgrade, SQL constraints, `db:backup`/`db:restore` round-trip) + pinned migration test updates.
   - *Phase 03*: `tests/integration/dependencies-service.test.ts` (CRUD, advisory-lock cycle rejection, `Removed`/Restore/Delete counterpart history/Move/Duplicate, cross-ART `moveWorkItemTeam` survival/timing/board-omission/duplicate-skip `OD2`, two-Team zero-consumer & `Removed`-only tracker visibility `OD1`, independent date vs. Sprint, `Arrived` clearance, atomic confirmed Delete rejecting concurrent link `409`, tracker majority-width Sprint move including Ended Sprints, `PUT /placement` claimed-Sprint `409` & mirror `409`, `PUT /lanes` External resize `Stories` vs. `Features`, Buffer fallback exclusion of External lane with & without Projects, ART/Sprint delete guards, Planned SP/Capacity invariance), `tests/integration/dependencies-api.test.ts` (`200`/`201`/`400`/`404`/`409`/`503`, `Cache-Control: no-store`, viewer-timezone midnight parity), and `tests/integration/seed-mock-data.test.ts` (including cross-ART scenario).
3. **Browser E2E, Visual Fidelity & Accessibility Tests (Playwright — Phase 04)**:
   - `tests/e2e/dependencies.spec.ts` (+ updated `pi-board.spec.ts`, `work-items.spec.ts`): All US1–US6 journeys, keyboard focus/activation/return checks (`SR-004`), drawn duplicate & hidden-`Removed` cycle block (`SC-003`), Buffer creation/reload with & without Projects, External lane resize + reload, tracker majority-width drop, two-Team unlink/restore visibility, and `@axe-core/playwright` zero violations at `1440px`, `1024px`, and `768px`.
   - `tests/visual/dependencies.spec.ts` (+ updated `pi-board.spec.ts`, `feature-page.spec.ts`, `work-items.spec.ts`): `1440px` visual fidelity against v7.0 Boards `1`, `1.5`, `5w`, `5w.1`, `5w-f` (respecting `D1–D6`) and collision-free responsive checks at `1024px` and `768px`.
4. **Release Prep & Final Verification (Phases 05–06)**:
   - *Phase 05*: `tests/unit/docs-completeness.test.ts` (ADR `0012`) and version consistency (`0.13.0`).
   - *Phase 06*: Full `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, `npm run test:e2e`, and real-browser walkthrough.

---

## Affected Areas

### Files / Components Likely to Be Inspected (Inspect Only)
- `src/persistence/schema/common.ts`, `organization.ts`, `registry.ts`, `work-items.ts`, `workflows.ts`
- `src/domain/organization/cadence.ts` (`computeTeamIterationSchedule`, `dateRangesOverlap`)
- `src/domain/registry/feature-palette.ts`
- `src/domain/capacity/load.ts`
- `src/application/backlog/sprint-change.ts` (`resolveOperatorToday`)
- `src/application/work-items/work-item-store.ts` (`recordHistory`, `lockWorkItem`, `workItemWrite`)
- `src/app/api/organization/http.ts`, `src/app/api/work-items/http.ts`
- `src/ui/icons/kumiko-icons.ts`, `src/ui/glossary/GlossaryTerm.tsx`, `src/domain/glossary/data/glossary-data.json`
- `src/ui/shell/OrganizationContext.tsx`, `src/ui/registry/WorkItemPickers.tsx`, `src/ui/organization/controls.tsx`

### Files / Components Likely to Be Added or Modified
- **Persistence**:
  - Add `src/persistence/schema/dependencies.ts` (`workItemDependencies`, `externalDependencies`, `workItemExternalDependencies`)
  - Modify `src/persistence/schema/pi-board.ts` (extend `boardPlacements.subjectType` enum & CHECK to include `'external_dependency' | 'cross_team_mirror'`)
  - Modify `src/persistence/schema/index.ts` (export `dependencies`)
  - Add `src/persistence/migrations/0014_dependencies_delivery_flow.sql`, update `meta/_journal.json`, add `meta/0014_snapshot.json`
  - Modify `src/persistence/version.ts` (`APP_VERSION = '0.13.0'`)
  - Modify `scripts/db/mock-data.ts` (seed same-Feature, cross-Feature, `Order`-conflict, cross-Team mirror, **cross-ART**, and reusable outside-Azusa `ExternalDependency` scenarios)
- **Domain**:
  - Add `src/domain/dependencies/` (`graph.ts`, `timing.ts`, `classification.ts`, `plan-checks.ts`, `schemas.ts`, `read-models.ts`, `index.ts`)
  - Modify `src/domain/pi-board/fence.ts`, `layout.ts`, `buffers.ts` (Phase 01: `'external_dependency'` subject + `classifyTrackerDrop`, `defaultMinHeightPx`, `isBufferEligibleLane`)
  - Modify `src/domain/pi-board/read-models.ts`, `schemas.ts`, `plan-checks.ts`, `index.ts` (Phase 03: `EXTERNAL_DEPENDENCIES_LANE`, tracker/mirror/line/warning types, `SaveLaneHeightSchema` External lane in `Stories` only, `SaveBoardPlacementSchema` claimed `iterationId` for `external_dependency`, unified `BoardPlanCheckIssue`)
  - Modify `src/domain/work-items/read-models.ts` & `schemas.ts` (Phase 03: `WorkItemDetail.dependencies`, dependency `HistoryEventType` values, `copyDependencies` on `DuplicateWorkItemSchema`)
- **Application Services**:
  - Add `src/application/dependencies/dependency-service.ts` (`createInternalDependency`, `updateInternalDependency`, `deleteInternalDependency`, `searchDependencyCandidates`, `copyWorkItemDependenciesInTx`)
  - Add `src/application/dependencies/external-dependency-service.ts` (`listArtExternalDependencies`, `createExternalDependency`, `updateExternalDependency`, `linkExternalDependency`, `unlinkExternalDependency`, `moveExternalDependencySprint`, `deleteExternalDependency`)
  - Add `src/application/dependencies/dependency-read-service.ts` (`readWorkItemDependenciesInTx`, `readFeatureDependenciesInTx`, `readTeamPiBoardDependenciesInTx`)
  - Modify `src/application/pi-board/placement-store.ts` (extend `invalidateWorkItemBoardPlacementsInTx` for `'cross_team_mirror'`; add `invalidateExternalDependencyBoardPlacementsInTx`; add `guardExternalDependencyReferences` beside `guardBufferReferences`)
  - Modify `src/application/pi-board/buffer-service.ts` & `src/application/pi-board/pi-board-service.ts` (`Stories`-only External lane, `isBufferEligibleLane` fallback/guard, `saveLaneHeight` External `>= 200px` in `Stories` only, `saveBoardPlacement` claimed `iterationId` & mirror `409`, mirror/tracker auto-placement, unified `Order`/`Cross-team`/`Load` Plan Checks)
  - Modify `src/application/work-items/work-item-read-service.ts` & `src/application/work-items/work-item-lifecycle-service.ts` (populate `dependencies`, wire `copyWorkItemDependenciesInTx` into `duplicateWorkItem`, record `'dependency_removed'` counterpart history AND increment surviving affected `external_dependencies.mutation_version` before FK cascade in `deleteLockedItem`, invalidate mirror placements on `restoreWorkItem` and `moveWorkItemTeam`)
  - Modify `src/application/registry/registry-service.ts` (populate derived `dependencies` in `getFeaturePage`)
  - Modify `src/application/organization/organization-service.ts` (`deleteTrain`) & `src/application/organization/cadence-service.ts` (`deleteIteration`) (call `guardExternalDependencyReferences`)
- **API Routes**:
  - Add `src/app/api/dependencies/route.ts`, `src/app/api/dependencies/[id]/route.ts`, `src/app/api/dependencies/candidates/route.ts`
  - Add `src/app/api/external-dependencies/route.ts`, `src/app/api/external-dependencies/[id]/route.ts`, `src/app/api/external-dependencies/[id]/links/route.ts`, `src/app/api/external-dependencies/[id]/links/[workItemId]/route.ts`, `src/app/api/external-dependencies/[id]/move-sprint/route.ts`
- **UI Components**:
  - Add `src/ui/dependencies/` (`AddDependencyDialog.tsx`, `EditExternalDependencyModal.tsx`, `DeleteExternalDependencyDialog.tsx`, `EditInternalDependencyPopover.tsx`, `WorkItemDependenciesSection.tsx`, `FeatureDependenciesSection.tsx`, `dependencies.module.css`)
  - Modify `src/ui/work-items/WorkItemPlanning.tsx`, `WorkItemDetailView.tsx`, `WorkItemModal.tsx`, `DuplicateWorkItemDialog.tsx`
  - Modify `src/ui/features/FeaturePageWorkspace.tsx`
  - Add `src/ui/pi-board/dependency-routing.ts`, `BoardDependencyLines.tsx`, `BoardAddDependencyConfirmDialog.tsx`, `ExternalTrackerCard.tsx`, `CrossTeamMirrorCard.tsx`, `BoardLinesDropdown.tsx`
  - Modify `src/ui/pi-board/TeamPiBoardWorkspace.tsx`, `BufferDialog.tsx` (filter Buffer lanes via `isBufferEligibleLane`), `PiBoardCanvas.tsx`, `ProjectLaneColumn.tsx`, `WorkItemBoardCard.tsx`, `BoardLegendPopover.tsx`, `PlanChecksModal.tsx`, `pi-board.module.css`
- **Documentation**:
  - Add `docs/architecture/decisions/0012-dependencies-delivery-flow.md`
  - Modify `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/REPO_MAP.md`, `README.md`, `CHANGELOG.md`, `docs/feature-roadmap.md`

### Tests Likely to Be Added or Updated
- Add `tests/unit/dependencies-domain.test.ts`, `tests/unit/dependency-routing.test.ts`
- Update `tests/unit/pi-board-domain.test.ts`, `tests/unit/docs-completeness.test.ts`
- Add `tests/integration/dependencies-migration-backup.test.ts`, `tests/integration/dependencies-service.test.ts`, `tests/integration/dependencies-api.test.ts`
- Add `tests/e2e/dependencies.spec.ts`, `tests/visual/dependencies.spec.ts`
- Update `tests/integration/work-item-migration-backup.test.ts`, `tests/integration/backlog-migration-backup.test.ts`, `tests/integration/registry-migration-backup.test.ts`, `tests/integration/preferences-migration-backup.test.ts`, `tests/integration/pi-board-migration-backup.test.ts`, `tests/integration/settings-persistence.test.ts`, `tests/integration/seed-mock-data.test.ts`, `tests/e2e/pi-board.spec.ts`, `tests/e2e/work-items.spec.ts`, `tests/visual/pi-board.spec.ts`, `tests/visual/feature-page.spec.ts`, `tests/visual/work-items.spec.ts`

### Areas Explicitly Out of Scope
- `src/app/program-board/` (`F019`), `src/app/pi-brief/` (`F011`), `src/app/sprint-planning/` (`F013`), `src/app/iteration/` (`F014`), `src/app/dashboard/` (`F017`), `src/app/settings/`
- `src/app/capacity/` & `src/ui/capacity/` (unchanged; capacity formulas unaffected by external dependencies)
- `src/app/backlog/` & `src/ui/backlog/` (unchanged; F009's invalidation hook automatically clears mirror placements via `invalidateWorkItemBoardPlacementsInTx`)
- Team PI Board `Features` view canvas (`FeatureSpanBar.tsx` — stays line-free per `A4`)
- `PlanVersion`, `PICommitment`, `SprintCommitment`, `Actuals`, `Tasks`, `BufferDraw`, and retired `StorySlice` concepts
