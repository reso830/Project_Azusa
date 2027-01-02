# AZUSA — F012: Plan Versioning & PI Commitment

| Field | Details |
|---|---|
| Feature ID | F012 |
| Milestone | M1 — Team PI Planning (final feature) |
| Version | 0.1 |
| Status | Feature brief for specification and clarification |
| Date | 2027-01-02 |
| Baseline | Azusa 0.14.0 (F001–F011 accepted, per handoff) |
| Prerequisites | F009, F010, F011 |
| Design reference | Claude Design — Azusa Handoff v8.0 |
| Next feature | F013 — Sprint Planning & Start Sprint |

---

## 1. Objective

Complete PI planning by allowing a Team to save, inspect, compare and safely restore its plan, lock its Draft and Final plans, and record official PI Commitments when the ART starts the PI.

Extend the F011 Team PI Brief into the Draft plan, Final plan and PI results workflow.

**Versioning is not commitment.**

The live plan is always persisted. Saving a version captures a planning snapshot; locking a planning step captures a protected snapshot; Start PI records the official commitment.

Sprint commitments, execution history and actuals are independent.

---

## 2. Scope

### 2.1 In scope

- Complete Team/PI planning snapshots, version metadata and current-plan base tracking.
- Current plan chip and version menu.
- Save as new version.
- Replace an existing numbered version.
- Edit version note.
- Delete eligible versions.
- Open versions read-only.
- Restore and Undo.
- Compare plan versions across Work items, Objectives, Risks, Dependencies and Capacity.
- Draft and Final plan locks.
- Changes since draft.
- Independent confidence votes and comment editing/deletion.
- ART-level Start PI and immutable per-Team PI Commitments.
- PI Commitment portion of the existing work item Commitment trail.
- Live PI results view and future-compatible closed-PI read models.
- Empty Team PI Board and Brief states.
- Read-only closed-PI board states.
- Canonical seed fixtures, glossary entries and documentation.

### 2.2 Out of scope

- Close PI mutation, force-closing the IP Sprint, applying PI carry-over and advancing the current PI.
  - Recommended: schedule Close PI after F015, since Sprint closure is a prerequisite.
- Start Sprint and Sprint Commitments (F013).
- Execution workflow (F014).
- Sprint Close, Actuals and carry-over decisions (F015).
- Metrics engine and dashboards (F016–F018).
- ART PI report (F018).
- Full ART Program Board and ART risks (F019).
- RBAC enforcement. Preserve future governance semantics; no new authentication.
- Export PDF and Present, both previously deferred as very-low-priority capabilities.
- Estimation and Retrospectives.
- Visual board-diff overlays.

F012 does not implement a PI results lock.

V8.0 explicitly removes it; results become final through the future Close PI operation.

---

## 3. Domain and persistence

### 3.1 Separation of concepts

| Concept | Required behavior |
|---|---|
| Live plan | Canonical mutable Team/PI planning state; edits persist immediately |
| PlanVersion | Complete point-in-time planning snapshot; Draft, Final or numbered vN |
| Base version | Last version locked, saved or restored for this Team/PI |
| PlanLock | Permanent Draft or Final lock referencing its protected snapshot |
| PICommitment | Immutable official reference to the Team's locked Final version at Start PI |
| SprintCommitment / Actuals | Separate lifecycle records, not implemented by F012 |
| PI results | Live scoring against Final until Close PI; future final result read model |

### 3.2 PlanVersion metadata

A PlanVersion shall have:

- Stable identity.
- Team.
- PI.
- Version kind.
- Monotonic saved-version number, where applicable.
- Optional note, limited to 40 characters.
- Creation and audit metadata.
- Deletion marker.

Draft and Final shall occur at most once per Team/PI.

Numbered versions shall never reuse deleted numbers.

### 3.3 Snapshot contents

Capture a complete, self-contained planning state:

- Projects, Features, Stories, Bugs and Buffers relevant to the selected plan.
- Stable IDs and display metadata.
- Sprint assignments.
- Story Points.
- Commitment and Stretch designation.
- Applicable estimates and status at capture.
- Board placements and lane layouts.
- Internal and external dependency records and associations.
- Dependency direction, timing/status inputs and relevant external/cross-Team display data.
- Capacity assumptions and resolved values:
  - Member/Sprint totals.
  - FTE.
  - Deductions.
  - Velocity.
  - Category allocations and budgets.
  - Forecast SP.
  - Planned SP.
- PI objectives, business value and Feature associations.
- Risks, ROAM, owners, due dates, links and outcomes as captured.
- Confidence tallies and comments for the applicable planning step.
- Relevant milestones where supported by the existing application.

Use existing canonical services at capture.

Store enough data to render historical views without reading mutable current labels, assignments, capacity, dependency timing or workflow state.

Capture cross-Team and provider context without granting ownership of their records.

Snapshot layout, but do not count it as a comparison change.

### 3.4 Storage architecture

Prefer queryable snapshot rows keyed by version identity/revision, rather than one opaque JSON blob.

The exact physical schema shall be finalized during `/speckit.plan`.

Protect Draft/Final content and PI Commitments against all mutation paths.

Saved vN may be explicitly replaced under Section 4. Implement this as an atomic replacement of its snapshot payload, not mutation of other versions.

Note metadata may change without changing captured content.

Use existing optimistic mutation versions and transaction boundaries.

A snapshot must represent a consistent Team/PI plan at one capture point.

A failure must not leave partial snapshots, locks, commitments or base pointers.

Do not restore or overwrite:

- StateChange history.
- Actuals.
- Sprint Commitments.
- Historical PI Commitments.

---

## 4. Current plan and version management

### 4.1 Current plan chip

Implement the version chip on `/pi-board` and the grouped menu from boards 11.1–11.3.

| State | Chip |
|---|---|
| Live plan, unchanged | Current plan |
| Live plan, changed | Current plan · N changes |
| Viewing historical version | Lock icon and version name |
| Closed PI | At PI close |

The count shall equal the shared comparison engine's total change rows across the five tabs.

Update the count when the plan changes rather than maintaining independent record flags.

The base is set by a successful save, lock or restore.

No base means no comparison count; the first numbered save creates v1.

There is no unsaved-plan concept. Closing Azusa preserves all live edits.

### 4.2 Version menu

Group versions into:

**Live**

- Current plan.

**PI Planning**

- Final.
- Draft.

**Saved**

- Numbered versions, newest first.
- Optional note.
- Timestamp.

The menu header shows:

- Same as [base]; or
- N changes since [base] · Compare.

### 4.3 Save actions

| Base/state | Available actions |
|---|---|
| No version | Save as new version |
| Draft or Final | Save as new version only |
| Numbered vN | Save to vN or Save as new version |
| No tracked changes | Disable Save; explain no changes since base |
| Viewing a saved version | Return to Current plan to save |
| Closed PI | No Save, Restore or Delete |

### 4.4 Save as new version

Create the next unused monotonic version number.

The dialog shall include:

- Version name.
- Optional note, up to 40 characters.
- Explanation that the complete current plan will be captured.
- Cancel.
- Save.

Update the live plan's base to the newly saved version.

Saving shall not create a PI Commitment or Sprint Commitment.

### 4.5 Save to existing version

An existing numbered base version may be replaced with the current plan.

Require explicit confirmation explaining that replacement is irreversible.

Actions:

- Cancel.
- Save as new version.
- Replace vN.

Replacement keeps the version number but captures the current plan anew.

Draft and Final cannot be overwritten.

### 4.6 Version management

Version row actions:

- Open.
- Compare with current.
- Restore.
- Edit note.
- Delete.

Notes are editable up to 40 characters, including Draft/Final before PI closure.

Delete a numbered version only after confirmation.

Use a tombstone and do not change live data or another snapshot.

If deleting the base, fall back to the next older surviving version, or no base.

Never delete Draft or Final.

Do not impose an arbitrary version-count limit. The menu shall support scrolling.

Show success toasts and recoverable save errors.

Keep prior state after a failed write.

Use existing design dialogs, tooltips and error conventions.

---

## 5. Viewing a historical plan

Opening a version shows its own saved Team PI Board and banner:

Viewing [version] · timestamp · note · Read-only

Available actions:

- Compare with current.
- Restore…
- Back to current plan.

### 5.1 Historical rendering

Render captured:

- Cards.
- Feature spans.
- Capacity headers.
- Trackers.
- Dependency lines.
- Card positions.
- Lane layouts.

Do not substitute the current plan's data.

### 5.2 Interaction

Allow:

- Pan and zoom.
- Lines controls.
- Filters.
- Legend.
- Read-only detail dialogs.

Disable:

- Card movement.
- Dependency drawing.
- Creation.
- Editing.
- Other plan mutations.

Do not let a historical dialog escape into a writable live record.

Deleted source items remain visible from snapshot data. Where the comparison design specifies plain text, do not open a deleted live item.

Context changes must preserve correct Team/PI scope.

Returning to Current plan does not alter the live plan.

---

## 6. Restore and Undo

Restore is a guarded replan, not database rollback.

A version may be opened/restored regardless of whether it is Draft, Final or vN.

The source snapshot remains unchanged.

### 6.1 Restore workflow

1. Compute an impact preview against the current plan.
2. List items moved, restored, moved to backlog, re-estimated or redesignated.
3. List protected/skipped changes and affected capacity warnings.
4. Obtain confirmation.
5. Automatically save the pre-restore live plan as the next numbered version.
6. Apply eligible changes transactionally using existing scheduling/lifecycle services.
7. Set base to the restored source version.
8. Keep protected or unrestorable differences visible in N changes.
9. Show the safety version and Undo.

### 6.2 Restore restrictions

Only unstarted Sprints may change.

Protect:

- Started Sprints.
- Ended or closed Sprints.
- Done/Closed work.
- Cross-Team dependencies.
- Existing commitments.
- Actuals and execution history.

Do not move an item into a protected Sprint or change protected commitments/actuals.

Respect F008 guards and single-Sprint Stretch semantics.

Restore eligible post-version items to the Team backlog, not deletion.

Restore Removed items that still exist and remain eligible.

Skip:

- Hard-deleted items.
- Items transferred out of the Team.
- Items whose required Feature moved to another PI.
- Items whose required Feature was deleted.
- Any other item that cannot be restored without violating existing domain rules.

Explain skipped items in the preview.

Never resurrect deleted IDs or move another Team's work.

### 6.3 Restore scope

Restore estimates, designations, assignment and applicable layout for eligible local work.

Recommended scope for first implementation:

- Restore local unstarted-Sprint planning changes.
- Restore eligible item placements.
- Report non-restored objective, risk, vote, capacity and shared dependency differences instead of overwriting broader configuration or execution facts.

Clarify whether local dependency edges and unstarted-Sprint-specific capacity inputs should also be restorable.

Snapshot completeness does not imply that every captured field is safe to restore.

### 6.4 Undo

Undo re-applies the safety snapshot using the same guards.

If live state changed since Restore, re-preview or reject stale Undo.

Do not silently discard subsequent edits.

Cancel and failed restore leave live state unchanged.

Create the safety snapshot and apply restore atomically.

Disable Restore and Undo for closed PIs.

---

## 7. Compare plan versions

### 7.1 Shared comparison engine

Use a shared domain comparison engine independent of React Flow and the UI.

Compare any two distinct versions in the same Team/PI, including Current plan.

For a closed PI, Current plan becomes At PI close.

### 7.2 Comparison controls

Use From and To version pickers grouped as in the version menu.

Support:

- From version.
- To version.
- Swap.
- Navigation back to Team PI Board.

Disable the option already selected on the other side.

Default comparison:

- Final → Current plan, when Final exists.
- Otherwise, recommended fallback is Draft or latest saved version → Current plan.

The chip's Compare action uses base → Current plan.

If no historical version exists, show the empty comparison state.

### 7.3 Planning summary

Show per-Sprint:

- Planned SP for each version.
- Forecast SP for each version.
- Load percentage for each version.
- Committed/Buffer contribution.
- Hatched Stretch contribution.
- Planned SP change.
- Capacity change.
- Load change in percentage points.

Each side uses its own captured capacity.

Reuse F011 Buffer treatment and load bands.

Unset or zero forecast shows —.

Aggregate totals must reconcile with the canonical services.

### 7.4 Comparison tabs

| Tab | Change kinds (v8.0) | Context column |
|---|---|---|
| Work items | Moved, Added, Removed, Re-estimated, Commitment | Feature |
| Objectives | Added, Removed, Business value, Commitment | Feature |
| Risks | Added, Removed, ROAM, Owner | Owner |
| Dependencies | Added, Removed, Expected date | Needed by |
| Capacity | Forecast: one row per Sprint with changed forecast | Dev days From → To |

Match records by stable ID, not name or display position.

Each row shows:

- Change kind.
- Record name.
- Context.
- From value.
- To value.

Each tab provides filter chips and counts.

Recommended:

- Separate rows for each distinct tracked kind on one record.
- No double-counted field changes for Added or Removed records.
- A dependency whose endpoints or direction change must be detected; represent it as Removed + Added.

Clarify whether additional tracked fields count toward the full comparison:

- Risk due date.
- Dependency target or status.
- Editable labels.
- Feature membership.
- Other planning-relevant fields.

Use one comparison engine with explicit field sets for Compare and draft tinting.

Layout and category budget changes never count in Compare.

Clarify whether an explicit layout-only save is permitted when the tracked-change count is zero.

### 7.5 Opening comparison rows

Click record names to open the applicable existing dialog in place.

When To is Current plan and the record is editable under existing rules:

- The dialog may edit the live record.
- Saving refreshes the comparison.

Otherwise:

- Use captured read-only values.
- Include removed records from the historical snapshot.
- Do not permit edits to the historical version.

A hard-deleted work item name is plain text.

Dependencies involving another Team are read-only in Compare.

Capacity rows open the Capacity Planner with appropriate context.

A historical comparison must not falsely present live capacity as the captured value.

No separate comparison record is persisted.

---

## 8. Team PI Brief steps and plan locks

Reuse the F011 six-card live brief at `/pi-brief`.

Add the step bar, glossary info card and step-specific controls.

### 8.1 Steps

| Step | Availability | Source |
|---|---|---|
| Draft plan | Always | Live until locked; then Draft snapshot |
| Final plan | Once Draft is locked | Live until locked; then Final snapshot |
| PI results | IP Sprint, once Final is locked | Live against Final; final after future Close PI |

### 8.2 Lock behavior

Draft and Final locks shall be:

- Explicit.
- Irreversible.
- At most once per Team/PI.
- Backed by protected PlanVersion snapshots.

The lock modal states what will be captured and the consequences.

An empty or incomplete plan is valid.

List missing:

- Objectives.
- Features.
- Dependencies.
- Risks.
- Votes.

Allow Lock anyway.

Plan checks remain advisory.

Cancel writes nothing.

### 8.3 Draft lock

Draft lock:

- Captures the Draft snapshot.
- Creates its permanent lock.
- Updates the plan base.
- Advances to Final planning.

Editing continues against the live plan, not the Draft snapshot.

### 8.4 Final lock

Final lock:

- Captures the Final snapshot.
- Creates its permanent lock.
- Updates the plan base.
- Ends editing the plan from the Brief.

Final lock does not itself create an official PI Commitment.

Preserve existing local single-user operation. Later, only SM/RTE may lock.

After Final lock, snapshots remain read-only.

Risks may continue to be maintained in a clearly live context, never by mutating the locked snapshot.

Clarify the risk-edit entry point while the Results step is unavailable.

Future Sprint planning is the normal post-lock replan surface.

F012 version management and guarded Restore remain available for eligible unstarted work.

### 8.5 Confidence votes and comments

F011 already stores the step and retains previous tally history.

Keep Draft and Final tallies/comments distinct.

Do not copy a Draft vote as a Final vote.

Reuse:

- Step subtitle.
- Existing 1–5 tally controls.
- Anonymous data.
- Weighted average.
- Empty state.

Add:

- Edit comment.
- Confirmed Delete comment.

Comment mutations shall not affect tallies.

Locked-step comments cannot change.

Do not introduce voter identity or comment author tracking.

### 8.6 Empty brief

Keep card titles, actions and meaningful empty states.

- No objectives yet.
- No features planned yet, with link to Team PI Board.
- No dependencies yet.
- No risks yet.
- Confidence vote: — / 0 votes.
- Capacity: 0 planned against available forecast.

### 8.7 Changes since draft

After Draft lock and before Final lock, compare live plan against Draft by stable ID.

Tracked fields per Handoff §11.4.2:

- ROAM.
- Owner.
- Due.
- BV.
- Commitment.
- Sprint.
- SP.
- Stretch.
- Dependency status.
- Dependency target.
- Added or removed records.

Do not track layout changes.

On Draft → Final:

- Highlight new rows green.
- Highlight changed rows amber.
- Highlight the Removed group heading light red.
- Hold approximately 2 seconds, then fade over approximately 3 seconds.
- Support reduced-motion preferences.

Do not display persistent change dots.

Removed since draft (N) is collapsed by default, with struck-through rows and audit details where available.

Replay via N changes since draft.

The replay control does not navigate to Compare.

Draft remains read-only.

After Final lock, preserve the captured Draft-to-Final relationship.

Do not introduce a live changes-since-final tint.

---

## 9. Start PI and official commitments

### 9.1 Entry point and ownership

Start PI is an ART-level, one-time action.

Future authorized roles:

- Admin.
- RTE.

F019 owns the full ART Program Board.

F012 must provide the functional Start PI review from the existing ART context/placeholder, or a minimal ART-level entry point agreed during specification.

Do not implement the full ART Program Board early.

### 9.2 Start PI review

Follow board 2.1.

Show:

- ART.
- PI dates.
- All participating Teams.
- Final plan lock status.
- Planned SP.
- Forecast SP.
- Load.
- Advisory plan issues.
- Review action.

For Teams whose Final plan is locked, use the captured Final data.

For unlocked Teams, use the live candidate data.

Warnings do not block Start PI.

Invalid lifecycle state or stale data does.

Do not start another PI while the previous PI is running.

### 9.3 Start PI transaction

On confirmation, atomically:

- For each participating Team with Final locked, keep its original snapshot and lock time.
- For each unlocked Team, capture and lock its Final plan at Start PI.
- Record exactly one immutable PICommitment per participating Team, referencing its Final snapshot.
- Mark the ART's PI as started.
- Record the event timestamp.

Do not create:

- A numbered vN.
- A SprintCommitment.
- Sprint actuals.

The first Sprint's scheduled date is informational.

Explicit Start Sprint remains F013.

Show PI started status and a toast with the number of PI Commitments recorded.

Repeated requests cannot create duplicate commitments.

### 9.4 Missing Draft and stale review

Clarify what happens to an unlocked/missing Draft when Start PI forces Final.

Recommendation:

- Do not fabricate a Draft.
- Do not block Start PI merely because Draft was not locked.
- Display Draft not captured and Final locked by Start PI.
- Preserve any existing Draft.

The review must not silently commit materially different data if the plan changes between preview and confirmation.

Require a refreshed confirmation when necessary.

### 9.5 Commitment trail

Expose the PI Commitment portion of the existing work item Commitment trail using snapshot identity.

An item added after Start PI displays — for its PI Commitment, not 0.

Historical committed SP survives:

- Re-estimation.
- Removal.
- Transfer.

Sprint and Actual columns remain absent/unavailable until their owning features supply records.

Do not implement a visual ghost overlay or separate metrics engine.

---

## 10. Live PI results

### 10.1 Availability and lifecycle

V8.0 supersedes the previous design's results lock.

Open Results in the IP Sprint once Final is locked, based on existing PI/Sprint calendar and lifecycle context.

Clarify:

- Configurations without an IP Sprint.
- Whether Results access uses scheduled or effective IP start.

Recommendation: use the scheduled IP window for F012 until F013 is available.

Keep Results accessible once reached.

PI Results remains live until the future Close PI operation.

No Lock results button, dialog or F012 finalization mutation.

### 10.2 Results cards

| Card | Behavior |
|---|---|
| PI objectives | Planned BV and editable Actual BV per Final objective |
| PI predictability | Live ratio of all scored actual BV to planned BV of committed Final objectives |
| Features | Final planned SP vs delivered SP; include all Final Features even if moved/removed; added Features show Planned — and Added |
| Carry-over | Unfinished items and their decisions; read-only, Not decided until F015 supplies decisions |
| Dependencies | Delivered Sprint/outcome when evidence exists; otherwise pending or unavailable |
| Risks | Live ROAM and Avoided/Happened/No outcome yet; edit risk while PI open |

### 10.3 PI objective scoring

Proposed Actual BV range:

- Integer 0–10.
- Nullable until scored.

Source planned BV, objective identity and commitment from Final, not mutable objectives.

Preserve scores independently of the snapshot.

Confirm how new post-Final objectives, unscored objectives and zero committed BV are represented.

Recommended:

- Do not add post-Final objectives to baseline scoring.
- Label partial scores.
- Display — for a zero denominator.
- Do not falsely count unscored objectives as achieved.

### 10.4 PI predictability

Formula:

    PI Predictability =
        Sum of Actual BV of all Final objectives
        / Sum of Planned BV of committed Final objectives
        × 100

Include committed and uncommitted Actual BV in the numerator.

Include only committed Planned BV in the denominator.

Gauge:

| Range | Colour |
|---|---|
| Below 85% | Red |
| 85–115% inclusive | Green |
| Above 115% | Amber |

Gauge scale: 0–150%.

Display the actual value even when it exceeds the gauge scale.

Example:

    Committed planned BV = 31
    Committed actual BV = 27
    Uncommitted actual BV = 7
    Total actual BV = 34
    PI Predictability = 34 / 31 = 110% (rounded)

### 10.5 Features delivery results

Use Final as the planned baseline.

Keep every planned Feature in the result, even if its current Feature moved or was removed.

Distinguish Features added after PI start.

Do not use current estimate as finalized actual SP.

Use available execution facts and indicate provisional or unavailable data until F013–F015 produce authoritative Sprint and Actual records.

### 10.6 Carry-over

Read-only.

Unfinished work item records shall show applicable recorded decisions:

- Next PI.
- Backlog.
- Remove.
- Not decided.

F015 owns the IP Sprint closure workflow that records these decisions.

The future Close PI operation applies them.

F012 shall not allow editing or executing carry-over decisions.

### 10.7 Dependencies and risks

Show delivered Sprint and dependency outcome when supported by genuine execution evidence.

Do not infer delivered-on-time solely from Done.

Allow live risk outcomes to be recorded:

- Avoided.
- Happened.
- No outcome yet.

Do not force outcomes to be entered to view Results.

A missing outcome is not a finalized outcome.

### 10.8 Future closure compatibility

Closed PI historical results shall consume a future immutable close-state read model.

Do not implement:

- Carry-over execution.
- Force-closing an IP Sprint.
- Close PI.
- Finalized metrics generation.

The current PI must not count as a closed PI in Dashboard metrics.

---

## 11. Empty and closed PI states

### 11.1 Empty Team PI Board

Keep:

- Sprint grid.
- Sprint headers.
- Lanes.
- Capacity headers.
- Drop targets.

Display a small centred overlay:

Nothing planned yet · Team backlog

Disable Lines and zoom when nothing can be acted on.

Hide empty plan checks.

Recommendation: retain version access for existing versions and a path to save an empty plan.

The handoff hides the chip on an empty board; clarify this behavior.

Do not prevent valid creation or drops.

### 11.2 Closed PI

Display:

- PI closed date.
- At PI close.
- CLOSED Sprint state.

Hide:

- Creation controls.
- Plan checks.

Disable:

- Editing.
- Dragging.
- Dependency drawing.
- Saving.
- Deleting versions.
- Restore.

Keep:

- Historical version opening.
- Compare.
- Read-only navigation.

Historical board data shall use the at-close state, not live work items after transfer.

Unfinished cards show Not done and the carry-over destination strip from the recorded decision.

Do not store duplicate destination data.

A closed-board card may navigate to its current work item as designed, with an explicit distinction from historical snapshot details.

F012 consumes closed-state fixtures and read models.

Actual Close PI creation and final capture are deferred.

---

## 12. Architecture, tests and documentation

### 12.1 Architecture

Reuse F009–F011 canonical services:

- `getTeamPiCapacity`.
- `readTeamPiPlannedSp`.
- Dependency read models.
- PI Brief read models.
- Existing scheduling and lifecycle services.

Confirm repository contracts during technical planning.

Do not create competing calculations.

Keep independently testable:

- Snapshot capture.
- Comparison.
- Restore.
- Lifecycle operations.
- Commitment handling.

React Flow remains a presentation consumer.

Use existing:

- MutationDialog.
- Pickers.
- Optimistic writes.
- Toasts.
- Glossary.
- Design tokens.

Handle context isolation, loading, errors and narrow desktop widths.

No new mobile design.

Add glossary entries:

- Draft plan.
- Final plan.
- PI results.
- Plan Comparison.

### 12.2 Canonical seed data

Extend the canonical seed with:

- Draft snapshot.
- Final snapshot.
- v1.
- v2.
- PI Commitment.
- Closed-state fixtures.
- Representative differences and protected restore scenarios.

### 12.3 Testing requirements

**Capacity reconciliation**

- Final 59/51 SP → 116%, red.
- Current 44/47 SP → 94%, green.
- PI totals 244/265 → 245/261.
- Planned SP change +1.
- Forecast SP change −4.
- Compare forecast 51 → 47 with dev days 32 → 29.
- Zero/unset forecast.

**Version management**

- Base count equals comparison.
- No layout differences counted.
- Save.
- Overwrite.
- Delete.
- Monotonic numbering.
- Base fallback.
- Historical data unchanged by live edits.

**Restore**

- Impact preview.
- Started/Ended/Done protection.
- Cross-Team protection.
- Missing Feature skip.
- Backlog and Removed reconciliation.
- Capacity warnings.
- Automatic safety snapshot.
- Stale Undo.

**Plan locks and brief**

- Lock anyway.
- Repeated lock rejection.
- Separate anonymous votes and comments.
- Locked comment protection.
- Draft tint.
- Reduced-motion behavior.

**Start PI**

- Mixed locked/unlocked Teams.
- No numbered version created.
- Concurrent or stale review.
- Atomic failure.
- Duplicate request.
- Commitment stability after replanning.
- No Sprint Commitment created.

**PI results**

- PI predictability 34/31 = 110%, rounded.
- Empty and unscored objectives.
- Zero denominator.
- Removed and added Features.
- Pending Actual or carry-over decision states.

**Regression**

- Closed and empty board/brief.
- Historical navigation.
- Keyboard access.
- F001–F011 existing automated tests.

### 12.4 Documentation

Update:

- README.
- CHANGELOG.
- Repository map.
- Data model.
- Feature checklist.
- Migrations.
- Applicable design deviations.

Agy shall derive detailed user stories, requirements, implementation plan and tasks through the established Spec Kit workflow.

Do not prescribe the physical schema in the feature brief.

---

## 13. Clarifications for specification

The following recommendations are not yet approved product decisions.

Resolve during `/speckit.specify` or `/speckit.clarify`.

| ID | Decision | Recommended |
|---|---|---|
| C1 | Close PI scope | Defer to after F015; F012 delivers live Results and closed-state consumers only |
| C2 | Restore scope and base | Eligible local unstarted work/layout; preserve shared and execution facts; disclose other differences; source becomes base; safety snapshot is new vN |
| C3 | Start PI entry and missing Draft | Minimal ART-level entry; auto-lock Final only, no fabricated Draft or Sprint start; require fresh review if data changes |
| C4 | Diff semantics | One row per tracked kind; endpoint/direction change as Removed + Added; explicitly settle additional tracked fields and layout-only saving |
| C5 | Locked-plan/live risk editing | Locked views immutable; expose live risk maintenance without editing historical content |
| C6 | PI Results scoring and incomplete execution | Actual BV 0–10 nullable; Final objective universe; clearly provisional data; no fabricated actual SP; resolve IP availability and unscored aggregation |
| C7 | Empty board/version access | Keep existing versions accessible even if board empty; allow first save via version control |
| C8 | Saved-version governance | Unlimited numbered versions; notes mutable before PI close; Draft/Final protected; single user until RBAC |

---

## 14. Acceptance criteria

| ID | Criterion |
|---|---|
| AC-01 | Complete snapshots persist independently of live plan edits and execution history. |
| AC-02 | Current plan/base chip reflects the same tracked changes as Compare. |
| AC-03 | Users save numbered versions, replace only numbered base with confirmation, edit notes and delete eligible versions without reusing numbers. |
| AC-04 | Historical versions render their own planning data read-only. |
| AC-05 | Restore previews eligible/protected changes, auto-saves current plan, respects lifecycle guards and supports safe Undo. |
| AC-06 | Compare supports two distinct snapshots/live plan, five tabs, independent capacity and correct directional change counts. |
| AC-07 | Draft/Final locks are permanent, snapshot-based and permit incomplete plans with explicit confirmation. |
| AC-08 | Brief steps, anonymous step-specific votes/comments and draft diff/tint function per design. |
| AC-09 | Start PI records immutable Final-referencing commitments atomically for participating Teams, without creating manual versions or Sprint Commitments. |
| AC-10 | Work item PI Commitment trail retains captured values independent of live re-estimation or transfer. |
| AC-11 | PI results compares against Final, supports live Actual BV and risk outcomes, and has no results lock. |
| AC-12 | Carry-over and delivery results use real execution evidence; incomplete downstream data is represented honestly. |
| AC-13 | Empty/closed board and brief states prevent prohibited mutations while preserving historical access. |
| AC-14 | Persistence, stale-write handling, regression tests, seed data and documentation are complete. |

---

## 15. Design references

| Source | Content |
|---|---|
| `docs/azusa-f012-plan-versions.md` | Primary F012 build guide |
| `AZUSA_HANDOFF_v8.0.md` §11.3–11.6 | Commitments, versions, locks, restore and storage |
| §13.1.13 | Current plan chip and version menu |
| §13.4.1–11 | Team PI Brief, steps and Results |
| §13.18 | Start PI dialog |
| §13.22 | Compare plan versions and version dialogs |
| §13.25.1 | Empty and closed-PI boards |
| Boards 11, 11a–11d | Compare tabs |
| Boards 11.1–11.3 | Version menu, dialogs, restore and saved board |
| Boards 4, 4.1, 4.2, 4.3, 4.4 | Brief steps, changes, Results, comments and empty state |
| Board 2.1 | Start PI |
| Boards 1.6 and 1.7 | Empty and closed Team PI Board |
| §13.21 / boards 2.2–2.3 | Future Close PI and PI report; not F012 implementation |

---

## 16. Definition of done

F012 closes M1 when:

- Planning versions are operational.
- The live plan persists independently of saved versions.
- Historical plans render their captured data.
- Comparison operates consistently across its five tabs.
- Restore safely preserves protected work and execution history.
- Draft and Final locks are permanent.
- Start PI records immutable PI Commitments.
- The Team PI Brief supports live Results without inventing downstream execution data.
- Historical views remain stable.
- Existing functionality passes regression testing.
- Automated tests and UAT pass.
- Seed data and documentation are updated.

F013 can then establish Sprint Commitments without rebuilding or conflating PI versions and commitments.