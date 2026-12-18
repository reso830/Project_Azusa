# ADR 0010 — Team Backlog

**Status** — Accepted for F008 / 0.11.0

The [Feature brief](../../features/008-team-backlog.md), [approved clarifications and deviations](../../../specs/008-team-backlog/spec.md), and [v4.1 handoff](../../handoffs/azusa-handoff-v4.1.zip) define a ranked Team work list and its scheduling behavior. F008 builds on the shared F007 Work Item model in [ADR 0009](0009-work-item-management.md).

## Decisions

| Decision | Adopted behavior |
| --- | --- |
| Ranking (A4, A7) | One `backlog_rank` per Work Item, unique within Team, with lower positive settled numbers ranked higher. Initialize gaps at 1024. Creation, duplication, restoration, Team transfer, cross-section menu moves and modal/page Sprint changes append at the destination's bottom. Anchored drag, keyboard and Move up / Move down operations explicitly place an item relative to a visible neighbor. |
| Transaction and concurrency | Lock Team rows before Work Item rows. Transfers lock both Teams in ID order and revalidate the item's Team after locking it. Validate both moved-item and anchor mutation versions for anchored moves. Preserve relative order of other items, including hidden filtered rows. UI reports rejected moves and reloads authoritative state after `409 CONFLICT` or deleted-anchor `404 NOT_FOUND`. |
| Sprint change (A1, A2, A7; v4.1 §§1.1–1.2) | `applySprintChangeInTx` supplies the shared Sprint-change rules for Backlog moves, Work Item PATCH and Team transfer. Actual Sprint changes reset Stretch to Committed, clear its reason and record one planning History event when applicable. Assigning a Sprint derives PI and can emit a Feature/PI advisory warning. Clearing Sprint preserves PI unless Work Item PATCH explicitly supplies a valid override. Same-Sprint reorders preserve Sprint, Stretch, State, Owner and SP. |
| Started Sprint (A3) | Before formal start, moves into and out of Current Sprint are allowed for open items. A Team-scoped `(teamId, sprintId)` guard blocks scope changes when F013 supplies formal started state, reserving them for replanning. F008 defaults this lookup to false. Within-section reordering remains available. |
| Ended Sprint (A6) | Derive Ended from the Team-offset scheduled end date and server-resolved operator today. Show a selected-PI Ended section while it holds at least one non-Removed, non-Closed item before applying filters. Include Closed rows in displayed estimates. Permit moves out and within-section ordering. Reject new assignments to Ended Sprints, exclude them from scheduling pickers except for an item's existing assignment, and preserve unrelated edits. Closed items require reopening to change Sprint. |
| Read model (A5, D1–D11) | Render Board 5b with `WI-N` keys, linked Feature details and applicable flag indicators including the v4.1 Stretch hexagon. Counts/SP reflect current estimates. Exclude Removed rows and unrelated PIs, and retain filtering in the API only. Round 1 UAT restores disabled Sprint Board and Planning icons pending F014 and F013. |
| Carry-over (F015) | Expose `isCarriedOver`, `carriedOverFromSprintId`, and `carriedOverFromSprintName` in the row read model. Sort authoritative carried work first in its Sprint and display amber treatment. Until F015 provides the data, the default is false with null provenance. Ordinary Sprint moves do not create carry-over records. |

## Persistence and recovery

Migration [0011](../../../src/persistence/migrations/0011_team_backlog_ranking.sql) adds `work_items.backlog_rank`, backfills each Team in creation timestamp, numeric work-item key and ID order, then enforces `NOT NULL` and unique `(team_id, backlog_rank)`. The `(team_id, is_removed, backlog_rank)` index supports list reads. Ranks include Removed items so restoring an item can allocate a fresh bottom rank.

When no rank gap or bottom headroom remains, `rebalanceTeamBacklogRanks` in the [work-item store](../../../src/application/work-items/work-item-store.ts) uses two raw SQL updates in the Team-locked transaction. First assign unique negative positions ordered by rank, then restore positive multiples of 1024. This avoids intermediate uniqueness collisions while preserving unrelated `updated_at` and `mutation_version` values. Settled ranks are positive by application invariant. Physical backup and restore retain ranks along with the rest of the work-item records.

## Integration boundaries

The `/backlog` UI uses `OrganizationContext`, `@dnd-kit`, F007's shared creation and detail modals, and F022's Glossary term/destination registry. `GET /api/backlog` and `POST /api/backlog/move` use the [Backlog service](../../../src/application/backlog/backlog-service.ts) and [pure domain rules](../../../src/domain/backlog/). The server resolves calendar dates from its current clock and the saved home timezone or validated viewer timezone. Shared F007 browser requests forward the same viewer timezone to draft options, creation, reads and edits. Successful mutations refresh the Backlog immediately, including while the modal remains open.

The [API contract](../../../specs/008-team-backlog/contracts/api.md), [data model](../../../specs/008-team-backlog/data-model.md), and [verification tasks](../../../specs/008-team-backlog/tasks.md) describe the transaction and test boundaries. F012, F013, and F015 own official commitments, formal Sprint lifecycle and actual carry-over decisions respectively.
