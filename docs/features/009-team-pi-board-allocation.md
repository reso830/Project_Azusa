# Azusa — Feature Brief F009: Team PI Board & Allocation

**Milestone:** M1 — Team PI Planning  
**Feature ID:** F009  
**Version:** 0.1 — Draft for SDD  
**Date:** December 19, 2026  
**Dependencies:** F002, F003, F004, F006, F007, F008, F022  
**Status:** Ready for specification

---

## 1. Objective

Implement the Team PI Board as Azusa's visual planning workspace, allowing Scrum Masters and Product Owners to organize work across Projects and Sprints, allocate Story Points, manage Buffers, and inspect Team capacity and planning load.

F009 brings together the foundations delivered by:

- F002 — Organization & PI Cadence.
- F003 — Work Categories & Allocation.
- F004 — Capacity Engine & Planner.
- F006 — Project & Feature Registry.
- F007 — Work Item Management.
- F008 — Team Backlog.

The Team PI Board provides a different perspective from the Team Backlog.

The Backlog answers:

*What should the Team work on next?*

The PI Board answers:

*How are we distributing our planned work across Projects and Sprints, and does the plan fit our available capacity?*

F009 also completes the per-PI Team Category Allocation interface within the existing Capacity Planner.

**User outcome:** I can visually organize my Team's PI plan, distribute work across Sprints, distinguish Committed and Stretch work, reserve capacity for unknown work, and see whether our plan fits our forecast capacity and category budgets.

F009 establishes the Team-level PI planning experience. It does not implement ART-wide coordination, formal PI commitments, dependency management, or Sprint execution.

## 2. Canonical References

### 2.1 Primary design reference

Use `azusa-handoff-v5.0.zip` as the authoritative design package.

This handoff supersedes all earlier versions, including v4.0 and v4.1. Do not use archived handoffs to override decisions in v5.0.

Relevant sections:

| Reference | Subject |
|---|---|
| §4 | Scope, hierarchy and non-goals |
| §7 | Domain model |
| §8 | Capacity model |
| §9 | Work categories and allocation |
| §11.1–11.4 | Workflows, commitments and Plan Versions |
| §13.1 | Team PI Board |
| §13.3 | Capacity Planner |
| §13.5 | Projects & Features |
| §13.10.5 | Feature page |
| §13.16 | Work-item card specification |
| §13.17 | PI Board interaction model |
| §13.18 | Dialog conventions |
| §14 | Design system |
| §15.1 | Status icons and Feature roll-up |
| §18 | Feature mapping |
| §20 | Settled decisions |
| §21 | Open questions and prototype quirks |

### 2.2 Prototype references

| Board | File | Purpose |
|---|---|---|
| 1 | `Main.dc.html` | Primary Team PI Board |
| 1.1 | `PIBoardMove.dc.html` | Sprint move confirmation |
| 1.2 | `PIBoardStretch.dc.html` | Stretch designation |
| 1.3 | `PIBoardBlocked.dc.html` | Project-lane restriction |
| 1d | `Main.dc.html` | Legend and plan checks |
| 3 | `Capacity.dc.html` | Capacity Planner and Team Allocation |
| 4f.1 | `ProjectsDialogs.dc.html` | Feature quick-edit |
| 5w-f | `WorkItemFeature.dc.html` | Full Feature page |
| 8 | `Icons.dc.html` | Kumiko icon set |

Screenshots:

- `01-team-pi-board.png`
- `01a-team-pi-board-100.png`
- `01.1-team-pi-board-move.png`
- `01.2-team-pi-board-stretch.png`
- `01.3-team-pi-board-blocked.png`
- `01c-team-pi-board-plan-checks.png`
- `01d-team-pi-board-legend.png`
- `03-capacity-planner.png`
- `05w-f-work-item-feature.png`

### 2.3 Implementation references

- Current repository `docs/architecture/domain-model.md`.
- Current F006 and F007 specifications and implementation.
- F008 accepted implementation and its shared Sprint-change operation.
- `docs/azusa-data-model.md` v0.6, where not superseded by v5.0.
- `docs/azusa-sprint-planning-decisions.md`, where not superseded by v5.0.
- `DESIGN.md`.
- Existing Capacity Engine and Team Allocation services.

The prototype is a design reference, not an implementation specification. Reuse the established application architecture and components.

---

## 3. Functional Scope

F009 consists of three closely related capabilities:

1. Team PI Board.
2. PI-level Team Category Allocation.
3. Full Feature page.

All three are required to deliver a usable Team PI planning experience.

## 4. Team PI Board

### 4.1 Navigation and context

Activate the existing navigation destination:

**PI → Team PI board**

Route: `/`

The page uses the existing application header context:

- ART.
- Team.
- PI.

Changing the selected Team or PI refreshes the board and its associated capacity information.

The board represents one Team within one PI.

Do not introduce another context-persistence mechanism.

### 4.2 Board layout

The board uses a Project × Sprint layout.

**Columns:** Sprints belonging to the selected PI.

**Swimlanes:** Projects belonging to the selected Team.

The board must distinguish the following:

- Work Item's Project determines its swimlane.
- Work Item's Sprint determines its column.
- Work Item's Feature determines its Feature association and visual colour.
- BoardPlacement determines its freehand visual position.

The exact position of a card does not determine its Project or Sprint.

### 4.3 View modes

Support two board views through the Filters panel.

**Stories**

Display each Story and Bug as an individual card.

This is the primary planning view.

**Features**

Display one card per Feature, spanning the first through last Sprint containing its associated Stories.

Feature spans are derived from the Stories' Sprint assignments. They are never manually specified.

The Feature view is an alternative representation of the same plan, not a second scheduling system.

Moving a Feature card must not modify its Stories' Sprint assignments.

### 4.4 Swimlanes

Display one swimlane per Project belonging to the selected Team.

Requirements:

- Project names appear vertically in the frozen left column.
- Lanes expand to accommodate their cards.
- Operators can resize lane heights by dragging their boundaries.
- A lane cannot become shorter than its contents.
- Lane heights persist across refreshes.
- Cards cannot be dragged into another Project's lane.

Project changes must happen through the Work Item details interface, not by dragging cards between lanes.

The External Dependencies lane belongs to F010 and should be introduced when that feature ships.

### 4.5 Sprint headers

Each Sprint column has a two-line header.

**First line:**

- Sprint name.
- NOW indicator for the current Sprint.
- Zoom-to-Sprint control.

**Second line:**

- Scheduled date range.
- Planned SP versus capacity.

The capacity indicator follows:

`Committed + Stretch / Capacity`

Buffers contribute to planned load, including the base portion of the capacity display, but remain distinct Buffer records outside formal commitment.

The displayed values should be consistent with the Capacity Engine.

Clicking the numeric load indicator switches between:

- Story Points.
- Percentage of capacity.

The bottom edge of each Sprint header displays a 3px capacity gauge:

- Solid portion: base planned load, including Buffers.
- Hatched portion: Stretch.
- Gauge colour: load band.

Use the established thresholds:

| Load | Status |
|---|---|
| Below 85% | Underutilized / Caution |
| 85–115% | On target |
| Above 115% | Overloaded |

Do not introduce another capacity formula.

### 4.6 Board viewport and scrolling

Follow the v5.0 layout:

- Reference viewport: 1440 × 900.
- The application page itself does not vertically scroll.
- The board scrolls internally in both directions.
- Sprint headers remain frozen while vertically scrolling.
- Project names remain frozen while horizontally scrolling.
- Sprint fences extend to the bottom of the board.
- The current Sprint has a subtle warm background tint.

Reference geometry at 100% zoom:

- Sprint column: approximately 530px.
- Work-item card: approximately 232 × 126px.
- Project-name column: 44px.
- No grid snapping.

The implementation must remain usable at narrower viewport widths without relying on the desktop reference dimensions.

### 4.7 Zoom

Provide the floating zoom control:

- Minus.
- Current percentage.
- Plus.
- Fit.

Supported zoom levels:

50%, 75%, 100%, 125%, plus Fit.

Behavior:

- Fit scales the board to the available width.
- Below 70%, use compact cards.
- From 75% onward, use full cards.
- The board canvas scales, not the headers, dialogs or controls.
- Zooming to an individual Sprint centres it in the viewport.
- Returning to Fit restores the full-board view.

### 4.8 Board filters

The Filters button opens a compact panel underneath the title row.

Include:

- Team selector.
- PI selector.
- View: Stories / Features.
- Highlight Features (multi-select).

Highlighting one or more Features dims unrelated cards to 35%.

Filters must not modify:

- Sprint assignments.
- Backlog rank.
- Board placement.
- Category allocation.
- Commitment designation.

The title-row filters must close when clicking outside or pressing Escape.

Do not introduce saved queries or an advanced filtering engine.

### 4.9 Title row and controls

The primary Team PI Board title row contains:

- Team PI Board heading.
- Plan Checks.
- Filters.
- Legend.
- `+ Work item`.

**Future functionality boundary:**

- Lines dropdown and dependency-line visibility belong to F010.
- Plan Version chip and Save/Compare functionality belong to F012.
- Start PI belongs to F012, on the ART Program Board implemented by F019.

Do not introduce inert buttons or pretend these capabilities already work. Add their controls when their owning features ship.

### 4.10 Legend

Provide a popover opened by Legend.

It explains:

**Categories**
- Category colour markers and their meanings.

**Cards**
- Committed.
- Stretch.
- Buffer.
- Plan issue.

The Lines legend section is added with F010.

The popover:

- Floats over the board.
- Has a white surface, 12px radius and soft shadow.
- Closes on outside click, Escape or the trigger button.
- Does not cause the board to resize.

## 5. Work Item Cards

### 5.1 Shared card presentation

Use the card design defined in §13.16.

Cards are shared between the Team PI Board and future Sprint Board (F014).

Each card contains:

**Feature strip**

- Feature name and pastel colour.
- "No feature" treatment when no Feature is assigned.
- SP chip aligned to the right.

For Buffer cards, use the dedicated Buffer treatment.

**Key row**

- Status icon from the State's workflow group.
- Work Item Key.
- Stretch hexagon when applicable.
- Plan issue indicator when a relevant check identifies the item.
- Dependency indicator when F010 provides the relationship.

**Title**

- Maximum two lines.
- Clicking opens the F007 Work Item modal.

**Bottom row**

- Owner avatar.
- Task progress when Task records are available.
- Expand action opening the Work Item modal.

**Category marker**

A 4px coloured bar on the left.

**Blocked treatment**

Blocked work items end with the established pink reason strip.

Do not use a red card outline.

### 5.2 Status indicators

Use F007's canonical State library.

The status icon derives from the State's type:

- Waiting.
- Active.
- Done.

Do not infer status from the State name.

The Committed badge is a seal, not a State icon.

The Feature status derives from its child Stories, not from a separately maintained State field.

### 5.3 Compact cards

Below 70% zoom, use compact cards:

- 16px Feature strip.
- Status icon.
- Key.
- Stretch and plan issue indicators.
- SP chip.
- Two-line title.
- Compact Blocked strip when applicable.

Maintain legibility without requiring users to zoom into every Sprint.

### 5.4 Card interactions

Clicking the title or expand icon opens the shared F007 Work Item modal.

Card movement must not accidentally open the modal.

A pointer movement below 4px is treated as a click rather than a drag.

Do not create a second Work Item detail implementation.

---

## 6. Board Placement and Dragging

### 6.1 Separation of Layout and Scheduling

Board layout and work-item meaning are separate.

Persist the following independently:

**Work Item data**

- Project.
- Team.
- Sprint.
- Feature.
- Category.
- Size.
- Commitment designation.
- Owner.
- State.

**Board layout**

- Board instance.
- Work Item or Buffer reference.
- X position.
- Y position relative to its lane.
- Lane height.

Use the BoardInstance, BoardPlacement and LaneLayout concepts from v5.0.

The board placement must never affect:

- Story Point totals.
- Capacity.
- Forecast.
- Category allocation.
- Commitment.
- Velocity.
- Dependencies.

### 6.2 Placement Persistence

Persist card positions and lane heights.

Rules:

1. Each Team/PI board has its own layout.
2. A kept drop persists its position.
3. Changing Sprint outside the PI Board invalidates the old placement and creates a new placement in the destination Sprint and Project lane.
4. Changing Project through Work Item details invalidates the old lane placement and creates a new one in the destination lane.
5. An item without a saved placement is placed in the first available position in its appropriate Sprint column and Project lane.
6. Reloading the board must restore the saved arrangement.

Board placement must not modify F008's backlog rank.

### 6.3 Freehand Movement

Cards move freely within the board.

There is no snapping to predefined grid positions.

A card can be repositioned within its Sprint and Project lane without changing its scheduling.

Moving to another Project lane is prohibited.

When a card is held over an invalid lane:

- Other lanes become hatched.
- The cursor indicates that the move is unavailable.
- A dark explanatory message follows the card.

Example:

"PAY-461 stays in Saved Payments. To move it to another project, change its project in the work item."

Releasing over an invalid lane does nothing.

### 6.4 Sprint Movement

A Sprint change through the PI Board requires confirmation.

This is intentionally different from F008's direct Backlog move.

When dropping an item fully into another Sprint:

Display a standard confirmation dialog containing:

- Work Item Key and title.
- Source Sprint.
- Destination Sprint.
- SP.
- Planned SP totals before and after.
- Updated load percentages.
- An explanation when the item was Stretch and will no longer be Stretch.

On confirmation:

- Update the Sprint assignment.
- Derive the corresponding PI.
- Apply F008's shared Sprint-change validation and history rules.
- Reset an existing Stretch designation when the item changes Sprint, except when the board action explicitly creates a new Stretch designation in the destination Sprint.
- Clear the previous Stretch reason.
- Update board placement.
- Refresh Sprint totals, capacity gauges and plan checks.

On cancellation, return the card to its original position.

The shared Sprint-change operation from F008 must remain the source of truth for scheduling validation.

### 6.5 Sprint Fence and Stretch

A Stretch card crosses exactly one Sprint boundary.

It belongs to the earlier Sprint and counts in that Sprint's planned load in full.

It does not create a second Sprint assignment.

**Determining Stretch**

- At least 25% of the card's width must be on each side of the Sprint fence.
- The earlier Sprint owns the Stretch.
- If less than 25% lies on one side, the Sprint containing most of the card determines its assignment.

**Creating Stretch**

When the card is dropped across a fence:

- Display a confirmation dialog.
- Explain that the item remains planned in the earlier Sprint but is not committed.
- Explain that it may carry into the following Sprint.
- If the earlier Sprint differs from the original Sprint, show the Sprint change.
- Confirm the new placement and Stretch designation atomically.

**Removing Stretch**

When a Stretch card is dropped fully back into its own Sprint:

- Display the Commit confirmation.
- Explain that the item is no longer Stretch.
- Restore the Committed designation.

Stretch requires a reason before Start Sprint. F013 owns the Start Sprint validation and reason-collection interaction.

F009 must not introduce:

- Multi-Sprint Stretch.
- StorySlices.
- Per-Sprint point splits.
- A Split Story action.
- A second Sprint assignment for the same Story.

### 6.6 Dialog Behavior

Use the standard Azusa confirmation dialog.

While a confirmation is open:

- The card remains at the drop position with a shadow.
- A dashed placeholder remains at the original position.
- Cancel restores the original placement.
- Confirmation persists the scheduling and placement changes atomically.

The Sprint-change operation must be shared with F008 rather than duplicated inside the board component.

### 6.7 React Flow Implementation

The v5.0 handoff recommends React Flow (`@xyflow/react`, MIT) for both PI Boards.

Before committing to the implementation:

- Perform a short React Flow feasibility spike.
- Validate custom card nodes.
- Validate freehand movement.
- Validate Sprint fences and lane backgrounds.
- Validate zoom and internal scrolling.
- Validate persistent coordinates.

If suitable, use React Flow as the shared canvas foundation for F009 and F019.

Keep `dnd-kit` for lists and the Sprint Board.

Do not build a general-purpose visual workflow editor.

---

## 7. Buffers

### 7.1 Purpose

A Buffer is an SP placeholder for work that is not yet known.

Examples:

- Bugfix buffer.
- Support buffer.
- Feature buffer.
- Enabler buffer.
- Technical debt buffer.
- Estimation buffer.

A Buffer is not a Story or Bug.

It does not receive a Work Item Key, State, Feature, or Backlog rank.

It has its own planning identity and lifecycle.

### 7.2 Buffer Fields

Support the v5.0 Buffer model:

| Field | Purpose |
|---|---|
| Team | Owning Team |
| Sprint | Sprint where the Buffer is planned |
| Category | Development category |
| Holder | Member responsible for the Buffer |
| Story Points | Reserved SP |
| Title | Descriptive label, defaulted from category |
| Note | Optional explanation |
| Status | Reserved or Released when Sprint closure supplies that state |

Default titles may follow the category:

| Category | Default title |
|---|---|
| SW maintenance | Bugfix buffer |
| Feature development | Feature buffer |
| Enablers | Enabler buffer |
| Technical debt | Tech debt buffer |
| Estimations | Estimation buffer |

The operator may rename the title where needed.

Buffers must use development categories, never overhead categories.

### 7.3 Buffer Creation and Editing

F009 must support:

- Creating a Buffer for a Sprint.
- Editing its category, holder, SP, title and note.
- Moving it to another Sprint.
- Removing a Buffer that was planned by mistake.

The precise dialog entry point should be finalized during Specify, since v5.0 defines the data and card treatment but does not fully specify the creation interaction.

Use a compact, dedicated Buffer dialog rather than treating it as a Work Item.

### 7.4 Buffer Load

Buffers count toward planned capacity.

The planned load formula is:

\[
\text{Planned SP} =
\text{Committed SP} +
\text{Stretch SP} +
\text{Buffer SP}
\]

\[
\text{Load} =
\frac{\text{Planned SP}}{\text{Forecast SP}}
\]

Buffers:

- Count toward Team Sprint load.
- Count toward the appropriate development category's planned SP.
- Count toward the holder's member load according to the applicable planning style.
- Do not earn velocity.
- Do not become formal PI or Sprint Commitment records.
- Do not count toward Sprint predictability.
- Remain visually distinguishable from Committed and Stretch work.

In Distributed planning, Buffer SP contributes to the holder's hours ring through the display-only hours-per-SP conversion.

### 7.5 Buffer Card Presentation

Follow the v5.0 card design:

- Dashed card border.
- Hatched category bar.
- Dedicated Buffer strip.
- SP chip.
- Holder information.
- No Work Item status icon.
- No commitment toggle.

The card must clearly communicate that the Buffer is outside the commitment.

When F015 later releases unused Buffers at Sprint closure, display the Released treatment with the appropriate visual veil.

F009 does not implement Sprint closure or Buffer release.

### 7.6 Buffer Lifecycle Boundaries

| Capability | Owner |
|---|---|
| PI-planned Buffer creation and editing | F009 |
| Capacity and load calculation | F009 using F004 |
| Sprint-level Buffer adjustments | F013 |
| Drawing work from a Buffer | F014 |
| Releasing unused Buffer SP | F015 |

Do not implement Buffer draws in F009.

---

## 8. Capacity and Load Integration

### 8.1 Capacity Source

F009 must use F004's existing Capacity Engine.

Do not implement another capacity calculator.

For each Team and Sprint:

\[
\text{Forecast SP} =
\text{Team Dev Days} \times
\text{Normalized Velocity}
\]

The capacity source must respect:

- Location holidays.
- Member absences.
- FTE.
- General Work.
- Training.
- Planned overtime.
- PI velocity override.
- Sprint velocity override, when applicable.

The override precedence remains:

Sprint override → PI override → Rolling normalized velocity.

F009 consumes the calculated forecast rather than recreating it.

### 8.2 Team Sprint Load

The Team PI Board displays planned SP against forecast capacity.

Use the established load bands:

- Below 85%: amber.
- 85–115%: green.
- Above 115%: red.

Update Sprint load immediately after:

- Moving a Story.
- Changing its SP.
- Changing its commitment designation.
- Adding or editing a Buffer.
- Removing a Buffer.
- Changing a category allocation where relevant.

The board's capacity display is advisory. It must never silently prevent an operator from creating a plan that exceeds forecast capacity.

### 8.3 Category Budget

Each development category receives a portion of the Team's forecast SP.

\[
\text{Category Budget}_{c,s} =
\text{Forecast SP}_{s}
\times
\text{Team Allocation}_{c}
\]

The planned SP for a category includes its applicable Stories, Bugs and Buffers.

The category allocation percentages determine the budget; they do not automatically redistribute or move work items.

### 8.4 Load and Commitment Distinction

Maintain separate meanings for:

- Committed work.
- Stretch work.
- Buffers.
- Planned load.
- Official commitments.

Buffers are included in planned load but remain outside the formal commitment.

Do not turn a Buffer into a committed Story or count it toward delivered SP.

---

## 9. PI-Level Team Category Allocation

### 9.1 Capacity Planner Integration

Extend the existing `/capacity` page with the Team Allocation card shown in Board 3.

Place the card above Member Capacity.

The card displays:

- Development categories.
- ART allocation percentage.
- Team PI allocation percentage.
- Planned / budget SP.
- PI total.
- Individual Sprint values.
- Development allocation total.

This is a PI-specific planning interface.

Team defaults remain managed in:

**Settings → Team settings → Work categories / Planning and capacity**

Do not move per-PI allocation editing back into Settings.

### 9.2 Team Allocation Data

Use `TeamCategoryAllocation`, scoped to:

- Team.
- PI.
- Development Category.
- Percentage.

Each Team's development allocation must sum to exactly 100%.

Overhead categories are excluded from this calculation.

### 9.3 Prefill Behavior

Follow the decisions already established in F020:

- Copy Team allocation defaults when a PI is created/planned.
- Existing PI values must not live-inherit changes to Team defaults.
- Migration must have populated effective values for existing PIs.
- Changing Team defaults affects newly planned/unconfigured PIs only.
- Existing PI allocation values remain unchanged until explicitly edited.

A reset action may explicitly copy the current Team defaults into the selected PI.

This must not happen automatically when the Team defaults change.

### 9.4 Allocation Editing

The operator can edit the Team percentage for each development category.

Display the corresponding ART default for comparison.

Use the prototype's override/inherit visual language, but do not implement live inheritance for an already-planned PI.

When the Team PI value matches the ART default, the UI may display the matching/inherited presentation. The persisted PI snapshot remains independent of later ART or Team default changes.

Validation:

- Development allocation must total 100%.
- Saving an incomplete allocation is rejected.
- A category introduced after PI creation begins at 0% for that PI.
- The operator must adjust allocations before the complete distribution can be saved.
- Archived categories are not offered as new active allocation choices.
- Historical allocation data must remain inspectable.

Do not automatically redistribute percentages when a category is added, archived or renamed.

### 9.5 Allocation Table

The table follows the v5.0 prototype.

Columns:

- Category.
- PI total.
- Each Sprint in chronological order.

Rows:

- Each active development category.
- Forecast SP / 100%.
- Planned SP totals.

Each category displays its planned SP against its budget.

Example:

| Category | Team allocation | PI planned / budget |
|---|---:|---:|
| Feature development | 56% | 130 / 148 SP |
| Bugs | 15% | 40 / 40 SP |
| Enablers | 14% | 31 / 37 SP |
| Estimations | 8% | 19 / 20 SP |
| Technical debt | 7% | 22 / 20 SP |
| **Total** | **100%** | **242 / 265 SP** |

These are illustrative values from the v5.0 sample.

The table must also show the equivalent planned/budget figures per Sprint.

### 9.6 Overhead Deduction Separation

Overhead remains separate from development allocation.

General Work and Training:

- Are measured in hours.
- Are not allocated as Story Points.
- Are not development categories.
- Do not contribute to normalized velocity.
- Are not Buffers.

Reuse F004's existing Member Capacity table and F020's established Overhead Deduction behavior.

The Team's Overhead defaults are copied when the PI is planned. PI-level values remain editable through the existing Capacity Planner controls.

Do not introduce a second overhead reserve model or duplicate the existing deduction logic.

---

## 10. Plan Checks

### 10.1 Live Evaluation

Provide the Plan Checks button in the Team PI Board title row.

Checks are recalculated as the plan changes.

They are advisory and must never block planning or Start PI/Start Sprint.

F009 initially implements the checks it can evaluate from its own planning data.

### 10.2 Load Check

Flag a Sprint when:

- Load is below 85%.
- Load exceeds 115%.

Examples:

- "2710 · IP is underutilized at 72% of capacity (below 85%)."
- "2710 · IP is overloaded at 121% of capacity (above 115%)."

The check uses committed, Stretch and Buffer SP against the F004 forecast.

### 10.3 Future Dependency Checks

F010 will extend Plan Checks with:

- Order.
- Cross-team.

These must use the authoritative dependency records introduced by F010.

Do not create duplicate dependency checks or placeholder dependency records in F009.

### 10.4 Plan Checks Modal

Follow the standard dialog design.

Each issue contains:

- Amber warning triangle.
- Check name as a dark pill.
- Explanatory sentence.
- Crosshair/locate action.

For F009, the crosshair focuses the relevant Sprint.

When no issues exist:

- Show the quiet green check.
- Retain the ability to open the modal.
- Do not display a list of passing checks.

The modal must be extensible for F010's additional check types.

---

## 11. Feature Page

### 11.1 Objective

Provide a full-page view of a Feature, treating it as a planning-level work entity.

F006's existing Feature details dialog remains the quick-edit experience.

The new Feature page provides a broader view of progress, child Stories, estimates, discussion and planning context.

Use the same visual and interaction conventions as the F007 Work Item page.

### 11.2 Header

Display:

- Feature colour bar.
- Feature Key.
- Feature label.
- Feature name.

Actions:

- `+ Story` (primary).
- Open Team PI Board.
- Open Projects & features.
- Copy link.
- More actions.

More actions:

- Add estimate revision.
- Move to another PI.
- Change project.
- Delete feature.

Reuse F006's existing domain services and validation for registry operations.

Do not implement a second Project/Feature management system.

### 11.3 Field Row

Display editable or read-only fields as appropriate:

- Status.
- Project.
- Team.
- PI.
- Target date.
- High-Level Estimate.

Use the Feature's canonical colour and current estimate revision.

### 11.4 Main Column

**Description**

- Read-only presentation by default.
- Edit action.
- Save and Cancel when editing.

**Progress**

Display:

- Completed SP against total Feature SP.
- Number of Stories completed.
- Number of Stories in progress.
- Progress bar.
- One tile per Sprint showing SP and Story count.
- Current Sprint highlighted with NOW.
- "Nothing planned" for Sprints with no associated work.

Progress is derived from associated work items.

Do not introduce manually maintained progress percentages.

Before F015 supplies finalized actuals, the progress display must use current estimates and completion State. It must not misrepresent those values as official Sprint Actuals.

**Stories**

Provide a table containing:

- Status icon.
- Work Item Key.
- Title.
- Sprint.
- SP.
- Owner.
- State.

Clicking a row opens the F007 Work Item view.

Provide `+ Add story`, reusing F007's two-step creation flow.

Prefill:

- Project.
- Team.
- Feature.
- PI.

Sprint remains unassigned unless explicitly selected.

**Discussion**

Reuse the existing Feature/work-item discussion conventions, with author and timestamp provenance.

### 11.5 Right Column

**Estimate History**

Display all Feature High-Level Estimate revisions.

Reuse F006's revision model and editing rules:

- Revision number.
- Value and unit.
- Optional note.
- Created date and actor.
- Edited date when applicable.
- Current indicator.
- Edit action for the latest revision only, until another revision is added.

Do not convert days or weeks into Story Points.

**Details**

Display:

- Feature Key.
- Colour.
- ART.
- Created.
- Updated.

Reuse the F006 colour palette and key-editing behavior.

### 11.6 Linked Information

The v5.0 design includes:

- PI Objective.
- Dependencies.
- Risks.

These belong to F011 and F010 respectively.

F009 must not invent those records or provide nonfunctional controls.

The linked-information panel can be extended by its owning features when the relevant data becomes available.

### 11.7 History

Provide a History tab with a newest-first timeline.

Support relevant Feature events:

- Creation.
- Estimate revisions.
- Target date changes.
- Story State changes affecting the Feature.
- Start PI, once F012 supplies that event.

Reuse authoritative history sources where possible.

Do not reconstruct historical events solely from current values or duplicate the Work Item History system.

### 11.8 Feature Status Roll-up

The Feature's status is derived from its associated Stories using the canonical workflow-group semantics.

The implementation must distinguish:

- Not Started.
- In Progress.
- Done.

The roll-up rule for partially completed Features must be settled during Specify.

Recommended rule:

- Done when all applicable Stories are Done.
- In Progress when at least one Story is Active, or some Stories are Done while others remain Waiting.
- Not Started when all applicable Stories are Waiting.
- Removed Stories are excluded.

An empty Feature should not falsely appear completed.

This resolves the v5.0 open question concerning Features with some completed Stories and the remainder Waiting.

---

## 12. Integration with Existing Features

### 12.1 F006 — Projects & Features

Reuse:

- Project and Feature records.
- Feature Keys.
- Feature colour tokens.
- High-Level Estimate revisions.
- Ownership and ART validation.

Feature spans and progress derive from the associated Stories.

### 12.2 F007 — Work Item Management

Reuse:

- Work Item identity and keys.
- Story and Bug layouts.
- State library and workflows.
- Work Item modal/page.
- Category and Feature associations.
- History and discussion.
- Work Item creation.

Do not recreate Work Item persistence.

### 12.3 F008 — Team Backlog

Reuse the shared Sprint-change operation for scheduling changes.

The PI Board must not implement its own competing rules for:

- Sprint validation.
- PI derivation.
- Stretch reset.
- Stretch reason clearing.
- Started-Sprint restrictions.
- Closed-item restrictions.
- History.
- Scheduling persistence.

The board adds its confirmation and visual-placement behavior around the shared operation.

F008's rank remains authoritative. Board placement does not change Backlog rank.

### 12.4 F010 — Dependencies & Delivery Flow

F009 provides a board foundation that can later display:

- Internal dependency lines.
- Cross-team dependency mirrors.
- External dependency trackers.
- Order and Cross-team plan checks.

F010 owns the dependency records and those interactions.

### 12.5 F012 — Plan Versioning & PI Commitment

F009 displays the current mutable PI plan.

F012 owns:

- Complete Plan Versions.
- Plan comparison.
- Draft and Final locks.
- PI Commitment.
- Commitment trail.
- Start PI.

Board positions and lane heights may be captured as layout information in the planning snapshot, but must not become business changes in plan comparisons.

### 12.6 F013–F015 — Sprint Execution

F009 supplies the PI-level plan that Sprint execution will consume.

It does not implement:

- Task creation and assignment.
- Sprint capacity adjustments.
- Start Sprint.
- Sprint Commitment.
- Sprint closure.
- Actual SP.
- Buffer draws or release.

### 12.7 F019 — ART Program Board

F009 should establish reusable canvas primitives where practical.

F019 later uses the shared React Flow foundation for ART-level planning.

However, the Team PI Board and ART Program Board have different data scopes and responsibilities.

Do not merge them into one generic board with an excessive configuration layer.

---

## 13. Domain Invariants

The following rules must remain true:

1. A Team PI Board represents exactly one Team and one PI.
2. Each Story/Bug belongs to one Project and Team.
3. Feature ownership remains restricted to its Project, Team and PI.
4. A Work Item's Sprint determines its PI.
5. A Story or Bug cannot have multiple Sprint assignments.
6. Stretch belongs to exactly one Sprint.
7. Stretch may visually extend across one Sprint fence but is not a second Sprint assignment.
8. No StorySlice entity or per-Sprint point split is introduced.
9. BoardPlacement is independent of Work Item scheduling and rank.
10. Project swimlanes derive from Project ownership.
11. A card cannot change Project through dragging.
12. Capacity forecasts come from F004.
13. Development allocations are Team × PI × Category.
14. Development allocation percentages total 100%.
15. Overhead is measured in hours, not SP.
16. Buffers count toward planned load but remain outside formal commitment.
17. Buffers never earn velocity or completed SP.
18. Capacity and plan checks are advisory.
19. Feature status is derived from child Stories.
20. PI Commitment is not created by F009.
21. Plan Versions and BoardPlacement are separate from Backlog rank.
22. Sprint execution and actuals remain owned by F013–F015.

---

## 14. Acceptance Criteria

**AC01 — Team PI Board navigation**

The operator can open the Team PI Board from the PI navigation group and view the selected Team and PI.

**AC02 — Project/Sprint layout**

Work Items appear in the correct Project swimlane and Sprint column.

**AC03 — Stories view**

Stories and Bugs appear as individual cards with correct category, Feature, size, State, owner and commitment indicators.

**AC04 — Features view**

Features appear as derived spans across their associated Stories' Sprints. Their visual positioning does not alter scheduling.

**AC05 — Board placement**

Card coordinates and lane heights persist independently of Work Item fields and F008 rank.

**AC06 — Zoom and navigation**

The operator can zoom, fit, focus individual Sprints and scroll within the board.

**AC07 — Freehand movement**

The operator can reposition cards within valid lanes and columns. Project changes through dragging are rejected.

**AC08 — Sprint change**

Dragging an item into another Sprint presents the correct confirmation, updates the shared scheduling model and preserves audit history.

**AC09 — Stretch**

Stretch cards follow the one-Sprint fence rule, belong to the earlier Sprint, and can be committed again by returning inside their Sprint.

**AC10 — Capacity display**

Sprint headers show correct planned SP, forecast capacity, percentage and load bands.

**AC11 — Buffer management**

The operator can create, edit, move and remove PI-planned Buffers. Their SP contributes to load without creating official commitments.

**AC12 — Plan Checks**

Load issues are calculated live and displayed through the standard modal. They do not block planning.

**AC13 — Capacity Planner allocation**

The operator can inspect and edit Team × PI development allocations through `/capacity`.

**AC14 — Allocation validation**

Saving invalid development percentages is rejected. Valid allocations total 100%.

**AC15 — Default snapshots**

Changing Team defaults does not silently mutate existing PI allocation records.

**AC16 — Feature page**

The operator can open a Feature page, inspect its Stories, progress, description, estimate history and details.

**AC17 — Feature editing**

The operator can create Stories from a Feature and use the existing F006 operations for Feature management.

**AC18 — Feature roll-up**

Feature status and progress are derived correctly from its associated Stories.

**AC19 — F007/F008 reuse**

The PI Board reuses Work Item components and the shared Sprint-change operation without duplicating domain logic.

**AC20 — F010/F012/F013 compatibility**

The architecture allows later integration of Dependencies, Plan Versions, PI Commitments and Sprint Planning without redesigning the board foundation.

**AC21 — Testing and documentation**

Migrations, automated tests, repository documentation, architecture decisions and verification records are complete.

**AC22 — Operator UAT**

The operator accepts the Team PI Board, Buffer workflow, Category Allocation and Feature page.

---

## 15. Testing Expectations

### 15.1 Domain and unit tests

Cover:

- Sprint and PI context resolution.
- Story and Feature Sprint-span derivation.
- Feature status roll-up.
- BoardPlacement separation.
- Card movement rules.
- Stretch fence calculations.
- Sprint-change validation.
- Buffer planned-load calculations.
- Category budget calculations.
- Allocation percentage validation.
- Forecast integration.
- Load-band calculations.

### 15.2 Persistence and integration tests

Cover:

- BoardInstance persistence.
- BoardPlacement creation and updates.
- LaneLayout persistence.
- Board layout restoration after restart.
- Scheduling changes outside the board invalidating old placements.
- Feature progress query correctness.
- TeamCategoryAllocation snapshot behavior.
- PI allocation updates.
- Buffer CRUD and relationships.
- Transactional Sprint movement.
- History provenance.
- Backup/restore compatibility.

### 15.3 E2E and UAT

Exercise at least:

1. Open Team PI Board for a selected Team and PI.
2. Switch between Stories and Features views.
3. Reposition a Story within its Sprint.
4. Move a Story to another Sprint and confirm.
5. Cancel a Sprint move and verify restoration.
6. Create a Stretch item by crossing a Sprint fence.
7. Commit a Stretch item by returning it to its Sprint.
8. Attempt to drag a card into another Project lane.
9. Edit a Story through the shared modal.
10. Verify that its board placement and rank behave correctly.
11. Resize a Project lane and reload the board.
12. Change zoom and focus a Sprint.
13. Create a Buffer and assign its holder, category and SP.
14. Verify Buffer contribution to load.
15. Edit a Team PI category allocation.
16. Change Team defaults and verify existing PI allocations remain unchanged.
17. Verify the development allocation totals 100%.
18. Open a Feature page and inspect progress.
19. Create a Story from the Feature page.
20. Verify Feature status changes as its Stories progress.
21. Verify that no PI or Sprint Commitment records are created by F009.

---

## 16. Explicitly Out of Scope

| Capability | Owning feature |
|---|---|
| Project and Feature registry CRUD and foundational estimate history | F006 |
| Story/Bug records, layouts, lifecycle and History | F007 |
| Ranked Team Backlog and shared Sprint-change behavior | F008 |
| Internal/external dependencies, trackers, dependency lines and Order/Cross-team checks | F010 |
| Team PI Brief, objectives, confidence voting and risks | F011 |
| Plan Versions, plan locks and PI Commitment | F012 |
| Sprint Planning, Tasks, Overhead Tickets, Sprint-level adjustments and Start Sprint | F013 |
| Sprint Board, configurable workflows and Buffer draws | F014 |
| Sprint closure, Actuals and Buffer release | F015 |
| Metrics Engine and charting | F016 |
| Team Dashboard | F017 |
| ART Dashboard | F018 |
| ART Program Board and coordination | F019 |

Additional exclusions:

- StorySlices and multi-Sprint point splitting.
- Split Story.
- Separate Priority field.
- Automated priority ranking.
- Automated capacity balancing.
- Sprint task assignment.
- Sprint Commitment creation.
- PI Commitment creation.
- Dependency record creation and line drawing.
- ART-wide Feature coordination.
- Real-time collaborative editing.
- General-purpose diagram editor.
- AI-generated PI plans.

---

## 17. Specification Boundaries

The following are the remaining details to resolve during Specify.

These are bounded implementation decisions, not reasons to expand the feature into another design cycle.

### 17.1 React Flow feasibility

Validate React Flow against the Team PI Board's freehand movement, frozen headers, Sprint fences, lanes and zoom behavior.

Prefer the recommended library if the spike confirms it is suitable.

### 17.2 Buffer creation and board placement

The v5.0 handoff defines Buffer data and visual presentation, but does not fully specify the creation interaction.

Specify:

- Where `+ Buffer` is exposed.
- Whether the action sits beside `+ Work item` or in a compact menu.
- How Buffer cards are positioned in Project swimlanes, given that a Buffer does not have a Work Item Project relationship.
- Whether Buffer visual lane placement is purely presentation metadata.

Do not silently introduce a Project relationship merely to make the canvas easier to implement.

### 17.3 Stretch and Sprint-change atomicity

F008's shared Sprint-change operation resets an existing Stretch designation when Sprint changes.

F009 must also support an explicit board drag that creates a new Stretch designation.

Specify one atomic board-drop transaction that:

- Reuses F008's scheduling validation.
- Clears any previous Stretch designation when changing Sprint.
- Applies the new Stretch designation when explicitly requested by the board drop.
- Records a coherent History event.
- Avoids intermediate or partially persisted states.

Ordinary Sprint changes outside this explicit board action continue to follow F008's automatic Stretch reset.

### 17.4 Feature roll-up

Settle the partially completed Feature case.

Recommended: a Feature with some Done Stories and remaining Waiting Stories is In Progress, not Not Started.

Use the same rule on the Feature page and Team PI Board.

### 17.5 Feature Project and PI changes

The Feature page includes Change project and Move to another PI actions.

Specify how those changes interact with associated Stories.

In particular:

- Feature-parented Stories must retain valid Project and Team relationships.
- PI mismatches remain advisory under the established domain rules.
- Do not silently rewrite unrelated Story scheduling.
- Consequential bulk relationship changes require an impact preview.

### 17.6 Feature History

Determine the smallest reliable event model for the Feature History tab.

Reuse F006 audit data, Feature Estimate revisions and F007 StateChange history where appropriate.

Do not invent historical events or duplicate the Work Item History infrastructure.

### 17.7 Future board controls

Do not show nonfunctional Lines, Plan Version or Start PI actions before their owning features ship.

F010, F012 and F019 will extend the board when their respective capabilities become available.

### 17.8 Allocation snapshot integrity

The F020 decisions are settled.

Do not reopen:

- Copy defaults at PI creation.
- Existing PI values do not live-inherit.
- Explicit reset copies current Team defaults.
- New categories start at 0% for existing PIs.
- Development allocations total 100%.

F009 implements the editing interface and uses the existing persistence contract.

---

## 18. Implementation Guidance

### 18.1 Architecture

Keep the PI Board domain separate from the React Flow presentation layer.

Use:

- Existing Work Item services.
- F008 Sprint-change and ranking services.
- F004 Capacity Engine.
- F003 Category definitions.
- F006 Project and Feature services.
- Dedicated BoardPlacement persistence.
- TeamCategoryAllocation services.

Do not place business validation inside canvas nodes or drag handlers.

### 18.2 Persistence

Use existing PGlite/Drizzle migration conventions.

BoardPlacement and LaneLayout must have their own lifecycle and persistence.

Buffer records must be distinct from Work Items.

TeamCategoryAllocation must preserve its Team × PI × Category uniqueness and percentage invariants.

Use transactional operations for card drops, Buffer mutations and allocation updates.

### 18.3 UI Components

Prefer reusable components for:

- Sprint headers.
- Project lanes.
- Story/Bug cards.
- Feature cards.
- Buffer cards.
- Load gauges.
- Plan Checks.
- Board Legend.
- Stretch confirmation.
- Board zoom.
- Allocation table.
- Feature progress.
- Feature details.

Reuse the shared Work Item card and modal conventions where practical.

### 18.4 Documentation

Update:

- `docs/architecture/domain-model.md`
- `docs/architecture/data-dictionary.md`
- Applicable ADRs.
- `docs/REPO_MAP.md`
- `docs/feature-roadmap.md`
- `CHANGELOG.md`
- F009 specification, plan and tasks.
- Glossary entries and destinations.
- Verification records.

Update the roadmap dependency matrix to include F008, since F009 consumes its shared Sprint-change operation.

---

## 19. Definition of Completion

F009 is complete when:

- The Team PI Board is fully usable.
- Stories and Features views work correctly.
- Project/Sprint layout is accurate.
- Freehand card placement persists.
- Sprint changes and Stretch interactions work through validated domain operations.
- Capacity and load indicators reflect F004 calculations.
- Buffers can be planned and inspected.
- Team Category Allocation is editable per PI.
- Existing Team defaults and PI snapshots behave correctly.
- The Feature page provides progress, Stories and estimate history.
- F007/F008 functionality is reused rather than duplicated.
- F010, F012 and F013 can extend the board without redesigning its foundation.
- Automated verification and operator UAT are complete.

**Exit condition:** The Team can produce a coherent PI plan with Stories, Bugs, Features, Sprints, Buffers, category budgets and capacity/load visibility. F010 can add dependency coordination, F011 can produce the Team PI Brief, and F012 can introduce formal Plan Versions and PI Commitments.

---

**Design principle:** The Team PI Board is a planning canvas, not a diagramming tool. Its visual flexibility must never compromise the integrity of scheduling, capacity, allocation or commitment data.