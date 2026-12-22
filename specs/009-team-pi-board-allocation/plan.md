# Implementation Plan: Team PI Board & Allocation (F009)

**Branch**: `009-team-pi-board-allocation` | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification `/specs/009-team-pi-board-allocation/spec.md`, Feature Brief `/docs/features/009-team-pi-board-allocation.md` (v0.1), and Design Handoff `/docs/handoffs/azusa-handoff-v5.0.zip`

---

## Summary

Deliver Azusa's visual **Team PI Board** (`/`, **PI → Team PI board**), align **Capacity Planner** (`/capacity`) with v5.0 Board 3's live Planned SP and category allocation view, and introduce the full **Feature Page** (`/features/[id]`) — unifying F002–F008 and F020–F022 into a coherent Team-level PI planning experience without creating formal commitments, Plan Versions, Dependencies, or Sprint execution records.

Key architectural pillars:
1. **Additive Persistence (`0012_team_pi_board_allocation.sql`, `APP_VERSION = '0.12.0'`)**: Add six normalized tables — `board_instances`, `board_placements`, `board_lane_layouts`, `buffers` (distinct from `work_items`, **no `project_id`**), `feature_comments`, and `feature_history_events` — upgrading cleanly from `0011_team_backlog_ranking.sql` with full `db:backup`/`db:restore` support.
2. **Authoritative Domain Modules (`src/domain/pi-board/`, `src/domain/registry/feature-rollup.ts`)**: Pure TypeScript/Zod modules for Sprint-fence Stretch classification (`≥25%` overlap rule, Ended-Sprint & final-Sprint exclusions), auto-placement & lane min-height math, Buffer defaults & planned-load aggregation (`Committed + Stretch + Buffer` via F004 `calculateLoad`), live Load Plan Checks (`<85%` / `>115%`), derived Feature Sprint spans, and the settled `A3` Feature Status roll-up rule (shared across `/` and `/features/[id]`).
3. **Transactional Application Services (`src/application/pi-board/`, `src/application/capacity/`, `src/application/registry/`)**:
   - Extend F008's `applySprintChangeInTx` with an explicit board-drop Stretch mode so Sprint + Stretch + `BoardPlacement` + single History event execute in **one transaction** while non-board Sprint changes preserve F008's automatic Stretch reset (`F008 A2`).
   - Enforce F008's Ended-Sprint destination guard, Team-scoped started-Sprint guard `(teamId, sprintId)`, and Closed-item guard consistently across Stories/Bugs and Buffers (`A5`), using `resolveOperatorToday(tx, tz)` across every read/write route.
   - Wire `invalidateWorkItemBoardPlacementsInTx` / `invalidateFeatureBoardPlacementsInTx` into all external Sprint/Project/Team/Removal/Deletion mutation paths so stale placements auto-place cleanly on next board load.
   - Populate F004's existing `plannedSpByIteration` and `plannedSpByCategoryAndIteration` inputs in `capacity-service.ts` from active `work_items` + `buffers` without duplicating capacity math (`A2`).
   - Add Feature page read/comment/impact-preview services (`getFeaturePage`, `addFeatureComment`, `previewFeatureChangeImpact`) and atomic `Change project` / `Move to another PI` handling with `feature_history_events` (`A3`).
4. **v5.0 Visual-Fidelity UI (`src/ui/pi-board/`, `src/ui/capacity/`, `src/ui/features/`, `src/ui/icons/`)**:
   - Activate `/` using React Flow (`@xyflow/react`, validated via a bounded Phase 1 spike) with frozen `58px` Sprint headers, frozen `44px` rotated Project swimlanes, full/compact shared Work Item cards (`≥70%` / `<70%`), dashed Buffer cards, separate `+ Buffer` button (`A1`), derived-span `Features` view bars (`A4`), live Plan Checks modal, Filters, Legend, Zoom, and load-impact confirmation dialogs (`Move`, `Make stretch`, `Commit`, `Move buffer`).
   - Align `/capacity` with v5.0 Board 3 (`A2`): compact title-row summary replacing `CapacityKpiStrip`, title-row `Deduction mode` switch bound to `teams.deduction_mode` (never mutating existing PI `overhead_deductions`), and live `Planned SP / Budget SP` + Sprint load % pills in `TeamAllocationMatrix`.
   - Ship `/features/[id]` matching Board `5w-f` (`A3`) + `"Open as page"` in F006's `FeatureDetailModal`, impact-preview dialogs for Change Project & Move PI, persistent Discussion, and newest-first History.
   - Sync v5.0 Kumiko icons (`status-not-started`, `status-in-progress`, `status-done`, seal `commit-committed`), promote `team-pi-board` in F022 Glossary (`'/'`), and attach deep-linked `GlossaryTerm` cards.

---

## Technical Context

- **Language / Version**: TypeScript 5.x (`strict: true`, `noUncheckedIndexedAccess: true`), Node.js 22.12+ / 24.x
- **Primary Dependencies**: Next.js 16 (App Router), React 19, Drizzle ORM, PGlite, Zod, `@dnd-kit/*` (retained for Team Backlog and future Sprint Board), plus **`@xyflow/react`** (v12, MIT-licensed, local-only, no paid APIs, explicitly recommended by Handoff v5.0 §§13.17 & 17 for Team PI Board and future ART Program Board `F019`, validated by a short Phase 1 feasibility spike — see [research.md](./research.md)).
- **Storage**: Embedded local PGlite (`0012_team_pi_board_allocation.sql`, `APP_VERSION = '0.12.0'`).
- **Testing**: Vitest (pure domain tests + real-PGlite service, concurrency, API, migration `0011 → 0012`, and `db:backup`/`db:restore` tests) + Playwright (E2E acceptance, visual fidelity at `1440px`, and `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px`).
- **Target Platform**: Localhost web app (`127.0.0.1`), `NEXT_TELEMETRY_DISABLED=1`, offline-capable.
- **Prototype / Design Reference**: `docs/handoffs/azusa-handoff-v5.0.zip` — Boards `1`, `1.1`, `1.2`, `1.3`, `1c`, `1d` (`Main.dc.html`, `PIBoardMove.dc.html`, `PIBoardStretch.dc.html`, `PIBoardBlocked.dc.html`), Board `3` (`Capacity.dc.html`), Board `4f.1` (`ProjectsDialogs.dc.html`), Board `5w-f` (`WorkItemFeature.dc.html`), Board `8` (`Icons.dc.html`), and `DESIGN.md`.
- **Visual-Fidelity Mode**: **`Visual-fidelity`** (guaranteed at `1440px` baseline width; narrower widths `1024px` and `768px` adapt cleanly without horizontal page overflow under Constitution Principle VII).
  - **Planned Deviations from Prototype v5.0 (Operator Accepted in Spec `D1–D10`)**:
    - See [spec.md](./spec.md#intentional-justified-deviations-from-prototype-v50-in-f009) for the authoritative `D1–D10` table (`WI-N` keys & keyless Buffers, omitted F010/F012/F019 controls, separate `+ Buffer`, F008 scheduling guards, `Features` view canvas, omitted Feature Linked cards, Change Project & Move PI impact previews, `A3` partially completed Feature roll-up, synced Filters context, and Board 1d Legend omitting Committed).

---

## Constitution Check

- [x] **I. Purpose & Scope** — Local-only Team-level PI planning, Capacity Planner live allocation, and Feature page. Strictly excludes F010 Dependencies, F011 PI Brief, F012 Plan Versions/PI Commitment, F013–F015 Sprint execution/Actuals (including per-Member Buffer holder load / Distributed hours ring from Brief §7.4, deferred to F013), F016–F018 Dashboards, F019 ART Program Board, and retired StorySlice/Split Story concepts.
- [x] **II. Spec-Driven / Prototype Fidelity** — `Visual-Fidelity Mode: Visual-fidelity` targeting v5.0 Boards `1`, `1.1–1.3`, `1c`, `1d`, `3`, `5w-f`, and `8` at `1440px` with all ten deviations (`D1–D10`) explicitly documented and operator-accepted.
- [x] **III. Domain & Historical Integrity** — All capacity/budget/load rules flow through F004 (`calculateTeamPiCapacity`, `calculateLoad`); all scheduling, Ended-Sprint, Team-scoped started-Sprint, Closed-item, and Stretch rules flow through F008's `applySprintChangeInTx`; Feature roll-up & Sprint spans live in pure domain functions; layout (`board_placements`, `board_lane_layouts`) stays strictly decoupled from scheduling, rank, and metrics; zero `PlanVersion`, `PICommitment`, `SprintCommitment`, or `Actuals` records are created.
- [x] **IV. Architecture & Data Safety** — Additive Drizzle migration `0012_team_pi_board_allocation.sql` with strict CHECK/FK/UNIQUE constraints; Zod validation on all routes; atomic transactions with `mutationVersion` optimistic concurrency (`409 CONFLICT`) and authoritative UI refetch on conflict; `db:backup` / `db:restore` round-trip verification planned; `@xyflow/react` is MIT-licensed, maintained, local-only, and spike-validated.
- [x] **V. Deterministic Testing** — Pure domain unit tests, real-PGlite integration/migration/backup/concurrency tests, API contract tests (including `400`/`404`/`409`/`503` and viewer-timezone midnight parity), and Playwright visual/E2E/a11y suites covering all 21 Brief §15.3 journeys.
- [x] **VI. Documentation** — Updates `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/REPO_MAP.md`, `docs/feature-roadmap.md` (adding F008 to F009's dependency row), `README.md`, `CHANGELOG.md`, and adds ADR `docs/architecture/decisions/0011-team-pi-board-allocation.md`.
- [x] **VII. UX & Accessibility** — Warm Kumiko visual system (`DESIGN.md`), non-colour cues on load/status/Blocked/Stretch, keyboard-operable controls & dialogs, accessible custom tooltips + F022 deep-linked `GlossaryTerm` cards, and zero `@axe-core/playwright` violations at `1440px`, `1024px`, and `768px`.

---

## Risk & Verification Profile

1. **Risk Classification**: **High risk**
   - **Rationale**: F009 adds a 6-table database migration (`0012_team_pi_board_allocation.sql`), impacts `db:backup`/`db:restore`, extends core shared scheduling (`applySprintChangeInTx` for atomic board Sprint+Stretch drops), adds cross-module placement invalidation hooks across F006/F007/F008 write paths, wires live Planned SP into F004's Capacity Engine read model and `/capacity` Team Deduction mode switch, adds bulk Feature-to-Story Project reconciliation with impact preview, and introduces `@xyflow/react` on the `/` primary route.
2. **Affected High-Risk Components & Integration Boundaries**:
   - Migration `0012_team_pi_board_allocation.sql` (`board_instances`, `board_placements`, `board_lane_layouts`, `buffers`, `feature_comments`, `feature_history_events`) and existing pinned migration count/tag tests.
   - `applySprintChangeInTx` (`src/application/backlog/sprint-change.ts`) shared across Team Backlog, Work Item modal/page, Team transfers, and Team PI Board drops.
   - Placement invalidation hooks across `backlog-service.ts`, `work-item-service.ts`, `work-item-lifecycle-service.ts`, and `registry-service.ts`.
   - `capacity-service.ts` (`readTeamPiCapacityInput` live Planned SP aggregation + `teams.deduction_mode` toggle preserving existing PI `overhead_deductions`).
   - `registry-service.ts` (`updateFeature` preserving `Promise<FeatureDetail>` return shape for existing F006/F007 callers + sibling `updateFeatureWithImpact` returning `{ feature, impactSummary }` for atomic Change Project + `BoardPlacement` invalidation + `previewRevision` verification).
   - `category-service.ts` (`updateCategory` development → overhead kind-change Buffer reference guard alongside deletion guards).
   - `@xyflow/react` canvas integration with frozen Sprint headers, rotated Project lanes, zoom compact/full switching, and Playwright drag testing.
3. **Recommended Review Depth**:
   - Independent architecture and implementation reviews scrutinizing migration constraints, lock ordering and `mutationVersion` conflict handling, `applySprintChangeInTx` backward compatibility with F008 Stretch auto-reset, `teams.deduction_mode` non-mutation invariant (`A2`), Feature Change Project impact preview & atomicity (`A3`), viewer-timezone parity, and React Flow spike criteria.
4. **Required Verification by Implementation Phase**:
   - *Phase 01 (Domain + React Flow Spike)*: Pure unit tests (`tests/unit/pi-board-domain.test.ts`, `tests/unit/feature-rollup.test.ts`), spike verdict recorded, `typecheck`, `lint`.
   - *Phase 02 (Persistence & Migration `0012`)*: Real-PGlite upgrade `0011 → 0012`, `db:backup`/`db:restore` round-trip (`tests/integration/pi-board-migration-backup.test.ts`), updated pinned migration & seed tests.
   - *Phase 03 (Application Services & API Contracts)*: Service, concurrency, invalidation, Capacity Planned SP, and Feature page/impact/comment integration + API tests (`pi-board-service.test.ts`, `pi-board-api.test.ts`, `feature-page-service.test.ts`, `capacity-persistence.test.ts`, `capacity-routes.test.ts` & F006/F007/F008 regression suites).
   - *Phase 04 (UI: Team PI Board, Capacity Board 3, Feature Page & Glossary)*: Playwright visual (`1440px`), E2E (all 21 Brief §15.3 journeys plus `glossary.spec.ts`), `@axe-core/playwright` (`1440px`/`1024px`/`768px`), and Glossary/icon unit tests (`glossary-integrity.test.ts`, `icons.test.ts`, `kumiko-icons.test.ts`).
5. **Final Verification Requirements**:
   - All repository quality gates (`npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, `npm run test:e2e`) exiting `0`, plus living docs updated.
6. **Checks Intentionally Unnecessary**:
   - *F004 capacity/velocity formula re-derivation*: F009 supplies `plannedSpByIteration` / `plannedSpByCategoryAndIteration` to F004's existing engine and does not alter Dev Hours, FTE, Holiday, Absence, or Normalized Velocity math (existing golden tests remain the guard).
   - *Multi-user real-time sync / CRDT / RBAC enforcement*: Local-first single-operator scope; `mutationVersion` optimistic concurrency (`409 CONFLICT`) + authoritative refetch is sufficient.
   - *F010 Dependency line routing / F012 Plan Version diffing*: Explicitly out of scope; only clean extension points are verified.

---

## Architecture

```mermaid
flowchart TD
  subgraph Shell["Shell & Navigation (Existing)"]
    Header["FloatingHeader / HeaderContextSelector\nART › Team › PI (OrganizationContext)"]
    Nav["NavigationMenu\nPI → Team PI board (/) · Capacity → Capacity planner (/capacity)"]
  end

  subgraph UI["F009 UI Surfaces"]
    PiBoard["/ Team PI Board (src/ui/pi-board/)\nReact Flow Canvas + Frozen Sprint Headers & Project Lanes\nStories View (SharedCard + BufferCard) | Features View (FeatureBar)\nFilters · Legend · Plan Checks · Zoom · Move/Stretch/Buffer Dialogs"]
    CapUI["/capacity Capacity Planner (src/ui/capacity/)\nBoard 3 Title-Row Summary + Deduction Mode Toggle\nLive TeamAllocationMatrix (Planned/Budget + Load %) + MemberCapacityTable"]
    FeatUI["/features/[id] Feature Page (src/ui/features/)\nBoard 5w-f Header · Roll-Up · Progress Tiles · Stories · Discussion · History\nChange Project & Move PI Impact Preview Dialogs"]
    Shared["Reused Components\nF007 WorkItemModal (+ onMutated) · NewWorkItemModal (+ prefill)\nF006 FeatureDetailModal (+ Open as page) · F022 GlossaryTerm · KumikoIcon (v5.0)"]
  end

  subgraph API["HTTP Adapters (src/app/api/)"]
    BoardApi["GET /api/pi-board · POST /api/pi-board/drop\nPUT /api/pi-board/placement · PUT /api/pi-board/lanes"]
    BufApi["POST /api/pi-board/buffers · PATCH/DELETE /api/pi-board/buffers/[id]\nPOST /api/pi-board/buffers/[id]/move"]
    CapApi["GET /api/capacity (live Planned SP) · PATCH /api/capacity/team-settings"]
    FeatApi["GET /api/registry/features/[id]/page · GET .../impact\nPOST /api/registry/features/[id]/comments · PATCH /api/registry/features/[id]"]
  end

  subgraph DomainApp["Domain & Application"]
    PiDom["src/domain/pi-board/\nfence.ts · layout.ts · plan-checks.ts · buffers.ts · schemas.ts · read-models.ts"]
    RollupDom["src/domain/registry/feature-rollup.ts\nFeature Status Roll-up (A3) & Derived Sprint Spans (A4)"]
    PiSvc["src/application/pi-board/\npi-board-service.ts · buffer-service.ts · placement-store.ts"]
    SharedSvc["Extended Existing Services\nF008 sprint-change.ts (atomic board Stretch)\nF004 capacity-service.ts (live Planned SP)\nF006 registry-service.ts (Feature page, comments, history, impact)\nF007/F008 placement invalidation hooks"]
  end

  subgraph DB["Persistence (0012_team_pi_board_allocation.sql)"]
    NewTbl["board_instances · board_placements · board_lane_layouts\nbuffers · feature_comments · feature_history_events"]
    ExistTbl["work_items · work_item_state_changes · work_item_history_events\nfeatures · feature_estimate_revisions · projects\nteams · pis · iterations · categories · team_category_allocations · overhead_deductions"]
  end

  Header --> PiBoard & CapUI & FeatUI
  Nav --> PiBoard & CapUI
  PiBoard & CapUI & FeatUI --> Shared
  PiBoard --> BoardApi & BufApi
  CapUI --> CapApi
  FeatUI --> FeatApi
  BoardApi & BufApi --> PiSvc
  CapApi & FeatApi --> SharedSvc
  PiSvc --> PiDom & RollupDom & SharedSvc
  SharedSvc --> RollupDom & DB
  PiSvc --> DB
```

### Data Flow

1. **Read Team PI Board (`GET /api/pi-board`, see [contracts/api.md](./contracts/api.md#11-get-apipi-board))**:
   - Purely read-only transaction resolving `today` via `resolveOperatorToday(tx, tz)`, reading F004 capacity (with live Planned SP and nullable `forecastSp`/`load` per `m5`), deriving swimlanes solely from Team Projects (`m2`) plus a single fallback `Team buffers` lane (`laneKey = '__team_buffers__'`, `isFallbackBufferLane = true`) only when the Team has 0 Project lanes and ≥1 existing Buffers so reservations remain accessible without adding a Project FK, computing read-only column-relative auto-placement (straddling right fence for Stretch items, avoiding adjacent-column Stretch rectangles across the whole lane per `M2`/`Codex Major #4`), and evaluating live Load Plan Checks.
2. **Freehand Placement & Lane Resize (`PUT /api/pi-board/placement`, `PUT /api/pi-board/lanes`)**:
   - Layout-only writes (using column-relative `x_px` per `M3`; disallowed-fence Committed fallbacks normalize `x_px` via `normalizeCommittedColumnX` into `0..298` consistently across preview, save, and reload). On the first write/drop on a board instance, materializes all currently unplaced cards/bars in the same transaction (`M1`) so dragging one card never reshuffles others on reload.
3. **Atomic Board Drop (`POST /api/pi-board/drop`, see [contracts/api.md](./contracts/api.md#14-post-apipi-boarddrop))**:
   - Server verifies submitted column-relative `x_px` against `action` and `targetSprintId` (`m1`; disallowed-fence Committed fallbacks normalize via `normalizeCommittedColumnX` into `0..298` before submission while Ended-majority drops are rejected with `409`), enforces `A5` Ended-Sprint source & destination rules (`Codex Major #3`), Team-scoped started-Sprint guard, Closed-item guard, extended `applySprintChangeInTx`, preserved `backlog_rank`, first-write materialization (`M1`), and atomic `board_placements` upsert. Returns `{ workItem, placement, advisoryWarnings }`, and the UI immediately refetches `GET /api/pi-board` to refresh Sprint totals, edge gauges, and Plan Checks authoritatively (`Codex Minor #5`).
4. **Buffer Lifecycle (`POST /api/pi-board/buffers`, `PATCH/DELETE /api/pi-board/buffers/[id]`, `POST /api/pi-board/buffers/[id]/move`, see [contracts/api.md](./contracts/api.md#2-pi-planned-buffer-api-a1-a5))**:
   - Requires `expectedMutationVersion` on edit, move, and delete; increments `mutation_version` on every edit/move; strictly rejects `iterationId` on `PATCH` so all Buffer Sprint reassignments flow through the confirmed atomic `/move` endpoint (`Codex Major #2`); validates `visualLaneKey` strictly against the Team's active participating Project swimlanes (or `'__team_buffers__'` when 0 Project lanes exist, rejecting foreign-Team Project IDs with `409`); enforces clear `guardBufferReferences` errors on ART/Team/Member/Sprint/Category deletion (`M4`) AND on `updateCategory` when flipping a development category to `overhead`.
5. **Capacity Planner Live Allocation (`GET /api/capacity`, `PATCH /api/capacity/team-settings`)**:
   - `readTeamPiCapacityInput` feeds `readTeamPiPlannedSp` (active Work Items + `reserved` Buffers, plus read-only historical rows for any archived development category carrying Planned SP per `m6`) into F004's `calculateTeamPiCapacity`. `PATCH /api/capacity/team-settings` updates `teams.deduction_mode` only (`A2`).
6. **Feature Page, Impact Preview, Discussion & History (`GET /api/registry/features/[id]/{page,impact}`, `POST .../comments`, `PATCH /api/registry/features/[id]`, see [contracts/api.md](./contracts/api.md#4-feature-page-impact-preview--discussion-api-a3))**:
   - `previewFeatureChangeImpact` computes total Change Project child counts (including `Removed` items), Move PI mismatch counts (by `item.pi_id`), and a deterministic `previewRevision` hashing Feature fields, sorted child Work Items, and full sorted `board_placements` state `(id, boardInstanceId, subjectType, subjectId, visualLaneKey, xPx, yPx, updatedAt)` so even an in-place drag after preview triggers `409`. Keep `updateFeature(...)` returning `Promise<FeatureDetail>` (delegating internally) for 100% compatibility with existing F006/F007 callers, and add sibling `updateFeatureWithImpact(...)` returning `{ feature, impactSummary }` for `src/app/api/registry/features/[id]/route.ts` and `feature-page-service.test.ts` (excluding `expectedImpactPreviewRevision` from `UpdateFeatureSchema`'s `hasChanges` check).

---

## Risks & Tradeoffs

| Risk / Tradeoff | Mitigation |
|---|---|
| **React Flow (`@xyflow/react`) vs. frozen headers, custom scrollbars, and compact `<70%` screen-size cards** | Run a bounded Phase 1 feasibility spike verifying React Flow's `Viewport` / `onMove` synchronization with sticky `58px` Sprint headers and `44px` Project-name labels, non-snapping node drag, lane-resize grips, and Playwright drag reliability. Document concrete pass/fallback criteria in [research.md](./research.md). |
| **Stale `BoardPlacement` rows after edits outside the PI Board** | Call one centralized `invalidateWorkItemBoardPlacementsInTx` / `invalidateFeatureBoardPlacementsInTx` inside every external write transaction (`backlog-service`, `work-item-service`, `work-item-lifecycle-service`, `registry-service`), plus automatic out-of-bounds/wrong-column fallback detection during `GET /api/pi-board`. |
| **Extending `applySprintChangeInTx` without regressing F008 Stretch auto-reset** | Make `boardStretchAction` an explicit optional parameter defaulted to `undefined`; all non-board callers (`POST /api/backlog/move`, `PATCH /api/work-items/[id]`, `moveWorkItemTeam`) retain F008's exact Stretch auto-reset and bottom-append rank behavior unchanged. |
| **Changing `updateFeature` for Impact Preview without breaking existing F006/F007 tests** | Keep `updateFeature(...)` returning `Promise<FeatureDetail>` (delegating internally) and add sibling `updateFeatureWithImpact(...)` returning `{ feature, impactSummary }` for `PATCH /api/registry/features/[id]`; keep `expectedImpactPreviewRevision` optional (excluded from `hasChanges`) so existing F006/F007 tests pass unchanged, while both F009 UIs always fetch `/impact` and submit `expectedImpactPreviewRevision` (even at 0 impact) for transactional stale-preview protection (`409`). |
| **Missing (`null`) or zero forecast SP & boundary rounding in Plan Checks** | Reuse F004's `calculateLoad(plannedSp, forecastSp)` everywhere: `forecastSp === null` → `load: null` (render `—`, zero Load issues); `forecastSp === 0 && plannedSp === 0` → `band: 'none'`; `forecastSp === 0 && plannedSp > 0` → `band: 'red'` (without `Infinity%`). Format boundary values (`84.5–85%`, `115–115.5%`) with 1 decimal place. |
| **Layout rows blocking empty ART/Team/PI deletion & misleading Buffer deletion/kind-change errors (`M4`)** | Use `ON DELETE CASCADE` on `board_instances` (`train_id`, `team_id`, `pi_id`) so layout rows never block empty parent deletion; add explicit `guardBufferReferences` checks with clear `409` messages to ART, Team, Member, Sprint, and Category delete services AND to `updateCategory` when flipping a development category to `overhead`. |
| **Viewer timezone parity around midnight** | Resolve `today` strictly on the server via `resolveOperatorToday(tx, tz)` across `/api/pi-board`, `/api/pi-board/drop`, `/api/pi-board/buffers*`, `/api/capacity`, and `/api/registry/features/[id]/page`, with browser clients forwarding `OrganizationContext.timeZone`. |
| **Orphaned Buffer visual lane when Projects are deleted or emptied** | Because `buffers` has no `project_id`, `deleteProject` deletes any `board_placements` / `board_lane_layouts` referencing that Project's `lane_key`; on next board read, affected Buffers auto-place in the Team's last remaining Project lane, or in a single fallback `Team buffers` swimlane (`'__team_buffers__'`) when 0 Project lanes remain so existing reservations stay editable and deletable. |
| **F021 `StartupRedirect` redirecting fresh `/` visits when a local operator is linked** | Keep F021 Preferences unchanged (out of scope for F009); document in `quickstart.md` that navigating via **PI → Team PI board** opens `/` after launch redirect, and handle `StartupRedirect` deterministically in Playwright fixtures (`sessionStorage.setItem('azusa:launch-handled', '1')` or nav-menu navigation). |

---

## Validation Approach

1. **Unit & Domain Tests (Vitest)**:
   - `tests/unit/pi-board-domain.test.ts`: Sprint-fence classification (`<25%`, `=25%`, `>25%`, tie-break, Ended-Sprint & final-Sprint exclusions), auto-placement & Blocked `+36px` lane min-height clamping, Buffer default titles & planned-load aggregation (`Committed + Stretch + Buffer` + zero-forecast safety), Load Plan Checks (`<85%`, `85%`, `115%`, `>115%`, `0/0`, `N/0`), Zod schemas.
   - `tests/unit/feature-rollup.test.ts`: All 5 `A3` Feature roll-up states + `Removed` exclusion, derived Feature Sprint spans across PI boundaries, unscheduled-Story SP/progress inclusion (`A4`).
   - Update `tests/unit/glossary-integrity.test.ts` (verify `team-pi-board` promoted to `'/'`), `tests/unit/icons.test.ts`, `tests/unit/kumiko-icons.test.ts` (pinned 48 → 51 icon keys + semantic non-`currentColor` fills/strokes), and `tests/unit/docs-completeness.test.ts` (register ADR `0011`).
2. **Persistence, Service, Concurrency, Migration & Backup Tests (Vitest + real PGlite)**:
   - `tests/integration/pi-board-migration-backup.test.ts`: Genuine pre-`0012` fixture upgrade `0011 → 0012` + `db:backup`/`db:restore` round-trip of all 6 new tables.
   - `tests/integration/pi-board-service.test.ts`: Board reads (`Stories` & `Features` views), placement/lane persistence, disallowed-fence `normalizeCommittedColumnX` clamping vs. Ended-majority `409`, fallback `Team buffers` lane loss & recovery, external-edit placement invalidation (from Backlog, Work Item PATCH, Team transfer, Remove/Delete, Feature Change Project), atomic Sprint/Stretch/Commit drops, F008 Stretch auto-reset regression, Ended-Sprint / Team-scoped started-Sprint / Closed-item `409` guards (Stories/Bugs & Buffers), Buffer CRUD & cross-Sprint move, `updateCategory` development → overhead Buffer-only `409` guard, stale `mutationVersion` `409`, and viewer-timezone midnight parity.
   - `tests/integration/feature-page-service.test.ts`: `/features/[id]` read model, Progress tiles, `A3` roll-up, `feature_comments` CRUD, newest-first History assembly, Change Project impact preview + atomic bulk move + `BoardPlacement` reset + concurrent child/placement drift `409` (including in-place drag after preview), Move PI impact preview + advisory mismatch without rewriting Story Sprints.
   - `tests/integration/capacity-persistence.test.ts` & `tests/integration/capacity-routes.test.ts` (extended): Live `plannedSpByIteration` / `plannedSpByCategoryAndIteration` (Stories + Bugs + Buffers, updating pre-F009 `plannedSp: null` assertion to `0` for active Sprints), `archivedPlannedCategories`, `teams.deduction_mode` toggle preserving existing PI `overhead_deductions` (`A2`).
   - `tests/integration/pi-board-api.test.ts`: All new/updated HTTP routes covering `200`/`201`/`400`/`404`/`409`/`503 DB_UNAVAILABLE` and `Cache-Control: no-store`.
   - Update existing pinned migration tests (`work-item-migration-backup.test.ts`, `backlog-migration-backup.test.ts`, `registry-migration-backup.test.ts`, `preferences-migration-backup.test.ts`, `settings-persistence.test.ts`, `seed-mock-data.test.ts`).
3. **Browser E2E, Visual Fidelity & Accessibility Tests (Playwright)**:
   - `tests/e2e/pi-board.spec.ts`, `tests/e2e/capacity-planner.spec.ts` (updated for Board 3), `tests/e2e/feature-page.spec.ts`, `tests/e2e/glossary.spec.ts` (updated for Board 3 `CapacitySummaryHeader`): Full coverage of all 21 Brief §15.3 journeys (with deterministic `StartupRedirect` handling) plus `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px`.
   - `tests/visual/pi-board.spec.ts`, `tests/visual/capacity-planner.spec.ts` (updated for Board 3), `tests/visual/feature-page.spec.ts`: Visual geometry & fidelity at `1440px` baseline and collision-free responsive adaptation at `1024px` and `768px`.
4. **Required Quality Gates**: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, `npm run test:e2e`.

---

## Affected Areas

### Files / Components Likely to Be Inspected (Inspect Only)
- `src/persistence/schema/organization.ts`, `categories.ts`, `capacity.ts`, `workflows.ts`, `work-items.ts`, `common.ts`
- `src/domain/capacity/engine.ts`, `src/domain/capacity/load.ts`, `src/domain/capacity/budgets.ts`
- `src/domain/organization/cadence.ts` (`computeTeamIterationSchedule`)
- `src/domain/registry/feature-palette.ts`
- `src/ui/shell/OrganizationContext.tsx`, `src/ui/shell/HeaderContextSelector.tsx`, `src/ui/shell/AppShell.tsx`
- `src/ui/work-items/WorkItemModal.tsx`, `src/ui/registry/WorkItemModalLayout.tsx`, `src/ui/registry/WorkItemPickers.tsx`, `src/ui/registry/EstimateRevisionModal.tsx`
- `src/ui/glossary/GlossaryTerm.tsx`
- `src/app/api/organization/http.ts`, `src/app/api/work-items/http.ts`

### Files / Components Likely to Be Added or Modified
- **Dependencies**: `package.json`, `package-lock.json` (`@xyflow/react`)
- **Persistence**:
  - Add `src/persistence/schema/pi-board.ts` (`boardInstances`, `boardPlacements`, `boardLaneLayouts`, `buffers`)
  - Modify `src/persistence/schema/registry.ts` (add `featureComments`, `featureHistoryEvents`)
  - Modify `src/persistence/schema/index.ts` (export `pi-board`)
  - Add `src/persistence/migrations/0012_team_pi_board_allocation.sql`, update `meta/_journal.json`, add `meta/0012_snapshot.json`
  - Modify `src/persistence/version.ts` (`APP_VERSION = '0.12.0'`)
  - Modify `scripts/db/mock-data.ts` (seed sample PI-planned Buffers and Feature comments for local demo/Playwright fixtures)
- **Domain**:
  - Add `src/domain/pi-board/` (`fence.ts`, `layout.ts`, `buffers.ts`, `plan-checks.ts`, `schemas.ts`, `read-models.ts`, `index.ts`)
  - Add `src/domain/registry/feature-rollup.ts` (Feature Status roll-up `A3`, derived Sprint spans `A4`, Feature page read models)
  - Modify `src/domain/registry/schemas.ts` (Feature comment schema, Feature impact preview query schema, optional `expectedImpactPreviewRevision` on `UpdateFeatureSchema`)
  - Modify `src/domain/glossary/destinations.ts` (promote `'team-pi-board': '/'` in Phase 04 alongside `/`)
- **Application Services**:
  - Add `src/application/pi-board/placement-store.ts` (`getOrCreateBoardInstance`, `upsertBoardPlacement`, `upsertLaneLayout`, `invalidateWorkItemBoardPlacementsInTx`, `invalidateFeatureBoardPlacementsInTx`, `cleanupProjectBoardLayoutsInTx`)
  - Add `src/application/pi-board/planned-sp.ts` (`readTeamPiPlannedSp` shared by PI Board and Capacity Planner)
  - Add `src/application/pi-board/buffer-service.ts` (`createBuffer`, `updateBuffer`, `moveBufferSprint`, `deleteBuffer`)
  - Add `src/application/pi-board/pi-board-service.ts` (`readTeamPiBoard`, `dropBoardWorkItem`, `saveBoardPlacement`, `saveLaneHeight`)
  - Modify `src/application/backlog/sprint-change.ts` (extend `applySprintChangeInTx` for atomic board Stretch/Commit actions while keeping default F008 Stretch auto-reset intact)
  - Modify `src/application/backlog/backlog-service.ts` (call `invalidateWorkItemBoardPlacementsInTx` on Sprint change)
  - Modify `src/application/work-items/work-item-service.ts` & `work-item-lifecycle-service.ts` (call `invalidateWorkItemBoardPlacementsInTx` on Sprint/Project/**Commitment**/Team change, Remove, and Delete)
  - Modify `src/application/organization/organization-service.ts`, `src/application/organization/cadence-service.ts`, `src/application/categories/category-service.ts` (add explicit `guardBufferReferences` checks on ART, Team, Member, Sprint, and Category deletion per `M4`, plus `updateCategory` development → overhead kind-change guard)
  - Modify `src/application/capacity/capacity-service.ts` (populate `plannedSpByIteration`, `plannedSpByCategoryAndIteration`, and `archivedPlannedCategories` via `readTeamPiPlannedSp`, use `resolveOperatorToday(tx, tz)`)
  - Modify `src/application/registry/registry-service.ts` (add `getFeaturePage`, `previewFeatureChangeImpact` with `previewRevision` covering full `board_placements` state, `addFeatureComment`, and sibling `updateFeatureWithImpact` returning `{ feature, impactSummary }` while preserving `updateFeature(...)` returning `Promise<FeatureDetail>`; record `feature_history_events` on create/update; invalidate Feature & child Work Item placements on Project change & `deleteFeature`; clean up Project lane layouts on `deleteProject`)
- **API Routes**:
  - Add `src/app/api/pi-board/route.ts` (`GET`)
  - Add `src/app/api/pi-board/drop/route.ts` (`POST`)
  - Add `src/app/api/pi-board/placement/route.ts` (`PUT`)
  - Add `src/app/api/pi-board/lanes/route.ts` (`PUT`)
  - Add `src/app/api/pi-board/buffers/route.ts` (`POST`)
  - Add `src/app/api/pi-board/buffers/[id]/route.ts` (`PATCH`, `DELETE`)
  - Add `src/app/api/pi-board/buffers/[id]/move/route.ts` (`POST`)
  - Modify `src/app/api/registry/features/[id]/route.ts` (`PATCH` returns top-level `{ feature, impactSummary }` matching `contracts/api.md §4.3`)
  - Add `src/app/api/registry/features/[id]/page/route.ts` (`GET`)
  - Add `src/app/api/registry/features/[id]/impact/route.ts` (`GET`)
  - Add `src/app/api/registry/features/[id]/comments/route.ts` (`POST`)
  - Modify `src/app/api/capacity/route.ts` (forward validated `tz` header/query for `resolveOperatorToday`)
- **Icons, Pages & UI**:
  - Modify `src/ui/shell/shell.module.css` (scoped `.shell:has([data-pi-board-viewport])` flex containment so `/` keeps a non-scrolling outer viewport resilient to header/banner height changes)
  - Modify `src/ui/icons/kumiko-icons.ts` (add `status-not-started`, `status-in-progress`, `status-done`; update `commit-committed` to v5.0 seal)
  - Modify `src/ui/work-items/NewWorkItemModal.tsx` (accept optional `teamId`, `featureId`, `piId` prefill props for `/features/[id]` and `/` and preserve prefilled `featureId`/`piId` in `blankDraft(...)` on `"Create and add another"`)
  - Modify `src/ui/registry/FeatureDetailModal.tsx` (add `"Open as page"` link to `/features/[id]` and wire impact-preview confirmation on Project/PI change)
  - Modify `src/app/page.tsx` (activate Team PI Board)
  - Add `src/ui/pi-board/` (`TeamPiBoardWorkspace.tsx`, `PiBoardCanvas.tsx`, `SprintHeaderRow.tsx`, `ProjectLaneColumn.tsx`, `WorkItemBoardCard.tsx`, `BufferBoardCard.tsx`, `FeatureSpanBar.tsx`, `BoardFiltersBar.tsx`, `BoardLegendPopover.tsx`, `PlanChecksModal.tsx`, `BoardDropConfirmDialog.tsx`, `BufferDialog.tsx`, `BoardZoomBar.tsx`, `pi-board.module.css`)
  - Modify `src/ui/capacity/CapacityPlannerWorkspace.tsx`, `src/ui/capacity/TeamAllocationMatrix.tsx`, `src/ui/capacity/capacity.module.css`; replace `CapacityKpiStrip.tsx` usage with Board 3 `CapacitySummaryHeader.tsx`
  - Add `src/app/features/[id]/page.tsx` and `src/ui/features/` (`FeaturePageWorkspace.tsx`, `FeatureProgressSection.tsx`, `FeatureStoriesTable.tsx`, `FeatureDiscussionSection.tsx`, `FeatureHistoryTab.tsx`, `FeatureImpactConfirmModal.tsx`, `feature-page.module.css`)
- **Documentation**:
  - Add `docs/architecture/decisions/0011-team-pi-board-allocation.md`
  - Modify `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/REPO_MAP.md`, `docs/feature-roadmap.md`, `README.md`, `CHANGELOG.md`

### Tests Likely to Be Added or Updated
- Add `tests/unit/pi-board-domain.test.ts`, `tests/unit/feature-rollup.test.ts`
- Add `tests/integration/pi-board-migration-backup.test.ts`, `tests/integration/pi-board-service.test.ts`, `tests/integration/pi-board-api.test.ts`, `tests/integration/feature-page-service.test.ts`
- Add `tests/e2e/pi-board.spec.ts`, `tests/e2e/feature-page.spec.ts`, `tests/visual/pi-board.spec.ts`, `tests/visual/feature-page.spec.ts`
- Update `tests/unit/glossary-integrity.test.ts`, `tests/unit/icons.test.ts`, `tests/unit/kumiko-icons.test.ts`, `tests/unit/docs-completeness.test.ts`, `tests/integration/capacity-persistence.test.ts` (updating `plannedSp: null` → `0` for active Sprints), `tests/integration/capacity-routes.test.ts`, `tests/e2e/capacity-planner.spec.ts`, `tests/e2e/glossary.spec.ts`, `tests/visual/capacity-planner.spec.ts` (Board 3 updates), and pinned migration/seed integration tests

### Areas Explicitly Out of Scope
- `src/app/program-board/` (`F019`), `src/app/pi-brief/` (`F011`), `src/app/sprint-planning/` (`F013`), `src/app/iteration/` (`F014`), `src/app/dashboard/` (`F017`), `src/app/settings/` (no new Settings pages)
- `src/domain/capacity/engine.ts` core availability/FTE/velocity formulas (unchanged)
- `src/app/backlog/` & `src/ui/backlog/` (unchanged except F009's backend invalidation hook in `backlog-service.ts`)
- Dependency entities, Plan Version snapshots, PI/Sprint Commitments, Actuals, Tasks, Overhead Tickets, and Buffer Draws
