# ADR 0011 — Team PI Board and Allocation

**Status** — Accepted for F009 / 0.12.0

## Context

The [brief](../../features/009-team-pi-board-allocation.md) and [v5.0 handoff](../../handoffs/azusa-handoff-v5.0.zip) introduce freehand planning alongside the [ranked Team Backlog](0010-team-backlog.md). The same Story or Bug can be edited from either screen. Coordinates alone cannot determine its schedule, rank, or commitment.

## Decisions

- **Canvas.** The [Phase 01 spike](../../../specs/009-team-pi-board-allocation/tasks.md) confirmed that a bounded `@xyflow/react` canvas supports controlled drag and zoom. The surrounding scroll container owns both axes and keeps Sprint headers and Project labels fixed. Persist logical pixels relative to a Sprint and lane so zoom does not change the saved layout.
- **Placement.** Scope layout by Team, PI, and view. Reads auto-place missing or invalid cards without writing. The first layout write materializes the other auto-placed subjects, replacing known stale placements so cards retain their positions on reload.
- **Scheduling.** Reuse `applySprintChangeInTx` for confirmed scope changes. Validate placement and item version on the server. Commit scheduling, rank changes when required, designation, history, and layout together. A Stretch card overlaps two adjacent Sprints by at least 25% of its width on each side. Charge all its points to the earlier Sprint. Recommitting it does not create a formal commitment.
- **Capacity (A2).** The board and planner share the same Planned SP calculation. Reserved Buffers contribute once. The Team deduction mode supplies a default for subsequent bulk edits and leaves saved PI deductions intact.
- **Feature status (A3) and spans (A4).** Derive status from all non-Removed children. Derive the horizontal span from scheduled children in the displayed PI. Persist only vertical positioning for the Feature bar. This avoids synchronizing a second editable schedule.

## Consequences

External schedule or designation edits can invalidate a placement. Project moves preview and reset affected placements in the same transaction as the move. Moving a Feature to another PI preserves child schedules. The [data dictionary](../data-dictionary.md#f009-team-pi-board-and-allocation) describes the six new tables. Formal PI and Sprint commitments remain future work.
