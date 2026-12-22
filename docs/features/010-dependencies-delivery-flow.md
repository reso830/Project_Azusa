# AZUSA — F010: Dependencies & Delivery Flow

| Field | Details |
|---|---|
| Feature ID | F010 |
| Milestone | M1 — Team PI Planning |
| Version | 0.2 |
| Status | Ready for specification |
| Prerequisites | F001–F009 |
| Design reference | Claude Design — Azusa Handoff v7.0 |
| Successor | F011 |

---

## 1. Background

The Team PI Board introduced in F009 enables teams to plan work against the PI's Sprint cadence, visualize capacity utilization, and organize work through freehand card placement.

However, planning work against capacity alone does not establish whether the planned sequence of delivery is feasible.

A Story may depend on:

- Another Story within its Feature.
- A work item belonging to another Feature or Project.
- A work item owned by another Team.
- A deliverable from an organization, department, vendor, or system outside Azusa.

F010 introduces the underlying dependency relationships, their visualization on the Team PI Board, and the evaluation of delivery sequencing.

Unlike conventional SAFe program boards that primarily visualize Feature-level dependencies, Azusa maintains dependencies at the work-item level. Feature-level dependency visualization can subsequently be derived from these relationships.

---

## 2. Objectives

F010 shall enable users to:

1. Create, view, modify, and remove dependencies between work items.
2. Establish dependencies across Features, Projects, Teams, and ARTs.
3. Track external deliverables without creating artificial work items.
4. Draw dependency relationships directly on the Team PI Board.
5. Visualize upstream and downstream dependency chains.
6. Identify planning-order conflicts and late dependencies.
7. Automatically reevaluate dependency timing when the plan changes.
8. Establish a reusable dependency engine for subsequent Team and ART planning features.

---

## 3. Scope

### 3.1 In scope

| Capability | Scope |
|---|---|
| Internal dependencies | Directed relationships between Stories and Bugs |
| External dependencies | Persisted records representing deliverables outside Azusa |
| Work Item views | Dependency management through page and modal |
| Feature page | Aggregated dependencies from child work items |
| Team PI Board | Dependency lines, trackers, mirrors, and drawing interactions |
| Delivery flow | Derived dependency ordering and transitive chains |
| Plan checks | Live Order and Cross-team checks |
| Dependency engine | Shared business logic, validation, and timing evaluation |
| Persistence | Canonical dependency records and external dependency associations |

### 3.2 Out of scope

- ART Program Board implementation (F019).
- Full Team PI Brief implementation.
- Plan versioning and commitment comparison (F012).
- Automated dependency-based scheduling.
- Critical path analysis.
- Dependency lead and lag offsets.
- Task-level dependencies.
- Dependency management for Buffer cards.
- Direct Feature-to-Feature dependency records.
- External system integrations.
- Notification and escalation workflows.

F010 shall provide the underlying capabilities needed by subsequent features without prematurely implementing their interfaces.

---

## 4. Dependency domain model

### 4.1 Internal dependency

An internal dependency is a directed relationship between two existing Azusa work items.

The canonical relationship is:

**Predecessor → Successor**

A predecessor must finish before its successor can start.

For example:

    PAY-439 Payment API integration
              |
              v
    PAY-447 Checkout integration

PAY-447 depends on PAY-439.

PAY-439 is needed by PAY-447.

The relationship shall remain consistent regardless of which work item is used to create or view it.

### 4.2 Conceptual internal dependency fields

| Field | Description |
|---|---|
| ID | Internal unique identifier |
| From work item | Predecessor |
| To work item | Successor |
| Name | Optional human-readable dependency name |
| Note | Optional additional context |
| Created at | Creation timestamp |
| Updated at | Last modification timestamp |

The handoff's original `from_story` and `to_story` terminology represents these same directed semantics.

The physical schema shall be finalized during specification and technical planning, accounting for both Stories and Bugs.

### 4.3 Derived properties

The following shall be derived rather than independently maintained:

- Predecessor and successor Team.
- Predecessor and successor Feature.
- Predecessor and successor Project.
- Planned delivery Sprint.
- Required Sprint.
- Cross-Team classification.
- Dependency timing status.
- Delivery flow ordering.

The internal dependency record shall not contain an independently editable delivery date.

### 4.4 Relationship rules

Internal dependencies may exist between:

| Relationship | Supported |
|---|---|
| Stories within the same Feature | Yes |
| Stories in different Features | Yes |
| Different Projects | Yes |
| Different Teams | Yes |
| Different ARTs | Yes |
| Story and Bug | Yes |
| Bug and Bug | Yes |
| Work item and Task | No |
| Work item and Buffer | No |
| Work item and itself | No |

Feature-level relationships shall be derived from dependencies involving their child work items.

### 4.5 Relationship integrity

The dependency engine shall:

- Prevent duplicate directed relationships.
- Prevent self-dependencies.
- Prevent cyclic dependency relationships, subject to the clarification in Section 16.
- Validate that both endpoints exist.
- Maintain referential integrity when work items are removed or deleted.
- Preserve relationships when work items are moved between Sprints, Features, Projects, or Teams.

Invalid relationships shall be distinguished from planning-order conflicts.

A planning-order conflict remains a valid dependency and produces an advisory warning.

A circular dependency cannot represent a valid finish-before-start sequence. Cycle rejection is a recommended implementation rule, subject to the clarification in Section 16.

---

## 5. External dependencies

### 5.1 Definition

An ExternalDependency represents a prerequisite deliverable originating outside Azusa.

Examples include:

- Access to a vendor's sandbox.
- Delivery of hardware equipment.
- Approval from an external department.
- Provisioning of infrastructure.
- Delivery of a certificate by a third party.

An ExternalDependency is not a Story, Bug, Feature, Buffer, or Task.

It shall not participate in:

- Story Point totals.
- Capacity calculations.
- Velocity.
- Throughput.
- Feature progress.
- Work item counts.
- Sprint or backlog work item lists.

### 5.2 Conceptual fields

| Field | Description |
|---|---|
| ID | Internal identifier, not displayed as a work item key |
| Title | Deliverable being tracked |
| Provider | External organization, department, Team, or person |
| Contact | Optional contact information |
| Expected date | Expected availability of the deliverable |
| Landing Sprint | Sprint in which the deliverable is expected |
| Status | Upcoming or Arrived |
| Note | Optional context |
| Created at | Creation timestamp |
| Updated at | Last modification timestamp |

An ExternalDependency may be linked to one or multiple internal work items.

The physical representation of provider and contact information shall be finalized during technical specification.

### 5.3 External dependency associations

External dependencies shall be reusable.

For example:

    Acquirer — 3DS sandbox access
        |
        +--> PAY-471 3DS authentication
        |
        +--> PAY-480 Merchant setup

Both internal work items reference the same ExternalDependency.

Users shall be able to select an existing external dependency when creating a link rather than creating duplicate records.

Changing an external dependency's expected delivery shall update all associated work items.

### 5.4 External dependency statuses

| Status | Meaning |
|---|---|
| Upcoming | Deliverable has not yet arrived |
| Arrived | Deliverable has been received |
| Late | Derived indication that delivery is overdue or conflicts with the plan |

Late shall not be a separately maintained lifecycle state.

Calendar-date lateness and Sprint-order conflicts shall be evaluated independently where both apply.

The expected-date pill on Work Item views shall follow the prototype:

- Upcoming: Amber.
- Late: Red.
- Arrived: Green.

---

## 6. Work Item page and modal integration

F010 shall activate the Dependencies section established in the Work Item views.

This functionality shall be shared across Full Stories, Light Stories, and Bugs.

### 6.1 Dependency section

The Dependencies section shall organize relationships into:

- **Predecessors** — work this item needs.
- **Successors** — work that needs this item.
- **External** — deliverables originating outside Azusa.

Internal dependency entries shall identify the related work item and provide applicable Team and Sprint context.

External dependency entries shall display the Outside Azusa icon, the deliverable name, and expected-date information.

The v7.0 prototype shall remain the visual reference.

### 6.2 Add dependency dialog

Reference:

- `WorkItemDialogs.dc.html`
- Handoff §13.18

The existing Add dependency dialog shall support two controls:

**Type**

- Work item
- External

**Direction**

- Needs (predecessor)
- Needed by (successor)

External prerequisite tracking shall follow the external delivery model rather than create a synthetic successor work item.

### 6.3 Work item search

Users shall be able to search eligible work items by:

- Work item ID.
- Title.

Search shall include work items across Teams and ARTs.

Search results shall provide sufficient context to distinguish similarly named work items:

- Work item key.
- Title.
- Team.
- Sprint, where assigned.

Existing links and invalid relationships shall be prevented from being added again.

### 6.4 Direction mapping

When editing work item B:

| Selected direction | Selected item | Persisted relationship |
|---|---|---|
| Needs | A | A → B |
| Needed by | C | B → C |

The resulting relationship shall be visible from both endpoints.

### 6.5 Removing dependencies

Removing an internal dependency from either work item's Dependencies section shall remove the canonical relationship.

The relationship shall consequently disappear from:

- Both Work Item views.
- The Team PI Board.
- Relevant Feature dependency summaries.
- Dependency chains.
- Associated plan checks.

Removing an external dependency association shall not remove associations belonging to other work items.

---

## 7. Feature page integration

The Feature page introduced in F009 shall display dependencies involving its child work items.

This view shall be derived from existing dependency records.

No independently maintained Feature dependency entity shall be introduced.

### 7.1 Dependency classification

| Classification | Meaning |
|---|---|
| Internal | Dependency between two work items within the Feature |
| Incoming | Feature work depends on work outside the Feature |
| Outgoing | Work outside the Feature depends on Feature work |
| External | Feature work depends on a deliverable outside Azusa |

Relevant records shall remain navigable to their underlying work items.

The Feature page shall not become a separate dependency management system.

---

## 8. Team PI Board — dependency visualization

Reference:

- `Main.dc.html`
- `PIBoardDependency.dc.html`
- Handoff §13.1.9–§13.1.12

### 8.1 Dependency lines

Internal dependency relationships shall be rendered as directed connectors between eligible work item cards.

The arrowhead shall point toward the successor.

Line styling shall follow the v7.0 design.

| Relationship | Line style |
|---|---|
| Same Feature | Solid line using the Feature colour |
| Across Features or Projects | Dashed ink line |
| Late dependency | Red line |

Line styling shall update automatically when relevant work item scheduling changes.

### 8.2 Lines dropdown

The Team PI Board shall provide the Lines control defined in the prototype.

| Mode | Behavior |
|---|---|
| All | Display all applicable dependency lines |
| Selected card | Display the selected card's complete dependency chain |
| None | Hide dependency lines |

When a Feature is highlighted using board filters, unrelated lines shall be visually de-emphasized.

### 8.3 Selected card mode

Selecting a work item or external dependency tracker shall reveal:

- Its direct predecessors.
- Its direct successors.
- Transitive upstream dependencies.
- Transitive downstream dependencies.

The selected card shall receive the 2px Persimmon selection ring.

Cards outside the dependency chain shall fade to 35% opacity, consistent with the prototype.

Clicking the selected card again or clicking an empty canvas area shall clear the selection.

When no card is selected, dependency lines shall remain hidden in this mode.

---

## 9. Drawing dependencies on the Team PI Board

### 9.1 Connection anchors

At 75% zoom and above, eligible cards shall expose eight connection anchors on hover.

Placement shall correspond to:

- Top: 25%, 50%, and 75% of card width.
- Bottom: 25%, 50%, and 75% of card width.
- Left: 50% of card height.
- Right: 50% of card height.

Compact cards below 75% zoom shall not expose connection anchors.

### 9.2 Drawing interaction

1. The user hovers over an eligible card.
2. Connection anchors appear.
3. The user presses and drags from an anchor.
4. A temporary connector follows the pointer.
5. When hovering over another eligible card, the connector snaps to its nearest anchor.
6. Releasing the connector opens the Add dependency confirmation dialog.

Releasing over empty canvas or pressing Escape shall cancel the operation.

No dependency record shall be created until confirmation.

### 9.3 Add dependency confirmation

The card from which the connector originates shall default to the predecessor.

The destination card shall default to the successor.

The dialog shall display:

- Title: "Add dependency?"
- Predecessor:
  - Work item key.
  - Title.
  - Feature chip.
  - Sprint.
- Successor:
  - Work item key.
  - Title.
  - Feature chip.
  - Sprint.
- Directional arrow.
- Swap control.
- Planning-order advisory.
- Cancel action.
- Add dependency action.

The Swap control shall reverse the proposed relationship before persistence.

If the relationship already exists, confirmation shall be disabled and the dialog shall explain the conflict.

Confirmation shall:

- Create the canonical dependency record.
- Render the dependency line.
- Update both affected work items.
- Reevaluate the dependency graph.
- Reevaluate applicable plan checks.

### 9.4 Connection persistence

Connection anchors and routing preferences, if persisted, shall be treated as presentation metadata.

They shall not determine the underlying meaning or existence of the dependency.

Moving a card vertically or changing its anchor attachment shall not implicitly change its dependency relationships.

---

## 10. External dependencies swimlane

### 10.1 Lane definition

The Team PI Board shall include a dedicated **External dependencies** swimlane.

Reference: Handoff §13.1.9.

The lane shall:

- Appear at the bottom of the board.
- Use the muted warm background defined in the prototype.
- Default to 200px height.
- Support the existing lane resizing behavior.
- Remain separate from Project and Buffer swimlanes.

It shall accommodate both external delivery trackers and cross-Team mirrors.

### 10.2 Tracker types

| Property | Cross-Team mirror | External tracker |
|---|---|---|
| Source | Existing Azusa work item | ExternalDependency record |
| Ownership | Providing Team | External delivery tracked by the consuming Team |
| Visible work item key | Yes | No |
| Sprint source | Providing work item's schedule | Landing Sprint |
| Draggable | No | Yes |
| Stretch | No | No |
| Story Points | Excluded | Excluded |
| Status icon | No | No |

Although both appear within the same swimlane, they represent fundamentally different domain objects.

### 10.3 Cross-Team mirrors

A cross-Team mirror represents an actual work item owned by another Azusa Team.

It shall:

- Reference the existing source work item.
- Display the source Team and work item key.
- Display the source work item title.
- Appear in the Sprint corresponding to the providing work item's schedule.
- Be read-only from the consuming Team's board.
- Update when the providing Team replans its work.

A mirror shall not create:

- Another work item.
- An ExternalDependency record.
- An additional copy of the dependency relationship.
- Additional planned Story Points.

Users shall not be able to drag another Team's mirror to change its Sprint.

### 10.4 Outside-Azusa trackers

An outside-Azusa tracker represents a persisted ExternalDependency.

It shall:

- Display the provider.
- Display the deliverable title.
- Identify the associated internal work item or work items.
- Appear in its landing Sprint.
- Be movable by the consuming Team.

Dragging a tracker to another Sprint shall update its landing Sprint directly, without the work item Sprint-move confirmation dialog.

Trackers shall not support Stretch.

The Sprint containing most of the card shall determine its landing Sprint, consistent with the established prototype interaction.

### 10.5 Multiple consuming work items

When a single deliverable is required by multiple work items on the same board, the recommended representation is one tracker with multiple outgoing dependency lines.

For example:

- Tracker label: `For PAY-471 +1`.
- Expanded information: all linked work items.
- Connector: one per applicable association.

This avoids duplicating the external deliverable on the canvas.

### 10.6 Swimlane restrictions

- Work items shall not be dropped into the External dependencies lane.
- External trackers shall not be moved into Project or Buffer lanes.
- Cross-Team mirrors shall remain read-only.
- Tracker placement shall not affect capacity calculations.
- Tracker movement shall trigger dependency timing reevaluation.

---

## 11. Dependency timing evaluation

### 11.1 Internal dependency timing

The dependency engine shall compare the predecessor's planned completion Sprint with the successor's planned requirement Sprint.

| Predecessor completion | Successor starts | Result |
|---|---|---|
| 2702 | 2704 | On time |
| 2704 | 2704 | Same Sprint |
| 2706 | 2704 | Late |
| Unscheduled | 2704 | Not evaluable |

Same-Sprint dependencies shall be permitted.

Sprint-level planning cannot establish precise within-Sprint sequencing, so Same Sprint shall be treated as a soft indication rather than an Order violation.

Unscheduled work items shall retain their dependencies without being falsely classified as On time or Late.

### 11.2 Stretch dependencies

Dependencies shall apply to the whole work item rather than its individual Stretch slices.

For timing evaluation, the recommended interpretation is:

- Predecessor: last planned Sprint containing work.
- Successor: first planned Sprint containing work.

Example:

| Work item | 2702 | 2704 | 2706 |
|---|---|---|---|
| PAY-439 (predecessor) | 3 SP | 2 SP | |
| PAY-447 (successor) | | | 5 SP |

The predecessor completes its planned work in 2704. Its successor begins in 2706. The dependency is on time.

The system shall not create separate dependency relationships for individual slices.

### 11.3 External dependency timing

The external dependency's landing Sprint shall be compared with the Sprint in which the consuming work item requires it.

- Earlier landing Sprint: On time.
- Same Sprint: Same Sprint.
- Later landing Sprint: Late.
- Missing required scheduling information: Not evaluable.

When both an expected date and landing Sprint are provided:

- The Team PI Board shall use the landing Sprint.
- The Work Item's expected-date pill shall use the expected date.

This distinction shall be preserved.

### 11.4 Cross-ART dependencies

Since different ARTs may have different Sprint cadences, Sprint identifiers alone cannot reliably establish chronological order across ARTs.

The dependency engine shall use actual Sprint calendar boundaries when evaluating relationships across different cadences.

It shall not compare Sprint names lexicographically to determine lateness.

The exact interpretation of overlapping Sprint windows across ARTs shall be finalized during specification.

### 11.5 Automatic reevaluation

Dependency timing shall be reevaluated following changes to:

- A predecessor's Sprint.
- A successor's Sprint.
- Stretch scheduling.
- External dependency landing Sprint.
- External dependency expected date or arrival status.
- Dependency creation or deletion.
- Work item Team or PI assignment.

Derived indicators shall not require manual refresh or duplication of status updates across screens.

---

## 12. Delivery flow

### 12.1 Definition

Delivery flow represents the order in which work must be completed for a Feature's business value to arrive.

Delivery flow shall be derived from dependencies.

It shall not introduce a separately maintained sequence that must be manually synchronized with the dependency graph.

### 12.2 Directed graph

A Feature may contain sequential and parallel work.

Example:

                    +--> PAY-441 UI ----------+
                    |                          |
    PAY-439 API ----+                          +--> PAY-447 Integration
                    |                          |
                    +--> PAY-443 Validation ---+

PAY-441 and PAY-443 may proceed in parallel once PAY-439 is completed.

PAY-447 requires both PAY-441 and PAY-443.

The engine shall support:

- Multiple predecessors.
- Multiple successors.
- Branching chains.
- Converging chains.
- Independent chains.
- Transitive traversal.

### 12.3 Derived ordering

Delivery flow ordering shall be derived through the dependency graph.

The engine shall support topological ordering of applicable acyclic relationships.

Independent work items shall not be assigned artificial dependencies merely to produce a linear sequence.

### 12.4 Visualization

The primary delivery flow visualization for F010 shall be:

- Dependency connectors on the Team PI Board.
- Selected card dependency chains.
- Dependency sections within Work Item and Feature views.
- Planning-order warnings.

Earlier handoff versions included a dedicated delivery flow strip. F010 shall not reintroduce that component unless required by the current design.

The v7.0 prototype is the visual reference.

---

## 13. Live plan checks

F010 shall extend the Plan checks capability introduced in F009.

### 13.1 Supported checks

| Check | Trigger | Origin |
|---|---|---|
| Order | Same-Team predecessor is scheduled after its successor requires it | F010 |
| Cross-team | A cross-Team mirror or external tracker lands later than required | F010 |
| Load | Sprint utilization exceeds configured thresholds | F009 |

The established Load check shall remain unchanged.

### 13.2 Plan checks behavior

All checks shall be evaluated against the current live plan.

When a dependency conflict arises:

- The affected dependency line becomes red.
- The relevant consuming card receives the amber plan-issue triangle.
- An explanatory tooltip becomes available.
- The issue appears in the Plan checks dialog.
- The plan checks count updates.

When the conflict is resolved, the associated warning shall disappear automatically.

### 13.3 Plan checks dialog

The existing Plan checks dialog shall incorporate dependency-related issues.

Each issue shall include:

- Amber warning triangle.
- Check classification displayed as a dark pill.
- Plain-language explanation.
- Crosshair locate action.

A key beneath the issue list shall explain each supported check.

Example messages:

**Order**

> PAY-447 (2704) depends on PAY-439, which is delivered in a later Sprint (2706).

**Cross-team**

> PAY-480 (2708) depends on Bohol · Merchant certificates, which is delivered in 2710 · IP.

**Load**

> 2710 · IP is underutilized at 72% of capacity.

The dialog shall follow the established v7.0 prototype.

### 13.4 Locate action

Selecting the crosshair action for an issue shall:

1. Close the Plan checks dialog.
2. Zoom the Team PI Board to 100%.
3. Locate the affected card.
4. Center the card within the viewport.
5. Highlight the affected card using the established Persimmon ring.

For Load issues, the existing Sprint focus behavior shall be retained.

### 13.5 Advisory nature

Dependency-related plan checks shall be advisory.

Users may:

- Schedule a successor before its predecessor.
- Plan dependent work before an external delivery.
- Retain a Same-Sprint dependency.
- Continue planning despite dependency timing warnings.

F010 shall not automatically:

- Move work items.
- Reallocate Story Points.
- Change Stretch slices.
- Block Start PI or Start Sprint.
- Change workflow states.

Existing lifecycle guards and restrictions established in previous features shall remain in effect.

---

## 14. Architecture and implementation constraints

### 14.1 Independent dependency engine

**The dependency engine shall remain independent of React Flow.**

React Flow shall be responsible for canvas visualization and interaction, not dependency business logic.

Conceptual architecture:

    Work Item views    Team PI Board    Feature page
          |                 |                |
          +-----------------+----------------+
                            |
                   Dependency engine
                            |
                   Canonical persistence

Future consumers shall include the Team PI Brief and ART Program Board.

### 14.2 Domain responsibilities

The dependency engine shall be responsible for:

- Relationship creation and removal.
- Directionality.
- Endpoint validation.
- Duplicate detection.
- Graph traversal.
- Cycle detection.
- Dependency classification.
- Timing evaluation.
- External dependency associations.
- Dependency-related plan checks.

These responsibilities shall be testable independently of React components and canvas rendering.

### 14.3 Presentation responsibilities

The Team PI Board and React Flow integration shall be responsible for:

- Node and connector rendering.
- Connection anchors.
- Dragging and snapping.
- Connector routing.
- Hover and selection behavior.
- Pan and zoom.
- Visual styling.
- Confirmation dialog presentation.

Canvas interactions shall invoke the same domain operations used by Work Item views.

### 14.4 Single source of truth

A dependency created on the Team PI Board shall be the same domain relationship as one created from the Work Item page.

The following shall not become competing sources of truth:

- React Flow edge state.
- Cached Feature dependency lists.
- Cross-Team mirrors.
- External dependency trackers.
- Future ART Program Board connectors.
- Future Team PI Brief dependency summaries.

### 14.5 Persistence compatibility

Implementation shall extend the existing Azusa domain and persistence architecture.

F010 shall not require a separate graph database, graph service, or external dependency management platform.

The precise module structure, database schema, transactions, and query strategy shall be determined during Spec Kit's `/plan` stage.

### 14.6 Future feature compatibility

The dependency model shall support subsequent consumption by:

- Team PI Brief.
- PI plan versions and commitments.
- Sprint Planning reviews.
- ART Program Board.
- Planning comparison and reporting.

Historical snapshots shall eventually preserve the applicable dependency state without mutating historical versions whenever the live plan changes.

Snapshot implementation itself remains outside F010.

---

## 15. Acceptance criteria

| ID | Acceptance criterion |
|---|---|
| AC-01 | Users can create directed dependencies between eligible Stories and Bugs. |
| AC-02 | Dependencies can cross Feature, Project, Team, and ART boundaries. |
| AC-03 | A predecessor relationship is correctly represented as a successor relationship when viewed from the opposite work item. |
| AC-04 | Duplicate and self-referencing relationships are rejected. |
| AC-05 | Dependency graph integrity is validated independently of the UI. |
| AC-06 | Users can create and associate an ExternalDependency with one or multiple work items. |
| AC-07 | Existing external dependencies can be reused rather than duplicated. |
| AC-08 | External dependencies do not contribute to work item counts, Story Points, or capacity calculations. |
| AC-09 | Work Item pages and modals display their applicable dependency relationships. |
| AC-10 | Removing an internal dependency updates both endpoints and all relevant views. |
| AC-11 | Feature pages derive their dependency information from underlying work item relationships. |
| AC-12 | The Team PI Board renders dependency connectors with correct direction and styling. |
| AC-13 | All, Selected card, and None line visibility modes operate as specified. |
| AC-14 | Selecting a card reveals its transitive upstream and downstream dependency chain. |
| AC-15 | Eligible full-size cards expose eight connection anchors at 75% zoom and above. |
| AC-16 | Dragging between eligible cards creates a proposed relationship requiring confirmation. |
| AC-17 | The confirmation dialog allows the predecessor and successor to be swapped. |
| AC-18 | Cancelling a connection does not create a dependency record. |
| AC-19 | Confirming a connection creates a persistent canonical dependency record. |
| AC-20 | The External dependencies lane displays cross-Team mirrors and outside-Azusa trackers. |
| AC-21 | Cross-Team mirrors are read-only and follow the source item's schedule. |
| AC-22 | External trackers can be moved between applicable Sprints without a work item move dialog. |
| AC-23 | External trackers cannot be stretched or moved outside their dedicated lane. |
| AC-24 | Internal dependencies derive timing from work item schedules. |
| AC-25 | Stretch dependencies apply to the whole work item. |
| AC-26 | Same-Sprint dependencies remain valid. |
| AC-27 | Unscheduled dependencies are retained without misleading timing classifications. |
| AC-28 | Order and Cross-team plan checks update automatically following scheduling changes. |
| AC-29 | Resolving a timing conflict removes its visual warnings and associated plan checks. |
| AC-30 | Plan check locate actions navigate to and highlight the affected card. |
| AC-31 | Dependency timing conflicts remain advisory and do not block planning lifecycle operations. |
| AC-32 | Dependency data persists across application reloads. |
| AC-33 | All dependency management interfaces consume the same canonical relationships. |
| AC-34 | Dependency business rules and graph algorithms are testable without React Flow. |
| AC-35 | Existing F001–F009 functionality continues to operate without regression. |

---

## 16. Clarifications and interpretation

The core functionality and architecture are already established.

The following are narrow implementation or product-behavior details where the handoff leaves room for interpretation.

They are recommended interpretations rather than newly confirmed product decisions.

| Area | Recommended interpretation |
|---|---|
| External deliverables linked to multiple items | One tracker per deliverable per board, with multiple connectors |
| External dependency creation from the Team PI Board | Use an existing creation menu rather than adding another permanent toolbar button |
| External dependency management | Allow editing and marking Arrived from the tracker or linked Work Item |
| Expected date versus landing Sprint | Initialize the landing Sprint from the expected date where possible; subsequently preserve the distinction |
| Cyclic dependencies | Reject cycle-creating relationships while allowing valid relationships with timing conflicts |
| Dependency name and note | Editable; name defaults to the providing item's key and title |
| Stretch timing | Use the predecessor's last Sprint and successor's first Sprint |
| Cross-ART timing | Evaluate using calendar dates rather than Sprint names |

These recommendations are not intended to reopen the established prototype behavior.

Where decisions have already been made in the implemented application, they shall be reconciled during specification.

---

## 17. Testing requirements

### 17.1 Domain tests

Cover:

- Relationship directionality.
- Duplicate detection.
- Self-dependency validation.
- Cycle detection.
- Direct and transitive graph traversal.
- Sequential and parallel delivery flows.
- Dependency naming defaults.
- Timing status derivation.
- Stretch timing evaluation.
- Unscheduled work items.
- Cross-Team classification.
- Cross-ART calendars.
- External dependency associations.
- External dependency lifecycle.

### 17.2 Integration tests

Cover:

- Creating dependencies from either endpoint.
- Creating a dependency through the Team PI Board.
- Removing relationships.
- Replanning work items.
- Replanning external trackers.
- Synchronization between Work Item, Feature, and Team PI Board views.
- Persistence across reloads.
- Dependency-related plan check reevaluation.
- Work item removal and deletion.

### 17.3 UI and UAT scenarios

Verify against the v7.0 handoff:

- Dependency line appearance.
- Eight-anchor connection drawing.
- Nearest-anchor snapping.
- Zoom-level restrictions.
- Swap confirmation.
- Cancelled connection interactions.
- Selected card mode.
- Cross-Team mirror restrictions.
- External tracker movement.
- Plan check presentation.
- Crosshair navigation.

### 17.4 Regression testing

Ensure no regression to:

- Capacity Planner calculations.
- Team PI Board layout and placement.
- Story and Bug Sprint assignments.
- Stretch behavior.
- Buffer handling.
- Work Item page and modal behavior.
- Feature roll-up.
- Team Backlog behavior.
- Existing Sprint and Closed-item guards.

The canonical Azusa seed dataset shall be extended as required to exercise the dependency scenarios.

---

## 18. Documentation requirements

Update the relevant existing repository documentation to reflect:

- The dependency domain model.
- Internal and external dependency distinctions.
- Dependency direction conventions.
- Canonical persistence.
- Dependency engine responsibilities.
- Updated Team PI Board behavior.
- Plan check rules.
- Database migrations and seed dataset changes.
- Repository map, where applicable.
- README and CHANGELOG, consistent with the Azusa constitution.

---

## 19. Design references

| Source | Relevant content |
|---|---|
| `AZUSA_HANDOFF_v7.0.md` §7.4 | Dependency and ExternalDependency entities |
| §7.8 | Cross-Team dependencies and canonical records |
| §12.4 | Flags and plan checks |
| §13.1.9 | External dependencies lane |
| §13.1.10 | Dependency lines and drawing |
| §13.1.11 | Plan checks |
| §13.1.12 | Legend |
| §13.18 | Dependency dialogs |
| `Main.dc.html` | Team PI Board |
| `PIBoardDependency.dc.html` | Dependency drawing interactions |
| `PIBoardDialogs.dc.html` | Board dialogs |
| `WorkItemDialogs.dc.html` | Work Item dependency dialog |
| `WorkItem.dc.html` | Full Story page |
| `WorkItemLite.dc.html` | Light Story page |
| `WorkItemBug.dc.html` | Bug page |
| `WorkItemModal.dc.html` | Work Item modal |
| `WorkItemFeature.dc.html` | Feature page |
| `docs/azusa-data-model.md` | Conceptual data model |
| `docs/azusa-work-item-view.md` | Work Item behavior |

---

## 20. Definition of done

F010 is considered complete when:

- Users can manage internal and external dependencies through the applicable interfaces.
- Dependency drawing creates persistent domain relationships.
- Dependency lines and chains operate according to the prototype.
- Cross-Team mirrors and external trackers operate according to their distinct ownership rules.
- Dependency timing and plan checks update automatically.
- Canonical records remain consistent across all implemented views.
- The dependency engine is independently testable and does not depend on React Flow.
- Existing F009 planning capabilities remain functional.
- Automated tests and UAT pass.
- Repository documentation is updated.