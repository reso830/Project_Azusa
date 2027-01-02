# Feature Specification: Plan Versioning and PI Commitment

**Feature Branch**: `012-plan-versioning-pi-commitment`  
**Created**: 2027-01-02  
**Status**: Ready for Planning  
**Input**: `docs/features/012-plan-versioning-pi-commitment.md` (v0.1)  
**Design Reference**: `docs/handoffs/azusa-handoff-v8.0.zip` (`docs/azusa-f012-plan-versions.md`; `AZUSA_HANDOFF_v8.0.md` §§11.3–11.6, 13.1.13, 13.4.1–13.4.11, 13.18, 13.22, 13.25.1; `DESIGN.md`; `prototype/PlanCompare.dc.html`, `PlanCompareDialogs.dc.html`, `PlanVersionDialogs.dc.html`, `PlanVersionView.dc.html`, `PIBrief.dc.html`, `PIBriefChanges.dc.html`, `PIBriefDialogs.dc.html`, `PIBriefEmpty.dc.html`, `PIBriefResults.dc.html`, `ProgramBoardDialogs.dc.html`, `PIBoardEmpty.dc.html`, `PIBoardClosed.dc.html`; `screenshots/01-team-pi-board.png`, `01.6-team-pi-board-empty.png`, `01.7-team-pi-board-closed-pi.png`, `02.1-art-program-board-start-pi-milestone.png`, `04-team-pi-brief.png`, `04.1-team-pi-brief-changes-since-draft.png`, `04.2-team-pi-brief-pi-results.png`, `04.3-team-pi-brief-dialogs.png`, `04.4-team-pi-brief-empty.png`, `04a-team-pi-brief-lock-dialog.png`, `11-compare-plan-versions.png`, `11.1-plan-versions-menu-and-save.png`, `11.2-plan-versions-edit-delete-restore.png`, `11.3-team-pi-board-saved-version.png`, `11a-compare-objectives.png`, `11b-compare-risks.png`, `11c-compare-dependencies.png`, `11d-compare-capacity.png`)

---

## Clarifications

### Session 2027-01-02

- **Q1 (Close PI scope `C1` and Start PI entry point `C3`)**: *Where should Start PI live in F012? Do you confirm deferring Close PI until after F015 without fabricating a missing Draft?*  
  → **A1**: Defer Close PI until after F015. Place Start PI on `/program-board` as a minimal ART review surface.
  - Defer the full ART Program Board to F019.
  - Start PI locks every open Final plan for participating Teams automatically. It records one immutable PI Commitment for each Team.
  - Preserve existing Draft and Final snapshots and their original lock timestamps.
  - Do not create a Draft snapshot if a Team never locked Draft. Show `"Draft not captured"` where applicable.
  - Start PI does not create a numbered Plan Version. It does not create Sprint Commitments.
  - Defer Close PI until after F015, when Sprint closure and carry-over decisions exist.
  - Keep PI Results live in F012 with no separate Results lock.

- **Q2 (Restore scope `C2`)**: *Which planning records should Restore modify in unstarted Sprints? How should it protect started, ended, and closed Sprints, Done work, cross-Team dependencies, Commitments, and Actuals?*  
  → **A2** *(refined by `D-1` below)*: Restore only eligible local unstarted-Sprint work items, their board placements, and unstarted-Sprint Buffers.
  - Restore eligible local work item Sprint assignments, estimates, commitment designations, and Stretch designations.
  - Restore applicable board placements for eligible local work items.
  - Restore eligible Buffers in unstarted Sprints per `D-1`.
  - Restore eligible Removed work items that still exist.
  - Preserve started, ended, and closed Sprints. Preserve Done and Closed work items.
  - Preserve all dependency edges, external dependency links, directions, dates, and manual tracker placements.
  - Preserve PI objectives, risks, confidence votes, capacity assumptions, category allocations, PI Commitments, Sprint Commitments, and Actuals.
  - Move eligible work items added after the restored version to the Team backlog. Do not delete those work items.
  - Report all non-restored differences in the impact preview.
  - Permit only derived schedule recalculations after Restore. Recalculate automatic undated external placement (`expected_date IS NULL` and `landing_sprint_manual = false`). Also recalculate dependency timing, capacity load, and Plan Checks.
  - Set the restored source version as the live plan base. Remaining differences appear in the live change count.
  - Save the current live plan automatically as the next numbered version before applying Restore.

- **Q3 (Comparison tracked fields and layout-only saves `C4`)**: *Which fields should count in Compare plan versions? Should Save stay disabled when tracked changes equal zero?*  
  → **A3**: Follow the exact Compare change kinds in Handoff v8.0 §13.22. Disable manual Save when tracked changes equal zero.
  - Represent a dependency endpoint change or direction change as Removed and Added.
  - Include Risk due date, Dependency status, and Dependency target changes in Changes since draft only.
  - Use one shared comparison engine with explicit tracked field sets for Compare and for Changes since draft.
  - Count each distinct tracked change kind on a record. Do not duplicate field changes for Added or Removed records.
  - Exclude board layout changes and category budget changes from Compare.
  - Disable manual Save actions when a base exists and the tracked change count equals zero.
  - Allow the first version to be saved when no base exists.
  - Do not apply the manual Save restriction to Draft locks, Final locks, or automatic pre-Restore safety snapshots.
  - Capture board layout whenever a version is saved. Layout changes alone do not enable Save.

- **Q4 (Live risks after Final lock `C5` and empty-board chip `C7`)**: *How should users edit live Risks after Final lock before PI results opens? How should the version chip behave on an empty Team PI Board?*  
  → **A4**: Keep the Final snapshot immutable. Expose live Risk editing on the locked Final brief with a `"Live risks"` label. Keep the version chip accessible on an empty board.
  - Allow live risk creation, editing, ROAM updates, and outcome recording from the locked Final brief.
  - Label that card or editing context clearly as `"Live risks"`.
  - Keep access to the risk records captured at Final lock. Never mutate the Final snapshot or PI Commitment.
  - Keep all other locked Final planning cards read-only.
  - Disable live risk mutations once the PI is closed.
  - Keep the version chip accessible on an empty Team PI Board.
  - Allow saving an initial empty plan when no version exists. Keep access to existing versions, Compare, and eligible Restore actions.
  - Apply the standard zero-change Save restriction when a base exists. Apply closed-PI read-only rules when the PI is closed.

- **Q5 (PI Results availability and Actual BV scoring `C6`)**: *When should PI results open, including PIs without an IP Sprint? How should PI predictability treat unscored Final objectives?*  
  → **A5**: Open PI results from the scheduled start of the IP Sprint after Final lock. Use the final Sprint when a PI has no IP Sprint. Score only Final objectives with nullable `0–10` Actual BV.
  - Keep PI results accessible through PI closure and historical viewing once it opens.
  - Keep PI results live and editable until the future Close PI operation.
  - Allow integer Actual BV values from `0` to `10` inclusive. `null` means unscored. `0` means explicitly scored with zero delivered business value.
  - Only objectives captured in the locked Final plan participate in PI objective scoring.
  - Calculate PI Predictability numerator as the sum of recorded Actual BV across all Final objectives, committed and uncommitted.
  - Calculate PI Predictability denominator as the total Planned BV of all committed Final objectives, including unscored ones.
  - Label incomplete scoring clearly. Show the number of scored objectives against total Final objectives.
  - Show `—` when zero objectives have been scored or when total committed Planned BV equals zero.
  - Do not treat provisional PI results as finalized PI metrics.

- **Governance note (`C8`, settled by Handoff v8.0 §11.4.3 and Constitution)**: Saved numbered versions have no arbitrary count limit. The version menu scrolls. Version notes are editable up to 40 characters before PI closure, including Draft and Final notes. Draft and Final snapshots cannot be overwritten or deleted. Azusa remains single-user until RBAC is introduced.

### Session 2027-01-02 — Review Pass 1 Decisions (`D-1`–`D-2`)

- **D-1 (Restore and Undo Buffer reconciliation — amends `A2`)**:
  - Do not repurpose the `released` Buffer status or add another Buffer status. The `released` status belongs to Close Sprint (Handoff v8.0 §11.5).
  - Restore eligible Buffer values and placements in unstarted Sprints. Protect Buffers in started, Ended, and Closed Sprints.
  - Delete Buffers added after the target version inside the atomic Restore transaction after capturing them in `vN+1`.
  - Skip previously hard-deleted snapshot Buffers and report them in the Restore impact preview (Brief §6.2).
  - On Undo, recreate only Buffers deleted by that Restore operation from `vN+1`. Preserve Buffer identity and valid associations under stale-write checks.
  - Reevaluate planned SP, capacity utilization, and Plan Checks after Restore or Undo.
- **D-2 (Work Item Commitment trail selection)**:
  - Show the latest immutable `PICommitment` (`committed_at DESC, id DESC`) containing the work item's stable ID. Ignore the item's current Team or PI.
  - Capture original `train_name`, `team_name`, and `pi_name` on `pi_commitments` at Start PI as historical metadata. Use stable IDs for relationships and reports. Later renames must not alter historical labels.
  - Label the trail entry with its captured `piName`. Show captured ART and Team names when the item moved.
  - Distinguish three estimate states. Show `—` when no `PICommitment` contains the item. Show `Unestimated` when committed with `size_sp = null`, and `<N> SP` (including `0 SP`) when estimated.
  - Never fill a missing commitment estimate from a later live estimate. Do not imply commitment to the item's current PI.
  - PI-level reporting continues to use the commitment for the evaluated PI, not the work item trail's latest commitment.

---

## Problem Statement

With F009, F010, and F011 accepted, a Team can author a live PI plan. However, M1 Team PI Planning is not complete because Azusa cannot yet separate live planning edits from snapshots and official PI Commitments:

1. **No plan snapshots or drift tracking**: Teams cannot save complete PI plan versions (`v1`, `v2`, …) or open snapshots read-only. They also cannot compare two versions across five tabs or restore unstarted Sprints safely.
2. **Incomplete Team PI Brief workflow**: `/pi-brief` currently shows one live view. It lacks the step bar, irreversible Draft and Final locks, and Changes since draft. It also lacks comment editing, comment deletion, and live PI results.
3. **No ART-level Start PI or immutable PI Commitments**: An ART cannot start a PI to lock open Final plans and record immutable PI Commitments. Work item detail views still show `"Commitment history is unavailable."`.
4. **No empty-board or closed-PI board states**: The Team PI Board at `/` does not yet show the empty-board overlay or the read-only closed-PI board state.

F012 closes M1 by delivering Plan Versions, guarded Restore and Undo, five-tab Compare, and Team PI Brief steps and locks. It also adds ART-level Start PI, the PI Commitment trail, live PI Results, and empty and closed-PI board states.

---

## Scope

### In Scope

1. **Complete Plan Snapshots and Base Tracking**:
   - Capture complete, self-contained Team and PI snapshots (`PlanVersion`) for Projects, Features, Stories, Bugs, and Buffers. Include Sprint assignments, Story Points, and commitment and Stretch designations. Include board layout, dependencies, capacity assumptions, and resolved values. Also include PI objectives, risks, step confidence votes and comments, and Team milestones.
   - Store queryable snapshot rows keyed by version identity rather than one opaque JSON blob. Use canonical F009–F011 services at capture.
   - Track one live base version per Team and PI. Update the base on every lock, manual save, or restore.
   - Keep `PlanVersion`, `PlanLock`, `PICommitment`, `SprintCommitment`, `Actuals`, and `StateChange` history strictly separate.
2. **Current Plan Chip, Version Menu, and Historical Board Viewing on `/` (Boards 1, 11.1, 11.2, 11.3)**:
   - Add the version chip to the Team PI Board title row. Show `Current plan`, `Current plan · N changes`, a dark lock chip with version name, or `At PI close`.
   - Add the grouped version menu (`Live`, `PI Planning`, `Saved`). Show header status (`Same as <base>` or `N changes since <base> · Compare`).
   - Support **Save as new version** (`v1`, `v2`, …). Support **Save to vN** as confirmed irreversible replacement of a numbered base, updating `captured_at`. Support **Edit note** (up to 40 characters before PI close). Support confirmed **Delete** for numbered versions only. Tombstone deleted versions without number reuse. Fall back the base to the next older surviving version by `captured_at`.
   - Open any version read-only on `/` with a dark lock chip and top viewing banner. Include banner actions `Compare with current`, `Restore <version>…`, and `Back to current plan`. Render captured cards, spans, headers, lines, and positions. Keep pan, zoom, Lines, Filters, Legend, and read-only dialogs active while disabling all mutations.
3. **Guarded Restore and Safe Undo (Boards 11.2, 11.3 — `A2`, `D-1`)**:
   - Compute a live impact preview before Restore. List eligible moves, restored items, backlog returns, estimate changes, designation changes, and unstarted-Sprint Buffer changes. Also list protected and skipped items, non-restored differences, and capacity warnings.
   - Save the pre-restore live plan automatically as `vN+1` and apply eligible unstarted-Sprint work item, layout, and Buffer changes atomically.
   - Protect started, ended, and closed Sprints, Done and Closed work, all dependency links, objectives, risks, votes, capacity, commitments, and Actuals.
   - Permit only derived schedule recalculations after Restore. Recalculate automatic undated external placement (`expected_date IS NULL` and `landing_sprint_manual = false`). Also recalculate dependency timing, capacity load, and Plan Checks.
   - Set the restored source version as base and show toast **Undo**. Undo does not create a new version. It restores the pre-Restore base, recreates only Buffers deleted by this Restore, and clears stored Undo state so a second Undo returns `409`. Undo rejects or re-previews stale Undo when any restorable field or layout changed afterward.
4. **Compare Plan Versions Page and Shared Comparison Engine (Boards 11, 11a–11d, 11.1 — `A3`)**:
   - Build one pure domain comparison engine independent of React Flow and UI components. Match records by stable ID with explicit tracked field sets for Compare and for Changes since draft.
   - Add `/plan-compare` with grouped `From` and `To` pickers, **Swap**, a return link to `/`, and a per-Sprint Planning Summary. Show five tabs (`Work items`, `Objectives`, `Risks`, `Dependencies`, `Capacity`) with filter chips and counts.
   - Open dialogs in place when a user clicks a record name. Open live editable dialogs when `To` is `Current plan` and the record is editable. Open read-only snapshot dialogs otherwise. Render hard-deleted work items as plain text, open cross-Team dependencies read-only, and open `/capacity` for Capacity rows.
5. **Team PI Brief Steps, Locks, Changes Since Draft, and Vote Comments on `/pi-brief` (Boards 4, 4.1, 4.3, 4.4 — `A3`, `A4`)**:
   - Add the three-step bar (`① Draft plan`, `② Final plan`, `③ PI results`) and step glossary info hexagon to `/pi-brief`.
   - Implement explicit, irreversible Draft and Final locks (`PlanLock`) backed by sealed snapshots. List missing content and permit **Lock anyway**.
   - Keep Draft and Final anonymous confidence vote tallies and comments separate. Add **Edit comment** and confirmed **Delete comment** for unlocked steps without changing tallies or storing author attribution. Reject Draft locks and Draft votes once Final is locked.
   - Compute **Changes since draft** between Draft lock and Final lock. Play the temporary tint on `Draft → Final` (2 seconds hold, 3 seconds fade). Clear it at 5 seconds with reduced motion. Show the collapsed `Removed since draft (N)` group and provide the replay button without linking to Compare.
   - Keep locked Draft and Final snapshots immutable. On the locked Final brief in an open PI, expose `"Live risks"`. Allow live risk creation, editing, ROAM updates, and outcomes there. Keep access to the Final-captured risk view (`A4`).
   - Implement the empty brief states from Board 4.4.
6. **ART-Level Start PI, Immutable PI Commitments, and Work Item Commitment Trail (Board 2.1 — `A1`, `D-2`)**:
   - Replace the `/program-board` placeholder with a minimal ART-level PI Planning and Start PI review surface. Defer the full ART Program Board to F019.
   - Provide the Board 2.1 **Start PI** review dialog. List the ART, PI dates, participating Teams, and Final lock status. Also list Planned SP against Forecast SP, Load chip, and advisory plan issues with Review. Block overlapping running PIs and stale review data.
   - On confirmation, atomically preserve locked Final snapshots and timestamps. Auto-lock Final for unlocked Teams without creating Draft (`"Draft not captured"`). Record one immutable `PICommitment` per participating Team, mark the PI `in_progress` with event timestamp, and show the toast. Create zero manual `vN` versions and zero `SprintCommitment` records.
   - Populate each work item's **Commitment trail** with the latest `PICommitment` that contains the item, labelled with its `piName` (`D-2`). Show `—` only when no `PICommitment` contains the item. Keep Sprint and Actual unavailable until F013 and F015.
7. **Live PI Results and Empty and Closed-PI States (Boards 4.2, 1.6, 1.7 — `A1`, `A4`, `A5`)**:
   - Open **PI results** on `/pi-brief` after Final locks and the scheduled IP Sprint starts. Use the final Sprint when a PI has no IP Sprint. Keep it live until Close PI with no lock control.
   - Render the six Results cards. Show PI objectives (Final baseline plus editable nullable `0–10` Actual BV). Show PI predictability (0–150% gauge, partial-score label, and `—` when unscored or zero committed Planned BV). Show Features delivery results (Final baseline plus `Added` pill for any active Team and PI Feature not in Final). Show read-only Carry-over (`Next PI`, `Backlog`, `Remove`, or `Not decided` when no decision row exists). Show Dependencies (genuine execution evidence only) and live Risks (`Avoided`, `Happened`, `No outcome yet`).
   - Implement the empty Team PI Board overlay (`Nothing planned yet · Team backlog`). Keep the grid, headers, lanes, drop targets, and accessible version chip. Disable Lines and zoom, and hide empty plan checks.
   - Implement the read-only closed-PI board (`PI closed <date>`, `At PI close`, `CLOSED` Sprints). Render `Not done` with carry-over strips from closed-state read models, and keep historical version viewing and Compare enabled.
8. **Glossary, Seed Data, Backup and Restore, and Living Documentation**:
   - Add Glossary entries (`draft-plan`, `final-plan`, `pi-results`, `plan-comparison`) and activate `plan-versions` in `src/domain/glossary/destinations.ts`.
   - Extend `scripts/db/mock-data.ts` with Draft, Final, `v1`, `v2`, `PICommitment`, closed-PI fixtures, representative comparison differences, and protected restore scenarios.
   - Ship additive migration `0016`, test `db:backup` and `db:restore`, and update `README.md`, `CHANGELOG.md`, `docs/REPO_MAP.md`, `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/feature-roadmap.md`, and ADR `0014`.

### Non-Goals

1. **Close PI Mutation and Carry-Over Execution (`A1`)**: Do not implement Close PI, IP Sprint force-closure, carry-over execution, or PI advancement. Defer Close PI until after F015. F012 consumes closed-PI fixtures and read models only.
2. **Sprint Commitments, Execution Workflow, and Sprint Closure (`F013`–`F015`)**: Do not implement Start Sprint, `SprintCommitment`, or Iteration Board execution. Omit Buffer draws, Close Sprint, Actual SP confirmation, and carry-over decision authoring.
3. **Full ART Program Board and ART Risks (`F019`)**: Do not build Team-by-Sprint Feature bars or ART dependency roll-up lines. Omit ART milestones and ART-level risk authoring on `/program-board`.
4. **Metrics Engine, Dashboards, and PI Report (`F016`–`F018`)**: Do not build dashboards, the ART PI report, or treat live PI results as finalized dashboard metrics.
5. **PI Results Lock**: Do not implement a Lock results button, dialog, or finalization mutation. Handoff v8.0 removed the Results lock.
6. **RBAC, Export PDF, Present, Estimation, Retrospectives, and Visual Diff Overlays**: Do not add authentication, role enforcement, or Export PDF. Omit Present mode, Estimation, Retrospectives, and visual ghost board overlays.

---

## Visual & Interaction Target (Constitution Principle II)

Approved visual and interaction targets live in `docs/handoffs/azusa-handoff-v8.0.zip` and `DESIGN.md`:

- **Version Chip, Menu, Dialogs, and Open Saved Version** (`PlanVersionDialogs.dc.html`, `PlanVersionView.dc.html`, Boards 1, 11.1, 11.2, 11.3). Build the title-row version chip and grouped three-section menu. Include `⋯` row actions, Save as new version, Save to vN confirmation, Edit note, and Delete confirmation. Also include Restore impact confirmation, the Undo toast, and the dark viewing banner.
- **Compare Plan Versions** (`PlanCompare.dc.html`, `PlanCompareDialogs.dc.html`, Boards 11, 11a–11d, 11.1). Build grouped `From` and `To` pickers, Swap, and the Team PI board return button. Include per-Sprint Planning Summary bars and deltas, five tabs with filter chips and counts, and in-place live or read-only dialogs.
- **Team PI Brief Steps, Changes, Results, Comments, and Empty State** (`PIBrief.dc.html`, `PIBriefChanges.dc.html`, `PIBriefResults.dc.html`, `PIBriefDialogs.dc.html`, `PIBriefEmpty.dc.html`, Boards 4, 4.1, 4.2, 4.3, 4.4, 4a). Include the step bar with Lifecycle Amber Lock button, step glossary hexagon, and Draft and Final lock dialogs. Include the temporary Draft → Final row tint, collapsed `Removed since draft (N)` group, and replay button. Include Edit and Delete comment dialogs, the PI results six-card layout with 0–150% gauge, and empty brief states.
- **Start PI** (`ProgramBoardDialogs.dc.html`, Board 2.1). Build the `600px` Start PI review dialog with Team table, lock status, and Planned SP against capacity. Include Load chips, the advisory issues box, and the confirmation toast.
- **Empty and Closed Team PI Boards** (`PIBoardEmpty.dc.html`, `PIBoardClosed.dc.html`, Boards 1.6, 1.7). Show the centred empty-board overlay over an intact grid. Show the closed-PI board with `PI closed <date>`, `CLOSED` Sprints, and `Not done` carry-over strips.

Prototype fidelity is guaranteed at the `1440px` baseline width. Narrower desktop widths (`1024px`, `768px`) must remain usable, collision-free, and accessible under Constitution Principle VII.

### Intentional, Justified Deviations from Prototype v8.0 in F012

| Area | Prototype v8.0 Reference | F012 Specified Behavior | Justification |
|---|---|---|---|
| **D1 — Global Work Item Keys (`WI-N`)** | Prototypes show ART-prefixed keys (`PAY-439`, `MER-30`). | Show Azusa's immutable global keys (`WI-1`, `WI-2`, …) across snapshots, Compare, Restore previews, Brief, and Commitment trail. | Continuity with accepted F007 `A1`, F009 `D1`, F010 `D1`, and F011 `D1`. |
| **D2 — Minimal Start PI Surface on `/program-board`** | Board 2.1 launches Start PI from the full ART Program Board title row. | Provide a minimal ART-level PI Planning and Start PI review surface on `/program-board`. Omit Team-by-Sprint Feature bars, ART dependency lines, ART milestones, and ART risks. | Operator decision `A1` — full ART Program Board belongs to F019. |
| **D3 — Version Chip Accessible on Empty Team PI Board** | Board 1.6 hides the version chip when the board has no cards. | Keep the version chip visible on an empty Team PI Board. Users can open existing versions, compare, restore, or save an initial empty plan. | Operator decision `A4` — prevents locking users out of saved history after clearing a board. |
| **D4 — Explicit `"Live risks"` Context on Locked Final Brief** | Board 4 keeps Risk edit pencils on locked plans without separating live risk edits from snapshot data. | Keep the Final snapshot immutable. Label live risk controls clearly as `"Live risks"` on the locked Final brief. Preserve read-only access to risks captured at Final lock. | Operator decision `A4` and Constitution Principle III. |
| **D5 — Close PI and PI Report Deferred** | Boards 2.2, 2.3, and 2.5 include Close PI and PI report controls. | Omit Close PI and PI report controls from F012. Render closed-PI board and brief states from closed-state read models and fixtures only. | Operator decision `A1` — Close PI depends on F015 Sprint closure and carry-over decisions. |
| **D6 — Honest Provisional Execution Data in PI Results** | Board 4.2 shows populated delivered SP, dependency delivery outcomes, and carry-over decisions. | Show genuine available data only. Label provisional or unavailable Sprint actuals, dependency delivery outcomes, and `Not decided` carry-over states honestly until F013–F015 ship. | Constitution Principle III and Brief §§10.5–10.7. |

---

## User Behavior

### User Story 1 — Plan Snapshots, Version Chip, Version Menu, and Historical Board Viewing (Priority: P1)

As a Scrum Master or Product Owner, I want to save complete Team PI plan snapshots and manage them from the version chip. I also want to open any version read-only to keep plan milestones safe from live edits.

**Why this priority**: Complete, immutable snapshots and the version chip form the foundation for Compare, Restore, Draft and Final locks, and PI Commitments.

**Independent Test**:
1. Open `/` for a Team and PI with no versions yet.
2. Make sure that the chip shows `Current plan`. Make sure that the menu offers **Save as new version**.
3. Save the first version with a 40-character note. Make sure that Azusa creates `v1` and sets `v1` as base. Make sure that Save disables with `"No changes since v1"`.
4. Change a Story's Sprint and Story Points on the live plan. Make sure that the chip shows `Current plan · 2 changes`.
5. Drag a card inside its current Sprint without changing tracked fields. Make sure that the change count stays `2`.
6. Click **Save to v1** in the version menu. Confirm **Replace v1**. Make sure that `v1` updates its snapshot and `captured_at`, keeps number `v1`, and resets changes to zero.
7. Edit the live plan. Save `v2`. Edit the note on `v2` from `⋯`. Confirm **Delete** on `v2`.
8. Make sure that `v2` disappears, the base falls back to `v1` by `captured_at`, and the next save creates `v3`.
9. Click `v1` in the version menu. Make sure that the dark lock chip, top banner, and captured read-only board appear. Make sure that all mutations stay disabled.
10. Return to `Current plan`. Edit the live plan. Reopen `v1`. Make sure that `v1` still shows its original captured values.
11. Open an empty Team PI Board. Make sure that the grid, drop targets, and version chip stay visible. Make sure that Lines and zoom stay disabled (`A4`).
12. Open a seeded closed PI on `/`. Make sure that `PI closed <date>`, `At PI close`, `CLOSED` Sprints, and `Not done` carry-over strips render read-only. Make sure that historical viewing and Compare still work.

**Acceptance Scenarios**:
1. **Given** a live plan, **When** a user manages versions, **Then** snapshots persist atomically. Saves, replaces, note edits, and deletes protect Draft and Final. Deleted numbers are never reused, and the chip count matches Compare.
2. **Given** a saved or locked version, **When** opened on `/`, **Then** the board shows the captured snapshot read-only. It never leaks live plan data or permits mutations.

---

### User Story 2 — Guarded Restore and Safe Undo (Priority: P1)

As a Scrum Master or Product Owner, I want to restore unstarted Sprints from an earlier version after reviewing an impact preview. I want an automatic backup and safe Undo so exploratory replans never harm started work or commitments.

**Why this priority**: Restore makes plan versions actionable while enforcing Constitution Principle III lifecycle safety.

**Independent Test**:
1. Prepare a Team PI with `v1` and live changes in started Sprint `2706`. Add work item and Buffer changes in unstarted Sprint `2708`. Include a hard-deleted Buffer from `v1`, a hard-deleted work item, and an item whose Feature moved to another PI. Add a cross-Team dependency edit, an objective edit, and a live capacity drop (`2708` at `59 of 47 SP`).
2. Open **Restore…** for `v1` from the version menu or historical banner.
3. Make sure that the dialog lists the auto-save notice and grouped eligible work item and Buffer changes. Make sure that it shows `"2708 goes over capacity: 59 of 47 SP"`. Make sure that it lists protected and skipped items (hard-deleted Buffers, moved Features) and non-restored differences (`A2`, `D-1`).
4. Click **Cancel**. Make sure that live state and versions stay unchanged.
5. Reopen **Restore…**. Confirm **Restore v1**. Make sure that Azusa saves the pre-restore plan as `vN+1` and sets `v1` as base. Make sure that Restore updates eligible local work items, layout, and unstarted Buffers, and deletes post-version unstarted Buffers. Make sure that Restore moves eligible post-`v1` work items to backlog and restores eligible soft-Removed items. Make sure that `2706`, Done items, dependencies, objectives, risks, votes, capacity, and commitments stay intact. Make sure that Azusa recomputes automatic undated external placement and Plan Checks.
6. Click **Undo** in the toast immediately. Make sure that Undo creates no new version and restores the pre-Restore base. Make sure that Undo recreates only Buffers deleted by this Restore and restores edited items and placements. Make sure that Undo clears Undo state so a second Undo returns `409`.
7. Run Restore again. Drag a card's board position. Click **Undo**. Make sure that Azusa detects stale Undo and rejects or re-previews it without discarding the layout edit.
8. Open a closed PI. Make sure that Restore and Undo stay disabled.

**Acceptance Scenarios**:
1. **Given** any version in an open PI, **When** a user confirms Restore after preview, **Then** Azusa saves `vN+1` automatically. It restores only eligible unstarted work items, layout, and Buffers, protects immutable records, and updates the base pointer.
2. **Given** a completed Restore, **When** the user triggers Undo, **Then** fresh Undo reverses Restore cleanly. It creates no new version. Stale Undo detects subsequent live or layout edits and protects them.

---

### User Story 3 — Compare Plan Versions Across Five Tabs (Priority: P1)

As a Scrum Master, Product Owner, or Team Member, I want to compare any two plan versions across per-Sprint totals and five tabs. I want to open record dialogs from rows to see how scope, objectives, risks, dependencies, and capacity drifted.

**Why this priority**: Provides the authoritative diff that powers both planning reviews and the Team PI Board chip count.

**Independent Test**:
1. Open `/plan-compare` from the chip menu **Compare**, from `⋯ › Compare with current`, and from a historical banner.
2. Make sure that `From` and `To` group versions into `Live`, `PI Planning`, and `Saved`. Make sure that pickers disable the opposite selection and support **Swap** and returning to `/`.
3. Test default selection: `Final → Current plan`, fallback `Draft` or latest saved `→ Current plan`, and `base → Current plan`. Also test `At PI close` on a closed PI and the empty state when no version exists.
4. Inspect Planning Summary on seeded `Final → Current plan` (`Palawan`, `PI-2027.1`). Make sure that Sprint `2708` shows `59 / 51 SP` (`116%`, red) against `44 / 47 SP` (`94%`, green). Make sure that PI totals show `244 / 265 SP` to `245 / 261 SP` and zero forecast shows `—`.
5. Inspect all five tabs (`Work items`, `Objectives`, `Risks`, `Dependencies`, `Capacity`) and filter chips. Make sure that records match by stable ID and Added or Removed records emit no extra field rows. Make sure that endpoint or direction changes emit Removed and Added. Make sure that Compare excludes layout, category budgets, Risk due date, and Dependency status or target (`A3`).
6. Make sure that the five-tab change total for `base → Current plan` equals `N` on the board version chip.
7. Click a live work item, objective, risk, and same-Team dependency row name when `To` is `Current plan`. Make sure that live dialogs edit and refresh Compare.
8. Click a Removed record, a cross-Team dependency, and a row when `To` is historical. Make sure that read-only snapshot dialogs open with disabled fields and one `Close` button. Make sure that hard-deleted work items render as plain text and Capacity rows open `/capacity`.

**Acceptance Scenarios**:
1. **Given** two versions in one Team and PI, **When** a user opens `/plan-compare`, **Then** each side uses captured capacity. All five tabs report exact tracked differences, and total changes match the version chip.
2. **Given** any comparison row, **When** a user clicks its name, **Then** editable live records open live dialogs. Historical, removed, or cross-Team records open read-only snapshot dialogs, and hard-deleted items stay plain text.

---

### User Story 4 — Team PI Brief Steps, Permanent Locks, Changes Since Draft, and Vote Comments (Priority: P1)

As a Scrum Master or Product Owner, I want to move `/pi-brief` from Draft plan to Final plan using irreversible locks. I want to inspect Changes since draft, edit anonymous vote comments, and manage live Risks without altering the Final snapshot.

**Why this priority**: Completes the PI Planning review workflow and produces the sealed Draft and Final snapshots used by Start PI and PI Results.

**Independent Test**:
1. Open `/pi-brief` on an empty PI. Make sure that the step bar shows `Draft plan` (`In progress`), `Final plan` (disabled), and `PI results` (disabled). Make sure that the glossary info hexagon works and all six cards show Board 4.4 empty states.
2. Click **Lock** on Draft plan with missing items. Make sure that the dialog lists only missing areas and offers **Lock anyway**. Confirm **Lock anyway**. Make sure that Draft locks permanently, updates the base, and opens `Final plan`.
3. Send a second Draft lock request to the API. Make sure that it returns `409`.
4. On `Final plan`, make sure that Confidence vote starts fresh without Draft's tally. Record a tally. Add a comment. Edit the comment. Confirm **Delete** on a comment. Make sure that the tally stays unchanged and zero author data is stored.
5. After Draft lock, edit Risk due date, Dependency target or status, Objective BV, and work item Stretch. Add a new Risk and remove a Feature. Switch `Draft → Final`.
6. Make sure that new rows tint green and `Removed since draft (N)` tints light red. Make sure that changed rows tint amber, including Feature span, total SP, and Capacity Sprints Stretch rows. Make sure that the tint holds 2 seconds and fades over 3 seconds. With reduced motion, make sure that it clears at 5 seconds. Make sure that zero persistent dots stay. Make sure that `N changes since draft` replays the tint without opening Compare.
7. Lock **Final plan**. Make sure that Draft and Final snapshots stay read-only. Make sure that objective edits and locked-step comment edits stay disabled, and Draft-to-Final comparison stays intact.
8. On the locked Final brief while the PI is open, create and edit a risk inside `"Live risks"`. Make sure that live risk edits never mutate the Final snapshot and Final-captured risks stay accessible (`A4`).

**Acceptance Scenarios**:
1. **Given** an open Brief, **When** Draft or Final locks, **Then** each succeeds once and seals an immutable snapshot. Locks allow incomplete plans on confirmation. Steps separate votes and comments, and Final lock blocks Draft locks and Draft votes.
2. **Given** locked Draft and live Final, **When** switching `Draft → Final` or clicking replay, **Then** tracked changes highlight. Highlighting supports reduced motion. Removed records appear in a collapsed group.
3. **Given** a locked Final brief, **When** a user updates `"Live risks"` in an open PI, **Then** live risks update. The Final snapshot and PI Commitment stay untouched.

---

### User Story 5 — ART-Level Start PI, Immutable PI Commitments, and Work Item Commitment Trail (Priority: P1)

As an Admin or Release Train Engineer, I want to review every participating Team's Final plan on `/program-board` and start the PI atomically. That locks open Final plans, records immutable PI Commitments, and keeps committed work visible in each work item's Commitment trail.

**Why this priority**: Establishes the official PI Commitment baseline required by Constitution Principle III and F013 Sprint Planning.

**Independent Test**:
1. Open `/program-board` for a PI in `planning` status. Make sure that the minimal ART Start PI surface renders without F019 Program Board features (`A1`).
2. Select a PI with one Team locked at Final, one locked at Draft only, and one with neither locked. Click **Start PI**.
3. Make sure that the `600px` Start PI dialog shows the ART, PI dates, all active Teams, and lock statuses. Make sure that it shows Planned SP against Forecast SP, Load chips, and advisory plan issues.
4. Change an unlocked Team's live plan, vote tally, comment, or Draft lock in another tab. Confirm **Start PI**. Make sure that the server rejects the stale review (`409`) and shows refreshed data.
5. Refresh the dialog. Confirm **Start PI**. Make sure that Azusa keeps locked Final timestamps and auto-locks unlocked Teams without creating Draft (`"Draft not captured"`). Make sure that Azusa blocks later Draft locks and Draft votes on those Teams. Make sure that Azusa records one `PICommitment` per Team and marks the PI `in_progress`. Make sure that Azusa creates zero manual `vN` or `SprintCommitment` records and shows the toast.
6. Submit a duplicate Start PI request. Make sure that it returns `409`.
7. Open another `planning` PI on the same ART while the first PI is `in_progress`. Make sure that **Start PI** is disabled with `"Close <running PI> first"`.
8. Open a committed work item at `/work-items/[id]`. Make sure that **Commitment trail** shows the latest `PICommitment` containing the item, labelled with its `piName` (`D-2`). Make sure that the entry persists after re-estimation, removal, and transfer. Make sure that it shows `—` only when no `PICommitment` contains the item. Make sure that Sprint and Actual show as unavailable.

**Acceptance Scenarios**:
1. **Given** a `planning` PI with no running PI, **When** Start PI confirms, **Then** each participating Team gets one `PICommitment`. Each immutable commitment references its Final snapshot on that ART, with zero manual versions, fabricated Drafts, or Sprint Commitments.
2. **Given** any work item, **When** a user views its Commitment trail, **Then** it shows the latest `PICommitment` containing that item. The entry includes its `piName`, or shows `—` when no commitment contains it.

---

### User Story 6 — Live PI Results, Closed-PI Read Models, Seed Data, Glossary, and Living Documentation (Priority: P2)

As a Scrum Master, Product Owner, or Operator, I want to review live PI Results during the IP Sprint or final Sprint. I also want to score Final objectives, inspect closed-PI read models, and have seeded fixtures, Glossary entries, backup safety, and updated living docs.

**Why this priority**: Completes the third Team PI Brief step and prepares a clean handoff to M2 (F013–F015).

**Independent Test**:
1. Open `/pi-brief`. Make sure that `PI results` stays unavailable until Final locks and the scheduled IP Sprint starts (`A5`). When a PI has no IP Sprint, use the final Sprint.
2. When open, make sure that `PI results` shows `"Live until Close PI"` with no Lock button or dialog (`A1`).
3. Check all six Results cards:
   - **PI objectives**: lists Final objectives with Planned BV and editable nullable integer `0–10` Actual BV. Rejects scoring for any objective not in the Final snapshot (`409`).
   - **PI predictability**: shows `—` when zero objectives are scored or committed Planned BV equals zero. Shows partial-score count (`"X of Y scored"`) keeping unscored committed objectives in the denominator. Computes `34 / 31 = 110%` (green) with `< 85%` red and `> 115%` amber (`A5`).
   - **Features**: lists every Final Feature with Final planned SP. Marks any active Team and PI Feature absent from Final with Planned `—` and an `Added` pill. Never fabricates finalized actual SP.
   - **Carry-over**: read-only list showing `Next PI`, `Backlog`, `Remove`, or `Not decided` when no decision row exists.
   - **Dependencies**: shows delivered Sprint and outcome only when genuine execution evidence exists, and pending or unavailable otherwise.
   - **Risks**: shows live ROAM and `Avoided`, `Happened`, or `No outcome yet`, editable while the PI is open.
4. Open a seeded closed PI on `/pi-brief` and `/`. Make sure that `PI results` shows `"Final · PI closed <date>"` read-only. Make sure that post-close live transfers do not change historical closed views.
5. Upgrade a populated `0015` database to `0016`. Test `db:backup` and `db:restore`. Run `db:seed` against throwaway `AZUSA_DB_DIR` and `AZUSA_BACKUP_DIR`.
6. Check `/glossary` for `draft-plan`, `final-plan`, `pi-results`, `plan-comparison`, and active `plan-versions`.
7. Run all seven repository quality gates. Check updated living documents.

**Acceptance Scenarios**:
1. **Given** locked Final in the IP or final Sprint, **When** scoring Actual BV, **Then** PI Predictability updates live (`A5`). Live risk outcomes update too, scoring stays separate from the Final snapshot, and incomplete downstream execution data appears honestly.
2. **Given** upgraded database, seed data, Glossary, and docs, **When** quality gates run, **Then** all checks pass. Living docs update cleanly with zero regressions to F001–F011.

---

## Acceptance Criteria

### Functional Requirements

- **FR-001** *(Complete Snapshots and Concept Separation — Brief §§3.1–3.4, AC-01, `A1`)*: Capture self-contained Team and PI planning snapshots (`PlanVersion`) using canonical F009–F011 services. Include Projects, Features, Stories, Bugs, Buffers, Sprint assignments, Story Points, commitment and Stretch designations, board placements, and lane layouts. Also include dependencies, capacity assumptions and resolved values, PI objectives, risks, step confidence votes and comments, and Team milestones. Keep `PlanVersion`, `PlanLock`, `PICommitment`, `SprintCommitment`, `Actuals`, and `StateChange` strictly distinct. Seal Draft, Final, and `pi_close` snapshots against mutation at both application and database levels.
- **FR-002** *(Current Plan Chip, Base Tracking, and Version Menu — Brief §§4.1–4.3, AC-02, `A3`, `A4`)*: Track one base version per Team and PI. Update the base atomically on lock, save, or restore. Render the version chip on `/`. Show `Current plan`, `Current plan · N changes`, a lock icon with version name, or `At PI close`. Keep the chip accessible on an empty board (`A4`). Compute `N` solely in `plan-version-service` (`GET /api/plan-versions`) using the shared comparison engine's five-tab total. Group the scrollable menu into `Live`, `PI Planning`, and `Saved`. Show `Same as <base>` or `N changes since <base> · Compare`.
- **FR-003** *(Save, Replace, Edit Note, and Delete Versions — Brief §§4.3–4.6, AC-03, `A3`)*: Support **Save as new version** with monotonic numbers (`v1`, `v2`, …). Never reuse deleted numbers, and accept an optional 40-character note. Support **Save to vN** only for a numbered base version after irreversible confirmation. Replace child snapshot rows atomically and update `captured_at`. Disable manual Save when a base exists and tracked changes equal zero. Allow the first save with no base, and allow locks and pre-Restore auto-saves (`A3`). Support **Edit note** (up to 40 characters) for numbered, Draft, and Final versions before PI close without altering snapshot content. Support confirmed tombstone **Delete** for numbered versions only. Fall back the base to the next older surviving version by `captured_at` (or no base). Forbid overwriting or deleting Draft and Final.
- **FR-004** *(Historical Plan Viewing — Brief §5, AC-04)*: Open any surviving version read-only on `/`. Show the dark lock chip and top banner (`Viewing <version> · <timestamp> · <note> · Read-only`). Include banner actions `Compare with current`, `Restore <version>…`, and `Back to current plan`. Render captured cards, spans, headers, trackers, lines, positions, and lane heights without reading live mutable state. Keep pan, zoom, Lines, Filters, Legend, and read-only dialogs active while disabling all mutations. Keep deleted source items visible from snapshot data and prevent historical dialogs from opening writable live records.
- **FR-005** *(Guarded Restore and Safe Undo — Brief §6, AC-05, `A2`, `D-1`)*: Implement Restore for any version as a guarded replan, never a database rollback. Preview eligible local unstarted-Sprint work item changes: Sprint, Story Points, commitment and Stretch, layout, backlog returns, and soft-Removed restorations. Preview unstarted-Sprint Buffer changes: editing existing reserved Buffers and deleting post-version unstarted Buffers. List protected items: started, ended, and closed Sprints, plus Done and Closed work. List skipped items: hard-deleted items and Buffers, transferred items, and deleted or moved Features. List non-restored differences (all dependencies, objectives, risks, votes, capacity) and capacity warnings. On confirmation, atomically save the pre-restore plan as `vN+1` and apply eligible changes through existing scheduling services. Recompute only derived automatic undated external placement (`expected_date IS NULL` and `landing_sprint_manual = false`). Also recompute dependency timing, capacity load, and Plan Checks. Set the source version as base and show toast **Undo**. Undo does not create a new version. It restores the pre-Restore base, recreates only Buffers deleted by this Restore from `vN+1`, and clears `last_restore_*` fields so a second Undo returns `409`. Reject or re-preview stale Undo when any restorable field or board layout changed afterward. Disable Restore and Undo on closed PIs.
- **FR-006** *(Shared Comparison Engine and Compare Plan Versions Page — Brief §7, AC-06, `A3`)*: Build one pure domain comparison engine using stable ID matching. Support explicit tracked field sets for `compare` and `changes_since_draft`. Provide `/plan-compare` with grouped `From` and `To` pickers, opposite-side disabling, **Swap**, and a return link to `/`. Show an empty state when no version exists. Default to `Final → live`, with fallback to `Draft` or latest saved `→ live`. Use `base → live` from chip **Compare**, and `At PI close` on closed PIs. Show per-Sprint Planning Summary with each side using its own captured capacity. Render Committed plus Buffer non-hatched, Stretch hatched, deltas, and `—` for zero or unset forecast. Show five tabs with filter chips and counts. Include `Work items` (`Moved`, `Added`, `Removed`, `Re-estimated`, `Commitment`), `Objectives` (`Added`, `Removed`, `Business value`, `Commitment`), and `Risks` (`Added`, `Removed`, `ROAM`, `Owner`). Include `Dependencies` (`Added`, `Removed`, `Expected date`, plus endpoint or direction changes as `Removed` and `Added`). Include `Capacity` (`Forecast` with `Dev days From → To`). Emit one row per distinct tracked kind without duplicating field rows on Added or Removed records. Exclude layout and category budgets. Clickable record names open live editable dialogs when `To` is `Current plan` and editable, refreshing Compare on save. Open read-only snapshot dialogs for Removed records, historical `To`, or cross-Team dependencies. Render plain text for hard-deleted work items, and open `/capacity` for Capacity rows.
- **FR-007** *(Team PI Brief Steps and Permanent Plan Locks — Brief §§8.1–8.4, 8.6, AC-07, `A4`)*: Add the three-step bar and glossary hexagon to `/pi-brief`. Label the steps `Draft plan`, `Final plan`, and `PI results`. Make Draft and Final locks explicit, irreversible, and at most once per Team and PI. Back each lock with sealed `PlanVersion` snapshots and `PlanLock` records, updating the base on lock. Reject Draft locks once Final is locked (`409`). List missing objectives, features, dependencies, risks, or votes in the lock dialog while permitting **Lock anyway**. Keep locked Draft and Final snapshots read-only. On the locked Final brief in an open PI, expose `"Live risks"`. Allow live risk creation, editing, ROAM updates, and outcomes there. Keep access to Final-captured risks and never mutate the Final snapshot (`A4`). Render Board 4.4 empty brief states.
- **FR-008** *(Per-Step Anonymous Confidence Votes, Comment Editing and Deletion, and Changes Since Draft — Brief §§8.5, 8.7, AC-08, `A3`)*: Separate Draft and Final confidence votes. Do not copy Draft votes or comments into Final, and omit all author attribution. Add **Edit comment** and confirmed **Delete comment** for unlocked steps without changing tallies. Reject vote and comment writes for any locked step or closed PI (`409`). Also reject Draft writes once Final is locked (`409`). Between Draft lock and Final lock, compute **Changes since draft** using the shared engine's `changes_since_draft` mode. Track Risk ROAM, owner, and due; Objective BV and commitment; Feature `spanStartIndex`, `spanEndIndex`, and `totalSp`; and Dependency status and target. Also track work item Sprint, SP, and Stretch in Capacity Sprints rows and Feature roll-ups. Track added or removed records, never layout. On `Draft → Final`, tint new rows green (`#E7F3EA`), changed rows amber (`#FDF3E1`), and the Removed heading light red (`#FDECEA`). Hold the tint 2 seconds and fade over 3 seconds, with zero persistent dots. Clear at 5 seconds under `prefers-reduced-motion: reduce`. Show collapsed `Removed since draft (N)` groups and replay tinting through `N changes since draft` without opening Compare. Preserve the captured Draft-to-Final comparison after Final lock.
- **FR-009** *(ART-Level Start PI and Immutable PI Commitments — Brief §§9.1–9.4, AC-09, `A1`)*: Provide a minimal ART-level Start PI surface on `/program-board`. Defer the full ART Program Board to F019. Show the Board 2.1 Start PI dialog listing the ART, PI dates, active participating Teams, and Final lock status. Also list Planned SP against Forecast SP, Load chips, and advisory plan issues with Review. Block Start PI if another active PI of the ART is `in_progress`. Also block Start PI if the PI is not `planning`. Also return `409` if unlocked Teams' live data changed after preview. Check work items, Buffers, capacity, objectives, risks, dependencies, votes, comments, milestones, and Draft lock. On confirmation, atomically keep existing Final snapshots and timestamps. Auto-lock Final for unlocked Teams without creating Draft (`"Draft not captured"`). Record one immutable `PICommitment` per participating Team, and mark the PI `in_progress` with timestamp. Show `PI started <date>` and toast, and reject duplicate Start PI requests. Create zero manual `vN` or `SprintCommitment` records.
- **FR-010** *(Work Item PI Commitment Trail — Brief §9.5, AC-10, `D-2`)*: Populate each work item's **Commitment trail** from its latest immutable `PICommitment` (`committed_at DESC, id DESC`). Capture original `train_name`, `team_name`, and `pi_name` on `pi_commitments` at Start PI so renames never change historical labels. Label the trail with captured `piName`, and show captured ART and Team names when the item moved. Show `—` only when no `PICommitment` contains the item. Show `Unestimated` when committed with `size_sp = null`. Never fill a missing commitment estimate from a later live estimate. Show `<N> SP` (including `0 SP`) when estimated. Keep Sprint Commitment and Actual unavailable until F013 and F015. PI-level reporting uses stable IDs and the evaluated PI's commitment.
- **FR-011** *(Live PI Results and Objective Scoring — Brief §§10.1–10.8, AC-11, AC-12, `A1`, `A5`)*: Open `PI results` on `/pi-brief` after Final locks. Require the scheduled start of the IP Sprint, or the final Sprint when no IP Sprint exists. Keep Results live until Close PI with no Lock results control. Allow editing nullable integer `0–10` Actual BV on Final objectives only (`null` unscored, `0` explicitly scored zero). Reject any objective not in the Final snapshot (`409`), and never mutate snapshots. PI Predictability equals `(Sum of recorded Actual BV of all Final objectives ÷ Sum of Planned BV of all committed Final objectives) × 100`. Show a 0–150% gauge (`< 85%` red, `85–115%` green, `> 115%` amber) and exact values above `150%`. Show a partial-score count label, and show `—` when zero scored or zero committed Planned BV. Render Features against Final baseline without fabricating finalized actual SP. Mark any active Team and PI Feature absent from Final with Planned `—` and an `Added` pill. Render read-only Carry-over (`Next PI`, `Backlog`, `Remove`, or `Not decided` when no decision row exists). Render Dependencies with genuine evidence only. Render live Risks (`Avoided`, `Happened`, `No outcome yet`), editable while the PI is open.
- **FR-012** *(Empty and Closed-PI Board and Brief States — Brief §§11.1–11.2, AC-13, `A4`)*: Keep the empty Team PI Board (`/`) grid intact (`A4`). Keep headers, lanes, capacity headers, drop targets, and the accessible version chip. Show the centred `Nothing planned yet · Team backlog` overlay, disable Lines and zoom, and hide empty plan checks. On a closed PI, show `PI closed <date>`, `At PI close`, and `CLOSED` Sprints on `/`. Read these states from closed-state read models and fixtures. Hide `+ New` and plan checks, disable mutations, and show `Not done` and carry-over strips from `pi_close` snapshots and `pi_carry_over_decisions`. Keep historical viewing and Compare enabled, and render `/pi-brief` `PI results` read-only with `"Final · PI closed <date>"`.
- **FR-013** *(Glossary, Seed Data, Migration, and Living Documentation — Brief §§12.1–12.4, AC-14)*: Add Glossary terms `draft-plan`, `final-plan`, `pi-results`, and `plan-comparison`. Activate `plan-versions` in `src/domain/glossary/destinations.ts` and attach `GlossaryTerm` cards. Ship additive migration `0016` tested across `db:backup` and `db:restore`. Extend `scripts/db/mock-data.ts` with Draft, Final, `v1`, `v2`, `PICommitment`, closed-PI fixtures, comparison diffs, and protected restore cases. Update `README.md`, `CHANGELOG.md`, `docs/REPO_MAP.md`, `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/feature-roadmap.md`, and add ADR `0014`.

### System & Quality Requirements

- **SR-001 (Pure Domain Separation — Constitution Principle III)**: Put core F012 domain logic in pure TypeScript modules. Cover plan comparison (`compare` and `changes_since_draft`), Restore impact classification, PI Predictability, PI Results availability, and base fallback rules. Those modules MUST have zero imports from React, `@xyflow/react`, Next.js, or database drivers.
- **SR-002 (Single Source of Truth and Reused Canonical Services)**: Snapshot capture, Start PI preview, Compare totals, and PI Results MUST consume canonical F009–F011 services. Reuse `getTeamPiCapacity`, `readTeamPiPlannedSp`, Feature roll-up, dependency read models, PI Brief read models, and F008 scheduling. Do not duplicate formulas.
- **SR-003 (Atomic Transactions and Optimistic Concurrency)**: Run snapshot creation, replacement, tombstone deletion with base fallback, and Draft and Final locks atomically inside database transactions. Also run pre-Restore auto-save plus Restore, Undo, and ART Start PI atomically inside database transactions. Failed writes MUST leave zero partial state. Mutations MUST enforce `mutation_version` and preview or Undo fingerprints, returning `409 CONFLICT` on stale writes, archived contexts, or closed PIs.
- **SR-004 (Structural Immutability and Anonymity)**: Database triggers and constraints MUST protect sealed `draft`, `final`, and `pi_close` snapshot rows against direct SQL mutation or deletion. They MUST also protect `plan_locks` and `pi_commitments`. `vote_comments`, `plan_version_votes`, and `plan_version_vote_comments` MUST omit all actor or author columns.
- **SR-005 (Accessibility and Responsive Desktop Behavior — Constitution Principle VII)**: All F012 surfaces MUST pass `@axe-core/playwright` with zero violations at `1440px`, `1024px`, and `768px`. Surfaces MUST support keyboard navigation, focus restoration, `prefers-reduced-motion`, and accessible tooltips (never native `title`). Avoid clipped controls or horizontal page overflow.
- **SR-006 (Zero Regression to F001–F011)**: Existing F001–F011 unit, integration, visual, and E2E tests MUST continue to pass without regression.

### Measurable Success Criteria

- **SC-001 (Unit Tests — Pure Domain Rules)**: 100% of Vitest unit tests pass for pure F012 domain rules. Cover Sprint `2708` (`59 / 51 SP` 116% red against `44 / 47 SP` 94% green). Cover PI totals (`244 / 265 → 245 / 261`, `+1 SP`, `−4 SP`). Cover the Capacity tab (`32 → 29` dev days, `51 → 47 SP`). Cover zero forecast (`—`), `8` work item changes, `R-5`, and `6 changes since v2`. Cover `2` dependency changes plus endpoint or direction change. Cover `changes_since_draft` Feature and Stretch mapping, Restore eligibility, and base fallback by `captured_at`. Cover `"2708 goes over capacity: 59 of 47 SP"`. Cover PI Predictability `34 / 31 = 110%` and `0` against `null` Actual BV. Cover zero-scored and zero-denominator `—`, and IP against final-Sprint Results opening.
- **SC-002 (Integration Tests — Real PGlite Persistence and APIs)**: 100% of Vitest integration tests pass for F012 persistence and APIs. Cover `0015 → 0016` upgrade, `db:backup` and `db:restore`, direct SQL immutability trigger enforcement, and null saved `version_number` rejection. Cover snapshot isolation, monotonic non-reused numbers, Replace updating `captured_at`, and base fallback by `captured_at`. Cover atomic Restore with Buffer deletion and hard-deleted Buffer skipping. Cover fresh Undo: no new version, pre-Restore base restored, deleted Buffers recreated, and second Undo `409`. Cover stale Undo on layout edit (`409`) and Draft lock and Draft vote rejection after Final lock (`409`). Cover Start PI stale review on vote, comment, or Draft lock change (`409`). Cover Commitment trail latest-commitment selection (`D-2`) and rename immunity for captured `train_name`, `team_name`, and `pi_name`. Cover three estimate states (`—`, `Unestimated`, `0 SP`), subsequent live estimation keeping `Unestimated`, and closed-PI `409` guards.
- **SC-003 (Playwright E2E and Visual Tests)**: 100% of Playwright E2E and visual tests pass across `/`, `/plan-compare`, `/pi-brief`, `/program-board`, and `/work-items/[id]`. Every route passes at `1440px`, `1024px`, and `768px` with zero `@axe-core/playwright` violations.
- **SC-004 (Repository Quality Gates and Documentation)**: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, and `npm run build` exit `0`. `npm run test:visual` and `npm run test:e2e` also exit `0`, and all living docs listed in `FR-013` are updated.

---

## Edge Cases

- **First save when no base exists**: Before any version or lock exists, the chip shows `Current plan` and `/plan-compare` shows its empty state. **Save as new version** stays enabled even on an empty board (`A3`, `A4`).
- **Zero tracked changes after a base exists**: Layout-only moves leave `N` at zero and disable manual Save (`"No changes since <base>"`). Locks and pre-Restore snapshots stay enabled (`A3`).
- **Deleting the current base version**: Deleting `v2` tombstones `v2` and never reuses `v2`. The base falls back to the next older surviving version by `captured_at` (or no base), recalculating `N`.
- **Replace (`Save to vN`) timestamp**: Replacing `vN` updates `captured_at` to the new capture time while keeping number `vN`.
- **Restoring with hard-deleted Buffers or moved Features (`D-1`)**: Restore skips hard-deleted work items and hard-deleted Buffers. It also skips items whose Feature moved to another PI or was deleted. Restore lists them in the preview and never resurrects them with their old IDs.
- **Undo after Restore (`D-1`)**: Undo does not create a new version. It restores the pre-Restore base, recreates only Buffers deleted by this Restore from `vN+1`, and clears stored Undo state so a second Undo returns `409`. Any live edit after Restore, including a board layout edit, triggers stale Undo (`409` with fresh preview).
- **Start PI without Draft**: When Start PI auto-locks Final without a prior Draft lock, Azusa does not create Draft. It shows `"Draft not captured"` and rejects subsequent Draft locks and Draft votes with `409`.
- **Stale Start PI review or overlapping active PI**: Start PI returns `409` and refreshes preview if live data changes. That includes unlocked Teams' work items, Buffers, capacity, objectives, risks, dependencies, vote tallies, comments, milestones, or Draft lock state. An existing active `in_progress` PI on the same ART blocks Start PI.
- **PI without an IP Sprint**: Some PIs have no `ip` Sprint. In that case, `PI results` opens at the scheduled start of the final active Sprint once Final is locked (`A5`).
- **PI Predictability zero, partial, or `0` Actual BV**: Zero scored objectives or zero committed Planned BV shows `—`. Setting Actual BV to `0` counts as scored with `0` achieved BV. Unscored committed objectives stay in the denominator (`A5`).
- **Objective not in Final snapshot and Added Features**: Azusa blocks objective creation after Final lock (`409`). An objective not in the Final snapshot cannot be scored (`409`). Any active Team and PI Feature absent from the Final snapshot appears in PI Results with Planned `—` and an `Added` pill.
- **Reduced motion on Changes since draft**: Under `prefers-reduced-motion: reduce`, `Draft → Final` applies the tint for 5 seconds and clears it without fade animation.
- **Closed PI historical isolation**: A closed PI's board and PI Results read from closed-state read models (`pi_close` snapshot and `pi_carry_over_decisions`), unaffected by later transfers. Live risk mutations are disabled once the PI is closed (`A4`).

---

## Data Considerations

The physical schema is defined in `data-model.md`. Conceptual storage requirements are:

1. **Queryable Sealed Snapshot Storage (`PlanVersion` and Normalized Child Rows)**:
   - Store `PlanVersion` metadata keyed by `(team_id, pi_id)` with `version_kind` (`draft`, `final`, `saved`, `pi_close`). Require non-null positive monotonic `version_number` for `saved` rows. Include an optional 40-character note, `captured_at`, `is_sealed`, a tombstone marker, and audit columns.
   - Store snapshot payloads in normalized per-entity child tables keyed by `plan_version_id`, not one opaque JSON blob. Keep presentation and calculation values self-contained.
   - Enforce immutability of sealed snapshots, `plan_locks`, and `pi_commitments` with PostgreSQL triggers as well as application checks.
2. **Base Pointer and Undo State (`team_pi_plan_bases`)**:
   - Persist `base_plan_version_id`, `last_restore_safety_version_id`, `last_restore_source_version_id`, `last_restore_previous_base_version_id`, `last_restore_deleted_buffer_ids_json`, and `last_restore_post_fingerprint` per `(team_id, pi_id)`.
3. **Permanent Locks (`plan_locks`) and Immutable Commitments (`pi_commitments`)**:
   - Enforce at most one `draft` lock and one `final` lock per `(team_id, pi_id)`.
   - Enforce at most one `PICommitment` per `(team_id, pi_id)` and at most one active `in_progress` PI per ART.
   - Capture immutable `train_name`, `team_name`, and `pi_name` on `pi_commitments` at Start PI so renames never alter historical labels.
4. **Independent Scoring, Anonymous Votes, and Normalized Carry-Over Decisions**:
   - Persist Actual BV scoring (`pi_objectives.bv_actual`, `scored_by`) and live risks independently of locked snapshots.
   - Keep `vote_comments`, `plan_version_votes`, and `plan_version_vote_comments` free of actor or author columns (`SR-004`).
   - Store carry-over decisions in normalized `pi_carry_over_decisions` referencing `destination_pi_id` and `destination_iteration_id` without duplicating item metadata. Absence of a row means `Not decided`.
