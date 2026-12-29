# AZUSA — F011: Team PI Brief

| Field | Details |
|---|---|
| Feature ID | F011 |
| Milestone | M1 — Team PI Planning |
| Version | 0.1 |
| Status | Feature brief for specification and clarification |
| Date | 2026-12-26 |
| Prerequisites | F009 Team PI Board & Allocation; F010 Dependencies & Delivery Flow |
| Baseline | Azusa 0.13.0 (F010 accepted, as reported by v7.1) |
| Design reference | Claude Design — Azusa Handoff v7.1 |
| Next feature | F012 Plan Versioning & PI Commitment |

---

## 1. Background and objective

The Team PI Brief is the team-level PI Planning one-pager: what the team plans to deliver, whether the plan is feasible, what it depends on, what could go wrong, and how confident the team is.

F011 replaces the manually assembled summary with a live view of the selected Team and PI. Features, capacity and dependencies are derived from the existing plan; PI objectives, risks, confidence votes and comments are maintained through the brief itself.

The v7.1 handoff introduces a redesigned dependency workflow after F010 was accepted. F011 includes this targeted extension rather than reopening F010. The shared dependency workflow must be available before the brief consumes it.

---

## 2. Scope and implementation sequence

### 2.1 In scope

- Live Team PI Brief at the existing `/pi-brief` route.
- Six cards: PI objectives, Confidence vote, Features this PI, Capacity, Dependencies and Risks.
- Persistent objectives, Feature associations, risk records and links, risk history, confidence tally history and anonymous vote comments.
- PI objective and Risks blocks in the existing Feature detail page.
- Shared Add/Edit dependency dialogs across existing entry points, including external successors, updated board creation menu and clickable dependency lines.
- Read models derived from existing capacity, work item, Feature and dependency services.
- Export PDF and Present as final, low-priority slices.

### 2.2 Delivery sequence

1. **Dependency alignment:** update F010's shared dependency domain/UI for v7.1, migrate existing records and test regressions.
2. **Live brief:** introduce PI artefacts, mutations, card read models and the six-card page.
3. **Cross-view integration:** Feature links, lifecycle reconciliation, glossary and seed data.
4. **Export PDF and Present:** implement last; do not let these delay validation of the core live brief.

These are slices of F011, not new numbered features.

### 2.3 Out of scope

- Draft/Final/PI results step bar, step glossary cards, plan locks, Plan Versions, comparison and changes since draft (F012).
- Start PI and PI Commitment (F012).
- Actual BV entry, PI predictability, PI results, carry-over decisions and results locks (F012).
- Close PI and the ART PI report (later scope).
- ART-level risks, ART Program Board and aggregated Feature-level connectors (F019).
- New Sprint closure restrictions (F015).
- RBAC enforcement, Business Owner role and multi-user workflows.
- Dashboard/metrics overhaul; no second capacity or dependency engine.

---

## 3. Route, context and page structure

Activate the existing navigation entry and `/pi-brief` placeholder. Mark the existing `team-pi-brief` glossary destination as live.

Use the global ART, Team and PI context selectors. The current selection defines all queries and mutations. Switching context must not leak data or draft edits between Teams or PIs; unsaved changes follow the existing app convention.

Render one live brief per Team and PI with the title **Team PI brief**, header context pills and the v7.1 two-column, three-row card grid:

| Left | Right |
|---|---|
| PI objectives | Confidence vote |
| Features this PI | Capacity |
| Dependencies | Risks |

Follow board 4's visual structure, excluding the step bar and locks. Do not show placeholder lifecycle controls or a duplicate KPI strip. Card order, relative widths and dimensions should follow the actual prototype; the table is not a separate design.

Use existing typography, Kumiko icons, cards, dialog shells, glossary cards, loading patterns, empty states and toasts. Narrow desktop widths must keep all content usable: reflow cards into a single column when necessary, with no clipped controls or forced page-level horizontal scrolling. Mobile-specific redesign is out of scope.

If Team or PI context is unavailable, show the existing context-selection/empty state rather than inventing records.

For a valid but empty Team/PI, render the six cards with meaningful empty states.

Loading and errors must be distinguishable from genuinely empty data. Mutations must report errors, retain unsaved inputs where appropriate and avoid phantom rows or stale totals.

---

## 4. PI objectives

### 4.1 Domain and ownership

A PIObjective belongs to exactly one Team and one PI.

Conceptual fields:

- Stable ID.
- Team.
- PI.
- Objective text.
- Commitment: Committed or Uncommitted.
- Planned business value (BV), integer 1–10.
- Zero or more links to Features belonging to the same Team and PI.
- Audit metadata.
- Future actual BV and scorer support, without exposing actual-BV entry in F011.

Objective commitment is independent of Story/Bug commitment or Stretch designation. Do not infer one from the other.

A Feature may support multiple objectives unless clarification establishes a restriction.

An objective without Feature links is valid and does not create a synthetic Feature or Project.

Display `No feature · Platform Hygiene` as the existing design convention, not as a classification of the underlying record.

### 4.2 Card and actions

- Header totals: sum planned BV separately for committed and uncommitted objectives (e.g., 31 BV committed · 9 uncommitted).
- Rows: commitment pill, objective text, linked Feature swatches/names, planned BV and Edit objective pencil.
- Row itself is not an edit trigger.
- `+ Objective` opens the Add PI objective dialog.

The objective form uses the existing 520px dialog design:

- Required objective text.
- Commitment.
- BV selection 1–10.
- Optional multi-select Feature picker scoped to the Team/PI.

The SM records Business Owner-agreed BV. Do not introduce a Business Owner account or workflow.

Edit permits changing text, commitment, BV and Feature links.

Unlinking a Feature does not delete the Feature or objective.

Delete objective requires explicit confirmation that lists affected Feature links and leaves all Features intact.

Cancel leaves persisted state unchanged.

---

## 5. Confidence vote

### 5.1 Data and lifecycle

A ConfidenceVote is a Team/PI tally with a step discriminator reserved for F012.

In F011 write the live tally using the `draft` step and hide all step labels in the UI. Do not implement plan locking.

Store counts for integer scores 1–5 and the tally timestamp.

Saving replaces the current tally for the same Team/PI/step; previously saved tallies remain in history.

Do not attribute individual votes or comments to a person.

A VoteComment belongs to the same Team/PI/step and contains nonblank text and an optional score 1–5.

The calculation is:

```text
vote_count = sum(count[1..5])

average = sum(score * count[score]) / vote_count
```

Counts are non-negative integers.

Display the average to one decimal, out of 5.0; if no votes exist, show an unrecorded/empty state rather than 0.0 or a division error.

### 5.2 Card and dialogs

Show:

- Average confidence score.
- Total votes.
- One bar per score using the existing confidence-vote palette.
- Anonymous comments with the associated score where supplied.

**Record vote**

- Score rows from 5 (Very confident) to 1 (No confidence).
- Minus/count/plus controls.
- Live total and average.
- Explanatory note that the tally replaces the current tally but preserves history.
- Cancel and Save tally.

Do not store a per-voter record.

**+ Add comment**

- Optional score chip (select again to clear).
- Required comment.
- Cancel and Add comment.

Comments do not affect vote counts or average.

Retallying does not discard existing comments.

Earlier tallies must remain retrievable for F012; a dedicated history viewer is not required in F011 unless already supplied by shared UI.

---

## 6. Features this PI

Read the selected Team's Features assigned to the selected PI, including unscheduled Features.

Do not persist a second Feature list.

Each row shows:

- Existing roll-up status icon.
- Feature key and name.
- Feature colour.
- Derived Sprint span.
- Size in SP.

Rules:

- Use a cell per actual Sprint in the PI, including IP when present; do not hardcode five Sprints.
- Derive span from the first and last applicable scheduled child items using the F009 rules.
- Stretch is a single-Sprint designation; do not recreate slices.
- Show unscheduled Features without a fabricated Sprint span; use the existing treatment of planned SP and child membership.
- Use the existing Feature roll-up rules, not a new status formula.
- Feature row/key navigation should open the existing Feature page using established conventions.
- Changes to Feature scope, assignments, SP and workflow state appear automatically when the brief refreshes its live data.

---

## 7. Capacity card

Consume the same canonical capacity and planned-SP read services used by the Capacity Planner and Team PI Board.

The brief is a read-only presentation of live planning data, not an additional allocation editor.

The build guide identifies `getTeamPiCapacity` and `readTeamPiPlannedSp` as the existing service entry points. Verify their actual contracts in the repository during planning.

### 7.1 Development (default)

- Gauge: total planned SP / total forecast SP for the selected Team/PI.
- Show planned and forecast values with the utilization percentage.
- Category table: development categories, planned SP, budget SP and totals; over-budget values red.
- Use existing category budgets, rounding, velocity overrides, eligible membership and deduction semantics.
- Include committed, Stretch and Buffer SP according to F009; avoid double-counting.

Load bands:

| Utilization | Colour |
|---|---|
| Below 85% | Amber |
| 85–115% inclusive | Green |
| Above 115% | Red |

### 7.2 Raw

Match board 4's Raw view (prototype prop `capacityDays`): gauge and breakdown in member-days, with category, share and days for development, general work, training, leave, holidays and other applicable existing deductions.

Use the canonical capacity engine's reconciled components and denominator; do not fabricate missing breakdowns or introduce an alternative capacity formula from the screenshot.

Account for FTE, eligibility, holiday/leave overlap, overtime and deduction ordering consistently with the shipped Capacity Planner.

Display the unit and denominator clearly.

If existing engine outputs do not support the Raw breakdown, extend the shared read model rather than recomputing in the component.

The exact gross/raw gauge interpretation should be confirmed against the live capacity model (Section 14).

Sample numbers do not override canonical data.

### 7.3 Sprints

One row per PI Sprint, in chronological order:

- Sprint label, including IP where applicable.
- Development days.
- Forecast SP.
- Planned SP and load percentage/bar.
- Committed versus Stretch contribution, following the design's `36 + 8 SP` and hatched Stretch treatment.

Include Buffers using the F009 planned-SP rules and ensure visible numbers reconcile with the overall total.

Do not categorize Buffer SP as Stretch or invent slices.

Reuse the existing display treatment or provide a clear distinction where a Buffer contributes to the load.

Use the existing zero-forecast and zero-load conventions; no NaN/Infinity or false healthy status.

PI utilization is a ratio of totals, not an average of Sprint percentages.

---

## 8. Dependencies card

Show the selected Team's cross-Team relationships relevant to the selected PI, including external predecessors and the new external successors.

A relationship is relevant when the local active endpoint belongs to the selected Team/PI.

Same-Team internal dependencies are excluded from this card but remain in the dependency engine and Team PI Board.

| Direction | Meaning |
|---|---|
| In | Local work depends on another Team or outside party |
| Out | Another Team or outside party depends on local work |

Rows show:

- Direction and Kumiko arrow.
- Dependency name.
- Work item it is for.
- Other Team/provider.
- Target Sprint.
- Status.

Show one relationship per applicable internal edge or external association. Do not duplicate the external domain record.

Use F010 canonical timing and status names:

| Relationship/status | Presentation |
|---|---|
| On time | Green |
| Same Sprint | Amber |
| Late | Red, with planned Sprint |
| Not evaluable | Muted |
| Incoming external, upcoming | Upcoming or Due [date], amber |
| Incoming external, overdue | Late [date], red |
| Incoming external, arrived | Arrived, green |
| Outgoing external | On time, Same Sprint, Late or Not evaluable |

Outgoing external dependencies shall not have a Mark arrived action.

Keep plan timing and calendar-date urgency distinguishable (e.g., a date may be upcoming while the landing Sprint is too late).

The build guide proposes showing completed internal predecessors as On time. Prefer retaining the F010 planned-timing status and, if needed, identifying completion separately; completion alone does not establish that delivery occurred on time.

Confirm the intended live label (Section 14). Never rewrite historical or planned Sprint comparisons based solely on a display label.

Click the dependency name to open shared Edit dependency.

Clicking a work item ID opens that work item.

`+ Dependency` opens the shared Add dependency dialog with both sides empty, scoped to the selected briefing context (default External as drawn).

Require at least one selected endpoint to belong to the selected Team/PI; do not create irrelevant records from this page.

Retain F010 behavior for Removed items, cross-ART transfers and off-board dependencies.

The card shall not depend on tracker visibility.

---

## 9. F010 dependency alignment (first implementation slice)

### 9.1 Canonical relationships and migration

Extend the independently testable F010 dependency engine, not React Flow edge state.

ExternalDependency now supports either direction:

| Direction | Edge semantics |
|---|---|
| External predecessor | Outside party delivers to our work item |
| External successor | Outside party waits on our work item |

Store direction on the shared external record, not each association.

All its linked work items therefore have the same relationship direction.

Migrate existing external records to External predecessor; preserve IDs, associations, notes, dates, landing Sprints, statuses and existing history.

Existing internal links retain predecessor/successor semantics.

External records remain ART-scoped and reusable.

Retain F010's rule:

- Same-ART validation on association creation.
- Preserve existing associations after cross-ART item transfers without changing external ownership.
- The destination ART does not render a foreign tracker.

Removed endpoints retain links for Restore but are excluded from active views/checks; cycle validation includes retained links.

No fake internal work items, duplicate external records or Feature-level edge entities.

External endpoints never contribute to SP, capacity, progress or throughput.

### 9.2 Shared Add dependency dialog

Replace the shipped Type/Direction form with the v7.1 520px shared dialog at every existing entry point.

Both sides are independently searchable, with Swap between them.

- `Predecessor is: A work item / External`; an external Swap changes the label to `Successor is`.
- Internal search by ID/title; display key, title, Feature and Sprint.
- A selected result becomes a card; clear returns to search.
- Reuse existing work item eligibility and domain validations.
- Do not implement additional closed-Sprint rules ahead of F015.
- For External, search existing ART-scoped records first, filtered to the chosen external direction.
- Include reusable unlinked records, not merely visible trackers.
- `+ New outside need` opens the inline form:
  - What's needed (required).
  - Provider (required).
  - Contact (optional).
- Allow returning to search.
- One optional date outside both sides:
  - **Expected by** for external predecessor.
  - **Expected on** for external successor.
- Swap retains a newly entered date.
- Swapping a picked existing external record clears that selection rather than silently changing the shared record's direction.
- Selecting a reusable record fills its existing date without silently modifying other associations.
- No direct Landing Sprint or Note form fields in the v7.1 design.
- Preserve saved notes; see Section 9.4 for placement behavior.
- Internal timing conflicts are advisory and show the explanatory note.
- Reject duplicate, self, cycle-creating or otherwise invalid relationships at the domain layer.
- Disable Add until required selections and fields are valid.
- Cancel creates nothing.

Prefill rules:

| Entry point | Prefill |
|---|---|
| Work Item page/modal | Current item (as predecessor by default), cannot remove it; Swap changes its direction |
| Board card action, if present | Current work item; for External predecessor place it as successor |
| Team PI Board + New > Dependency | Nothing prefilled |
| PI brief + Dependency | Nothing prefilled, scoped to current Team/PI |
| Drawing on the board | Both endpoints in the existing Add dependency? confirmation |

### 9.3 External successor behavior

- Render directed arrows from local work item to external tracker.
- Allow Swap in tracker line-draw confirmation (supersedes F010's predecessor-only restriction).
- Evaluate local planned completion against the external landing/requirement window using the same calendar rules as F010, with the direction reversed.
- Use Expected on wherever the external successor date is shown or edited.
- Show outgoing dependencies as Out in the brief.
- Apply applicable dependency plan checks to the local work item when late.
- No incoming-style Arrived action/status for outgoing dependencies; the work item itself records work completion.
- Keep Not evaluable when timing information is missing.
- When edits or Swap affect a shared external record, apply to every linked work item.
- Show the affected items before the user saves a direction change.
- Validate the entire resulting graph, including any cycles induced by a shared tracker, atomically.
- Preserve existing arrival data across direction changes without allowing a previously Arrived flag to suppress outgoing timing checks.

The transition back to incoming is to be clarified (Section 14).

### 9.4 Landing Sprint and tracker movement

V7.1 removes Landing Sprint and Note controls from Add/Edit and proposes deriving the landing Sprint from the date, or the earliest scheduled linked work item's Sprint when no date exists.

This differs from F010's independent scheduling fields and permitted free tracker movement.

Recommended resolution (confirm in clarification):

- On creation or explicit date change, calculate landing Sprint from the date using the owning ART's actual calendar.
- Do not force dates outside available PI Sprints into the selected PI.
- With no date, initialize from the earliest eligible scheduled linked item within the owning ART; leave unscheduled if no applicable Sprint exists.
- Retain existing persisted landing Sprints and the F010 free tracker-drag behavior.
- A drag is an explicit planning override that changes landing Sprint only, including Ended Sprints.
- It does not change provider date, arrival state or work item commitments.
- No load-impact confirmation.
- Preserve this override across unrelated changes and reloads.
- Changing or clearing the date explicitly re-derives placement.
- Do not reset it on title/contact edits or simply because a record is reused.
- For undated automatically derived placement, clarify whether subsequent link/schedule changes should re-derive the earliest Sprint or only initialize it once.
- Do not conflate automatic placement with an explicit drag override.
- If the date falls outside the owning ART's scheduled calendar, do not guess a landing Sprint; retain the record and date information.
- Existing date-based timing logic remains available where applicable.

Keep the F010 tracker visibility rules:

- Linked Teams only.
- Matching PI.
- At least one active applicable local consuming/providing item.
- Unlinked records stay searchable but off-board.
- Foreign ART trackers are not rendered.
- Arrived trackers remain visible where otherwise eligible.
- No Arrived badge or status icon on trackers.

### 9.5 Shared Edit dependency dialog

Replace the external-only edit modal with the shared Edit dependency dialog (board 1.4.2).

**Internal dependencies**

- Prefilled endpoint cards.
- Clear/reselect endpoints.
- Swap.
- Timing advisory.
- Domain validation.
- Update the canonical edge transactionally.
- Preserve stable identity, metadata and related references wherever possible.

**External dependencies**

- Editable title/provider/contact.
- Shared date.
- All attached work items with unlink controls.
- Swap for the whole shared record.
- No Landing Sprint and Note controls; preserve stored notes.
- Do not introduce silent overwrites of shared data.

**Arrival**

For inbound external dependencies:

- Mark arrived.
- Reopen as upcoming.
- Arrived clears applicable dependency warnings without changing work item workflow or blocked flags.
- Reclassify on reopen.

**Navigation**

- Name-click opens Edit dependency everywhere applicable in F011.
- Work item ID opens the Work Item.
- No pencil for dependency rows.
- Board lines (internal and external) and external trackers open the same edit dialog.
- Clicking a mirror must never duplicate its underlying work item or relationship.

**Save and cancellation**

- Save applies endpoint edits, unlinking and Swap only on successful confirmation.
- Cancel discards these edits.
- Mark arrived/Reopen and Delete are explicit immediate actions per handoff.
- Prevent implicit saving of unrelated dirty edits.

**Deletion**

- Delete requires confirmation naming affected work items.
- Distinguish deletion of the entire shared external record from unlinking one association.
- Unlinking the last association leaves the reusable record off-board.

Preserve the F010 optional internal name/note and legacy external notes.

Do not erase them because the new design omits fields.

Confirm editing affordances if required.

Support the relevant F011 entry points:

- Work Item pages/modals.
- Feature detail page.
- Team PI Board.
- PI brief.

Future ART board, locked plans, reports and Compare views consume the same model when implemented; they are out of scope now.

### 9.6 Board toolbar and regression

Replace the separate + Buffer and + Work item controls with one **+ New** menu containing:

- Work item.
- Buffer.
- Dependency.

Preserve existing Work item and Buffer creation behavior, including context prefills and F009 guards.

Dependency drawing still requires:

- 75%+ zoom.
- Eight anchors.
- Snapping.
- Cancellation.
- Confirmation.

Preserve All / Selected card / None, transitive chains, warning styles and Plan Check locate actions.

Features view remains free of dependency lines and the External dependencies lane.

Internal relationships use assigned single Sprint IDs including Stretch.

Cross-ART timing uses calendar boundaries:

| Condition | Status |
|---|---|
| Predecessor end < successor start | On time |
| Predecessor end > successor end | Late |
| Overlapping windows where predecessor end <= successor end | Same Sprint |
| Unscheduled endpoint | Not evaluable |

No automatic scheduling.

Preserve:

- Read-only cross-Team mirrors.
- Off-grid dependency timing.
- F010 duplicate-work-item checkbox behavior.
- Existing glossary/visibility conventions.

External dependencies allow new associations in both directions only via valid domain operations.

---

## 10. Risks

### 10.1 Domain

A Team risk belongs to one Team and PI.

Conceptual data:

| Field | Description |
|---|---|
| ID | Stable identifier |
| Risk key | Human-facing identifier such as R-01 |
| Team | Owning Team |
| PI | Applicable PI |
| Title | Risk statement |
| Description | Additional context |
| ROAM | Risk management classification |
| Owner | Optional person |
| Due | Sprint or date |
| Plan | Mitigation plan, resolution or rationale |
| Links | Related Features, work items, dependencies and Sprints |
| Raised metadata | Creation date and available audit identity |
| Outcome | Avoided, Happened or null |
| Outcome note | Optional one-line explanation |
| History | Relevant risk changes |

Risk keys follow `R-01`, `R-02`, etc.; recommended uniqueness and monotonic numbering per Team/PI.

Reserve ART-risk series for F019.

Do not introduce ART-risk creation here.

ROAM values:

| State | Meaning |
|---|---|
| Not ROAMed | Not yet handled |
| Resolved | Risk has been resolved |
| Owned | Someone owns its follow-up |
| Accepted | Risk is accepted |
| Mitigated | Mitigation action is planned or taken |

ROAM and actual outcome are independent.

A Resolved risk is not automatically Avoided, and a Happened risk is not automatically Resolved.

### 10.2 Risks card

Show:

- Risk key/title.
- ROAM chip.
- Owner (— if none).
- Edit risk pencil.

Row itself is not clickable.

Use the established ROAM palette.

New risks default to Not ROAMed unless a state is selected at creation.

### 10.3 Raise risk and Edit risk

**Raise a risk (600px)**

- Title.
- Optional ROAM.
- Optional owner.
- Due (Sprint or date).
- Description.
- Optional plan.
- Optional links.

Require title; recommended requiredness for due/description is clarified in Section 14 rather than inventing unconfirmed ROAM validation.

Owner search is limited to eligible Team members using name, initials or role; no new permission model.

**Edit risk (720px)**

- Key/ROAM.
- Title.
- Raised metadata.
- ROAM segmented control.
- Owner picker.
- Due picker (Sprint | Date).
- Description.
- Context-sensitive plan field (Mitigation plan, Resolution or Rationale).
- Linked records.
- Outcome.
- History.

Rules:

- Sprint due selection uses Sprints from the risk's PI.
- Date is an alternative, not a second conflicting due value.
- Outcome: Avoided or Happened, nullable, with optional one-line outcome note.
- Selecting the same outcome clears it.
- Intent is to record actual outcome once PI is underway.
- F011 stores it without introducing F012 Start PI or results locking.
- Record history of ROAM, owner, due and meaningful risk changes.
- Show dates and available audit identity.
- Cancel does not persist changes.
- Save updates the live brief and linked views.

Recommended: no hard delete action for risks in F011, consistent with the handoff's proposed retention policy.

Resolve risks that have actually been resolved; do not treat Resolved as a hidden delete.

Clarify how accidental/duplicate records should be handled instead of falsifying ROAM (Section 14).

### 10.4 Risk links

Support links to:

- Features.
- Stories/Bugs.
- Applicable canonical dependency records.
- Sprints.

Links shall be scoped to the risk's Team/PI context.

Cross-Team dependency records relevant to the local Team/PI may be linked without importing unrelated records.

Use the Link items dialog:

- Search by ID/title.
- Filters All / Features / Stories / Dependencies.
- An appropriate Sprint picker or filter so the documented Sprint-link capability is accessible.
- Multi-select checkboxes.
- Done.
- Cancel.

Done commits the selection to the parent form; Cancel does not change links.

Removing chips and cancelling the parent form must not persist changes prematurely.

Prevent duplicate and dangling links.

External associations and internal edges remain canonical.

If a dependency is deleted, reconcile affected risk links and include them in the relevant impact information.

---

## 11. Feature detail integration and lifecycle reconciliation

Populate the deferred PI objective and Risks blocks in the existing Feature page's Linked section (board 5w-f).

PI objective information:

- Commitment.
- Objective text.
- BV.

Risk information:

- Risk key/title.
- ROAM state.

Navigate to the appropriate Team PI Brief or shared edit dialog using existing conventions.

Support multiple links; do not create duplicate records.

Recommended scope for risk visibility: directly Feature-linked risks; any indirect risk roll-up from child items is a separate clarification, not an inferred association.

On Feature move to another PI/Team, or valid deletion:

- Preserve objectives and risks with their original Team/PI.
- Remove now-invalid associations.
- Include affected links in existing impact confirmation.
- Commit the reconciliation atomically with the successful lifecycle operation.
- Do not delete the objective/risk or silently transfer its ownership.

Changing a Project alone does not invalidate an otherwise valid Team/PI Feature link.

Apply the same principle to other definitively invalid risk links as appropriate, maintaining F010's existing soft-Remove/Restore behavior for work items.

Do not silently destroy restorable associations.

Reconcile hard deletion and moves with existing lifecycle services, including risk link integrity.

---

## 12. Export PDF and Present (last, low priority)

The handoff lists both in F011 but provides no designed screen.

Recommended minimal implementation:

### 12.1 Export PDF

- Print-friendly report of the selected live Team/PI brief.
- Include all six cards and their relevant rows.
- Include contextual ART/Team/PI.
- Use readable page breaks.
- Avoid clipped scroll areas.
- Reuse browser print-to-PDF and existing styling where practical.
- No new paid service or reporting framework.

### 12.2 Present

- Distraction-free, read-only presentation of the same live brief.
- Clear exit/Escape action.
- No slideshow editor or separate copy of data.

### 12.3 Shared constraints

- Use the same live data and calculations.
- Do not represent exports as committed snapshots or locked records.
- A generated export is inherently a point-in-time output; it does not create a Plan Version.

Confirm whether browser printing satisfies the requested Export PDF affordance or whether an actual generated download is needed.

Build these only after the core feature passes validation.

---

## 13. Architecture and documentation

### 13.1 Existing architecture

- Use the existing Azusa application/domain/persistence conventions.
- Keep dependency logic independent of React Flow.
- Separate canonical PI artefacts from derived card read models.
- Features, capacity, statuses, dependency timing and BV totals are not independently editable summary data.
- All mutations must validate context and maintain relationship integrity.
- Coupled edits and migrations must avoid partial updates.

### 13.2 F012 compatibility

Store data with stable identity and sufficient audit/step information for future F012 snapshots and locks, without implementing the snapshot engine now.

Anonymous votes/comments must not introduce per-voter or per-comment author tracking.

### 13.3 Seed data

Use one canonical seed dataset.

Extend `npm run db:seed` with:

- PI objectives.
- Objective-Feature relationships.
- Risk states.
- Risk links.
- Risk outcomes.
- Vote tallies and comments.
- Both external dependency directions.

Samples in the prototype illustrate presentation and are not hardcoded truth.

### 13.4 UI foundations

Reuse:

- Shared pickers.
- MutationDialog.
- Glossary cards.
- Toast/error patterns.
- Chart/gauge components.

Do not add a chart framework solely for this feature.

### 13.5 Documentation

Update:

- README.
- CHANGELOG.
- Repository map.
- Data model.
- Feature checklist.
- Applicable design decisions.

Document migrations and any approved deviations from F010 or v7.1.

Agy should derive user stories, detailed requirements and tasks through the established Spec Kit workflow.

---

## 14. Clarifications and recommended decisions

These are proposed interpretations, not new approvals.

Existing implementation and accepted decisions prevail unless explicitly superseded. Do not reopen established requirements wholesale.

| ID | Area | Recommendation / decision needed |
|---|---|---|
| C1 | Scope split | F011 live brief, dependency alignment first; F012 steps, locks, snapshots/results. Confirm v7.1 proposal. |
| C2 | Landing Sprint vs tracker drag | Preserve existing manual tracker placement and independent provider date; date edits explicitly re-derive. Confirm whether undated linked-item changes re-derive automatic placement and what happens when no aligned Sprint exists. |
| C3 | External direction reversal | Shared record direction; outgoing never shows Arrived. Confirm status on converting an arrived incoming record to outgoing and back. Recommend reopen as Upcoming when returning to incoming, preserving historical arrival rather than silently treating a reversed delivery as received. |
| C4 | Finished internal predecessor | Guide proposes On time; prefer keeping the F010 planned-timing result as the canonical comparison and, if desired, showing completed state separately. Confirm desired live label to avoid implying historical delivery was on time without evidence. |
| C5 | Objectives/risks ownership and links | Risk keys per Team/PI; Feature links scoped to Team/PI and retained parent artefacts on moves/deletes. Confirm multiple objectives per Feature, and direct-only vs indirect risk display. |
| C6 | Risk creation and deletion | Title required; confirm due/description requiredness and any ROAM-dependent validation. No hard delete by default per guide; clarify handling of erroneous/duplicate risks without misusing Resolved. |
| C7 | Capacity Raw and empty values | Define gross denominator and reconciled categories using the shipped capacity model, not inconsistent prototype numbers; confirm how Buffer contributions and zero forecast display. |
| C8 | Export/Present | Implement last with minimal browser-print and read-only presentation. Confirm whether direct PDF download is required. |
| C9 | Dependency label/note editing | Preserve legacy values even when omitted by design; clarify access to editing previously supported name/note fields, rather than silently removing saved data. |

---

## 15. Acceptance criteria

| ID | Acceptance criterion |
|---|---|
| AC-01 | /pi-brief loads the selected Team/PI and six live cards, with valid context, loading, empty and error states. |
| AC-02 | F011 contains no plan locks, results, commitment or comparison workflow. |
| AC-03 | Users create, edit and confirm-delete objectives; BV is integer 1–10 and commitment is independent of work items. |
| AC-04 | Objective Feature links support zero or multiple eligible Features; BV totals update correctly. |
| AC-05 | Confidence vote controls validate counts, calculate live weighted average and persist replacement tally with prior tally history. |
| AC-06 | Votes/comments are anonymous; optional score comments do not change tally. No-vote state is not 0.0. |
| AC-07 | Features card uses canonical Feature data, roll-up and actual PI Sprint count; unscheduled Features have no fabricated span. |
| AC-08 | Development, Raw and Sprints capacity views reconcile with existing planner/board services and handle zero denominators. |
| AC-09 | Stretch and Buffer contributions follow F009, with no multi-Sprint slices or double-counting. |
| AC-10 | Dependency card derives relevant In/Out relations from F010 and its extension, excluding same-Team internal links and Removed endpoints. |
| AC-11 | One shared Add dependency dialog works from applicable entry points, with search, correct prefill, Swap, reuse and validation. |
| AC-12 | External successors are supported through persisted shared direction, appropriate arrows, timing/status and outward rows. |
| AC-13 | Existing external records migrate as incoming with their identities, links and saved data intact. |
| AC-14 | External reuse is ART-scoped; grandfathered cross-ART links remain valid after work item transfer. |
| AC-15 | Shared Edit dependency supports both relationship kinds, atomic edits, validation, unlink and confirmed deletion. |
| AC-16 | Names/lines/trackers open Edit; work item IDs navigate to the source work item. |
| AC-17 | Incoming arrival/reopen updates relevant checks without affecting workflow, blocked flags or capacity. No tracker Arrived badge. |
| AC-18 | Landing Sprint and provider date follow the clarified derivation/override rules without silent data loss. |
| AC-19 | + New menu offers Work item, Buffer and Dependency; existing creation and board behavior remain intact. |
| AC-20 | Domain evaluation and persistence do not depend on React Flow or a rendered tracker. |
| AC-21 | Team risks persist with ROAM, owner, due, description, plan, linked records, history and independently recorded outcome. |
| AC-22 | Risk raise/edit/link dialogs follow v7.1, including cancel/validation and Team/PI scoping; ART risks are not shown. |
| AC-23 | Feature page shows applicable objectives and risks using canonical records. |
| AC-24 | Moves/deletes reconcile invalid links without deleting parent artefacts or creating dangling references. |
| AC-25 | Context changes, reloads, mutation failures and repeated actions maintain data integrity and live totals. |
| AC-26 | Export PDF and Present are delivered as final slices with the agreed minimal scope; outputs are not plan versions. |
| AC-27 | Existing F001–F010 regression tests pass or are deliberately updated for approved v7.1 changes; documentation and seed data are current. |

---

## 16. Testing and UAT guidance

### 16.1 Domain and integration

**PI objectives**

- Committed BV totals: [10, 8, 7, 6] = 31.
- Uncommitted BV totals: [5, 4] = 9.
- Empty objectives = 0 BV.
- Multiple linked Features.
- Objectives without linked Features.
- Commitment independence from work item designation.
- Feature move/delete reconciliation.

**Confidence vote**

- Confidence counts [0, 0, 2, 5, 1] produce 8 votes and rounded average 3.9.
- No votes.
- Invalid counts.
- Repeated saves and history.
- Independent comments.
- Team/PI isolation.

**Capacity**

- Planned/forecast example: 242/265 = 91.3%.
- Sprint 36 + 8 SP against 51 forecast = approximately 86%.
- Sprint 38/53 = approximately 72%.
- Threshold boundaries (85%, 115%).
- No forecast.
- Buffers.
- Velocity overrides.
- Rounding with the actual capacity services.

**Features**

- Feature spans for PIs with other than five Sprints.
- Features with no scheduled children.
- Roll-up consistency with existing Feature services.

**Dependencies**

- External direction migration.
- Shared-record usage.
- Swapping.
- Date handling.
- Manual/automatic tracker placement.
- Incoming/outgoing timing.
- Arrived/reopen.
- Linked/unlinked visibility.
- Duplicate/self/cycle checks.
- Removed/Restore.
- Cross-ART transfer.
- Out-of-grid/unscheduled dependency scenarios.
- Endpoint editing and deletion with risk links.

**Risks**

- Risk key scope.
- ROAM transitions.
- Owner/due validation.
- Links.
- Outcome independence.
- History.
- Feature move/delete reconciliation.

**Integrity**

- Transaction rollback on multi-link updates.
- No phantom records on cancelled dialogs or failed saves.

### 16.2 UI/UAT

Use board 4, 4.3, 4b/4c/4d, 1.4/1.4.1/1.4.2 and 5w-f.

Validate:

- Live card contents and layout without F012 controls.
- All form states and entry points.
- Board drawing and visibility.
- Scrolling and narrow widths.
- Loading/error feedback.
- Keyboard access.
- Persistence after reload.
- Print/presentation readability for long lists.

### 16.3 Regression

Run existing F009/F010 tests with approved differences explicitly accounted for.

Do not treat static prototype numbers or screenshot-only interactions as a substitute for domain tests.

---

## 17. Design references

| Source | Content |
|---|---|
| `docs/azusa-f011-team-pi-brief.md` | F011 build guide, scope split and questions |
| `AZUSA_HANDOFF_v7.1.md` §7.5 | PI artefacts |
| §7.8.4 | F010-to-v7.1 dependency delta |
| §13.1.2, §13.1.9–11 | Board toolbar, trackers, drawing, checks |
| §13.4.1–7, §13.4.10 | Live Team PI Brief and dialogs |
| §13.10.5 | Feature Linked blocks |
| §13.18 | Shared Add/Edit dependency and PI Brief dialogs |
| §13.4.8–9, §11.4 | F012 boundary; not F011 implementation |
| `PIBrief.dc.html` | Live brief |
| `PIBriefDialogs.dc.html` | Brief dialogs |
| `04-team-pi-brief.png` | Main page (exclude step bar) |
| `04.3-team-pi-brief-dialogs.png` | Dialogs (exclude locks) |
| `04b-team-pi-brief-risk-dialog.png` | Risk dialog |
| `04c-team-pi-brief-vote-dialog.png` | Confidence vote dialog |
| `04d-team-pi-brief-capacity-sprints.png` | Capacity Sprints view |
| `01.4-team-pi-board-add-buffer-dependency.png` | New dependency workflow |
| `01.4.1-add-dependency-external.png` | External dependency states |
| `01.4.2-edit-dependency.png` | Edit dependency |
| `05w-f-work-item-feature.png` | Feature linked sections |
| `DESIGN.md` | Design tokens, ROAM and confidence palette |

---

## 18. Definition of done

F011 is complete when:

- The live Team PI Brief is usable for end-to-end PI Planning.
- All six cards are functional.
- Entered artefacts persist.
- Derived cards reconcile with existing planning services.
- The approved shared dependency redesign operates across its entry points without regressing F010.
- External successors are supported.
- Feature links and risk history/outcome are maintained.
- The agreed low-priority export/presentation slices are completed.
- Automated tests and UAT pass.
- Seed data and documentation are updated.

F012 can then build plan versions, immutable locks, PI Commitment and results on top of the persisted artefacts without rebuilding the live brief or creating parallel sources of truth.