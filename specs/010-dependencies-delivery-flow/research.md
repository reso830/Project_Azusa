# Technical Research & Design Decisions: Dependencies & Delivery Flow (F010)

**Feature Branch**: `010-dependencies-delivery-flow`  
**Date**: 2026-12-22

---

## 1. Dependency Line Rendering: Synchronized SVG Layer vs. React Flow Built-in Edges

**Question**: F009 renders Team PI Board cards inside a controlled `@xyflow/react` `<ReactFlow>` canvas (`viewport={{ x: 0, y: 0, zoom }}`, `panOnDrag={false}`, `nodesConnectable={false}`). Should F010 render dependency lines using React Flow's `edges` / `<Handle>` API or a synchronized SVG overlay driven by a pure routing module?

**Analysis**:
- **Option A — React Flow `edges` & `<Handle>`**:
  - Pros: Built-in handle drag plumbing.
  - Cons: React Flow's `Handle` requires static `source`/`target` edge semantics (or `ConnectionMode.Loose`), does not natively implement `Main.dc.html`'s dynamic 8-anchor collision-spreading algorithm (`pick(a, b)` choosing the best pair of 8 anchors based on card normals + a `+40` penalty for already-used anchors), would duplicate dependency edges into React Flow's internal edge store (risking Brief §14.4 violation), and complicates `z-index` layering of late red edges over normal edges and live tracking of dragged preview positions (`drag?.position`).
- **Option B — Synchronized SVG Layer + Pure Geometry Helper (`src/ui/pi-board/dependency-routing.ts`) + Pointer Anchor Handles** *(Chosen)*:
  - Pros:
    - Zero duplication of domain graph state in React Flow; edges render purely from `board.dependencyLines` + current rendered node rectangles (including live `drag?.position` during drag).
    - Matches `Main.dc.html` lines 885–943 pixel-for-pixel: 8 anchors per card (`top 25/50/75%`, `bottom 25/50/75%`, `left 50%`, `right 50%`), normal-aligned cubic Bézier curves with shared-anchor spreading, arrowheads pointing predecessor → successor, exact stroke widths (`2px` same-Feature solid / `1.75px` `5 4` cross-scope dashed / `2.25px` `#D9443A` late solid), z-ordering (late lines above normal lines), and `25%` Highlight dimming.
    - Pure pointer-driven anchor drawing (`PIBoardDependency.dc.html`) gives complete control over `≥ 75%` zoom gating, nearest-anchor snapping on hover, Persimmon target card ring, predecessor-only enforcement for mirrors and outside-Azusa trackers (`A4`), `Escape` / empty-canvas cancellation, and deterministic Playwright drag testing.
    - Keeps React Flow strictly responsible for card node positioning and drag physics, honoring Brief §§14.1–14.4.

**Decision**: Adopt **Option B**. Keep `src/domain/dependencies/` 100% pure domain logic (zero coordinates) and place pure SVG geometry math in `src/ui/pi-board/dependency-routing.ts` (unit-tested in `tests/unit/dependency-routing.test.ts`).

---

## 2. Cycle Detection Concurrency in Embedded PGlite

**Question**: How should internal dependency writes be serialized so concurrent insertions cannot both pass a read-time cycle check and commit a cycle?

**Rationale**:
- Row-level locking on endpoint `work_items` rows (`SELECT ... FOR UPDATE`) serializes direct 2-cycle races (`A → B` vs. `B → A`), but cannot prevent disjoint-endpoint multi-hop cycle races. For example, given existing edges `A → B` and `C → D`, transaction 1 inserting `B → C` (locking `{B, C}`) and transaction 2 inserting `D → A` (locking `{A, D}`) acquire disjoint row locks; under read-committed or snapshot isolation, both can observe an acyclic graph and together commit the 4-cycle `A → B → C → D → A`.
- Acquiring PostgreSQL's built-in transaction-scoped advisory lock (`SELECT pg_advisory_xact_lock(hashtext('azusa:dependencies:graph'))`) serializes all internal edge insertions across the dependency graph in one SQL call, releases automatically on commit or rollback, requires no auxiliary lock table, and remains safe if Azusa later runs against a multi-connection PostgreSQL server.
- Note on local PGlite verification: embedded PGlite executes transactions sequentially on a single connection, so a `Promise.all` test cannot by itself prove multi-connection contention; the integration test verifies that the advisory-lock path executes cleanly without deadlock and rejects the second conflicting edge, while the lock itself provides the architectural concurrency guarantee.

**Decision**: Acquire `pg_advisory_xact_lock(hashtext('azusa:dependencies:graph'))` inside `createInternalDependency` and `copyWorkItemDependenciesInTx` (used by `duplicateWorkItem`) before loading edges and running `detectDependencyCycle(...)`.

---

## 3. Same-ART vs. Cross-ART Sprint Timing & Mirror Alignment (`A1`, `A3`, `OD2`)

**Question**: How do we consistently evaluate timing and place mirrors for same-ART, cross-ART, and cross-ART-transferred external dependencies?

**Decision**:
- **Same ART (`P.trainId === S.trainId`)**: Active Sprints in an ART never overlap (`validateIterationInPi` / `validatePiNoOverlap`). Identical `iterationId` → `same_sprint`; otherwise compare canonical iteration `startDate` (`P.startDate < S.startDate` → `on_time`, `P.startDate > S.startDate` → `late`).
- **Cross-ART Internal (`P.trainId !== S.trainId`)**: Compute Team-offset scheduled windows `[scheduledStartDate, scheduledEndDate]` via `computeTeamIterationSchedule` for both endpoints:
  - `P.scheduledEndDate < S.scheduledStartDate` → `on_time` (finishes strictly before successor's Sprint begins).
  - `P.scheduledEndDate > S.scheduledEndDate` → `late` (finishes after successor's Sprint ends).
  - `P.scheduledEndDate >= S.scheduledStartDate && P.scheduledEndDate <= S.scheduledEndDate` → `same_sprint` (overlapping delivery window where predecessor finishes no later than successor's Sprint end).
- **Cross-ART External (`external.trainId !== consumer.trainId`, retained after cross-ART `moveWorkItemTeam` `OD2`)**: Because an `ExternalDependency` belongs to an ART (`train_id`) and has no owning Team, it has no Team offset (`offsetWorkdays = 0`). Use the external landing Sprint's **canonical iteration bounds** (`[canonicalStartDate, canonicalEndDate]`) as the predecessor window and the moved consumer's **Team-offset Sprint schedule** (`computeTeamIterationSchedule(consumerSprint, consumerTeamId, consumerTeam.sprintOffsetWorkdays)` → `[scheduledStartDate, scheduledEndDate]`) as the successor window, applying the same three boundary inequalities above (`P.canonicalEndDate < S.scheduledStartDate` → `on_time`, `P.canonicalEndDate > S.scheduledEndDate` → `late`, otherwise `same_sprint`).
- **Mirror column (`A3`)**:
  - Same ART: exact `iterationId` match inside the displayed PI's Sprints, else `null` (out-of-PI, omitted from Sprint grid).
  - Cross-ART: intersect `[P.scheduledStartDate, P.scheduledEndDate]` against each Sprint in the displayed PI using `dateRangesOverlap`. If multiple PI Sprints overlap (e.g., a 3-week predecessor spanning two 2-week Sprints), place the mirror in the Sprint containing `P.scheduledEndDate` (where delivery finishes), falling back to the latest overlapping Sprint. If zero PI Sprints overlap, omit the mirror from the Sprint grid (`null`) while still running `evaluateAllBoardPlanChecks` so a chronologically later cross-ART predecessor still raises a `Cross-team` Plan Check.

---

## 4. External Dependency `Expected date` Initialization (`A5`)

**Question**: When a user creates an `ExternalDependency` with `expectedDate` set and `landingSprintId` omitted, how should `landingSprintId` be initialized without forcing out-of-PI dates?

**Decision**:
- Query active Sprints of the applicable PI (explicit `piId` from the Team PI Board, or the consuming work item's `piId` when created from a Work Item view; if the work item has no PI, leave `landingSprintId = null`).
- Match strictly on canonical Sprint bounds: `sprint.startDate <= expectedDate && expectedDate <= sprint.endDate`.
- If a Sprint matches, initialize `landingSprintId = sprint.id`.
- If `expectedDate` is earlier than the PI start, later than the PI end, or falls on a weekend outside active Sprint ranges, leave `landingSprintId = null`.
- Subsequent edits to `expectedDate` or `landingSprintId` are completely independent and never overwrite each other.

---

## 5. External Dependencies Lane Persistent Resizing & Buffer Lane Isolation

**Question**: How does the bottom External dependencies lane integrate with F009's lane resizing (`PUT /api/pi-board/lanes`) and existing Buffer default lane selection?

**Decision**:
- Append `__external_dependencies__` as the bottom lane in `Stories` view with `defaultMinHeightPx = 200` (vs. `120` for Project lanes) and faint warm tint (`rgba(120, 100, 70, 0.045)`).
- **Persistent lane resizing is mandatory** (FR-008): extend `SaveLaneHeightSchema` (`src/domain/pi-board/schemas.ts`) in `view: 'stories'` to accept `'__external_dependencies__'` (rejecting it in `view: 'features'` with `400 VALIDATION_ERROR`), enforce `heightPx >= Math.max(200, minHeightPx)` in `saveLaneHeight`, and wire the pointer + keyboard resize separator in `PiBoardCanvas.tsx` to persist height in `board_lane_layouts` across reload.
- **Buffer lane isolation**: Because F009's `BufferDialog.tsx` and `pi-board-service.ts` previously defaulted to `lanes.at(-1)`, filter Buffer lane options and fallback placement strictly via `isBufferEligibleLane(lane)` (`!lane.isExternalDependenciesLane`) so Buffers continue defaulting to the Team's last Project lane (or `'__team_buffers__'` when 0 Project lanes exist) and never enter `__external_dependencies__`.
- In `Features` view (`A4`), omit `__external_dependencies__` completely so F009's Features view layout is 100% unchanged.
