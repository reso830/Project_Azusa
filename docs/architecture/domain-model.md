# Conceptual domain model

**Baseline:** Data Model v0.6 (2026-11-20), Roadmap v0.2, and Constitution Principle III. The source is `azusa-handoff/docs/azusa-data-model.md` inside the [v2 handoff](../handoffs/azusa-handoff-v2.zip), with its work-item and Sprint-planning decisions. This document carries that blueprint into the repository; it is not a finalized physical schema.

**Implementation status** — F001–F005 implement the local foundation, organization and cadence, work allocation, capacity, and Team Calendar. F020 consolidates shared organization configuration in `/settings`. F021 adds personal `/preferences` for the local operator. F006 implements the Project & Feature Registry at `/projects`. F007 implements Stories and Bugs at `/work-items`. F008–F019 remain conceptual. See the [physical dictionary](data-dictionary.md), [roadmap](../feature-roadmap.md), and [constitution](../../.specify/memory/constitution.md).

## Ownership and planning scope

- A Project is a long-lived Train umbrella, may span PIs and Teams, and derives participating Teams from owned work. Feature and Epic are two names for the same entity. F006 uses **Feature** in the UI and defers configurable naming. A Feature belongs to exactly one Project, one owning Team, and one PI. Other Teams' work uses separate Features/Stories linked by dependencies.
- A Story requires Project and Team; Feature is optional. A Feature-parented Story must share its Project and Team. Bug is a separate Project/Team-parented type restricted to the Bugs category. Support work also counts as SW maintenance; it is not automatically overhead.
- Each Feature, Story, and set of StorySlices stays within its PI boundary. A committed Story has one Sprint slice; Stretch may have multiple slices within one PI whose planned shares sum to the Story SP. Selecting a Sprint sets the Story PI; a PI different from its Feature's PI produces an advisory warning rather than a block. PI-only items need no Sprint; unscheduled backlog items need no PI.
- PI Objective committed/uncommitted is independent of work-item committed/stretch/unplanned designation. Backlog rank is priority; there is no separate priority field.
- Training, Retrospective, and General Work are non-story capacity activities, require no Project, and deduct time rather than earn SP. Product changes belong to development work (including Tech debt/Enabler); learning/ritual/exploration belongs to Training. Never count the same effort as both SP and overhead.

## Organization and dated calendar

| Concept               | Relationships and invariants                                                                                                                                                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Train / ART           | Owns default categories, calendar configuration, and common PI/iteration cadence.                                                                                                                                                                          |
| Team                  | Belongs to Train; default workday 8.0 hours, deduction mode, `sprint_offset_workdays` of −1/0/+1 working day, and `planning_style` of `owner` or `distributed`. Keeps shared ART iteration identity; planning style is snapshotted at Sprint Commitment.   |
| Member                | Dated Team assignments, identity and display fields, role, `fte_factor`, and Location. Only the `Team member` role contributes development capacity (F004 A4). FTE handles part-time or new-joiner capacity. |
| User / Role           | Admin, RTE, SM, PO, Team member, tentative Business Owner. Single operator now; RBAC later. Retain actor/timestamp provenance.                                                                                                                             |
| PI                    | Train, name, configured start/end, lifecycle. Admin/RTE configures boundaries and uses Start PI for participating Team commitments.                                                                                                                        |
| Iteration / Sprint    | PI, custom name, scheduled dates, development/IP kind. Admin/RTE configures count, dates, and 2/3/4-week lengths. YYWW naming is optional and based on ISO ending week. Sample dates/counts are illustrative.                                              |
| Team Sprint schedule  | Team/iteration scheduled dates or relative working-day offset; stagger does not create a new ART iteration identity.                                                                                                                                       |
| Location / Holiday    | Country/subdivision, IANA zone, calendar source; dated holiday portion/source/confirmation with library seed and company/manual overrides. Member location controls local holidays.                                                                        |
| Absence / AbsenceType | Member/date/portion/type/planned/active-or-cancelled, `affects_capacity`, optional note. The catalog governs capacity impact. Legacy `extra_hours` is unused. Reserved leave still uses a placeholder date that can later move. |
| SprintCeremony        | Team/Sprint, name, and clock-time duration. A Sprint has at most one recurring Daily stand-up. Other ceremonies have a date. Assigned Members attend.                                                                                                   |
| Meeting               | Team/date/name/duration with whole-Team or named attendees. Attendance stays visible without reducing development capacity.                                                                                                                                                     |
| Overtime | Stored in `planned_overtime`, unique by Member, date and kind. Edit by ID and preserve kind. Planned overtime contributes after the Sprint clamp. Actual overtime is a past-date record with zero capacity effect. |
| Milestone             | Team/date/name and `scope=team`. Milestones have zero capacity effect and take precedence over ceremony tint. ART milestones belong to a later feature.                                                                    |

## Local operator and preferences

The local operator is selected explicitly from active Members. Personal profile edits reuse the Member’s display fields. Role, Location, FTE, and dated Team assignments remain organization data managed in Settings. Each Member can retain a preference row across unlinking and archival. A hard delete cascades to that Member’s preferences, and a missing or archived linked Member prompts selection again. [ADR 0006](decisions/0006-local-operator-preferences.md) describes launch, Team, and calendar rules.

## Capacity and work allocation

| Concept                       | Rule                                                                                                                                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Category                      | ART-owned name, short label, color, kind, and order. Development categories carry a semantic role and an integer default percentage. Overhead categories have neither. Archiving excludes a category from active totals and preserves its references. |
| TeamCategoryDefault | A Team's development-category percentage override. Missing defaults inherit the current ART value. The explicit effective split is copied when a PI is created, and when a Team is created for its active non-closed PIs. |
| TeamCategoryAllocation | Explicit percentage per Team, PI, and development category. Existing PIs do not live-inherit defaults. A category added after PI creation starts at 0%. Saving requires a 100% total, and reset explicitly copies current Team defaults. F012 owns immutable commitments. |
| OverheadDeduction             | Fixed quarter-hour increments of deducted time scoped to Member, Team, Sprint, and overhead category. F004 writes `pi_plan`. Sprint Planning owns `sprint_adjusted`. Deduct once after FTE. |
| TeamPiVelocityOverride        | Explicit normalized velocity for one Team and PI. A stored zero is valid. Clearing it allows the normal fallback chain. |
| OverheadTicket                | Proposed F013 Team/Sprint/category activity record with title, Member, hours, optional date, and notes. F013 must revise the v0.6 ticket workflow to use F020's unscaled, post-FTE overhead deductions. Capacity flags planned overhead that exceeds post-FTE availability. |
| UnplannedDeduction / activity | Member(s)/date/duration/category/note for actual Sprint overhead; no Project or Story parent.                                                                                                                                  |
| Buffer                        | Team/Sprint/category/title/holder/SP/PI-planned SP. Reserves unknown work, counts toward planned load, remains outside commitment. Revisit at Sprint Planning; release unused SP at closure; never velocity credit.            |
| BufferDraw                    | Buffer/work item/SP. Replaces reserved SP with traceable actual work so planned load stays flat; overdraw warns.                                                                                                               |

The engine calculates in minutes and derives days using the Team workday (default 8.0 hours, 1.0–24.0 in half-hour increments). PI planning presents days and Sprint Planning presents hours. FTE is the sole capacity multiplier. Normalized velocity bridges time and points. The display-only buffer rule below applies to future distributed planning.

For each capacity-contributing Member `m` and Team Sprint `i`, Team-scheduled weekdays intersect dated Team membership. Effective Location holidays and active capacity-affecting absences remove time once per affected half-day. Estimated holidays count immediately. Historical calculations use the Member's current role, FTE, and Location. Archived Members can contribute to Sprints that ended before today.

```text
available_minutes(m,i) = assigned Team-scheduled working time after holidays and absences
post_fte_minutes(m,i) = available_minutes(m,i) * fte_factor(m)
dev_minutes_raw(m,i) = max(0, post_fte_minutes(m,i) - overhead_minutes(m,i)) + planned_overtime_minutes(m,i)
dev_days_raw(m,i) = dev_minutes_raw(m,i) / workday_minutes
team_dev_days_raw(i) = sum(dev_days_raw(m,i)) for eligible Members
velocity(i) = Sprint override ?? Team/PI override ?? rolling normalized velocity ?? Team seed
forecast_sp_display(i) = round(team_dev_days_raw(i) * velocity(i))
```

Ceremonies and meetings remain visible as events. Daily development cells show post-FTE availability plus planned overtime, including eligible assigned weekend overtime. Sprint overhead is displayed separately in unscaled hours. The upgrade to migration `0005` accepts the resulting recalculation and records review notices for affected Team/PI pairs. See [ADR 0005](decisions/0005-team-calendar-and-availability.md).

Rolling velocity divides summed completed development SP by summed actual development days over the Team's configured window (default four Sprints), including IP. Use the Team seed until the window fills when a seed is set. PI forecasts sum displayed Sprint SP, and whole-SP category budgets use largest-remainder allocation per Sprint. Team Settings stores one `fixed_hours` or `percent` deduction mode and separate per-category values for each mode. Percent bulk deductions use post-FTE availability. See [ADR 0004](decisions/0004-capacity-engine-and-planner.md).

Future planned SP includes committed and Stretch slice SP and buffer SP. Load divides planned SP by the applicable displayed forecast or budget. The on-target range is 85–115%.

- **Owner planning:** member load = (owned Story SP + held buffer SP) / (member dev days × velocity).
- **Distributed planning:** member load = (assigned task hours + held buffer SP × `hours_per_sp`) / member dev hours, where `hours_per_sp = team_dev_hours / forecast_sp`. This buffer conversion is display-only, derived, not stored, and never feeds capacity/velocity. Untasked stories warn because their SP is on nobody's member load.

## F006 Project & Feature Registry

- A Project belongs to one ART and can span Teams and PIs. Its name is unique within the ART ignoring case, and its participating Teams are derived from its Features. Project colour is stored as a six-digit hex value.
- A Feature has a stable ID, an ART-unique editable key, and exactly one Project, owning Team, and PI from its ART. Automatic `F-<n>` keys advance monotonically within the ART. Features share a 16-colour pastel palette of eight unchanged v3.1 handoff colours and eight approved additions.
- The **Current High-Level Estimate** is the highest-numbered entry in **Estimate History**. Operators can edit that revision until a new one is added. Each revision stores a positive value in days, weeks, or SP, with optional note and audit metadata. These values are independent of planned, committed, and actual Story Points.
- Permanent deletion requires confirmation. A Project with Features cannot be deleted until it is emptied. The registry can move its Features to another Project in the same ART. Deleting an unreferenced Feature removes its estimate revisions and preserves the ART’s key sequence. An ART, Team, or PI with registry references cannot be deleted.

See [ADR 0007](decisions/0007-project-feature-registry.md) for the design decisions.

## Work items, layouts, and execution

F007 uses immutable UUIDs and global `WI-N` keys. Every Story or Bug belongs to a Team, ART, Project, and eligible development Category. An optional Feature must belong to the same Project and Team. A Sprint requires an Owner and supplies the PI. Stories and Bugs use the same SP scale. Future backlog, dependency, task, and commitment models are included below for context.

| Concept                        | Fields and rules                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project / Feature              | F006 implements ownership, keys, High-Level Estimate revisions, and colours. Future board spans derive from child slices.                                                                                                                                                                                                   |
| Story                          | Project/Team, optional Feature/PI, category, current/actual SP, designation/stretch reason, state, owner required once in a Sprint, full-story `as_a`/`i_want`/`so_that`, description, target date, optional milestone, blocked flag/reason, Removed reason/note, rank.                                                                                                       |
| Bug                            | Shared planning/ownership/history fields, Bugs category, distinct type/workflow; severity S1 Critical/S2 Major/S3 Moderate/S4 Minor; environment production/staging/qa/development; version; device/OS; expected/actual result; description; ordered ReproSteps. Severity is set at triage. No story statement or AC list; expected result supplies its acceptance criterion. |
| ReproStep                      | Bug/order/text, add/remove/reorder.                                                                                                                                                                                                                                                                                                                                           |
| StorySlice                     | Work allocation per occupied iteration with planned/confirmed actual share; no cross-PI slices. Carry-over derives from a previous unfinished slice.                                                                                                                                                                                                                          |
| Task                           | Story/Bug parent, optional slice, assignee, title, estimate/remaining hours, state; refined at Sprint Planning rather than PI board. Defaults to work-item owner; assigning a Story to a member defaults its tasks to that member.                                                                                                                                            |
| ChecklistItem                  | Work item/list (`ac`, `dor`, `dod`)/text/order/from-template/state (`not_done`, `done`, `na`). N/A excluded from counts. Close review warns on remaining AC where present plus DoD, not hard-blocks.                                                                                                                                                                          |
| ChecklistTemplate              | Team/list (`dor`, `dod`)/kind (`story_full`, `story_light`, `bug`)/ordered text. Copy applicable defaults into new items; allow item additions. Light stories receive no DoR template.                                                                                                                                                                                        |
| Tag / WorkItemTag              | Universal app-wide unique lower-case hyphenated tag names, linked many-to-many across Teams/Trains.                                                                                                                                                                                                                                                                           |
| Dependency                     | Directed internal link: **A → B means A is predecessor, completed before B starts**. Cross-Team/Project/Feature allowed; Stretch dependency applies to whole Story, not slice. Ordering violations warn. Existing conceptual `from_story`/`to_story` names do not settle future Bug relationship typing.                                                                      |
| ExternalDependency             | Outside-ART owner/department/description/availability/status and links to internal dependent work. Never fabricate an internal Story for an external prerequisite.                                                                                                                                                                                                            |
| Workflow / State               | Per type, ordered active/waiting/done typing, optional WIP, `counts_as_completed`. Record every transition in StateChange.                                                                                                                                                                                                                                                    |
| BoardInstance / BoardPlacement | View type, PI, Team/ART scope and coordinates. Position is view-specific and independent of scheduling/capacity.                                                                                                                                                                                                                                                              |
| Discussion / history           | Shared work-item discussion and traceable events; detailed physical design belongs to its feature.                                                                                                                                                                                                                                                                            |

| Derived layout                              | Content                                                   | Checklists   | Close action                           |
| ------------------------------------------- | --------------------------------------------------------- | ------------ | -------------------------------------- |
| Full Story: Feature development category    | Statement and description                                 | AC, DoR, DoD | Close story                            |
| Light Story: Enabler, Estimation, Tech debt | Description                                               | AC, DoD      | Close enabler / estimation / tech debt |
| Bug                                         | Report/environment/repro/expected/actual, severity header | DoR, DoD     | Close bug                              |

Layout derives from type and Category. Story recategorization preserves hidden statement and DoR fields. Story ↔ Bug conversion clears incompatible active fields and records their contents in an immutable History snapshot. All three layouts share planning, discussion, history, and removal/deletion controls. Tasks, dependencies, and commitment trail are read-only unavailable sections until their owning features ship.

Each ART has read-only **Delivery** (New → Parked → Active → Quality Check → Acceptance → Closed) and **Bug** (Triage → Parked → Investigating → Correcting → Verification → Closed) workflows. Their target States are Acceptance and Verification respectively. The shared canonical library classifies Parked as waiting and Verification as done. Transitions may select any applicable State under the lifecycle rules and write StateChange history. Removed sits outside the workflow with its own flag and reason. Blocked is independent of State.

Team moves preserve the type, identity, and history. A same-ART move keeps Project and Category, while a cross-ART move requires a destination Project and compatible Category. Moves clear incompatible team or schedule assignments and append a TeamChange. Current ownership and historical transfer references protect parent records from deletion. Permanent item deletion passes through the commitment guard before removing owned data.

Migration [0009](../../src/persistence/migrations/0009_work_item_management.sql) seeds the shared library and ART workflows and backfills development-category assignments. The [data dictionary](data-dictionary.md#f007-work-item-management) lists the F007 tables and their constraints. [ADR 0009](decisions/0009-work-item-management.md) records the design decisions.

Removed retains the item and History, requires a type-specific reason, and accepts an optional note. Future planning and reporting exclude removed work from velocity, throughput, and say/do while retaining committed history. Delete is reserved for accidental creation.

Derived values include layout, carry-over, target-after-milestone warning, aging from StateChange (amber ≥3 days, red ≥5), and missed target when today exceeds target before Acceptance/Verification. Do not add redundant persisted fields merely for a screen.

## Versions, commitments, Actuals, and lifecycle dates

| Concept                 | Event and immutable meaning                                                                                                                                                                                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PlanVersion             | Explicitly saved full current PI planning snapshot, including unchanged records and revisions, relationships/dependencies, capacity assumptions/allocations, objectives, risks, milestones, layout. A mid-PI v3 replan retains earlier versions and is not an official commitment. |
| PICommitment            | Admin/RTE **Start PI** captures participating Teams' current plans, Member × Sprint capacity totals, overhead deductions, and Buffers. The Start PI action creates the baseline. |
| SprintCommitment        | SM **Start Sprint** captures the current reviewed Sprint Plan, including Member capacity totals, resolved velocity and source, forecast, planning style, deductions, and Buffers. A backdated effective date does not reconstruct an earlier plan. |
| SprintClosure / Actuals | SM **Close Sprint** confirms final Story/slice actual SP, actual capacity/outcomes, released buffers. Removed-after-commitment items remain informational and never count in say/do.                                                                                               |
| StateChange             | Immutable item/from/to/when/by transition event independent of snapshots.                                                                                                                                                                                                          |

Commitments retain capacity totals in integer minutes, remain immutable, and are not overwritten by Plan Versions or finalized Actuals. The trail is **PI Commitment → Sprint Commitment → Actuals**, plus mutable **Current**. Removed trails end in Removed. Added-after-PI items have no PI entry; Stretch can have separate Sprint slice commitments. Shared snapshot infrastructure is allowed, but these business meanings remain distinct and queryable; full planning snapshots and independent lifecycle commitments are settled requirements.

The suggested normalized storage/read-model concepts are `plan_version` with queryable version entries, `pi_commitment`, `sprint_commitment`, `sprint_closure`, execution/state-change records, and a `plan_trail` comparison model. They describe future access patterns, not F001 tables. Arbitrary Plan Version comparisons must be labeled as such rather than presented as official commitments.

Store three Sprint date concepts separately: **Team scheduled start/end**, **SM-selected effective start/close date**, and **action timestamp**. Early/late closure or retroactive entry never rewrites the scheduled cadence. Start review shows Story count, committed scope/SP, Stretch, buffers, forecast/load, dependencies, and advisory warnings. If Monday's 40 SP became 48 SP by Wednesday, backdating Start Sprint to Monday after reviewing 48 commits **48 SP**, with Monday effective date and Wednesday action timestamp. Close review confirms prefilled Actuals and preserves transition/planning history.

Other PI artifacts: `PIObjective` (Team/PI/text, committed flag, planned/actual BV, scoring owner, Feature links), `Risk` (Team/PI/text, ROAM, owner), and `ConfidenceVote` (Team/Train, PI, counts for votes 1–5). Objective commitment is independent from Story designation.

## Metrics, boards, and feature ownership

Compare PI/Sprint commitment capacities with Actuals at the same level. Velocity uses completed point-bearing work and confirmed Stretch slice Actuals; buffers and Removed items earn no velocity. Bug SP/velocity treatment must be clarified in work-item/metrics work. Say/do counts committed items only, excluding Stretch, buffers, and Removed. Throughput counts each Closed item once by type/category. PI predictability compares actual/planned BV on committed objectives. Sprint predictability formula belongs to F016/operator clarification and must use Sprint Commitment, not latest PlanVersion. Flow efficiency uses active time/total cycle time, with typing/threshold decisions in metrics work. Severity/environment enable later defect metrics.

Team PI board is Project × Iteration; ART board is Team × Iteration with each Feature only in its owning Team row. Feature bars derive from slices. Freehand placement does not schedule work; predecessor links may cross Teams/Projects and external dependencies may use a dedicated swimlane. Stretch spans stay inside the PI. Plan warnings are advisory.

| Roadmap v0.2           | Owning features and responsibilities                                                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0 Foundations         | F001 infrastructure; F002 organization/cadence; F003 categories/allocation; F004 capacity; F005 dated calendar/availability                              |
| M1 Team PI Planning    | F006 registry; F007 work items; F008 backlog; F009 Team PI board/allocation; F010 dependencies; F011 PI brief; F012 full Plan Versions and PI Commitment |
| M2 Sprint Execution    | F013 planning/Start Sprint; F014 iteration workflow/history and buffer draws; F015 closure/Actuals                                                       |
| M3 Metrics & Reporting | F016 metrics and chart evaluation; F017 Team dashboard; F018 ART dashboard/reporting                                                                     |
| M4 ART-Level Planning  | F019 owning-Team ART board, shared cadence/offsets, cross-Team/external dependencies, Train milestones                                                   |

Remaining chart/UI, holiday-source, WIP enforcement, dependency physical typing, and metric details are decisions for their owning feature. They do not reopen the settled ownership, capacity, full-version, or commitment rules above.
