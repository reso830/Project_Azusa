# Azusa — Feature Brief F008: Team Backlog

**Milestone:** M1 — Team PI Planning  
**Feature ID:** F008  
**Version:** 0.1 — Draft for SDD  
**Date:** December 16, 2026  
**Dependencies:** F002 — Organization & PI Cadence; F006 — Project & Feature Registry; F007 — Work Item Management; F022 — Glossary & Contextual Help  
**Status:** Ready for specification

---

## 1. Objective

Implement Azusa's ranked Team Backlog, allowing operators to organize, prioritize and schedule Stories and Bugs across the Team's Sprints and unscheduled Backlog.

F007 established work-item creation, editing, lifecycle management and a lightweight lookup page. F008 builds on that foundation to provide the operational list used by Product Owners and Scrum Masters to organize work for future planning.

The Team Backlog presents one PO-ranked work list grouped into:

1. Current Sprint.
2. Upcoming Sprints.
3. Unscheduled Backlog.

The operator can inspect work, change its relative priority, and move work between Sprints and the Backlog.

**User outcome:** I can see what my Team is working on, what is scheduled next, and what remains unscheduled. I can reorder and move items without opening each record individually.

F008 provides **backlog organization and preliminary scheduling**, not formal PI or Sprint commitment.

## 2. Canonical References

Use the following references:

1. Azusa Constitution.
2. `AZUSA_HANDOFF_v4.0.md`, especially:
   - §4 — Scope and hierarchy.
   - §7.4 — Work domain model.
   - §11.2 — Carry-over behavior.
   - §11.3 — Planning and commitment levels.
   - §13.8 — Team Backlog.
   - §13.9 — Sprint Planning, for integration boundaries.
   - §13.10 — Work Item screens.
   - §18 — Feature ownership.
3. `prototype/TeamBacklog.dc.html` — Board 5b.
4. `screenshots/05b-team-backlog.png`.
5. `DESIGN.md`.
6. F007 accepted implementation, work-item services and schema.
7. F002 Team and PI/Sprint cadence services.
8. F006 Project and Feature relationships.
9. F022 Glossary components and canonical terminology.
10. Current architecture, roadmap, and relevant ADRs.

The v4.0 prototype is the visual and interaction reference. Current accepted application code is authoritative for persistent work-item identity, routes, and existing domain invariants.

Do not port the prototype's static sample dataset or its inline runtime.

## 3. Functional Scope

### 3.1 Team Backlog Workspace

Activate the existing route:

`/backlog`

The screen is accessed through:

**Sprint → Team backlog**

The page displays work items owned by the Team selected through Azusa's application header.

The page must respect:

- Active ART.
- Selected Team.
- Selected PI where applicable.
- Configured ART Sprint identities.
- Team-specific Sprint date offsets.
- Existing work-item Project, Feature, Category, Owner, and State relationships.

Changing the selected Team or PI must refresh the appropriate Backlog data.

F008 must not create another Team or PI context persistence mechanism.

### 3.2 Backlog Sections

Render the work list in this order:

**Current Sprint**

Display the Sprint currently in progress according to the existing Team cadence and lifecycle information available.

Include:

- Sprint name.
- Scheduled date range.
- Current status indicator.
- Number of work items.
- Total current estimated SP.
- Relevant flag counts.
- Sprint goal, when a persisted goal is available.

**Upcoming Sprints**

Display the remaining upcoming Sprints within the selected PI, in calendar order.

Each section contains:

- Sprint name.
- Scheduled date range.
- Upcoming status indicator.
- Item count.
- Total current estimated SP.

**Backlog**

Display work items that have no Sprint assignment within the applicable Team planning scope.

The distinction between PI-assigned but Sprint-unscheduled items and fully unscheduled items must remain intact in the underlying domain model.

Do not silently change an item's PI merely because it appears in the Backlog section.

**General behavior**

- Sections are individually collapsible.
- Empty sections remain visible.
- Empty sections display: "Nothing here. Drag items in from another section."
- Collapsing a section does not change scheduling or ranking.
- Each work item appears in exactly one applicable section.

F008 must not invent Sprint goals, commitment statuses, or execution records that do not yet exist.

### 3.3 Backlog Ranking

**Backlog rank is the priority for all work-item types.**

This applies equally to:

- Full Stories.
- Light Stories.
- Bugs.

No independent Priority field is introduced.

Requirements:

1. Every active Team work item has a deterministic rank.
2. Lower rank represents higher relative priority.
3. Items within a section display in rank order.
4. Operators can reorder items through drag-and-drop.
5. An accessible non-drag alternative must support equivalent reordering.
6. Ranking changes persist across page refresh and application restart.
7. Reordering an item must not modify its Story Point estimate, state or ownership.
8. Rankings must remain deterministic when an item is created, deleted, removed, restored, or transferred between Teams.

A single Team-scoped ranking model is preferred, with Sprint sections displaying their applicable subset in rank order.

The physical ordering representation should be finalized during Specify. Avoid maintaining independent priority fields for individual Sprints unless they are demonstrably necessary.

#### Initial ranking

F007 work items already exist without F008's persistent backlog rank.

F008 must initialize their ordering deterministically and safely, using existing creation information and stable identifiers as needed.

Once ranks are assigned, subsequent page loads must preserve the operator's order rather than regenerate it.

#### New items

A newly created work item should enter the appropriate Team list with an initial rank that does not disturb existing manually ranked items.

The exact insertion behavior should be defined consistently with the F007 creation flow.

### 3.4 Moving Work Items

Allow operators to move work items between Backlog sections.

Supported interactions:

- Drag an item into another Sprint section.
- Drag an item into Backlog.
- Use the item's three-dot menu to select a destination.
- Reorder within the same section.

**Moving to a Sprint**

- Set the selected Sprint.
- Derive the corresponding PI from that Sprint.
- Preserve Work Item ID and Key.
- Preserve Project, Team, Category, current SP and relevant metadata.
- Apply the existing Feature/PI advisory warning where applicable.
- Persist the change and display the item in its new section.

**Moving to Backlog**

- Clear the current Sprint assignment.
- Preserve or clear the PI only according to the explicitly accepted unscheduling semantics.
- Preserve work-item identity and history.
- Reposition the item within the appropriate ranked Backlog.

**Moving between Teams**

Do not duplicate the F007 Move to another team flow.

Use the existing F007 action, which handles destination Project and Category validation, Feature compatibility, and ownership changes.

#### Direct interactions

Following Handoff v4.0 §13.8, moves between Backlog and Sprints are direct operations without a separate confirmation dialog for ordinary valid changes.

Invalid or restricted moves must be rejected with clear feedback.

Do not use optimistic UI behavior that permanently displays an unconfirmed change after the server rejects it.

### 3.5 Scheduling Invariants

F008 must preserve these rules:

1. A work item belongs to one Team.
2. A work item may have no PI or Sprint.
3. A work item can have a PI without an assigned Sprint.
4. A work item cannot belong to two Sprints simultaneously through F008's ordinary scheduling model.
5. Selecting a Sprint derives its PI.
6. The selected Sprint must belong to the relevant ART.
7. The selected Team must own the work item.
8. Feature and PI inconsistencies produce the existing advisory warning where specified.
9. Removed work items are excluded from ordinary active Backlog lists.
10. Scheduled changes retain appropriate audit information.

F008 must not implement StorySlice allocation, multi-Sprint Stretch distribution, or official commitment snapshots.

Those belong to later planning features.

### 3.6 Scheduling Versus Commitment

Moving a Story or Bug into a Sprint is **not equivalent to committing it**.

F008 manages the current mutable work plan.

Formal planning and execution records belong to:

- F009 — Team PI Board and allocation.
- F012 — Plan Versioning and PI Commitment.
- F013 — Sprint Planning and Sprint Commitment.
- F015 — Actuals and Sprint closure.

Requirements:

- Do not create PI Commitment records when moving items.
- Do not create Sprint Commitment records when moving items.
- Do not award completed SP.
- Do not silently rewrite existing historical commitments.
- Do not interpret current SP totals as official committed scope.

When Sprint lifecycle restrictions become available, F008 must respect them rather than bypassing Start Sprint or replanning rules.

### 3.7 Carry-over Visibility

Handoff v4.0 establishes:

- A Not done item scores zero completed SP in the closed Sprint.
- At Sprint closure, the item is either carried over or returned to Backlog.
- A carried-over item keeps its identity and size.
- Carried-over items appear at the top of the next Sprint's Backlog with an amber visual treatment.

F008 must support displaying this information when available.

However, **F015 owns the actual Sprint closure and carry-over decision flow**.

F008 must not implement Sprint closure, generate carry-over records, or infer carry-over merely because an item was moved between Sprints.

For this feature, provide the appropriate presentation and ordering contract so F015 can supply authoritative carry-over information later.

If no carry-over data exists, do not fabricate a carry-over indicator.

## 4. Work Item Rows

### 4.1 Default Information

Follow the compact row presentation shown in Board 5b.

Each work-item row displays the applicable information:

| Element | Description |
|---|---|
| Drag handle | Reorder or move indicator |
| Category marker | Existing Category colour |
| Work Item Key | F007's immutable `WI-N` identifier |
| Title | Work-item title |
| Feature | Associated Feature's key, name and colour, or "No feature" |
| State | Current workflow state where relevant |
| Owner | Avatar/initials where assigned |
| SP | Current Story Point estimate |
| Flags | Relevant issue indicators |
| Actions | Three-dot menu for permitted operations |

The prototype's `PAY-*` keys are illustrative. Production rows must use F007's accepted `WI-N` keys.

Use existing F006 Feature colours and F003 Category colours.

Do not introduce a separate colour configuration system.

### 4.2 Flags and Indicators

Reuse existing work-item information for:

- Blocked.
- Aging.
- Missed target date.

The Current Sprint section displays aggregate flag counts when applicable.

Use the existing flag definitions and Kumiko icons.

Requirements:

- Flags do not replace workflow state.
- Blocked remains a flag with a reason, not a State.
- Aging is based on relevant StateChange history.
- Missed-target indicators use the approved target-date rules.
- Hover or focus interactions reveal appropriate explanations.
- Flags remain readable without relying on colour alone.

Do not introduce new flag thresholds or duplicate derived flag persistence solely for the Backlog.

### 4.3 Section Totals

Show the number of work items and total estimated SP for each section.

For example:

`11 items · 55 SP`

Requirements:

- Count Story and Bug records according to the applicable list scope.
- Sum each item's current SP once.
- Update after moves, edits and deletions.
- Do not count Removed work items in normal active totals.
- Do not double-count items appearing in multiple queries.
- Distinguish current estimated SP from historical committed or actual SP.

The section total is a Backlog summary, not a capacity forecast.

Any additional forecast/load comparison belongs to the relevant planning features unless already available through a validated existing service.

### 4.4 Row Interaction

Clicking a work-item title opens the shared F007 Work Item modal.

The modal must preserve:

- The Backlog as its referring screen.
- Work-item context.
- Existing editing capabilities.
- Close/return behavior.
- Open as page functionality.

When the work item is modified, the Backlog must refresh the affected row or section appropriately.

Do not create a separate Backlog-specific work-item detail component.

## 5. Search and Filtering

Provide lightweight filtering within the Team Backlog.

At minimum, support:

- Text search by Work Item Key or title.
- Work-item type: Story or Bug.
- Feature.
- Owner.
- State.
- Optional visibility controls such as blocked items.

The filters should operate within the currently selected Team and applicable PI/Backlog scope.

Requirements:

1. Search and filters work together.
2. Filtering does not change persisted rank.
3. Clearing filters restores the full ranked list.
4. Empty results are distinguishable from genuinely empty sections.
5. Section totals must make clear whether they represent the complete section or filtered results.
6. Dragging and reordering within filtered lists must preserve deterministic rank behavior.

Avoid implementing saved searches, advanced query builders or global work-item search as part of F008.

F007's `/work-items` route remains the general-purpose lookup interface.

## 6. User Interface

### 6.1 Overall Layout

Follow `TeamBacklog.dc.html`, Board 5b.

The screen consists of:

**Title row**

- Team backlog heading.
- `+ Work item` action.

**Current Sprint section**

- Sprint heading and dates.
- Current indicator.
- Flag counters.
- Sprint goal when available.
- Work-item list.
- Item count and SP total.

**Upcoming Sprint sections**

- Chronological Sprint headings.
- Upcoming indicators.
- Work-item lists.
- Item counts and SP totals.

**Backlog section**

- Unscheduled work-item list.
- Item count and SP total.

Each section uses the established white, rounded Azusa surfaces.

The application remains consistent with the current navigation shell, typography and Kumiko icons.

### 6.2 Drag-and-Drop

Support:

- Reordering within a section.
- Moving an item between Sprint sections.
- Moving an item to Backlog.
- Visible drop targets.
- Clear drag handles.
- Appropriate focus states.

Requirements:

- Reordering must be possible without a mouse.
- A failed move must not leave the visual order inconsistent with persisted state.
- Collapsed and empty sections must remain valid move targets where appropriate.
- Avoid accidental movement when users click a title or open the row menu.

Use the existing application libraries and patterns where practical rather than introducing an elaborate board engine.

### 6.3 Move Menu

Each row provides a three-dot action menu.

The menu shows applicable destination sections, with the current location identified.

Selecting another valid Sprint or Backlog destination moves the item directly.

Do not display unavailable or invalid destinations as selectable actions.

Use existing F007 actions for cross-Team moves.

### 6.4 Responsive Behavior

At narrower widths:

- Preserve Work Item Key, title, current SP and access to actions.
- Allow less essential row metadata to collapse or rearrange.
- Maintain keyboard-accessible move controls.
- Avoid horizontal overflow of the overall page.
- Keep section headings, counts and status indicators understandable.

The exact responsive behavior should follow `DESIGN.md` and the current Azusa component conventions.

## 7. Work Item Creation

Reuse F007's existing New Work Item flow.

The `+ Work item` button opens the same category-selection and creation components already implemented in F007.

Expected context:

- Team defaults to the selected Team.
- ART derives from the Team.
- Project and Feature selections follow existing validation.
- When creating from the unscheduled Team Backlog, Sprint defaults to none.
- Where a Sprint-specific creation entry point is provided, prefill that Sprint and its PI.

A newly created item should appear in the correct section with a valid initial rank.

Do not create duplicate work-item forms or bypass F007's templates, validation and audit services.

## 8. Navigation and Sprint Planning Integration

### 8.1 Primary Navigation

Activate the existing entry:

**Sprint → Team backlog**

Route: `/backlog`

No new primary navigation group is needed.

### 8.2 Work Item Navigation

Reuse:

- `/work-items` for general lookup.
- `/work-items/[id]` for full-page detail.
- The F007 modal for in-context editing.

Do not remove the F007 lookup page.

### 8.3 Sprint Planning

The Team Backlog is an entry point into Sprint Planning.

However, F013 owns the actual Sprint Planning workspace, including:

- Sprint capacity.
- Planning-style behavior.
- Task assignment.
- Buffer and Overhead management.
- Start Sprint.
- Official Sprint Commitment.

F008 may expose a contextual Sprint Planning entry point, but until F013 is implemented it must not navigate operators into a misleading functional placeholder.

A disabled action with an availability indication, or omission until F013 ships, is acceptable.

F008 must not implement an alternative Sprint Planning experience.

## 9. Persistence and Services

### 9.1 Ranking Persistence

Implement persistent Team backlog ordering.

The exact representation is an SDD design decision, but it must support:

- Initial deterministic ordering.
- Reorder within a section.
- Move and reorder across sections.
- New-item insertion.
- Team transfer.
- Removal and restoration.
- Stable ordering after restart.

Prefer one authoritative Team rank per item rather than storing multiple independent priority values.

Do not couple rank to current Work Item Key or Story Point size.

### 9.2 Scheduling Mutations

Use existing F007 work-item services and domain validation.

Where necessary, introduce narrowly scoped actions for:

- Moving to a Sprint.
- Returning to Backlog.
- Reordering.
- Reading grouped Backlog data.

A move should atomically update the affected scheduling and ordering information.

Persist audit provenance using the active local operator from F021.

### 9.3 Concurrency and Error Handling

Protect against stale edits and conflicting reorder requests.

Requirements:

- Server-side validation of source item and destination.
- Atomic ordering/scheduling updates.
- No duplicate rank conflicts that produce nondeterministic display order.
- Clear feedback when a move is no longer valid.
- Safe recovery after failed requests.
- No accidental mutation of unrelated Team work items.

A lightweight concurrency strategy consistent with F007's existing mutation-version approach is preferred.

Do not build a general collaboration or real-time synchronization system.

### 9.4 Existing Data Migration

F008 must work with the Work Item records already created in F007.

Any migration or rank initialization must:

- Preserve existing item IDs and keys.
- Preserve Project/Team/Feature relationships.
- Preserve PI/Sprint scheduling.
- Preserve work-item histories.
- Avoid modifying SP estimates.
- Be deterministic and tested.

Do not require users to recreate or manually re-rank every existing work item before the Team Backlog becomes usable.

## 10. Domain Invariants

The following must remain true:

1. Rank is priority; no separate Priority field exists.
2. Stories and Bugs participate in the same Team ranking system.
3. F008 does not change immutable Work Item IDs or Keys.
4. Sprint selection derives PI.
5. Each work item has one owning Team.
6. Feature and Project relationships remain valid.
7. A work item may remain unscheduled.
8. Scheduling does not create formal commitment.
9. Work-item State remains distinct from Sprint scheduling.
10. Blocked is a flag, not a workflow State.
11. Removed items are excluded from ordinary active Backlog