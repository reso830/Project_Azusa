# Pre-Implementation Plan Review Checklist: Team Backlog (F008)

**Feature**: F008 — Team Backlog (`008-team-backlog`)

**Gate**: Pre-Implementation Review

**Review date**: 2026-12-17

**Gate result**: PASS

---

## 1. Scope Alignment
- [x] **1.1** Every requirement in `docs/features/008-team-backlog.md` and `specs/008-team-backlog/spec.md` (`FR-001`–`FR-010`, `A1`–`A7`) is mapped to concrete components in `plan.md`.
- [x] **1.2** All Non-Goals are respected: no Plan Versions, no PI/Sprint Commitments (`F012`/`F013`), no Sprint Planning capacity/buffers/tasks (`F013`), no Sprint Board/Kanban (`F014`), no Sprint Closure/Actuals/carry-over generation (`F015`), no PI Board/Dependencies (`F009`/`F010`), and no separate Priority field.
- [x] **1.3** Sprint Board (F014) and Sprint Planning (F013) section-header icons are explicitly omitted (`A3`, `D3`).
- [x] **1.4** `/work-items` (F007 lookup) and `/work-items/[id]` remain functional through the planned shared-component changes.

## 2. Architecture Soundness
- [x] **2.1** Strict layering is preserved (`src/domain/backlog/` pure rules → `src/application/backlog/` transactional orchestration → `src/persistence/` Drizzle/PGlite → `src/app/` & `src/ui/`).
- [x] **2.2** One shared domain operation (`applySprintChangeInTx`) handles Sprint changes for `/api/backlog/move`, F007 `PATCH /api/work-items/[id]`, and Team transfer (`v4.1 §1.1`, `A2`, `FR-004`).
- [x] **2.3** Existing `OrganizationContext` / `HeaderContextSelector`, F007 `WorkItemModal` (`5w-m`), F007 `NewWorkItemModal` (`5.1`), F002 `computeTeamIterationSchedule`, and F022 `GlossaryTerm` are reused rather than duplicated.
- [x] **2.4** New dependencies (`@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`) are MIT-licensed, local-only, and aligned with Handoff v4.0 §13.17 & v4.1 §2.

## 3. Data-Model & Concurrency Risks
- [x] **3.1** Migration `0011_team_backlog_ranking.sql` is additive from `0010_allow_unassigned_sprint_work_items.sql`, deterministically backfills `backlog_rank` per `team_id`, and preserves all existing F007 records without mutating `updated_at` or `mutation_version`.
- [x] **3.2** `UNIQUE (team_id, backlog_rank)` and `NOT NULL` prevent rank collisions and nondeterministic ordering. Transactional writes keep settled ranks positive.
- [x] **3.3** Canonical lock ordering (`teams FOR UPDATE` before `work_items FOR UPDATE`) is documented across all rank-writing transactions (`moveBacklogItem`, `createWorkItem`, `duplicateWorkItem`, `restoreWorkItem`, `moveWorkItemToTeam`) to prevent deadlocks.
- [x] **3.4** Gap-exhaustion rebalancing uses a two-phase shift inside the Team-locked transaction without incrementing `mutation_version` on unrelated Team items.
- [x] **3.5** Moving to Backlog clears `sprint_id` only and preserves `pi_id` (`A1`).
- [x] **3.6** Automatic Stretch reset (`stretch → committed`, clearing `stretch_reason`, recording History) fires on actual Sprint changes only — never on same-Sprint reorders (`A2`).
- [x] **3.7** Bottom-append insertion (`A4`) is wired into `createWorkItem`, `duplicateWorkItem`, `restoreWorkItem`, `moveWorkItemToTeam`, and `⋯`-menu moves.
- [x] **3.8** Carry-over contract is read-model-only (`isCarriedOver: false` default) with no speculative mutable column on `work_items`.

## 4. API & Service Contract Correctness
- [x] **4.1** `GET /api/backlog` and `POST /api/backlog/move` define Zod-validated inputs, `Cache-Control: no-store`, and explicit `200`/`400`/`404`/`409`/`503` error codes.
- [x] **4.2** Neighbor-anchor placement (`end` | `before` | `after`) handles filtered-list reordering deterministically without corrupting hidden items' relative ranks.
- [x] **4.3** `assertSprintMutableForBacklog` enforces `409 CONFLICT` once F013 marks a Sprint started (`A3`) and provides a clean test seam in F008.
- [x] **4.4** Failed moves roll back visual order cleanly with no permanent stale optimistic UI state.

## 5. Test Strategy & Verification Coverage
- [x] **5.1** Unit tests cover ranking math, gap-exhaustion rebalancing, filtered anchors, section grouping (including future/past/no PI and Team offset), Aging/Missed-target/Blocked flags, and filtered vs. total counts/SP.
- [x] **5.2** Integration tests cover real-PGlite `0010 → 0011` migration, `db:backup`/`db:restore`, concurrent moves, stale `mutationVersion` (`409`), started-Sprint guard (`409`), shared Stretch reset via both Backlog and Work Item `PATCH`, and bottom-append across create/duplicate/restore/move-team.
- [x] **5.3** Playwright E2E, visual (`1440px` Board 5b + v4.1), and `@axe-core/playwright` (`1440px`, `1024px`, `768px`) suites are explicitly planned.

## 6. Constitution Compliance & Risk Proportionality
- [x] **6.1** Principles I–VII are explicitly addressed in `plan.md`, including `Visual-Fidelity Mode: Visual-fidelity` and justified deviations `D1–D8`.
- [x] **6.2** Risk classification (**High risk**) accurately reflects migration, backup/restore, concurrency, and shared domain impact, with proportional review depth and explicitly excluded unnecessary checks.
- [x] **6.3** Living documentation updates (`domain-model.md`, `data-dictionary.md`, `ADR 0010`, `REPO_MAP.md`, `feature-roadmap.md`, `CHANGELOG.md`) are included in Affected Areas.

## Fourth review (2026-12-17)

- **Resolved — F007 viewer-timezone forwarding.** [T016](../tasks.md#L208) targets the shared F007 clients and specifies forwarding on draft options, detail, create, and PATCH requests. [T022](../tasks.md#L276) exercises browser/server date-boundary parity with no saved home timezone. The resolver uses the existing `home_time_zone` column.
- **Resolved — Explicit PI override when clearing Sprint.** [A7](../spec.md#L69), the [data model](../data-model.md#L85), and the [PATCH contract](../contracts/api.md#L193) agree that an explicit `piId` can clear the PI or select another active PI in the same ART. The service test plan retains both the allowed override and the rejection of a conflicting PI on Sprint assignment.
- **New findings:** None. **Unchanged open findings:** None. No operator decision is pending at this gate. All 26 checklist items are verified against the requirements package. Implementation verification and operator UAT are pending.

## Third review (2026-12-17)

### Partially resolved

- **MAJOR — F007 client requests still lack the viewer-timezone fallback (1.1; previous re-review finding 1).** [T010–T012](../tasks.md#L138) now resolve the date from the server clock and accept a validated timezone for F007 routes. [T016](../tasks.md#L208) requires sending timezone on Backlog requests only. The shared [New Work Item modal](../../../src/ui/work-items/NewWorkItemModal.tsx#L258) and [detail client](../../../src/ui/work-items/WorkItemPageClient.tsx#L63) currently omit it. Without a saved F021 home timezone, those browser paths fall back to the server's calendar day while Backlog uses the browser's day. The picker or create/edit operation can therefore disagree with Backlog around midnight. Add F007 browser request wiring for draft-options, create, detail, and PATCH, and verify parity with no saved home timezone and different browser/server dates. Use the existing `memberPreferences.homeTimeZone` mapping (`home_time_zone` in SQL) for the saved preference. [Schema](../../../src/persistence/schema/preferences.ts#L20)

### New

- **MINOR — Two requirements artifacts still omit the explicit non-null PI override (1.1).** [A7](../spec.md#L69) and [the data model](../data-model.md#L85) list `piId: null` as the exception to PI preservation when clearing Sprint. [The updated PATCH contract](../contracts/api.md#L193) correctly also permits selecting a different active PI in the same ART, which the existing Work Item view sends when changing PI. Align A7 and the data model with the contract so this valid F007 edit keeps the requested PI. The transfer and PATCH implementation tasks now specify the intended behavior and tests.

### Resolved and unchanged

- Previous finding 2 is resolved. Anchored moves require a version, the no-PI rule matches GET, disjoint moves have defined semantics, and deleted anchors trigger a `404` refetch.
- Previous findings 3 and 4 are resolved in the implementation plan. Team transfer explicitly calls the shared Sprint operation, PATCH has both PI-compatibility cases in the contract and tests, and restore/PATCH revalidate the Team after locking the item.
- Previous finding 5 is resolved. Verification task references now match their suites, and recovery verification is marked planned.
- Previous finding 1 is partly resolved. The shared server clock and API tests are specified. The remaining work is at the F007 browser call sites.
- No prior finding remains unchanged. The approved A6/A7 behaviors, documented deviations, and phased verification gates stand. No separate F008 workflow ledger was found.

## Re-review findings (2026-12-17)

1. **MAJOR — Ended-Sprint reads and writes disagree on the date source (1.1, 4.1, 5.2).** The Backlog GET uses browser `today` and `tz`. The move request accepts an optional caller-supplied `today`, and [the F007 create, PATCH, and picker contracts](../contracts/api.md#L178) define no matching viewer-timezone input. F007 currently defaults to server-local today. Around midnight the board can mark a Sprint ended while the picker or write still accepts it, and a stale submitted date can defeat the new guard. Use one server-derived date with a validated viewer timezone across the new scheduling checks and matching selectors, with a consistent fallback. Add an API test across the browser/server date boundary for create, PATCH, and Backlog move. This is a write-side gap introduced by A6. The previous read-side date finding is resolved.
2. **MAJOR — Backlog anchor scoping and stale checks are still conditional (4.1, 4.2, 5.2; prior finding 2).** [The move contract](../contracts/api.md#L123) checks the selected PI only if supplied and makes the anchor version optional. A no-PI view can therefore use a PI-assigned anchor that its corresponding GET would exclude. A same-section anchor reorder can pass without a version. Require the anchor version for anchored placements and define an explicit null/no-PI rule matching GET. Document which concurrent operations remain valid under relative-to-anchor semantics. Cover conflicting moves with different moved items and verify recovery when the anchor has been deleted, which currently returns `404` without a required refetch.
3. **MAJOR — Team transfer still has an ambiguous shared-operation task, and PATCH PI compatibility is underspecified (1.1, 2.2, 3.6, 5.2; prior finding 3).** [FR-004](../spec.md#L299) requires transfer to use `applySprintChangeInTx`. [T010](../tasks.md#L147) and the transfer contract specify applying selected subrules without explicitly calling that helper. PATCH precedence for Stretch and explicit PI clearing are now covered. Preserve the existing PATCH combination `{ sprintId: null, piId: <different active PI> }` and the validation error for an explicit PI that conflicts with a non-null Sprint. The refactor task says to avoid duplicate `checkLinks` validation but carries neither behavior into the replacement contract. Require the shared call for transfers, preserve both PATCH cases, and cover them with regression tests.
4. **MINOR — The lock protocol needs to revalidate the Team after the item lock (3.3, 5.2; prior finding 6).** [The rank-lock order](../data-model.md#L62) now covers both Teams in a transfer. Restore and PATCH still have to discover the owning Team before locking the item. If a transfer commits between discovery and the item lock, those callers can hold the old Team lock and then write rank for the new Team. Require a Team match after locking before any rank write, with a conflict or safe retry on mismatch. A documented serialization guarantee that makes the interleaving impossible would also close this gap.
5. **MINOR — Renumbered verification links and recovery status need correction (6.1).** [T008, T010–T012](../tasks.md#L106) still refer to the Backlog service suite as T014 and the API suite as T015. They are now T013 and T014. The [constitution check](../plan.md#L46) says the backup and restore round-trip is verified while the [verification record](../tasks.md#L390) says `NOT RUN`. Fix the task references and mark the recovery check as planned.

## Prior findings addressed

- **1, 4, 5** — The rebalance and bottom-append rules are compatible with the revised schema, the started-Sprint guard is Team-scoped, and Phase 02 explicitly covers existing migration pins and raw fixtures. An isolated PGlite check exercised a two-phase shift with uniqueness enforced, a near-limit rank, and a second Team. It preserved order and left the other Team untouched.
- **7–9** — The UI refetches on `409`, the read contract defines viewer-local flag dates and includes a midnight test, and the amended API/menu rules explicitly cover Closed items, started Sprints, and `503`.
- **10–12** — Glossary promotion moves to Phase 04 with the typed route map entry, the modal has an explicit successful-mutation callback with browser verification on save, and the absent shell-navigation test reference has been dropped.
- **2, 3, 6** — The revised package addresses part of each finding. The remaining gaps are recorded above.

## Verification approach

- Reviewed the amended A1–A7 and D1–D8, the phase plan, and the F007 integration boundaries. Used the recorded A6/A7 decisions for Ended Sprint visibility and modal placement.
- The focused phase checks and final full regression split remain appropriate. Research, schema, API contract, and quickstart have distinct roles. No separate F008 workflow ledger was found.
- This remains a requirements review. The isolated rank SQL check is separate from the implementation, recovery suites, and operator UAT.

## Prior findings (2026-12-16)

1. **MAJOR — Rank rebalancing violates the schema (3.4, 3.7, 6.1).** [Data model §§1 and 3.1](../data-model.md#L16) requires positive ranks, then stages every affected row at a negative rank. An isolated PGlite check returned SQLSTATE `23514` on this update. A valid move will fail once the gap is exhausted. The bottom-append allocator in [T008](../tasks.md#L104) also specifies raw `MAX + 1024` without the rebalance fallback described for rank math in T002. Specify a collision-free rebalance that preserves the positive check and has bounded arithmetic, and reuse its overflow handling for every append writer. Cover both boundaries in T014.
2. **MAJOR — A stale anchor can move an item to an unintended position (4.1, 4.2, 5.2).** [The move contract](../contracts/api.md#L114) accepts any active same-Team anchor, even one in another Sprint or one that moved sections after the client read it. [The spec](../spec.md#L310) promises conflict detection for stale Team ordering, but checking only the moved item's version cannot detect changes to another item. Bind anchors to the intended destination section and read context, define what happens when the anchor changes or disappears, and test same-Team wrong-section anchors and overlapping stale moves of different items. State the intended cross-PI API boundary explicitly alongside US3's cross-PI test and keep the UI's destinations scoped to the selected PI.
3. **MAJOR — The shared Sprint rule misses an existing write path and leaves PATCH merge precedence open (1.1, 3.6, 5.2).** [A2](../spec.md#L21) and handoff v4.1 §§1.1–1.2 apply the Stretch reset to actual Sprint changes from every surface. [F007 Team transfer](../../../src/application/work-items/work-item-lifecycle-service.ts#L461) clears a scheduled item's Sprint directly and leaves Stretch untouched. [T008 and T010](../tasks.md#L104) cover its rank only and wire the shared operation to PATCH. Route this clearing through the shared rules while retaining the transfer's explicit PI clearing and audit. Define how PATCH resolves a simultaneous Sprint change and Stretch edit while preserving the existing explicit PI-change-plus-Sprint-clear flow, and cover both paths with regression tests.
4. **MAJOR — The future Sprint-start guard lacks Team identity (4.3, 5.2).** [T010](../tasks.md#L136) defines the started lookup as `(tx, sprintId)`, but Sprint start is a Team-level operation and Teams share the ART Sprint ID. Carry the owning Team into source and destination checks, including when the Sprint is cleared during transfer, and test two Teams sharing a Sprint with only one started.
5. **MAJOR — Phase 02 understates the existing migration test changes (5.2, 6.1).** [T009](../tasks.md#L114) calls out only a possible tag update in the existing F007 migration test. The test pins [the migration count](../../../tests/integration/work-item-migration-backup.test.ts#L266), inserts without `backlog_rank` after the latest upgrade, and [inserts again after restore](../../../tests/integration/work-item-migration-backup.test.ts#L355). Both insert paths hit the new non-null constraint. Require the Phase 02 update of the tag, count, and latest-schema fixtures, retaining a genuine pre-0011 fixture for the new backfill test.
6. **MINOR — Transfer lock ordering covers only the destination Team (3.3, 5.2).** [T008](../tasks.md#L104) changes membership of two rank sets, but specifies only the destination lock before the item lock. Define a consistent two-Team locking protocol or document the existing serialization guarantee that makes it unnecessary. Exercise a transfer interleaved with a source or destination rebalance so compaction cannot write a rank based on obsolete Team membership.
7. **MINOR — Failed optimistic moves can restore stale rows (4.4).** [The plan](../plan.md#L147) and [T016](../tasks.md#L206) restore the prior UI snapshot on a rejection. On `409`, that snapshot may already be stale because another write changed the item or order. Make authoritative refetch after conflict part of the UI task and test the rejected move against a server order that differs from the pre-drag snapshot.
8. **MINOR — Current Sprint classification has no defined production clock (1.1, 5.1).** [The GET contract](../contracts/api.md#L15) exposes `today` in the response without defining how it is chosen. F002 uses [viewer-local Today](../../002-organization-cadence/spec.md#L233) against Team-shifted dates. Specify how the Backlog matches that reference around midnight, define date conversion for Aging and Missed target, and add a deterministic case where browser and server calendar dates differ.
9. **MINOR — API errors and move-menu availability need a final contract (1.1, 4.1, 5.2).** [The API contract](../contracts/api.md#L119) restricts Closed items from cross-section moves but retains an editorial question and leaves the status for a Removed anchor or wrong item Team implicit. [T019](../tasks.md#L241) does not specify hiding or disabling cross-section destinations for Closed rows or when the source Sprint is already started, and [T015](../tasks.md#L177) omits the promised `503` check. Finalize the statuses, menu rules, and matching server/browser cases.
10. **MINOR — Glossary publishes an implemented destination one phase early (1.1).** [T013](../tasks.md#L163) makes the link live in Phase 03. [T016](../tasks.md#L197) replaces the placeholder in Phase 04, so the Phase 03 checkpoint can advertise a feature users cannot open. Promote the destination and verify it when the live page ships. Add `team-backlog: '/backlog'` to the typed route map as part of that task.
11. **MINOR — Refresh-on-save has no modal integration target (1.1).** [US5](../spec.md#L245) requires the Backlog rows and totals to refresh on update. [T016](../tasks.md#L197) lists mutation refresh but targets only Backlog files. [The shared modal](../../../src/ui/work-items/WorkItemModal.tsx#L7) exposes `onClose` and no successful-mutation callback. Specify how the existing modal will notify the Backlog on save and verify the refresh while the modal is still open. If refresh-on-close is the intended behavior, align the acceptance scenario and task explicitly.
12. **INFO — Stale optional test target.** [T021](../tasks.md#L253) and [the plan](../plan.md#L234) name `tests/e2e/shell-navigation.spec.ts`, which is absent. The existing E2E suite has no Backlog placeholder assertion to update. Keep navigation coverage in the new focused Backlog E2E test and drop the conditional reference.
