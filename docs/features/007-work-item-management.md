# Azusa — Feature Brief F007: Work Item Management

**Milestone:** M1 — Team PI Planning  
**Feature ID:** F007  
**Version:** 0.1 — Draft for SDD  
**Date:** December 13, 2026  
**Dependencies:** F002 — Organization & PI Cadence; F003 — Work Categories & Allocation; F006 — Project & Feature Registry; F022 — Glossary & Contextual Help  
**Status:** Ready for specification

---

## 1. Objective

Establish the work-item management capabilities required to create, organize, maintain and inspect Stories and Bugs throughout Azusa.

F006 introduced Projects and Features. F007 introduces the actual work records that will later be ranked, scheduled, committed, executed and reported on.

The feature must support three distinct work-item layouts, common planning metadata, structured acceptance and readiness criteria, Bug-specific reporting, Team templates, universal Tags, discussion, and traceable history.

**User outcome:** As a Scrum Master or Team member, I can create and manage Stories and Bugs, associate them with Projects and optional Features, describe the work, maintain its requirements and status, and preserve an understandable history of changes.

F007 establishes the work-item foundation. It does not deliver the complete Backlog, PI Planning or Sprint execution experience.

## 2. Canonical References

Use the following sources:

1. Azusa Constitution.
2. `AZUSA_HANDOFF_v4.0.md`, particularly:
   - §4 — Scope and hierarchy
   - §7.4 — Work domain model
   - §9 — Work categories
   - §11.1 — Workflows and state semantics
   - §11.3 — Planning and commitment levels
   - §13.10 — Work item screens
   - §13.13 — Work item templates and Tags settings
   - §13.18 — Work item dialogs
   - §18 — Feature mapping
3. `docs/azusa-work-item-view.md` from the v4.0 handoff.
4. `docs/azusa-data-model.md`, conceptual model v0.6, except where superseded by v4.0.
5. `DESIGN.md`.
6. F006's accepted Project/Feature schema and services.
7. F022's Glossary dataset, term-reference components and contextual-card conventions.
8. Current repository domain model, data dictionary, relevant ADRs and feature roadmap.

Relevant prototypes:

| Board | Source | Purpose |
|---|---|---|
| 5w | `WorkItem.dc.html` | Full Story page |
| 5w-m | `WorkItemModal.dc.html` | Shared modal presentation |
| 5w-b | `WorkItemBug.dc.html` | Bug layout |
| 5w-l | `WorkItemLite.dc.html` | Light Story layout |
| 5w.1 | `WorkItemDialogs.dc.html` | Move, Change type, Duplicate, Delete and related dialogs |
| 5.1 | `SprintDialogs.dc.html` | New work-item flow |
| 7 | `Settings.dc.html` | Work item templates and Tags settings |
| 7.7 | `SettingsTagDialogs.dc.html` | Tag management dialogs |

The screenshots and prototypes are design references. Reuse Azusa's established Next.js application architecture rather than porting the prototype runtime.

Handoff v4.0 takes precedence over historical work-item documentation where decisions conflict.

## 3. Work Item Domain

### 3.1 Supported Work Item Types

Implement two persistent work-item types:

- **Story**
- **Bug**

A Story's category determines whether it uses the Full Story or Light Story layout.

A Bug is a separate work-item type, not a special Story subtype.

| Layout | Work-item type | Applicable categories |
|---|---|---|
| Full Story | Story | Feature development |
| Light Story | Story | Enablers, Estimations, Technical debt, or equivalent eligible development categories |
| Bug | Bug | The ART's designated Bugs category |

The work-item layout is derived from type and category. Do not persist a separate user-editable layout choice.

All point-bearing work items use Story Points, including Bugs.

Training and General Work are overhead activities, not Stories or Bugs. They must not be created through F007 as point-bearing work items.

### 3.2 Shared Work Item Fields

Stories and Bugs share the following applicable metadata:

| Field | Purpose |
|---|---|
| Internal ID | Immutable database identity |
| Work Item Key | Stable human-readable identifier |
| Title | Required short description of work |
| Project | Required Project parent |
| Team | Required owning Team |
| Feature | Optional Feature association |
| Category | Applicable development category |
| PI | Optional planned PI |
| Sprint | Optional planned Sprint |
| Size | Current Story Point estimate |
| State | Current work-item state |
| Owner | Optional, including when scheduled into a Sprint |
| Commitment | Planned commitment designation where applicable |
| Stretch reason | Reason associated with Stretch work |
| Description | Supporting context |
| Target date | Optional completion target |
| Milestone | Optional linked Team milestone |
| Blocked | Flag and explanatory reason |
| Tags | Universal Tags associated with the item |
| Created / Updated | Audit information |
| Removed reason / note | Required lifecycle information when Removed |

Additional type-specific fields are defined in §4.

**No separate Priority field.** Priority is represented by Backlog Rank in F008.

The persistent work-item identity must not change when its title, category, Team or type is updated.

### 3.3 Ownership and Associations

Rules:

1. Every Story and Bug belongs to exactly one Project.
2. Every Story and Bug belongs to exactly one owning Team.
3. The Project and Team must belong to the same ART.
4. A Feature association is optional.
5. If a Feature is assigned, the work item must share its Project and Team.
6. A work item may exist without a PI or Sprint.
7. Selecting a Sprint automatically sets the corresponding PI.
8. A work item belongs to at most one PI at a time.
9. If an item is assigned to a PI different from its Feature's PI, display an advisory warning rather than silently changing the Feature or blocking the assignment.
10. Archived or unavailable organizational records must not be offered as ordinary new associations.

A Project may contain standalone Stories and Bugs that are not associated with a Feature.

F007 must preserve this capability rather than requiring every work item to have a Feature parent.

### 3.4 Work Item Size

Use the Story Point values established by the v4.0 work-item design:

**0, 1, 2, 3, 5, 8, 13, 20 SP**

Requirements:

- Size is edited through the work item's header.
- The current estimate is mutable.
- Estimate changes are recorded in History.
- Bugs follow the same SP convention as Stories.
- No hours-to-SP conversion is introduced.
- The work-item estimate is independent of the Feature's High-Level Estimate.

F007 does not compute completed SP, velocity or Sprint predictability.

### 3.5 Work Item Keys

Work items require stable, human-readable keys, distinct from immutable internal IDs.

The handoff includes examples such as `PAY-439` for Stories and `PAY-D97` for Bugs.

These examples establish visual intent, not a fully specified numbering algorithm.

The specification must define the key namespace, generation method, uniqueness, and behavior when an item moves between Teams or ARTs.

Do not introduce a general configurable identifier framework.

Existing keys must remain stable unless an explicitly accepted migration or renaming rule applies.

## 4. Work Item Layouts

### 4.1 Full Story

Used for Stories in the Feature development category.

The main content contains:

**User Story statement**

Three separate editable fields:

- As a…
- I want to…
- So that…

The read view presents these as one formatted statement.

**Description**

Free-text context supplementing the User Story statement.

**Checklists**

Three tabs:

- Acceptance Criteria (AC)
- Definition of Ready (DoR)
- Definition of Done (DoD)

**Common sections**

- Tasks section, with task creation owned by F013.
- Discussion.
- Planning details.
- Commitment trail, populated when later lifecycle features provide the required records.
- Dependencies, populated by F010.
- Status.
- History.

### 4.2 Light Story

Used for Enablers, Estimations, Technical debt and equivalent eligible development categories.

The layout contains:

- Description.
- Acceptance Criteria.
- Definition of Done.
- Shared planning metadata.
- Discussion.
- History.

Light Stories do not have:

- User Story statement.
- Definition of Ready.

The Close action uses the appropriate category label, such as:

- Close enabler.
- Close estimation.
- Close tech debt.

Changing a Story between Full and Light categories changes its displayed layout.

Where type-specific fields become hidden through ordinary Story recategorization, preserve their data rather than silently deleting it.

### 4.3 Bug

A Bug uses a dedicated layout containing:

**Environment**

- Environment: Production, Staging, QA or Development.
- Version or build information.
- Device / OS.

**Steps to reproduce**

An ordered list supporting addition, editing, removal and reordering of individual steps.

**Expected and Actual Results**

Separate editable fields explaining expected behavior and observed behavior.

**Severity**

| Severity | Description |
|---|---|
| S1 — Critical | Outage, data loss, or no workable alternative |
| S2 — Major | Important functionality broken with poor workaround |
| S3 — Moderate | Functionality works but is degraded |
| S4 — Minor | Minor or cosmetic issue |

Severity may initially be unset. It is established during triage.

Severity is not Priority.

**Root Cause**

Two distinct optional fields:

- Root Cause Type.
- Root Cause description.

Supported Root Cause Types:

- Requirements
- Design
- Code
- Integration
- Configuration
- Data
- Environment
- Third-party

An unset Root Cause Type displays **Not identified yet**.

Root Cause is editable while the Bug is open. Reopen a Closed Bug to change it.

**Checklists**

Bugs have:

- Definition of Ready.
- Definition of Done.

Bugs do not have an Acceptance Criteria tab; Expected Result serves that purpose.

The primary action is **Close bug**.

### 4.4 Shared Detail Presentation

All three layouts use the same underlying presentation structure.

**Header**

- Work Item Key and title.
- Category colour bar.
- State.
- Owner.
- Size.
- Sprint.
- Commitment.
- Relevant flags.
- Bug severity where applicable.
- Tags.

**Tabs**

- Details.
- History.

**Main column**

The selected layout's content, followed by applicable shared sections.

**Planning column**

- Project.
- Feature.
- Category.
- PI.
- Sprint.
- Target date.
- Milestone.
- Conditional Stretch reason.
- Commitment trail.
- Dependencies.
- Status information.

Avoid duplicating Size and Commitment controls inside the Planning panel; their primary controls belong in the header.

## 5. Create and Edit Work Items

### 5.1 New Work Item Flow

Follow the two-step creation interaction from Board 5.1.

**Step 1 — Choose category**

Display eligible development categories from the relevant ART.

Each category shows:

- Colour.
- Name.
- Resulting layout: Full Story, Light Story or Bug.
- Applicable workflow information when available.

Use a compact selectable list rather than large category cards.

**Step 2 — Enter work-item details**

Open the appropriate create form based on the selected category.

The form uses the same layout conventions as the corresponding work-item view, without unnecessary duplicated fields.

Template checklists are copied into the new item.

The new item must be usable even when no Sprint is selected.

**Overhead categories** must not create Stories or Bugs. Overhead activity records belong to their designated later feature.

### 5.2 Editing

Allow relevant fields to be edited in place.

Use established Azusa custom picker conventions for:

- State.
- Owner.
- Size.
- Sprint.
- Commitment.
- Project and Feature associations.
- Category.
- Bug Severity.
- Bug Environment.
- Root Cause Type.
- Related planning fields.

Mutations must provide inline validation and appropriate success feedback.

Where a change affects ownership, relationships or data visibility, use an explicit confirmation dialog.

### 5.3 Page and Modal

Provide two presentations of one shared work-item view:

**Full page**

- Deep-linkable.
- Shareable.
- Uses the existing application shell.
- Shows the full work-item layout.

**Modal**

- Opened from a referring list, registry or other supported context.
- Maximum intended size approximately 1180 × 860 px.
- Preserves the background page.
- Has its own internal scrolling.
- Provides Open as page, Copy link and Close actions.

Use the same field components and business rules in both presentations.

Do not create separate implementations that could develop inconsistent behavior.

A canonical route such as `/work-items/[id]` may be established during specification.

F007 must also provide a discoverable way to create and reopen work items before F008's Team Backlog exists. A minimal lookup or entry point is sufficient; do not implement a second ranked Backlog.

## 6. Checklists and Templates

### 6.1 Three-State Checklist Items

Support these states:

- Not done.
- Done.
- N/A.

Clicking an item cycles:

**Not done → Done → N/A → Not done**

Display progress as completed applicable items divided by all applicable items.

N/A entries are excluded from the denominator.

Each checklist retains its ordered items.

### 6.2 Checklist Sources

There are two sources of checklist items:

**Template-derived**

- Copied from the appropriate Team template when the work item is created.
- Cannot be individually deleted from that work item.
- Can be marked N/A.

**Item-specific**

- Added directly to a work item.
- Can be edited or removed from that item.

Editing a Team template must not silently rewrite already-created work-item checklists.

### 6.3 Work Item Templates Settings

Activate:

**Settings → Team settings → Work item templates**

Provide separate layouts for:

- Full Story.
- Light Story.
- Bug.

The page allows maintenance of the applicable DoR and DoD template lists.

Light Story provides DoD only.

Acceptance Criteria remain specific to the work item rather than being copied from a generic Team template.

Use modal-driven editing consistent with the existing Settings experience.

## 7. Tags and Discussion

### 7.1 Universal Tags

Activate:

**Settings → App settings → Tags**

Tags are shared throughout the application rather than scoped to one Team or ART.

Requirements:

- Create Tag.
- Rename Tag.
- Merge one Tag into another.
- Delete unused Tag.
- List Tags with associated item counts.
- Search Tags.
- Add and remove Tags from work items.

Normalize Tag names consistently:

- Lowercase.
- Replace spaces with hyphens.
- Enforce uniqueness under the normalized representation.

Merging Tags must preserve associated work-item relationships and prevent duplicate associations.

Delete must be blocked while a Tag is in use. Renaming and merging require confirmation where appropriate.

Do not introduce Tag hierarchies or a general taxonomy system.

### 7.2 Discussion

Support persistent discussion comments on work items.

Each comment records:

- Work item.
- Author identity.
- Text.
- Creation timestamp.

Use the established local operator identity from F021 for provenance.

Display comments in chronological order with an input composer.

Comment content must remain associated with the item when its Team or category changes.

Real-time chat, notifications, email mentions and subscription delivery are not required.

## 8. Work Item Lifecycle

### 8.1 State Foundations

Work items must persist their current state and a traceable StateChange history.

The v4.0 domain defines:

- A shared application-wide State library.
- ART-specific Workflows composed of selected states.
- Categories associated with Workflows.
- A built-in Removed state.

**F014 owns the complete configurable State library, Workflow management, target-state rules, and Sprint Board execution.**

F007 must establish the minimum state persistence and transition infrastructure required for basic work-item management without prematurely implementing F014's Settings screens or Kanban behavior.

New Stories ordinarily begin in New.

New Bugs ordinarily begin in Triage.

The detailed implementation contract should permit F014 to introduce configurable workflows without replacing work-item identity or discarding StateChange history.

### 8.2 Close and Reopen

Provide the work-item Close action for applicable layouts.

When closing an item:

- Inspect Acceptance Criteria where the layout has them.
- Inspect Definition of Done.
- Identify entries still marked Not done.
- Present an advisory confirmation allowing the operator to Close anyway.
- Treat N/A entries as acceptable.

Closing a work item changes its state; it does not finalize Sprint Actual SP.

Reopen remains available for closed items.

The v4.0 sample reopening destinations are Acceptance for Stories and Verification for Bugs.

Do not implement the full Sprint closure process within F007.

### 8.3 Removed

Implement **Removed** as a distinct terminal lifecycle state for work no longer needed.

Removing an item requires:

- A reason selected from the applicable type's reasons.
- An optional explanatory note.

**Story reasons**

- Not needed anymore.
- Duplicate of another item.
- Superseded by another item.
- Moved out of scope by the PO.

**Bug reasons**

- Not reproducible.
- Duplicate of another bug.
- Works as designed.
- Won't fix.
- Not needed anymore.

Removed items:

- Preserve their identity and history.
- Remain available for inspection.
- Are excluded from normal active-work views and future metrics according to the accepted rules.
- Must not be treated as successfully completed work.
- Must not be physically deleted through the Remove action.

Restore from Removed through an explicit state change with audit history.

### 8.4 Delete

Delete is reserved for records created by mistake.

Requirements:

- Require explicit confirmation.
- Permanently remove only eligible records.
- Reject deletion once a work item has participated in an official PI or Sprint commitment.
- Preserve referential integrity.
- Never silently remove associated historical commitments.

Do not use Delete as an alternative to Removed for out-of-scope work.

### 8.5 History

Provide a History tab containing a newest-first timeline of significant changes.

Record the applicable events:

- Work item creation.
- State transitions.
- Size changes.
- Severity changes.
- Category changes.
- Type changes.
- Team transfers.
- Removal and restoration.
- Planning-field changes.
- Changes to relevant checklist or Bug-report fields.

Events must preserve appropriate timestamps and operator identity.

Future Start PI, Start Sprint, Sprint Close, Task and Dependency events must be able to extend this history without changing its underlying model.

History must not be reconstructed solely from the current work-item fields.

## 9. Additional Work Item Actions

### 9.1 Change Category or Type

Support explicit changes between eligible layouts and types.

**Story category changes**

Moving between Full and Light Story layouts:

- Preserves the Story's identity.
- Updates the category and displayed layout.
- Keeps shared fields.
- Hides inapplicable Story fields without silently deleting them.
- Records the change in History.

**Story ↔ Bug changes**

Use a confirmation dialog showing:

- Target category and resulting type.
- Kept fields.
- Dropped fields containing data.
- Expected state mapping.

Shared fields such as title, description, tags, discussion, and history remain associated with the converted work item.

Type-specific data that cannot be retained as active fields is preserved in a read-only historical snapshot.

DoR and DoD checklists reset to the target layout's template.

The initial state mapping should follow v4.0's same-type fallback rules, with full configurable behavior completed in F014.

The operator must see what information will no longer remain editable before confirming.

### 9.2 Move to Another Team

Provide the Move to another team action.

Expected behavior:

- Select a destination ART and Team.
- Move the item into the destination Team's unscheduled Backlog.
- Clear the prior owner.
- Preserve the work-item key and immutable identity.
- Preserve discussion, audit history and applicable relationships.
- Record a TeamChange event.
- When crossing ARTs, select a compatible destination development category.

Because Projects are ART-scoped and Features are Team-owned, the move must also resolve the destination Project and any incompatible Feature association.

**Never silently retain a cross-ART Project reference or a Feature belonging to another Team.**

If a work item has a Sprint commitment, moving it must preserve the historical commitment record while removing it from current ownership as specified by the relevant lifecycle rules.

Task reassignment behavior must be available for F013; F007 need not implement task management.

### 9.3 Duplicate Work Item

Provide Duplicate with a new title and selectable copy options.

Applicable options:

- Description and User Story statement.
- Acceptance Criteria, reset to Not done.
- DoR / DoD, reset to Not done.
- Tags.
- Relationship to the original as a related item.

The duplicate:

- Receives a new immutable identity and work-item key.
- Starts without a Sprint assignment.
- Does not inherit historical commitments or execution results.
- Opens for editing after creation.

Task and dependency copy options may be added by their owning features once those records exist.

Do not create artificial Tasks or Dependencies in F007 merely to complete the prototype's checkbox list.

### 9.4 Blocked Status

Support a Blocked flag and reason.

Blocked is not a Workflow state.

The flag can coexist with the current item state and must remain distinguishable from Parked.

Parked is a future configurable Workflow state representing a deliberate pause for reasons other than a blocker.

### 9.5 Follow

The prototype shows a Follow action.

Do not implement notifications, subscriptions or watch-list infrastructure in F007 without an accepted functional requirement.

Round 1 F008 UAT requires a visible, disabled Follow action. Match the prototype order in both views — Duplicate, Change type, Move to team, Follow, separator, Remove, Delete.

On the full page, omit the extra ART and Team breadcrumb. Show Team backlog and a disabled Sprint board button before Copy link. Use a compact inline Tag field with check and cancel icons and no suggestions. Category tooltips dismiss when the pointer leaves while retaining keyboard access.

## 10. Planning Integration

### 10.1 PI and Sprint Fields

Support the existing organizational context:

- ART.
- Team.
- Project.
- Optional Feature.
- Optional PI.
- Optional Sprint.

A work item can remain unscheduled.

Selecting a Sprint derives the PI automatically.

When no Sprint is selected, a work item may still be assigned directly to a PI.

Do not fabricate Sprint allocations for unscheduled items.

### 10.2 Commitment Designation

The work-item header supports:

- Committed.
- Stretch.
- Unplanned, where applicable after Sprint Start.

Stretch work must support a reason.

The actual Start Sprint rule requiring a reason before commitment belongs to F013.

F007 stores the current applicable designation and related metadata. It does not create official PI or Sprint Commitment records.

### 10.3 Commitment Trail

The work-item design includes:

**PI Commitment → Sprint Commitment → Actual**, alongside current values.

The official records belong to later features:

- F012 — PI Commitment and Plan Versions.
- F013 — Sprint Commitment.
- F015 — Sprint Actuals and Closure.

F007 must not invent commitment values from the current Story Point estimate.

Until official records are available, display an accurate unavailable/empty state or omit the panel's unfinished content.

Do not substitute zero for a missing commitment.

### 10.4 Dependencies

F010 owns:

- Internal predecessor/successor links.
- ExternalDependency records.
- Dependency direction.
- Advisory ordering checks.
- Dependency creation dialogs.

F007's work-item view should support a future Dependencies section, but it must not implement the F010 domain prematurely.

### 10.5 Tasks

F013 owns Task creation, assignment, estimate hours, remaining hours, and task progress.

F007 must allow its work-item views to accommodate the Task section when F013 is implemented.

Do not create an independent Task system in F007.

### 10.6 Ranking

F008 owns the ranked Team Backlog and work-item ordering.

F007 must not introduce a separate Priority field or competing ranking model.

It may provide simple search and filtering needed to locate work items for management.

## 11. UI and Navigation

### 11.1 Work Item Details

Use the established v4.0 Work Item layout:

- White primary content surface.
- Work Item Key above title.
- Category colour marker.
- Compact status strip.
- Details and History tabs.
- Two-column content layout.
- Contextual, editable fields.
- Appropriate dialogs for consequential actions.

Adapt the layout responsively without hiding essential information.

### 11.2 Integration with Existing Application

Use current F006 Projects and Features as selectable parents.

Use current ART, Team, PI and Sprint records.

Use F021's local operator for audit attribution.

Reuse F022 for relevant term explanations, including:

- Story.
- Bug.
- Story Points.
- Definition of Ready.
- Definition of Done.
- Removed.
- Severity.
- Root Cause.

Add missing terms through the existing F022 dataset mechanism rather than embedding independent explanations.

### 11.3 Settings Integration

Activate the existing Settings navigation sections:

**Team settings → Work item templates**

**App settings → Tags**

Do not move these settings into the work-item detail page.

The appropriate ART and Team scopes must remain consistent with F020's Settings conventions.

### 11.4 New Work Item Entry Point

Provide a practical entry point for creating work items before F008 is complete.

Do not make F007 depend on unimplemented Backlog or Sprint Board placeholders.

The F008 Backlog will later reuse F007's creation flow and work-item modal.

## 12. Domain Invariants

The following rules must remain true:

1. Story and Bug are distinct persistent work-item types.
2. Full versus Light Story is derived from category.
3. Every Story and Bug has a Project and owning Team.
4. Feature association is optional.
5. Feature-parented work must share the Feature's Project and Team.
6. Work items cannot be scheduled across multiple PIs simultaneously.
7. Selecting a Sprint derives the PI.
8. Bugs use the designated Bugs category and are sized in SP.
9. No independent Priority field exists.
10. Overhead activities do not become Stories or Bugs.
11. Checklist template entries are copied, not live-linked.
12. Removed and Delete are different operations.
13. State and Team changes retain audit history.
14. Current SP estimates must not overwrite official commitments.
15. F007 does not award completed SP or finalize Sprint actuals.
16. Work-item identity remains stable across edits and transfers.

## 13. Acceptance Criteria

**AC01 — Create Full Story**

Given an eligible Feature development category, the operator can create a Full Story with a Project, Team, optional Feature, title, User Story statement, description and applicable checklists.

**AC02 — Create Light Story**

Given an eligible Light Story category, the operator can create a Story with Description, AC and DoD, without a User Story statement or DoR.

**AC03 — Create Bug**

Given an ART with a designated Bugs category, the operator can create a Bug with the required Project and Team and populate Bug-specific fields, including Severity, Environment, Repro Steps, Expected/Actual Results and Root Cause.

**AC04 — Ownership validation**

Invalid Project/Team/Feature relationships are rejected. Sprint selection derives the PI, while a Feature/PI mismatch produces the approved advisory warning.

**AC05 — Story Point sizing**

Stories and Bugs accept the approved SP values. Estimate changes are persisted and recorded without changing historical commitment values.

**AC06 — Shared work-item views**

A work item can be opened as a full page and modal using the same underlying fields, layout rules and mutation behavior.

**AC07 — Checklists**

AC, DoR and DoD tabs display according to work-item layout. Checklist items cycle through Not done, Done and N/A, with accurate completion counts.

**AC08 — Templates**

The operator can manage Team DoR/DoD templates in Settings. New work items receive independent template copies. Subsequent template changes do not silently mutate existing items.

**AC09 — Tags**

Universal Tags can be created, attached, removed, renamed and merged. Deleting an in-use Tag is prevented.

**AC10 — Discussion**

Comments persist with their author and timestamp and remain attached to the work item through applicable edits.

**AC11 — History**

State, Team, type, category and other significant changes produce traceable historical records.

**AC12 — Close and Reopen**

Closing checks relevant AC and DoD entries and offers an advisory override. Reopening preserves the work-item identity and history.

**AC13 — Removed**

Removing an item requires a reason, preserves its history and does not count as completed work. Eligible items can be restored.

**AC14 — Delete**

Permanent deletion requires confirmation and is rejected where historical commitments or referential dependencies prevent it.

**AC15 — Change Type**

Story/Bug conversion previews preserved and dropped fields, applies the appropriate layout and template, and records a historical snapshot of dropped content.

**AC16 — Move Team**

Team changes preserve identity and history, clear the prior owner, and enforce valid destination Project, Feature and category relationships.

**AC17 — Duplicate**

Duplication creates an independent unscheduled copy using supported copy options, without inheriting official commitment history.

**AC18 — Bug Root Cause**

Root Cause Type and description can be updated independently. Unset types display Not identified yet.

**AC19 — Independent usability**

Work items can be created, found, opened and edited without requiring F008–F014 screens to exist.

**AC20 — Downstream compatibility**

F008–F015 can reuse F007's work-item identity, fields, checklists, history and detail views without replacing their foundational persistence model.

**AC21 — Testing and documentation**

Automated tests, migrations, API validation, repository documentation and required verification records are complete.

**AC22 — Operator UAT**

The operator accepts the Full Story, Light Story and Bug management workflows, including critical mutation and recovery scenarios.

## 14. Testing Expectations

### Unit and domain tests

Cover:

- Type/category/layout resolution.
- Cross-ART and cross-Team ownership validation.
- Sprint-to-PI derivation.
- Feature/PI advisory mismatches.
- Bug category restrictions.
- SP validation.
- Checklist state cycling and applicable counts.
- Template-copy isolation.
- Tag normalization and merge behavior.
- StateChange and TeamChange provenance.
- Removed versus Delete eligibility.
- Type conversion and dropped-content history.

### Integration and persistence tests

Cover:

- Work-item creation and updates.
- Foreign-key and uniqueness constraints.
- Safe migration from the existing F006 schema.
- Concurrent mutation conflict handling.
- Consistent attribution using the active local operator.
- Transactional Team moves and type changes.
- Delete restrictions.
- Retention of historical records.

### E2E and UAT

Exercise at least:

1. Create a Full Story under an existing Feature.
2. Create a Light Story without a Feature.
3. Create and triage a Bug.
4. Configure a Team DoD template and confirm it is copied into a new item.
5. Change a checklist item to N/A.
6. Add and merge Tags.
7. Add a discussion comment.
8. Edit a Bug's Root Cause.
9. Convert a Full Story to a Bug and inspect the dropped-content preview.
10. Duplicate a Story into the unscheduled Backlog.
11. Move an item to another Team.
12. Remove and restore an item.
13. Inspect its History.
14. Open the same item through page and modal presentation.
15. Confirm F022 glossary references work.

## 15. Explicitly Out of Scope

| Capability | Owning feature |
|---|---|
| Ranked Team Backlog, grouped Sprint lists, and drag-and-drop ranking | F008 |
| Team PI Board, Story placement, buffers and planned load | F009 |
| Internal and external dependency records, creation dialogs, and plan checks | F010 |
| PI Objectives, risks, confidence voting and Team PI Brief | F011 |
| Full Plan Versions and official PI Commitment | F012 |
| Task creation, estimates, assignment, Sprint Planning and Start Sprint | F013 |
| Configurable state library, ART workflows, Sprint Board, Kanban columns, and WIP rules | F014 |
| Sprint closure, actual SP, carry-over and execution reconciliation | F015 |
| Velocity, predictability and other reporting calculations | F016–F018 |

Also excluded:

- Separate Priority fields.
- Overhead-ticket creation.
- Automatic Story breakdown.
- AI-assisted Story generation.
- General-purpose work-item automation.
- Saved advanced queries.
- User notification delivery.
- Split Story actions.
- Full dependency creation before F010.
- Full Task management before F013.
- Full workflow configuration before F014.

Do not implement unrelated future functionality to achieve visual parity with every prototype panel.

## 16. Implementation Guidance

### Domain

Use explicit Story and Bug typing with shared work-item behavior where appropriate.

Keep layout selection derived from type and category.

Use centralized validation for ownership, PI/Sprint relationships, checklist states and lifecycle operations.

Avoid building a generic enterprise work-item engine for two concrete work-item types.

### Persistence

Use the existing PGlite/Drizzle migration infrastructure.

Normalize relationships that need independent lifecycle or audit behavior, including:

- Work items.
- Bug reproduction steps.
- Checklist items and templates.
- Tags and work-item associations.
- Discussion comments.
- StateChange history.
- TeamChange history.
- Relevant historical change snapshots.

Persist provenance and ensure destructive operations are transactional.

Do not build complete Plan Version or Commitment schemas in F007.

### Services and APIs

Provide focused creation, retrieval and mutation operations.

Keep consequential actions such as Move Team, Change Type, Remove, Delete and Duplicate behind explicit domain services.

Avoid allowing UI forms to bypass domain validation.

### UI

Reuse existing Azusa shell, modal, picker, Tag, Settings and Glossary conventions.

Share one work-item detail implementation between page and modal presentations.

Use clear error messages for invalid associations and blocked lifecycle operations.

### Documentation

Update:

- `docs/architecture/domain-model.md`
- `docs/architecture/data-dictionary.md`
- Applicable ADRs.
- `docs/REPO_MAP.md`
- `docs/feature-roadmap.md`
- `CHANGELOG.md`
- F007 specification, plan, tasks and verification records.

Extend the F022 glossary dataset for newly implemented terminology.

## 17. Specification Boundaries

The following details should be resolved during Specify/Clarify rather than assumed:

1. **Work Item Key convention:** The handoff shows `PAY-439` and `PAY-D97`, but does not fully define numbering, uniqueness or transfer behavior.
2. **Initial workflow compatibility:** Determine the smallest valid F007 state representation that allows Close, Reopen and Removed while leaving configurable State/Workflow management to F014.
3. **Cross-ART Team movement:** A target Team and category are insufficient when a source Project belongs to another ART. Define destination Project selection and incompatible Feature handling explicitly.
4. **Pre-F008 entry point:** Choose the smallest usable work-item creation and retrieval experience without implementing a duplicate Backlog.
5. **Type-conversion preservation:** Confirm how discarded type-specific values are represented in immutable History, while maintaining current item validity.

Do not reopen the settled Story/Bug separation, Bug SP convention, three layouts, checklist model, Removed semantics, or feature ownership rules.

## 18. Definition of Completion

F007 is complete when:

- Stories and Bugs can be created, opened and maintained.
- The three layouts behave correctly.
- Project, Team, Feature, PI and Sprint relationships are validated.
- SP sizing and Bug reporting fields work.
- Team templates, checklists, Tags and discussion persist.
- Lifecycle changes and significant mutations retain reliable history.
- Close, Reopen, Removed, Delete, Duplicate, Move Team and Change Type operate under their accepted rules.
- Full-page and modal presentations use shared functionality.
- F022 contextual help is integrated.
- F008 and subsequent features can reuse the work-item foundation.
- Automated verification and operator UAT are completed.

**Exit condition:** F008 can build the ranked Team Backlog over existing Stories and Bugs, while F009–F015 can introduce planning, dependencies, commitments, workflow execution and actuals without redesigning work-item identity or basic persistence.

---

**Design principle:** F007 establishes trustworthy work-item records and a consistent editing experience. Planning and execution features should build on these records rather than recreate them.
