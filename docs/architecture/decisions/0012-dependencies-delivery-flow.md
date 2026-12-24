# ADR 0012 — Dependencies and Delivery Flow

**Status** — Accepted for F010 / 0.13.0

## Context

The [brief](../../features/010-dependencies-delivery-flow.md) and [v7.0 handoff](../../handoffs/azusa-handoff-v7.0.zip) add predecessor and successor links between Stories and Bugs, and prerequisites from outside Azusa, to the [Team PI board](0011-team-pi-board-allocation.md). Links cross Features, Projects, Teams, and ARTs. They must stay consistent when items are rescheduled, removed, duplicated, or moved to another ART.

## Decisions

- **Pure engine.** Graph, timing, classification, and plan-check rules live in `src/domain/dependencies/` with no React, React Flow, or database imports. The board, Work Item, and Feature read models call the same functions.
- **Cycle safety.** Every internal link insert takes the transaction-scoped advisory lock `azusa:dependencies:graph` before its cycle check ([research §2](../../../specs/010-dependencies-delivery-flow/research.md)). Row locks on the two endpoints cannot stop disjoint inserts from closing a longer cycle together. Cycle checks include links to Removed items (A3), so restoring an item never creates a cycle.
- **Timing (A1).** A Stretch item depends as a whole on its single assigned Sprint. Same-ART links compare canonical Sprint start dates. Cross-ART links compare each Team's offset Sprint dates.
- **External dependencies (A2, A5, OD1–OD3).** A record belongs to one ART and is reusable by that ART's items. Links survive a cross-ART move and compare against the landing Sprint's canonical dates. Expected date and Landing Sprint are independent fields. Arrived clears lateness, and trackers show no status icon. Delete is one confirmed transaction that removes the record, its links, and its placement. It fails with a conflict and refreshes the list if the linked items changed meanwhile.
- **Board.** The board draws lines as an SVG layer synchronized with the canvas rather than as React Flow edges. This keeps routing a pure function of card geometry. Trackers and mirrors share the bottom External dependencies lane through new `board_placements` subject types. Only board materialization writes mirror placements, and Buffers are never placed in this lane (A4).

## Consequences

Plan checks become live `Order` and `Cross-team` issues next to F009 `Load`. External dependencies restrict deletion of their ART and Landing Sprint until they are deleted. [Migration 0014](../../../src/persistence/migrations/0014_dependencies_delivery_flow.sql) is additive. The [data dictionary](../data-dictionary.md#f010-dependencies-and-delivery-flow) describes the three new tables. PI Objectives, Risks, and ART-board dependency views remain later work (F011, F019).
