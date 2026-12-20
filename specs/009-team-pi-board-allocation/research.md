# Technical Research & Spike Design: Team PI Board & Allocation (F009)

**Feature Branch**: `009-team-pi-board-allocation`  
**Date**: 2026-12-19

---

## 1. React Flow (`@xyflow/react`) Feasibility & Frozen-Header Canvas Architecture

### Context & Constraints
Handoff v5.0 (§§13.1.1, 13.1.6, 13.17, 17) and Brief §§4.6, 6.7, 17.1 designate **React Flow (`@xyflow/react`, MIT)** for both PI boards (F009 Team PI Board and F019 ART Program Board) while keeping `@dnd-kit` for lists and the Sprint Board.

However, the Team PI Board has specific geometric requirements that differ from a standard infinite node-graph editor:
1. **Bounded scroll container, not infinite pan**: At `1440 × 900`, the outer document never scrolls vertically; the board scrolls internally along both axes (`overflow: auto; overscroll-behavior: contain`).
2. **Frozen headers and swimlane labels**: The `58px` two-line Sprint header row stays frozen at the top while vertically scrolling; the `44px` rotated Project-name column stays frozen on the left while horizontally scrolling; neither scales when zooming (`50%`, `75%`, `100%`, `125%`, `Fit`).
3. **Full-height Sprint fences & Current Sprint tint**: Vertical fences and `#FFFBF6` NOW tint run to the bottom of the visible board area even when Project swimlanes end higher.
4. **Zoom-driven card switching (`<70%` compact vs `≥70%` full)**: Compact cards (`zoom < 0.7`) render at readable screen-size typography (`11px` title, `16px` strip) inside the scaled footprint (or via CSS inverse-scale wrapper like `Main.dc.html`), while full cards (`zoom >= 0.7`) render complete Sprint-board detail. Set React Flow's `minZoom={0.2}` so `Fit` below `50%` (e.g. `1024px` width or 6+ Sprints) is never clamped by React Flow's default `0.5` minimum.
5. **Project-lane lock during drag**: Stories/Bugs cannot be dropped into another Project lane; dragging over another lane immediately hatches invalid lanes, switches cursor to `not-allowed`, and displays a floating dark explanatory tooltip.
6. **Lane-height resize grips**: Horizontal grips between swimlanes resize the lane above (never shorter than its cards) and push lower lanes and their cards downward together.
7. **Confirmation hold state**: While `Move` / `Make stretch` / `Commit` / `Move buffer` dialogs are open, the card stays visually lifted at the drop coordinates while a dashed placeholder remains at the origin coordinates.

### Recommended Integration Pattern (Scoped Phase 1 Spike)
Rather than fighting React Flow's infinite pan-to-infinity defaults, mount `@xyflow/react` in **controlled bounded-canvas mode** inside the board's scrollable viewport:
- Disable uncontrolled pan-on-drag (`panOnDrag={false}`, `zoomOnScroll={false}`, `zoomOnPinch={false}`, `zoomOnDoubleClick={false}`, `preventScrolling={false}`) so native dual-axis scrollbars handle panning cleanly and `position: sticky` keeps Sprint headers (top) and Project names (left) naturally synchronized with zero scroll jitter!
- Set the inner React Flow canvas dimensions explicitly to `width = sprints.length * 530 * zoom` and `height = totalBoardHeight * zoom`, with a controlled `viewport = { x: 0, y: 0, zoom }` (so React Flow handles node rendering, custom node types `workItemCard` / `bufferCard` / `featureBar`, pointer drag thresholds `< 4px` via `nodeDragThreshold={4}`, drag lifecycle callbacks `onNodeDrag` / `onNodeDragStop`, and future F010/F019 `Handle` + `Edge` dependency lines seamlessly!).
- Render Sprint column fences, Current Sprint tint, Project swimlane backgrounds, invalid-lane hatch overlays, and origin dashed placeholders as aligned SVG/div layers behind/around the React Flow nodes in the same board coordinate space (`x` in `[0, N * 530]`, `y` in `[0, totalBoardHeight]`).
- Translate between persisted column-relative `x_px` / lane-relative `y_px` and board-absolute node `(sprintIndex * 530 + x_px, laneTop(visualLaneKey) + y_px)` cleanly in pure `src/domain/pi-board/layout.ts` so resizing a lane above shifts lower lanes downward AND inserting/archiving a Sprint in Settings preserves every card's and Buffer's Sprint alignment without rewriting saved coordinates (`M3`)!

### Phase 1 Feasibility Spike Pass/Fallback Criteria
Before building the full board UI, execute a focused 1-task spike (`@xyflow/react` v12 installed cleanly with React 19 / Next 16 webpack build) validating:
1. Custom `workItemCard` nodes render cleanly in both compact (`zoom < 0.7`) and full (`zoom >= 0.7`) zoom modes without React Flow default chrome or pointer-event interception on title/expand clicks (`nodrag` class on interactive buttons/links).
2. `nodeDragThreshold={4}` distinguishes click vs. drag reliably under both mouse and Playwright `mouse.move`/`mouse.down`/`mouse.up`.
3. Sticky Sprint headers and rotated `44px` Project labels stay pixel-aligned with column fences and lane dividers across `Fit` (including `Fit < 50%` at `1024px` or 6+ Sprints with `minZoom={0.2}`), `50%`, `75%`, `100%`, `125%`, and horizontal/vertical scrolling.
4. `Features` view vertical-only drag clamps `x` cleanly during `onNodeDrag`.
5. Production `npm run build` (`next build --webpack`) succeeds cleanly with `@xyflow/react` CSS imported locally.

*Fallback*: Only if `@xyflow/react` exhibits an unresolvable incompatibility with React 19 / Next 16 webpack or sticky dual-axis scrolling (e.g., broken pointer transforms under controlled `viewport` zoom), document the concrete technical blocker in `docs/architecture/decisions/0011-team-pi-board-allocation.md` and use a thin custom pointer-drag board surface built on the exact same `src/domain/pi-board/` coordinate model and SVG edge-ready geometry (keeping F010/F019 edge support intact).

---

### Phase 01 verdict — PASS (2026-12-19)

Use `@xyflow/react` 12.12.1 (MIT) with the bounded viewport. An isolated Next 16.4.6 production webpack build using the repository's React installation and local React Flow CSS passed. The Azusa production build also passed. The temporary app was removed.

- Playwright Chromium exercised a six-column canvas at 1024px with a controlled viewport, explicit dimensions, native scrolling, disabled drag panning and wheel zoom, and `minZoom={0.2}`. At 30% (Fit), 50%, 70%, 75%, 100% and 125%, the 58px sticky header and 44px rotated label column stayed aligned with the scaled fence and lane coordinates within one CSS pixel during scroll and return. The custom card switched to full at 70%, and its `nodrag` title button received the click.
- With `nodeDragThreshold={4}`, 3px and 4px horizontal motions left the card in place. A 40×25px pointer motion in five steps moved the card 32×20px and the Feature bar 0×20px. With 40 steps these became 36×23px and 0×23px. The initial check assumed full pointer displacement and failed. The repeat confirmed that drag origin depends on the first sample beyond the threshold. Use the resulting node position for fence classification and verify actual card bounds in Phase 04. Clamp Feature X in controlled node updates.

## 2. Shared Planned SP Aggregation & Capacity Planner Integration

### Finding from Existing Codebase
Inspecting `src/domain/capacity/types.ts` and `src/domain/capacity/engine.ts` confirmed that F004 **already built** full support for live Planned SP into `CapacityEngineInput` and `TeamPiCapacityView`:
- `CapacityEngineInput.plannedSpByIteration?: ReadonlyMap<string, number>`
- `CapacityEngineInput.plannedSpByCategoryAndIteration?: ReadonlyMap<string, ReadonlyMap<string, number>>`
- `calculateTeamPiCapacity()` already computes `iterations[].plannedSp`, `iterations[].load`, `allocation.rows[].piPlannedSp`, `allocation.rows[].byIteration[].plannedSp`, `allocation.rows[].byIteration[].load`, `kpi.plannedSp`, and `kpi.plannedSpStatus` (`'available'` when `plannedSp !== null`)!
- `calculateLoad(plannedSp, forecastSp)` in `src/domain/capacity/load.ts` already handles `forecastSp === 0` (`band: 'red'` when `plannedSp > 0`, `band: 'none'` when `plannedSp === 0`, `loadPct: null`).

### Design Decision
Create one shared persistence helper `readTeamPiPlannedSp(tx, teamId, iterationIds)` in `src/application/pi-board/planned-sp.ts` that returns:
- `plannedSpByIteration`: total `Committed + Stretch + Buffer` SP per Sprint (for F004 `CapacityEngineInput`).
- `plannedSpByCategoryAndIteration`: total `Work Item + Buffer` SP per `(categoryId, iterationId)` (for F004 `CapacityEngineInput`).
- `breakdownByIteration`: `{ committedWorkItemSp, stretchWorkItemSp, bufferSp, totalPlannedSp }` per Sprint (for Team PI Board Sprint headers' `Committed(+Buffer) + Stretch / Capacity` display and `3px` solid + hatched gauge).

**Subtle Edge Case Checked**: If a Team/PI has active Sprints with `0` Work Items and `0` Buffers scheduled yet, `readTeamPiPlannedSp` populates `0` for every active Sprint and every active development category so `TeamPiCapacityView` renders `0 / 55` and `0%` (live available state) rather than `— Not yet available`!

---

## 3. Team Deduction Mode Toggle on `/capacity` (`A2`)

### Finding from Existing Codebase
- `PATCH /api/capacity/team-settings` ALREADY exists (`src/app/api/capacity/team-settings/route.ts`) and calls `updateTeamCapacitySettings` → `updateTeamDefaults` (`src/application/settings/team-defaults-service.ts`), which accepts `{ teamId, deductionMode }` and updates **only** `teams.deduction_mode`.
- `team_overhead_defaults` ALREADY stores `fixed_hours_value` and `percent_value` in **two independent columns**, so toggling `teams.deduction_mode` never reinterprets stored fixed hours as percentages!
- Existing PI `overhead_deductions` rows are NEVER modified by `updateTeamCapacitySettings`; they only change on explicit cell edits or explicit `POST /api/capacity/overhead-deductions/bulk`.

### Design Decision
Reuse `PATCH /api/capacity/team-settings` directly from the new Board 3 title-row segmented switch (`Fixed hours | % of available`) in `CapacityPlannerWorkspace.tsx`, with a clear accessible tooltip/note (`"Team default deduction mode for future bulk-apply actions. Existing PI deductions stay unchanged."`). Zero new backend deduction logic is needed!

---

## 4. BoardPlacement Auto-Placement, First-Write Materialization & Invalidation Strategy

### Auto-Placement Algorithm (`src/domain/pi-board/layout.ts`, `M1`, `M2`, `M3`)
When a Work Item, Buffer, or Feature bar has no saved `BoardPlacement` (new item, or stale placement invalidated after an external edit):
- Determine its owning Sprint column `colIdx` and visual Project lane `laneKey` (Work Items and Feature bars use `projectId`; Buffers without a valid placement default to the Team's last Project lane, or to the reserved fallback `Team buffers` lane `'__team_buffers__'` when the Team has 0 participating Project lanes so existing reservations remain accessible without adding a Project FK).
- Compute occupied bounding rectangles across the **entire Project lane** in board-absolute coordinates (`width = 232`, `height = 126 + (isBlocked ? 36 : 0)`), so a Stretch card anchored in Sprint `k` that protrudes across the right fence into Sprint `k + 1` is included in collision checks for Sprint `k + 1` (`Codex Major #4`).
- **Committed Work Items & Buffers**: Scan a 2-column loose grid inside column `colIdx` (`xRel` in `[18, 276]`, `yPx` advancing cleanly without intersecting any occupied rectangle in the lane). When a disallowed-fence drag (e.g., Ended/current fence with majority on the current side, or past the PI's final Sprint) falls back to a Committed move/reposition, normalize the column-relative `x_px` via `normalizeCommittedColumnX(xPx)` into `[0, SPRINT_COL_WIDTH - CARD_WIDTH]` (`0..298`) consistently across drag preview, persistence, and reload so saved Committed coordinates always satisfy pure server geometry checks while existing Stretch placements remain preserved.
- **Stretch Work Items (`M2`)**: If a next active Sprint exists (`colIdx < sprints.length - 1`), place straddling the right fence at `xRel = SPRINT_COL_WIDTH - Math.round(CARD_WIDTH / 2)` (`414px` column-relative, 50% on each side) at the first non-overlapping `yPx` in the lane; if in the PI's final Sprint, place inside column `colIdx` using the normal column slots.
- **Read-Only GET + First-Write Materialization (`M1`)**: `GET /api/pi-board` computes auto-placed coordinates deterministically in memory without mutating the database. On the first layout write (`saveBoardPlacement`, `saveLaneHeight`) or drop (`dropBoardWorkItem`, `moveBufferSprint`) — in **both** `Stories` and `Features` views — the transaction calls `materializeUnplacedBoardSubjectsInTx` to persist the current auto-placed coordinates of all unplaced cards/bars in that board instance before writing the moved subject, guaranteeing that dragging one card never reshuffles other unsaved cards on reload.
- **External-Edit Invalidation & Read Sanity Check (`M2`, `M3`)**:
  - Transactional invalidation fires in `backlog-service` (Sprint change), `work-item-service` (Sprint, Project, or **Commitment** change), `work-item-lifecycle-service` (Team transfer, Remove, Delete), and `registry-service` (Feature Change Project, Move Project Features, Delete Feature, Delete Project).
  - Because `x_px` is column-relative (`M3`), inserting or archiving another Sprint never shifts saved Work Items or Buffers to the wrong column. During `GET /api/pi-board`, `isWorkItemPlacementValid` uses pure geometry (`classifyBoardGeometryX`, never Ended-Sprint rules) to verify `visual_lane_key === item.projectId` and geometry matches `(item.sprintId, item.commitmentType)` (treating a Stretch item in the PI's final Sprint as valid inside its column), and for Buffers verifies `visual_lane_key` is still an active participating Project lane on that Team's board (re-defaulting orphaned Buffers to the last remaining Project lane, or to the fallback `Team buffers` lane `'__team_buffers__'` when 0 Project lanes remain).

---

## 5. Feature History Assembly (`Brief §17.6`, `A3`)

Rather than duplicating `work_item_state_changes` or `feature_estimate_revisions` into a second store:
- Persist only Feature-owned audit events in `feature_history_events` (`created`, `target_date_changed`, `project_changed`, `pi_changed`, `team_changed`, `details_updated`).
- At read time (`getFeaturePage`), merge:
  1. `feature_history_events` rows (with a synthetic fallback `'created'` event from `features.created_at`/`created_by` for pre-`0012` Features).
  2. `feature_estimate_revisions` rows (add event at `created_at`; edit event at `updated_at` when `updated_at > created_at`).
  3. Child `work_item_state_changes` rows for current child `work_items` of `feature_id` (formatted as e.g. `"moved WI-14 Inline payment step to Active"`).
- Sort deterministically by `(timestamp DESC, sourceOrder ASC, id DESC)`. This keeps storage minimal, avoids sync bugs with F006/F007, and makes future F012 `Start PI` events trivial to append to the same timeline.

---

## 6. Kumiko Icon Sync & F022 Glossary Terms

- **Icons (`src/ui/icons/kumiko-icons.ts`)**:
  - Add `status-not-started`, `status-in-progress`, and `status-done` matching v5.0 §15.1 SVG geometry (`WorkItemFeature.dc.html` / `Main.dc.html`).
  - Update `commit-committed` to the v5.0 seal (green `#3E9A5B` hexagon with white inner hexagon outline) so checks unambiguously mean `Done`.
- **Glossary (`src/domain/glossary/destinations.ts`)**:
  - Promote `'team-pi-board': '/'` in `IMPLEMENTED_DESTINATION_ROUTES` and `GLOSSARY_DESTINATIONS` in Phase 04 (the exact phase `/` becomes live, avoiding premature links as learned in F008).
  - Verify all glossary term IDs referenced on `/`, `/capacity`, and `/features/[id]` (`feature-key`, `high-level-estimate`, `estimate-history`, `buffer`, `stretch`, `planned-sp`, `forecast-sp`, `load`, `normalized-velocity`, `overhead-deduction`, `feature`, `story`) exist in `src/domain/glossary/data/glossary-data.json` (adding any missing v5.0 term + running `npm run glossary:formulas` if formulas change).
