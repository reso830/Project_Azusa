# ADR 0013 — Team PI Brief

**Status** — Accepted for F011 / 0.14.0

## Context

The [brief](../../features/011-team-pi-brief.md) and [v7.1 handoff](../../handoffs/azusa-handoff-v7.1.zip) summarize one Team's plan for one PI on a single page. Three of its cards need new records: PI objectives, confidence votes, and risks. The other three (Features, capacity, dependencies) already have owners in F004, F006, F009, and F010. The handoff also changes the [F010 dependency workflow](0012-dependencies-delivery-flow.md).

## Decisions

- **Live view, F012 boundary (A1).** `/pi-brief` reads the current plan. The Draft/Final/PI results steps, plan locks, Plan Versions, PI Commitment, and actual business value belong to F012. Export PDF and Present are deferred without placeholder controls.
- **No copied figures.** Features, capacity, and dependencies come from the existing services. The brief stores no totals, spans, or statuses.
- **One membership rule.** `isWorkItemInTeamPi` decides which work items count for a Team and PI: the item's own PI, or its Feature's PI when it has none. Removed items are excluded. Lifecycle cleanup uses `isWorkItemRetainedInTeamPi`, which ignores removal so that Restore keeps links.
- **Anonymous votes.** Vote tallies and comments have no actor columns. Recording a new vote keeps the replaced tally as history.
- **Risk keys (A4).** A counter per Team and PI allocates `R-01`, `R-02`, and so on, so a deleted key is never reused. Only a Title is required. Delete is confirmed and leaves the linked records alone. A Feature page lists only risks linked directly to that Feature.
- **Polymorphic risk links (D-Q4).** `risk_links` stores a target type and ID so one table covers Features, work items, both dependency kinds, and Sprints. The database cannot enforce these references. Each delete, unlink, or move that invalidates a target therefore removes the link in the same transaction, raises the risk version, and records `links_changed`. A move within the same PI keeps links, as does Remove. Saving a risk validates only newly added links.
- **External direction and placement (A2, D-Q1, D-Q2).** Direction belongs to the shared external record. Without a date or manual placement, Landing Sprint follows the earliest linked Sprint for incoming records and the latest for outgoing ones. A date selects the Sprint that contains it. A date between two active Sprints of one PI selects the preceding Sprint; archived Sprints and dates outside a PI leave it unset. A Landing Sprint set explicitly, by dragging a tracker or in the create request, overrides both until the expected date is set or cleared. Reversing direction resets the status to Upcoming. This replaces the F010 rule that kept Expected date and Landing Sprint independent.
- **Dependency status (A3, D-Q3).** Incoming external rows evaluate Sprint order and calendar urgency separately. Arrived wins, then a late Sprint, then an overdue date. A completed predecessor gets a `Done` cue and keeps its timing status. Internal links keep an optional Display name.
- **Raw capacity (A5).** The Raw view divides planned use by FTE-adjusted gross member-days. Without a Sprint forecast it shows Available capacity and no load band. The Sprints view shows Committed and Buffer points together and Stretch as a hatched segment, with the breakdown in a tooltip.

## Consequences

An ART, Team, or PI with brief records cannot be deleted, and neither can a Sprint that a risk uses. Risk key counters are the exception and cascade with their Team or PI. New operations that delete or move a linkable record must call the shared reconciliation functions in `brief-guards.ts`. [Migration 0015](../../../src/persistence/migrations/0015_team_pi_brief.sql) is additive and marks existing Landing Sprints as manual so upgrades do not move them. The [data dictionary](../data-dictionary.md#f011-team-pi-brief) describes the eight new tables. The schema accepts ART-level risks, which F019 can add later.
