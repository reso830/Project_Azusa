# Feature Specification: Team Backlog

**Feature Branch**: `008-team-backlog`  
**Created**: 2026-12-16  
**Status**: Ready for Planning  
**Input**: `docs/features/008-team-backlog.md` (v0.1, 2026-12-16)  
**Design Reference**: `docs/handoffs/azusa-handoff-v4.1.zip` (`AZUSA_HANDOFF_v4.0.md` §§4, 7.4, 11.2, 11.3, 12.4, 13.8, 13.9, 13.10, 18; `AZUSA_HANDOFF_UPDATE_v4.1.md` §1 [§§1.1–1.6]; `DESIGN.md`; `prototype/TeamBacklog.dc.html` [Board 5b]; `screenshots/05b-team-backlog.png`)

---

## Clarifications

### Session 2026-12-16

- **Q1 (Backlog section scope & Moving to Backlog `pi_id` semantics — Brief §§3.1, 3.2, 3.4)**: *How should the Backlog section scope Sprint-unassigned items when a PI is selected, and should moving an item from a Sprint to Backlog preserve or clear `pi_id`?*  
  → **A1**: Show both items assigned to the selected PI without a Sprint (`pi_id = selectedPI`, `sprint_id IS NULL`) and fully unscheduled Team items (`pi_id IS NULL`, `sprint_id IS NULL`) in the Backlog section, excluding items assigned to a different PI. When moving an item from a Sprint to Backlog:
  - Clear `sprint_id` only.
  - Preserve `pi_id` (do not silently clear PI; moving back to Backlog is not equivalent to removing an item from the PI).
  - Preserve identity, unrelated metadata, and F007's planning invariants.

- **Q2 (Handoff v4.1 §1.1–§1.3 alignment — Sprint-change operation & Stretch handling)**: *Should F008 adopt the Handoff v4.1 §1.1–§1.3 updates for Sprint moves and Stretch items?*  
  → **A2**: Yes — adopt Handoff v4.1 §1.1–§1.3 in full:
  - Implement one shared domain **Sprint-change** operation used by all Sprint assignment changes (Team Backlog drag-and-drop, Team Backlog `⋯` move menu, Work Item modal/page edits, Team transfers clearing a Sprint, and future F009 Team PI Board moves).
  - Whenever an item's Sprint actually changes (moving to another Sprint, returning to Backlog, or clearing a Sprint during Team transfer), silently reset `commitment_type` from `stretch` to `committed` and clear `stretch_reason` with no confirmation dialog, and record the automatic designation change in work-item History for auditability (in the event summary so it is visible in `HistoryTimeline`).
  - Do not reset Stretch when merely reordering within the same Sprint or editing unrelated fields. New Sprint assignments default to `committed`.
  - If a single `PATCH` request changes `sprintId` and simultaneously sends `commitmentType: 'stretch'`, the Sprint-change Stretch reset wins.
  - `committed` here refers strictly to the work item's planning designation — it does **not** create or modify official PI or Sprint Commitment records (owned by F012/F013).
  - Display the canonical v4.1 **16px Stretch hexagon badge** (yellow `#F2C230`, ink tilde) after the title on Backlog rows for items currently designated `stretch`, with an accessible label and explanatory tooltip.

- **Q3 (Current Sprint movement & unimplemented F013/F014 section-header icons — Brief §§3.4, 3.6, 8.3)**: *How should F008 handle moving items into/out of the Current Sprint and the prototype's Sprint Board / Sprint Planning header icon buttons?*  
  → **A3**:
  - **Current Sprint movement**: Allow moving items into and out of the Current Sprint via both drag-and-drop and the `⋯` move menu before Sprint start (normal scheduling changes). Once a Team's Sprint has officially started (when F013 Sprint lifecycle state is present, scoped by `(teamId, sprintId)` since Teams share ART Sprint IDs), mid-Sprint scope changes must follow team-level replanning rules and SM review — reject direct Backlog moves that would bypass replanning (`409 CONFLICT`) with a clear explanation, and never silently modify official Sprint Commitment records.
  - **Section-header actions**: Omit the Sprint Board icon (F014) and the Sprint Planning icon (F013) until those features ship. Do not render disabled placeholders or tooltips for unavailable screens.

- **Q4 (Rank insertion position for new, restored, transferred, `⋯`-moved, and modal/page-rescheduled items — Brief §§3.3, 9.1)**: *Where should newly created, restored, transferred-in, `⋯`-menu-moved, and modal/page-rescheduled items be placed in rank order?*  
  → **A4**: Append all newly introduced or relocated items to the **bottom** (lowest priority / highest rank value) of their target Team/section consistently across:
  - Newly created work items.
  - Restored `Removed` work items (do not automatically restore a removed item's prior rank).
  - Items transferred in from another Team.
  - Items moved into another section via the `⋯` move menu.
  - Items whose Sprint is changed or cleared via the Work Item modal or full page (`A7`).
  - Drag-and-drop (and its keyboard/`Move up`/`Move down` equivalents) remains the explicit mechanism for placing an item at an exact position.
  - Preserve the relative order of all existing items; never derive rank from SP, State, creation date, or work-item type.

- **Q5 (Filter bar layout, per-section row visibility & Closed items — Brief §§3.2, 4.1, 4.2, 5)**: *How should the required filter bar and per-section State/flag visibility be presented relative to Board 5b, and how should Closed items behave?*  
  → **A5**:
  - **Filter bar**: Place a compact, always-visible filter bar directly below the title row (no collapsible Filters toggle) supporting Search (key/title), Type (`Story` / `Bug`), Feature, Owner, State, and applicable flag filter(s) (Blocked), operating across the active Team Backlog scope without modifying persisted ranking or scheduling.
  - **Per-section row visibility** (matching Board 5b, extended for Ended Sprints per `A6`):
    - **Ended Sprints** (temporary until F015, per `A6`): Display State, Blocked, Aging, and Missed-target indicators, with header flag counters (Blocked, Missed target, Aging).
    - **Current Sprint**: Display State, Blocked, Aging, and Missed-target indicators, with header flag counters (Blocked, Missed target, Aging).
    - **Upcoming Sprints**: Display Blocked only (omit State column and Aging/Missed-target indicators).
    - **Backlog**: Display Blocked only (omit State column and Aging/Missed-target indicators).
    - The State filter in the filter bar still evaluates every item's persisted State across all sections even where the State column is not displayed.
  - **Closed items**: Keep Closed items visible in their respective sections; Closed is a valid workflow state and must never be hidden or treated as `Removed`. `Removed` items remain excluded from ordinary active Backlog views per F007. Reordering a Closed item within its current section is allowed; changing a Closed item's Sprint is rejected (`409 CONFLICT`) until reopened.

- **Q6 (Ended Sprints visibility and scheduling rules — Review Pass 1, M2)**: *How should ended Sprints in the selected PI behave before F015 Sprint Closure ships?*  
  → **A6**: Ended Sprints are temporary sections, never destinations (until F015):
  - **Display**: Show the selected PI's ended Sprints (Team-offset scheduled end date strictly before viewer-local `today`) as separate sections **above Current Sprint**, in calendar order, with an `ENDED` indicator (documented as Deviation `D7` from Board 5b).
  - **Visibility threshold**: Show an ended Sprint section **only while it contains at least one active (non-`Removed`) item that is not `Closed`**, evaluated **before filters**. While the section is shown, keep its `Closed` items listed and counted. Once its last non-`Closed` item is closed or moved out, the section disappears.
  - **Row & header indicators**: Rows show `State`, `Blocked`, `Aging`, and `Missed target`, with header flag counters, identical to Current Sprint.
  - **Scheduling**: Items can be moved **out**, never **in**. Ended Sprints never accept incoming drops from other sections and are never listed as destinations in the `⋯` menu (within-section drag, keyboard, and `Move up`/`Move down` reordering remains available). Moving an item out to Backlog clears `sprint_id` only and preserves `pi_id`.
  - **Creation & selectors**: No new item can be created in an ended Sprint. Every Sprint selector (`NewWorkItemModal`, `WorkItemModal`, `/work-items/[id]`) excludes ended Sprints while still displaying an item's own ended Sprint as its current value when already assigned.
  - **Existing items**: Items already in an ended Sprint (including seeded items) remain valid and visible; their unrelated fields stay editable because the ended-Sprint check runs **only** when `sprint_id` is being set or changed to an ended Sprint.
  - **Server enforcement**: One shared check rejects setting/changing `sprint_id` to an ended Sprint with `409 CONFLICT` and a clear message across `POST /api/work-items`, `PATCH /api/work-items/[id]`, and `POST /api/backlog/move`.
  - **Boundary**: No automatic carry-over, Sprint closure, or carry-over records.

- **Q7 (Rank after Sprint change in Work Item modal or full page — Review Pass 1, m2)**: *Where should an item be ranked when its Sprint is changed or cleared in the Work Item modal or full page?*  
  → **A7**: Modal and full-page Sprint edits use the exact same shared operation as drag-and-drop and the `⋯` menu (covering validation, Stretch reset, History, and rank):
  - A changed Sprint appends the item to the **bottom** of the destination section (Team's bottom rank). Clearing the Sprint puts it at the bottom of Backlog and preserves `pi_id` (unless an explicit `piId` — `null` or another active PI in the same ART — is also sent via `PATCH`).
  - Selecting the same Sprint again changes neither `backlog_rank` nor Stretch.
  - Other items keep their relative order.
  - Started-Sprint (`(teamId, sprintId)`) and ended-Sprint limits apply equally; the modal must not bypass them.

---

## Problem Statement

F007 established Azusa's Work Item domain (Stories and Bugs across Full Story, Light Story, and Bug layouts, immutable `WI-N` keys, checklists, Tags, discussion, canonical States/workflows, and a shared detail modal/page) together with a lightweight `/work-items` lookup page. Before Milestone 1 can deliver the Team PI Board (`F009`), Dependencies (`F010`), PI Brief (`F011`), and Plan Versioning / PI Commitment (`F012`), Product Owners and Scrum Masters need Azusa's operational **Team Backlog** (`/backlog`) to organize, prioritize, and schedule Stories and Bugs across the Team's Ended Sprints (with unfinished work, temporary until F015), Current Sprint, Upcoming Sprints, and unscheduled Backlog.

F008 activates **Sprint → Team backlog** (`/backlog`) as one PO-ranked Team work list grouped into Ended Sprints (when containing open items), Current Sprint, Upcoming Sprints (in calendar order for the selected PI), and Backlog (selected-PI unscheduled + fully unscheduled). Operators can inspect work items, filter/search the list, reorder priority via drag-and-drop or keyboard/`⋯` controls, move items directly between Sprints and Backlog through one shared Sprint-change domain operation, create new items via F007's two-step modal, and open any item in F007's shared detail modal — all strictly as **backlog organization and preliminary scheduling**, without fabricating formal PI or Sprint commitments, Actuals, or Sprint closure records.

---

## Scope

### In Scope

1. **Team Backlog Workspace (`/backlog`)**:
   - Activate the existing `/backlog` route and **Sprint → Team backlog** navigation destination (`src/ui/shell/nav-config.ts`).
   - Respect the existing application header context (`OrganizationContext` / `HeaderContextSelector`: active ART, selected Team, selected PI) without introducing any second context-persistence mechanism. Refresh Backlog data whenever the selected Team or PI changes.
   - Respect configured ART Sprint identities, active/archived Sprint status, Team-specific Sprint date offsets (`sprintOffsetWorkdays`), and F002's viewer-local `today` calendar date.

2. **Grouped Backlog Sections**:
   - Render sections in strict order:
     1. **Ended Sprints** *(temporary until F015, per `A6`)*: Active Sprints in the selected PI whose Team-offset scheduled end date is before the server-resolved operator `today`, shown in chronological order **only while containing at least one non-`Removed`, non-`Closed` item** (evaluated before filters). Each displays Sprint name, scheduled date range, `ENDED` pill (`#ECE7DF` background / `#4E4A44` text, WCAG AA+), aggregate flag counts (Blocked, Missed target, Aging — shown when > 0), item count, and total current estimated SP. While shown, `Closed` items remain listed and counted. Never accepts incoming drops from other sections and never listed as a move destination (within-section reordering remains enabled).
     2. **Current Sprint**: The active Sprint in the selected PI currently in progress (`scheduledStartDate <= today <= scheduledEndDate`, or officially started once F013 exists): Sprint name, scheduled date range, `CURRENT` pill, aggregate flag counts (Blocked, Missed target, Aging — shown when > 0), persisted Sprint goal when available (omitted when none is persisted; never fabricated), item count, and total current estimated SP (`N items · XX SP`).
     3. **Upcoming Sprints**: Remaining active upcoming Sprints (`scheduledStartDate > today`) in the selected PI in chronological order, each showing Sprint name, scheduled date range, `UPCOMING` pill, Blocked flag count when > 0, item count, and total current estimated SP.
     4. **Backlog**: Active (non-`Removed`) Team work items with `sprint_id IS NULL` that are either assigned to the selected PI (`pi_id = selectedPI`) or fully unscheduled (`pi_id IS NULL`), excluding items assigned to a different PI (`A1`), with item count and total current estimated SP.
   - Sections are individually collapsible (UI state only; collapsing does not alter scheduling or ranking).
   - Empty Current Sprint, Upcoming Sprint, and Backlog sections remain visible as drop targets displaying `"Nothing here. Drag items in from another section."`
   - Each active work item in scope appears in exactly one section.
   - Closed work items remain visible in their assigned section (while an Ended Sprint section is visible, or in Current/Upcoming/Backlog); `Removed` items are excluded from ordinary active Backlog views (`A5`, `A6`).
   - External dependency trackers (F010) and Overhead categories are never included in Backlog lists, counts, or totals (v4.1 §1.5).
   - Omit unimplemented Sprint Board (F014) and Sprint Planning (F013) section-header icon actions (`A3`).

3. **Single Team-Scoped Persistent Backlog Ranking**:
   - Backlog rank is the sole priority model for all work-item types (Full Stories, Light Stories, Bugs); no independent Priority field is introduced.
   - One authoritative Team-scoped deterministic rank per work item; lower rank represents higher relative priority. Each section displays its subset of Team work items in ascending rank order.
   - Reordering supported via drag-and-drop (using `@dnd-kit` per Handoff v4.0 §13.17) **and** accessible keyboard/non-drag alternatives (`@dnd-kit` `KeyboardSensor` + `Move up` / `Move down` actions in the `⋯` menu moving past the adjacent visible row, disabled at visible section ends, documented as Deviation `D8`).
   - Reordering within the same section never modifies `size_sp`, `state_id`, `owner_id`, `commitment_type`, `stretch_reason`, `pi_id`, or `sprint_id`.
   - Deterministic initialization for existing F007 work items during migration `0011_team_backlog_ranking.sql`, preserving operator order thereafter.
   - Bottom-append insertion (`A4`, `A7`) for newly created items, duplicated items, restored `Removed` items, items transferred from another Team, items moved across sections via the `⋯` menu, and items whose Sprint is changed/cleared in the Work Item modal or full page.

4. **Shared Sprint-Change Domain Operation & Direct Moves (`A1`, `A2`, `A3`, `A6`, `A7`)**:
   - Implement one authoritative application/domain **Sprint-change** operation (`applySprintChangeInTx`) invoked by Team Backlog drag-and-drop, Team Backlog `⋯` move menu, Work Item modal/page Sprint edits (`PATCH /api/work-items/[id]`), and Team transfers clearing a Sprint (`moveWorkItemTeam`), and ready for F009 Team PI Board.
   - Direct moves on the Team Backlog require no confirmation dialog for ordinary valid moves.
   - **Move to a Sprint**: Set `sprint_id`, derive `pi_id` from that Sprint, validate Sprint belongs to the item's active ART, is active, and is **not ended** (`409 CONFLICT` if ended, per `A6`), preserve `id`, `work_item_key`, Project, Team, Category, `size_sp`, and unrelated metadata, surface F007's advisory Feature/PI mismatch warning when applicable without blocking, and persist atomically with rank placement.
   - **Move to Backlog**: Clear `sprint_id` only; preserve `pi_id` (`A1`), identity, and history; persist atomically with rank placement.
   - **Stretch reset on Sprint change (`A2`)**: Whenever an item's `sprint_id` actually changes (Sprint → another Sprint, Sprint → Backlog, Backlog → Sprint, or Sprint cleared during Team transfer), silently reset `commitment_type` from `stretch` to `committed`, clear `stretch_reason`, and record the automatic designation change visibly in the History event summary (one History event per Sprint change). Never reset Stretch on same-Sprint reorder or unrelated field edits. If a single `PATCH` changes `sprintId` and simultaneously sends `commitmentType: 'stretch'`, the reset wins.
   - **Started-Sprint & Ended-Sprint lifecycle guards (`A3`, `A6`)**:
     - Ended Sprints: Reject creating an item in or moving/changing an item into an ended Sprint (`409 CONFLICT`) across `POST /api/work-items`, `PATCH /api/work-items/[id]`, and `POST /api/backlog/move`. Items may move **out** of an ended Sprint (and unrelated edits to items already in an ended Sprint remain allowed).
     - Started Sprints: Guard keyed by **`(teamId, sprintId)`** (since Teams share ART Sprint IDs but start Sprints independently). Permit moving items into and out of the Current Sprint before Sprint start; once F013 marks that Team's Sprint started, reject direct moves into/out of it (including clearing it during Team transfer) with `409 CONFLICT` and a clear replanning explanation, and never silently alter official Sprint Commitment records.
   - **Closed-item rule**: Reordering a `Closed` item within its current section is permitted (rank-only); changing a `Closed` item's Sprint (including moving to Backlog) is rejected with `409 CONFLICT` (`"Reopen the work item before changing its Sprint."`).
   - **Cross-Team moves**: Do not duplicate F007's Move to another team dialog; cross-Team moves remain accessible through the shared Work Item modal's F007 action (`moveWorkItemTeam`), which resets Stretch when clearing a Sprint, enforces the Team-scoped started-Sprint guard, and appends the item to the bottom of the destination Team's rank (`A4`).
   - **Error recovery**: Never leave unconfirmed optimistic UI state after a rejected server mutation; roll back visual order immediately and refetch authoritative `/api/backlog` state on `409 CONFLICT` or `404 NOT_FOUND` (e.g. deleted anchor), displaying clear inline/toast feedback.

5. **Compact Work Item Rows, Flags & Carry-Over Display Contract**:
   - Match Board 5b's compact row layout: drag handle, Category colour bar (4px, from F003), immutable `WI-N` key (mono, from F007), Title (clicking opens shared F007 modal), Stretch hexagon badge (16px yellow `#F2C230` with ink tilde, tooltip + `aria-label`, per v4.1 §1.3 & `A2`), inline Flag indicators, Feature swatch + `F-N Name` (or muted `"No feature"`, from F006), State (Ended Sprints and Current Sprint, from F007 canonical states), Owner avatar/initials (when assigned), current SP (`08 SP` mono, or `—` when unset), and `⋯` move/action menu.
   - **Flags**:
     - **Blocked**: Shown in all sections when `is_blocked = true` (tooltip displays `blocked_reason`).
     - **Aging** (Ended Sprints and Current Sprint): Derived from the latest `work_item_state_changes.changed_at` (or creation timestamp if never transitioned), converted to the same local timezone/calendar-date reference as `today`; amber at `≥ 3` days, red at `≥ 5` days (`done`-type states `Verification` and `Closed` never age). *(Note: v4.0 §12.4 specifies `≥ 3` days; `TeamBacklog.dc.html` had `> 3` — spec follows v4.0 §12.4.)*
     - **Missed target** (Ended Sprints and Current Sprint): Derived when `today > target_date` and the item has not reached its workflow's `target_state_id` (`Acceptance` for Delivery, `Verification` for Bug) or a `done`-type state.
     - Accessible labels, hover/focus tooltips, and non-colour cues required. No new flag threshold settings or persisted derived flag columns.
   - **Carry-over display contract**: Support rendering an amber carry-over row treatment and sorting carried-over items to the top of the target Sprint when F015 supplies authoritative carry-over metadata — without implementing Sprint closure, generating carry-over records, or inferring carry-over from ordinary Sprint moves. When no carry-over data exists, render zero carry-over indicators.

6. **Always-Visible Compact Filter Bar (`A5`)**:
   - Directly under the title row (no collapsible Filters toggle):
     - Text search by Work Item Key (`WI-N`) or Title.
     - Type filter (`All`, `Story`, `Bug`).
     - Feature filter (Features present in scope + `No feature`).
     - Owner filter (Team Members + `Unassigned`).
     - State filter (workflow states, evaluated across all sections even where the State column is hidden).
     - Flag filter (`Blocked` toggle / filter).
     - Clear filters action when any filter is active.
   - Combined filtering operates non-destructively (never alters persisted rank or Sprint assignment).
   - Visually distinguishes filtered-empty sections (`"No matching items in this section."`) from genuinely empty sections (`"Nothing here. Drag items in from another section."`).
   - Section totals clearly show filtered vs. total scope when filters are active (e.g. `3 of 11 items · 16 of 55 SP`).
   - Reordering/moving within a filtered list uses deterministic neighbor-anchor semantics (`before`/`after` validated against the destination section) so hidden items retain their relative order without corruption.

7. **Shared F007 Creation, Detail Modal, Sprint Selector Filtering & F022 Glossary Integration**:
   - `+ Work item` button opens F007's two-step New work item modal with `teamId` prefilled to the selected Team and `sprintId` defaulted to none (unscheduled), refreshing the Backlog on creation.
   - Clicking a row's title opens F007's shared Work Item modal (`5w-m`) preserving `/backlog` as background context, with full in-place editing, Open as page (`/work-items/[id]`), Copy link, and Close; any successful mutation inside the modal notifies the Backlog via an `onMutated` callback (plus `onClose` fallback) to refresh affected rows and totals immediately while the modal is open.
   - Every Sprint selector (`NewWorkItemModal`, `WorkItemModal`, `/work-items/[id]`) excludes ended Sprints via `readPickerOptions` while preserving an item's own already-assigned ended Sprint as its current value (`A6`).
   - Keep `/work-items` (F007 lookup) and `/work-items/[id]` intact.
   - Attach F022 `GlossaryTerm` contextual help where relevant on the Backlog screen, and promote `team-backlog` in `src/domain/glossary/destinations.ts` from `future` to `implemented` (`'/backlog'`) when `/backlog` ships.

8. **Persistence, Concurrency, Migration `0011`, Testing & Living Documentation**:
   - Additive Drizzle migration `0011_team_backlog_ranking.sql` (with journal and snapshot) upgrading cleanly from `0010_allow_unassigned_sprint_work_items.sql` and deterministically backfilling `backlog_rank` for all existing F007 work items.
   - Server-side Zod validation, transactional Team-scoped rank/scheduling updates, stale-version and stale-anchor conflict protection (`409 CONFLICT`), `db:backup`/`db:restore` round-trip verification, comprehensive unit/integration/E2E/visual/accessibility tests, and updates to living documentation (`docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0010-team-backlog.md`, `docs/REPO_MAP.md`, `docs/feature-roadmap.md`, `CHANGELOG.md`).

### Non-Goals (Out of Scope)

1. **Formal PI or Sprint Commitment (`F012`, `F013`)**: No Plan Version snapshots, no Start PI, no Start Sprint, no official `PICommitment` or `SprintCommitment` records, and no interpretation of section SP totals as committed scope.
2. **Sprint Planning Workspace (`F013`)**: No Sprint capacity gauges/load bars, no Task creation/assignment, no Buffer or Overhead ticket management, no multi-select bulk move toolbar, and no Sprint Planning header action button.
3. **Sprint Board & Execution Workflows (`F014`)**: No Kanban columns, no WIP limits, no Workflow/State CRUD, and no Sprint Board header action button.
4. **Sprint Closure, Actuals & Carry-Over Generation (`F015`)**: No Close Sprint workflow, no completed/actual SP finalization, no carry-over decision UI, and no inferring carry-over from manual Sprint moves.
5. **Team PI Board & Dependencies (`F009`, `F010`)**: No freehand canvas, no React Flow board placement, no dependency lines, no external dependency trackers, and no multi-Sprint StorySlice allocation (retired in v4.1 D-41.1).
6. **Separate Priority Field or Per-Sprint Priority**: Rank is priority; no P1–P4 / High–Low priority field and no independent per-Sprint priority numbers.
7. **Saved Searches, Global Search & Real-Time Collaboration**: No saved filter presets, no advanced query builder, no global work-item search replacement (F007 `/work-items` remains the lookup route), and no WebSocket/multi-user live sync.
8. **Configurable Flag Thresholds (`Settings › Flags and thresholds`)**: Use canonical v4.0 §12.4 defaults (`≥ 3d` amber / `≥ 5d` red aging) without introducing new threshold settings or persisted derived flag columns.

---

## Visual & Interaction Target (Constitution Principle II)

Approved visual and interaction targets in `docs/handoffs/azusa-handoff-v4.1.zip` and `DESIGN.md`:
- **Board 5b (`prototype/TeamBacklog.dc.html`, `screenshots/05b-team-backlog.png`)**:
  - Title row: `"Team backlog"` (`Zen Kaku Gothic New`, 28px bold) + primary dark `+ Work item` button (`#1A1B22`, 44px min-height).
  - Stacked white rounded section cards (`14px` radius, `#FFFFFF` on `#F4F1EC` canvas) with collapsible chevron header, Sprint name (15px semibold), scheduled date range (12.5px muted), status pill (`ENDED` `#ECE7DF`/`#4E4A44` per `D7`, `CURRENT` warm persimmon `#FCEFE2`/`#A65307`, `UPCOMING` soft blue `#E6EEFB`/`#244FA3`), aggregate flag counters (Ended & Current Sprint: Blocked, Missed target, Aging; Upcoming Sprints: Blocked), right-aligned mono totals (`11 items · 55 SP`), optional `SPRINT GOAL` row when persisted, and compact 44px-min rows separated by `1px solid #F3EFE9` hairlines.
  - Row grid (at `1440px` baseline): drag handle (`16px`) · Category 4px bar + mono `WI-N` key · Title (truncated with ellipsis) + Stretch hexagon (v4.1 §1.3) + inline Flag badges · Feature colour swatch + key/name (or muted `"No feature"`) · State (Ended & Current Sprint) · Owner 24px circular avatar · mono SP (`08 SP`) · `⋯` move menu trigger.
  - Empty section italic message: `"Nothing here. Drag items in from another section."`
- **Handoff Update v4.1 §1.3**: 16px yellow Stretch hexagon (`#F2C230`, ink tilde) placed inline after the item title on Backlog rows.

Prototype fidelity is guaranteed at the `1440px` baseline width; `1024px` and `768px` adapt cleanly without horizontal overflow under Constitution Principle VII (preserving Key, Title, SP, and keyboard-accessible actions while collapsing or reflowing secondary metadata).

### Intentional, Justified Deviations from Prototype v4.0/v4.1 in F008

| Area | Prototype v4.0/v4.1 Reference | F008 Specified Behavior | Justification |
|---|---|---|---|
| **D1 — Type-neutral global Work Item Keys** | Board 5b shows ART-/type-prefixed keys (`PAY-439`, `PAY-D97`, `PAY-T14`). | Uses F007's accepted immutable global keys (`WI-1`, `WI-2`, …). | Enforces F007 `A1` and Brief §4.1 (accepted codebase is authoritative for work-item identity). |
| **D2 — Always-visible compact filter bar** | Board 5b has no on-page search or filter bar. | Adds a compact, always-visible filter bar directly below the title row (Search, Type, Feature, Owner, State, Blocked, Clear). | Required by Brief §5 and operator decision `A5` without introducing collapsible filter chrome. |
| **D3 — Omission of F013/F014 section-header icons** | Board 5b renders a Sprint Board icon on Current Sprint and a Plan Sprint icon on the next Upcoming Sprint. | Both icon buttons are omitted until F014 (Sprint Board) and F013 (Sprint Planning) ship. | Enforces Brief §8.3 and operator decision `A3` (no misleading placeholders or dead/disabled links for unimplemented screens). |
| **D4 — Current Sprint in `⋯` Move menu** | Board 5b `⋯` menu lists only Upcoming Sprints and Backlog (`!s2.current`). | Includes Current Sprint in the `⋯` Move menu while the Team's Sprint has not formally started (for non-Closed items), and rejects/omits moves once F013 marks that Team's Sprint started. | Operator decision `A3`: allows pre-start scheduling into/out of Current Sprint while enforcing team-level replanning after Sprint start. |
| **D5 — Header PI context selector** | Board 5b header shows `ART › Team` only (no PI picker). | Reuses Azusa's existing `HeaderContextSelector` (`ART › Team › PI`) without creating a separate context mechanism. | Enforces Brief §3.1 ("respect Selected PI where applicable; do not create another Team or PI context persistence mechanism"). |
| **D6 — Buffer rows excluded until F013** | Board 5b sample data includes `PAY-BF04 Bugfix buffer` (hatched category bar, `Reserved` state). | Buffer records are not rendered or created in F008; only Stories and Bugs appear. | Buffers belong to F013 (Sprint Planning); Brief §3.6 forbids fabricating planning/buffer records prematurely. |
| **D7 — Temporary Ended Sprint sections** | Board 5b starts with Current Sprint and does not show ended Sprints. | Shows the selected PI's ended Sprints (`scheduledEndDate < today`) above Current Sprint with an `ENDED` pill (`#ECE7DF`/`#4E4A44`) while they hold at least one non-`Closed` item (never accepting incoming moves from other sections; within-section reordering remains enabled). | Operator decision `A6`: prevents unfinished items from disappearing after a Sprint ends or over a weekend between Sprints before F015 Sprint Closure ships. |
| **D8 — `Move up` / `Move down` in `⋯` menu** | Board 5b `⋯` menu contains only "Move to" section destinations. | Adds `Move up` and `Move down` actions inside the `⋯` menu (moving past the adjacent visible row; disabled at visible section ends). | Required by Brief §§3.3 & 6.2 (accessible non-drag reorder alternative) and Constitution Principle VII. |

---

## User Behavior

### User Story 1 — Team Backlog Workspace & Sectioned View (Priority: P1)

As a Product Owner or Scrum Master, I want to open **Sprint → Team backlog** (`/backlog`) for my selected Team and PI and see one ranked list grouped into **Ended Sprints** (when unfinished items remain, per `A6`), **Current Sprint**, **Upcoming Sprints**, and **Backlog**, with accurate counts, Story Point totals, flags, Stretch badges, and collapsible sections, so I can immediately understand what still needs attention from ended Sprints, what is in progress, what is scheduled next, and what remains unscheduled.

**Why this priority**: Core screen activation and read model establishing the Backlog structure, scoping rules (`A1`, `A5`, `A6`), and Board 5b / v4.1 presentation.

**Independent Test**: (1) Navigate via **Sprint → Team backlog** to `/backlog` for a Team with an active PI containing an Ended Sprint with 1 open + 1 Closed item, an Ended Sprint with only Closed items, a Current Sprint, two Upcoming Sprints, items assigned to the selected PI with no Sprint, fully unscheduled items (`pi_id = null, sprint_id = null`), an item assigned to a *different* PI with no Sprint, a Closed item in Current Sprint, and a `Removed` item; (2) verify sections render in exact order: `Ended Sprint` (only the one with an open item, showing `ENDED` pill, both open and Closed items, and Blocked/Missed-target/Aging counters) → `Current Sprint` (with date range adjusted by Team offset, `CURRENT` pill, Blocked/Missed-target/Aging counters, and no fabricated Sprint goal) → `Upcoming Sprints` (chronological order, `UPCOMING` pills, Blocked counter when > 0) → `Backlog`; (3) verify the Backlog section includes both selected-PI unscheduled items and fully unscheduled items, excludes the other-PI item, excludes the `Removed` item, and keeps Closed items visible; (4) verify each row displays drag handle, F003 Category bar, `WI-N` key, Title, v4.1 16px yellow Stretch hexagon (with accessible label/tooltip) on Stretch items, Feature swatch + key/name (or `"No feature"`), State (Ended & Current Sprints only), Owner avatar (when assigned), SP (`08 SP`), and `⋯` menu; (5) verify Ended & Current Sprint rows show Blocked, Aging (`≥3d` amber / `≥5d` red, never on `done`-type states), and Missed-target flags, while Upcoming Sprints and Backlog rows show Blocked only; (6) close or move out the last open item in the Ended Sprint and verify the Ended Sprint section disappears; (7) collapse and expand sections and verify empty Current/Upcoming/Backlog sections remain visible with `"Nothing here. Drag items in from another section."`; (8) switch Team or PI in the header and verify the Backlog refreshes.

**Acceptance Scenarios**:
1. **Given** a selected Team and PI in the header, **When** opening `/backlog`, **Then** Ended Sprints with at least one non-Closed item (above Current Sprint), Current Sprint, Upcoming Sprints (in calendar order), and Backlog render with accurate item counts, total current SP, and Board 5b + v4.1 row metadata.
2. **Given** work items with `sprint_id = null`, **When** viewing the Backlog section for a selected PI, **Then** items in that PI and fully unscheduled items both appear (keeping each item's `pi_id` unchanged), items assigned to another PI are excluded, `Removed` items are excluded, and `Closed` items remain visible in their assigned section.
3. **Given** an Ended Sprint whose last open item is closed or moved out, **When** `/backlog` refreshes, **Then** that Ended Sprint section no longer displays.
4. **Given** an empty Current Sprint, Upcoming Sprint, or Backlog section, **When** viewing `/backlog`, **Then** the section remains visible and displays `"Nothing here. Drag items in from another section."`

---

### User Story 2 — Unified Team Backlog Ranking via Drag-and-Drop & Keyboard (Priority: P1)

As a Product Owner, I want every active Story and Bug on my Team to share one persistent backlog rank that I can reorder via drag-and-drop or keyboard/`⋯` controls without changing estimates, states, or ownership, so rank is always the single source of truth for priority.

**Why this priority**: Ranking is the defining domain capability of F008 (Brief §3.3, `A4`, `A7`).

**Independent Test**: (1) Load `/backlog` with existing F007 Stories and Bugs (Full Story, Light Story, and Bug) in the same section and verify deterministic initial ordering with no separate Priority field; (2) drag the 3rd item above the 1st item within the same Sprint section, reload the page, and verify the new order persists while `size_sp`, `state_id`, `owner_id`, `commitment_type`, `stretch_reason`, and `sprint_id` remain completely unchanged (including verifying a Stretch item reordered within its own Sprint remains Stretch, and a Closed item can be reordered within its section); (3) use keyboard drag and the `⋯` menu's `Move up` / `Move down` actions (disabled at section ends) to reorder items and verify identical persisted behavior; (4) create a new work item, restore a `Removed` work item, transfer an item from another Team into this Team, and change an item's Sprint in the Work Item modal — verify each appends to the **bottom** (lowest priority) of its target list without disturbing existing manually ranked items; (5) verify clicking a row's title or opening its `⋯` menu never triggers an accidental drag.

**Acceptance Scenarios**:
1. **Given** active Stories and Bugs in a Team section, **When** reordering an item via drag-and-drop, keyboard drag, or `⋯` `Move up`/`Move down` within that section, **Then** the updated Team-scoped rank persists across page reload and server restart without modifying SP, State, Owner, Stretch status, or Sprint assignment.
2. **Given** a newly created, duplicated, restored, transferred-in, `⋯`-moved, or modal-rescheduled work item, **When** it enters its target Team/section, **Then** it is appended deterministically to the bottom (lowest priority) without re-sorting existing items.

---

### User Story 3 — Moving Work Items Across Sprints & Backlog via Shared Sprint-Change Operation (Priority: P1)

As a Product Owner or Scrum Master, I want to drag work items between Sprints and the Backlog — or pick a destination from the `⋯` move menu — as a direct operation that derives PI, preserves PI when unscheduling to Backlog, silently clears Stretch on Sprint change, rejects moves into ended or started Sprints, and respects Closed-item rules, so scheduling is fast and domain-safe.

**Why this priority**: Delivers core cross-section scheduling and enforces Handoff v4.1 §1.1–§1.2 (`A1`, `A2`, `A3`, `A4`, `A6`, `A7`).

**Independent Test**: (1) Drag a Stretch item (`commitment_type = 'stretch'`, `stretch_reason = 'Dependency'`) from `Sprint 1` to the 2nd position of `Sprint 2` — verify it moves directly without a confirmation dialog, `sprint_id` updates to `Sprint 2`, `pi_id` derives from `Sprint 2`, it lands at the exact 2nd position in `Sprint 2`, `commitment_type` automatically resets to `committed` with `stretch_reason = null`, the Stretch hexagon disappears, section counts/SP update for both Sprints, and work-item History records **one** event whose summary names both the Sprint change and the automatic Stretch → Committed reset (creating zero official PI/Sprint Commitment records); (2) open the `⋯` menu on an item in an Ended Sprint or Upcoming Sprint, verify Ended Sprints are **never** listed as destinations, Current Sprint (when not started for this Team), Upcoming Sprints, and Backlog are listed with the current location marked `"Here now"` and disabled, pick **Backlog**, and verify the item appends to the bottom of Backlog, clears `sprint_id`, **preserves `pi_id`**, and resets Stretch if applicable; (3) verify Closed items have no Sprint/Backlog move destinations in their `⋯` menu and cross-section drops are refused (`409 CONFLICT`) with `"Reopen the work item before changing its Sprint."`; (4) verify Ended Sprints reject incoming drops from other sections (while within-section reordering stays enabled) and API attempts to move/create into an ended Sprint return `409 CONFLICT`; (5) drag an item into a collapsed or empty Current/Upcoming/Backlog section and verify it succeeds; (6) move an item belonging to a Feature planned in `PI 1` into a Sprint in `PI 2` (via API) and confirm it succeeds with an advisory Feature/PI mismatch warning without blocking; (7) trigger a `409 CONFLICT` (stale `mutationVersion`, stale anchor, or Team-scoped started-Sprint guard) and verify the UI rolls back and refetches the authoritative server order with clear feedback.

**Acceptance Scenarios**:
1. **Given** an open item in an Ended Sprint, Current Sprint, Upcoming Sprint, or Backlog, **When** dragged to a valid non-ended, non-started Sprint or Backlog (or moved via `⋯`), **Then** the shared Sprint-change operation updates `sprint_id` and derived `pi_id` atomically without a confirmation dialog, inserts at the drop position (drag) or bottom (`⋯`), and refreshes totals.
2. **Given** an item in any Sprint (including an Ended Sprint), **When** moved to Backlog, **Then** `sprint_id` is cleared while `pi_id` is preserved intact.
3. **Given** a `stretch` item, **When** its Sprint changes (including returning to Backlog or clearing Sprint during Team transfer) from any surface, **Then** `commitment_type` silently resets to `committed`, `stretch_reason` is cleared, and one History event visibly records the reset without modifying official commitments.
4. **Given** an Ended Sprint, a Team-started Sprint (`(teamId, sprintId)`), or a `Closed` item cross-section move, **When** attempting a restricted move, **Then** the server rejects with `409 CONFLICT` and a clear explanation, and the UI rolls back and refetches authoritative state.

---

### User Story 4 — Always-Visible Search, Filtering & Filtered-List Ranking Safety (Priority: P1)

As a Product Owner or Scrum Master, I want an always-visible compact filter bar under the Team backlog title to search by key or title and filter by Type, Feature, Owner, State, and Blocked status without corrupting backlog ranks, so I can focus on specific slices of work while maintaining reliable prioritization.

**Why this priority**: Essential for usability on realistic backlogs (Brief §5, `A5`).

**Independent Test**: (1) Verify the compact filter bar renders directly below the title row without any collapsible toggle, offering Search (key/title), Type (`Story` / `Bug`), Feature, Owner, State, Blocked toggle, and Clear; (2) enter a search term (`WI-3` or title substring) combined with Type = `Bug` and Blocked = on — verify only matching items display across sections, section headers show filtered vs. total counts/SP (e.g. `1 of 5 items · 3 of 24 SP`), and sections with items that don't match display `"No matching items in this section."` distinct from `"Nothing here. Drag items in from another section."`; (3) filter by State = `Active` and verify matching items across all sections (including Upcoming/Backlog where the State column is hidden) are matched; (4) while a filter is active (hiding intermediate items), reorder two visible items via drag or `Move up`/`Move down`, then click **Clear** — verify the two reordered items swapped relative positions deterministically and all previously hidden items retained their valid relative order without duplication or corruption; (5) verify clearing filters restores the full ranked list and exact persisted ranks.

**Acceptance Scenarios**:
1. **Given** the Team Backlog filter bar, **When** combining Search, Type, Feature, Owner, State, and Blocked filters, **Then** results narrow across all sections (evaluating State even where hidden), totals distinguish filtered vs. complete counts/SP, and persisted ranks remain untouched.
2. **Given** an active filter hiding some items in a section, **When** reordering visible items (via drag or `Move up`/`Move down`) and then clearing filters, **Then** ranking remains deterministic and all hidden items preserve their relative order.

---

### User Story 5 — Shared Work Item Modal, Creation Context, Sprint Selectors & F022 Glossary Integration (Priority: P1)

As a Product Owner or Scrum Master, I want clicking any Backlog row title to open F007's shared Work Item modal (refreshing the Backlog on save), `+ Work item` to open F007's two-step creation flow prefilled for the active Team, all Sprint selectors to exclude ended Sprints, and key Backlog terms to offer F022 Glossary help, so editing and creation stay unified across Azusa.

**Why this priority**: Preserves single-component reuse across F007/F008/F022 (Brief §§4.4, 7, 8.2, `A6`, `A7`).

**Independent Test**: (1) Click a work item's title on `/backlog` and verify F007's shared Work Item modal (`5w-m`) opens over `/backlog` with **Open as page**, **Copy link**, and **Close**; edit Title, SP, Owner, Blocked status, and Sprint (verifying Sprint change in the modal uses the shared Sprint-change operation, resets Stretch, appends the item to the bottom of the destination section, and refreshes the Backlog behind the modal immediately on save); (2) verify the Sprint selector in the modal and in `+ Work item` excludes ended Sprints while displaying an item's own ended Sprint as its current value (and verify editing an unrelated field like Title/SP on an item in an ended Sprint succeeds); (3) trigger **Move to another team** from inside the modal on a Stretch item in a Sprint and verify Stretch resets to Committed, History logs it, the item leaves the current Team's Backlog, and it appends to the bottom of the destination Team's Backlog; (4) click `+ Work item` in the `/backlog` title row, verify F007's two-step modal opens with Team defaulted to the selected Team and Sprint defaulted to none, create a Story, and verify it appends to the bottom of the Backlog section; (5) verify `/work-items` and `/work-items/[id]` remain fully functional; (6) open `/glossary` and verify **Team backlog** is now a clickable implemented destination pointing to `/backlog`, and verify F022 `GlossaryTerm` contextual help works on `/backlog`.

**Acceptance Scenarios**:
1. **Given** a work item row on `/backlog`, **When** clicking its title and saving edits in the F007 modal, **Then** the Backlog refreshes immediately on save (and on close), preserving `/backlog` as the referring screen; changing Sprint in the modal appends the item to the bottom of the destination section (`A7`).
2. **Given** `+ Work item` or the Work Item modal/page, **When** opening the Sprint selector, **Then** ended Sprints are excluded from selectable choices while an item's own already-assigned ended Sprint remains visible as its current value (`A6`).
3. **Given** F022 Glossary integration, **When** visiting `/glossary`, **Then** `team-backlog` resolves as an implemented destination linking to `/backlog`.

---

### User Story 6 — Ranking Migration `0011`, Concurrency Safety, Backup & Living Documentation (Priority: P2)

As an operator, I want additive migration `0011_team_backlog_ranking.sql` to initialize deterministic ranks for all existing F007 work items without data loss, protect concurrent reorder/move/transfer requests from rank collisions or deadlocks, survive `db:backup`/`db:restore`, pass all quality/accessibility gates, and update living documentation, so F009–F015 can build cleanly on F008.

**Why this priority**: Enforces Constitution Principles III, IV, V, VI, and VII.

**Independent Test**: (1) Run migration `0011_team_backlog_ranking.sql` against a populated `0010` database containing existing F007 work items across multiple Teams — verify every work item receives a unique, deterministic Team-scoped `backlog_rank` while preserving all IDs, `WI-N` keys, relationships, SP estimates, Sprint/PI scheduling, `updated_at`, `mutation_version`, checklists, Tags, comments, and History; (2) issue concurrent reorder, move, rebalance, and Team transfer requests and verify canonical Team lock ordering + `mutationVersion`/anchor checks prevent duplicate ranks, deadlocks, or corrupted ordering (returning `409 CONFLICT` on stale mutations) while leaving unrelated items' `updated_at` and `mutation_version` untouched; (3) run `db:backup` → `db:restore` and verify all Backlog ranks and scheduling survive intact; (4) run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, and `npm run test:e2e` (including `@axe-core/playwright` at `1440px`, `1024px`, and `768px`) and verify all exit `0`, and verify all required living documentation is updated.

**Acceptance Scenarios**:
1. **Given** a populated `0010` database, **When** applying migration `0011_team_backlog_ranking.sql` and running `db:backup` / `db:restore`, **Then** all prior F007 data is preserved and every work item has a deterministic, persistent `backlog_rank`.
2. **Given** conflicting, stale-version, or stale-anchor reorder/move requests, **When** submitted to the Backlog API, **Then** server-side validation and atomic locking prevent duplicate ranks and return `409 CONFLICT` without mutating unrelated Team items.

---

## Acceptance Criteria

### Functional Requirements

- **FR-001** *(Workspace & Context — Brief §§3.1, 8.1)*: Activate `/backlog` under **Sprint → Team backlog**. Display active work items owned by the Team selected in Azusa's existing `OrganizationContext` / `HeaderContextSelector` for the active ART and selected PI, applying Team `sprintOffsetWorkdays` against one server-derived operator `today` (resolved from F021 saved home timezone, else validated viewer timezone, else server-local). Refresh immediately when Team or PI changes. Do not introduce a second context persistence mechanism.
- **FR-002** *(Section Grouping & Scoping — Brief §3.2, `A1`, `A3`, `A5`, `A6`)*: Group active (non-`Removed`) Team Stories and Bugs into: (1) **Ended Sprints** (active Sprints in the selected PI with `scheduledEndDate < today`, chronological, shown **only** while containing at least one non-`Closed` item evaluated before filters; while shown, `Closed` items remain listed and counted; temporary until F015), (2) **Current Sprint** (`scheduledStartDate <= today <= scheduledEndDate`, or started once F013 exists), (3) **Upcoming Sprints** (`scheduledStartDate > today`, chronological), and (4) **Backlog** (`sprint_id IS NULL` and `pi_id = selectedPI OR pi_id IS NULL`, excluding items assigned to a different PI). Keep `Closed` items visible in their assigned sections; exclude `Removed` items, Overhead categories, and external dependency trackers. Each item appears in at most one section. Sections are individually collapsible without affecting persistence. Empty Current/Upcoming/Backlog sections stay visible with `"Nothing here. Drag items in from another section."`. Omit Sprint Board (F014) and Sprint Planning (F013) section-header icon actions.
- **FR-003** *(Unified Team Ranking & Insertion — Brief §§3.3, 9.1, `A4`, `A7`, `D8`)*: Persist one authoritative Team-scoped `backlog_rank` per work item shared equally by Full Stories, Light Stories, and Bugs (no separate Priority field, no per-Sprint independent priority). Lower rank = higher priority; sections display their subset in ascending rank order. Support drag-and-drop and accessible keyboard/non-drag reordering (`@dnd-kit` `KeyboardSensor` + `⋯` `Move up`/`Move down` moving past the adjacent visible row, disabled at visible section ends). Append newly created items, duplicated items, restored `Removed` items, items transferred in from another Team, items moved via `⋯` menu, and items whose Sprint is changed/cleared via the Work Item modal or full page to the **bottom** (lowest priority) of the target Team/section without disturbing existing relative order. Reordering within the same section MUST NOT modify `size_sp`, `state_id`, `owner_id`, `commitment_type`, `stretch_reason`, `pi_id`, or `sprint_id`.
- **FR-004** *(Shared Sprint-Change Operation, Stretch Reset, Ended/Started/Closed Guards — Brief §§3.4–3.6, v4.1 §§1.1–1.2, `A1`, `A2`, `A3`, `A6`, `A7`)*: Implement one shared domain **Sprint-change** operation (`applySprintChangeInTx`) used by Backlog drag-and-drop, Backlog `⋯` move menu, Work Item modal/page Sprint updates (`PATCH /api/work-items/[id]`), and Team transfers clearing a Sprint (`moveWorkItemTeam`).
  - Moving to a Sprint sets `sprint_id`, derives `pi_id` from that Sprint, validates the Sprint is active, belongs to the item's active ART, and is **not ended** (`409 CONFLICT` on `POST /api/work-items`, `PATCH /api/work-items/[id]`, and `POST /api/backlog/move`), and returns any advisory Feature/PI mismatch warning without blocking.
  - Moving to Backlog clears `sprint_id` only and preserves `pi_id` (`A1`).
  - Whenever `sprint_id` actually changes (to another Sprint, to Backlog, or cleared during Team transfer), silently reset `commitment_type` from `stretch` to `committed`, clear `stretch_reason`, and write **one** immutable History event whose summary visibly names the Sprint change and the automatic Stretch → Committed reset (`A2`). If a single `PATCH` changes `sprintId` and sends `commitmentType: 'stretch'`, the reset wins.
  - Enforce a Team-scoped Sprint-lifecycle guard keyed by **`(teamId, sprintId)`** so once F013 marks that Team's Sprint started, direct moves into/out of it (including Team transfer clearing it) are rejected (`409 CONFLICT`) with a clear replanning explanation.
  - Reject changing a `Closed` item's Sprint (including moving to Backlog) with `409 CONFLICT` (`"Reopen the work item before changing its Sprint."`), while allowing same-section rank-only reorder.
  - Never create or modify official PI or Sprint Commitment records or award completed SP.
- **FR-005** *(Direct Interaction, Move Menu & Error Recovery — Brief §§3.4, 6.2, 6.3, 9.3, `A6`, `D8`)*: Execute valid Backlog moves directly without a confirmation dialog. Support dragging onto expanded, collapsed, and empty Current/Upcoming/Backlog sections; Ended Sprints never accept incoming drops from other sections and are **never** listed as destinations in the `⋯` menu, while within-section drag, keyboard, and `Move up`/`Move down` reordering remains enabled in Ended and started Sprints. Each row's `⋯` menu lists valid in-scope destinations (with current location marked `"Here now"` and disabled), omits Sprint/Backlog destinations for `Closed` items and items in a started Sprint, and provides `Move up` / `Move down` actions (disabled at visible section ends). Prevent accidental drags when clicking a row title or `⋯` trigger. Reject invalid/stale moves (`400`/`404`/`409`/`503`) with clear inline/toast feedback, roll back optimistic UI order immediately, and refetch authoritative `/api/backlog` state on `409 CONFLICT` or `404 NOT_FOUND`.
- **FR-006** *(Row Presentation, Stretch Badge & Flags — Brief §§4.1–4.3, v4.1 §1.3, `A2`, `A5`, `A6`)*: Render Board 5b's compact row layout with F007 `WI-N` keys, F003 Category colour bars, F006 Feature swatches/names (or `"No feature"`), v4.1 16px yellow Stretch hexagon badge (`#F2C230`, ink tilde, accessible label + tooltip) after the title when `commitment_type = 'stretch'`, Owner avatar, current SP, and `⋯` menu. Show **State**, **Aging** (`≥ 3d` amber / `≥ 5d` red from latest `StateChange` converted to the same local timezone/date reference as `today`, never on `done`-type states), and **Missed target** (`today > target_date` before workflow `target_state_id`) in **Ended Sprints and Current Sprint**; show **Blocked** (`is_blocked`, tooltip with `blocked_reason`) in **all** sections. Display aggregate flag counters in section headers when > 0 (Ended & Current Sprints: Blocked, Missed target, Aging; Upcoming Sprints: Blocked). Show accurate item counts and summed current estimated SP per section (counting each item once, excluding `Removed` items, never interpreting totals as committed/actual SP).
- **FR-007** *(Carry-Over Presentation Contract — Brief §3.7)*: Expose a clean read-model/UI presentation contract so carried-over items sort to the top of their target Sprint with an amber visual treatment once F015 supplies authoritative carry-over data. Do not implement Sprint closure, generate carry-over records, or infer carry-over from manual Sprint moves; render zero carry-over indicators when no authoritative carry-over data exists.
- **FR-008** *(Always-Visible Compact Filter Bar — Brief §5, `A5`)*: Render a compact, always-visible filter bar directly below the title row supporting Search (by `WI-N` key or Title), Type (`Story` / `Bug`), Feature, Owner, State (evaluated across all sections even where the State column is not displayed), Blocked filter, and Clear. Combine filters non-destructively without altering persisted ranks. Clearly distinguish filtered-empty sections from genuinely empty sections, clearly show filtered vs. total counts/SP when filtered, and maintain deterministic relative rank placement when reordering/moving while filtered.
- **FR-009** *(F007 Reuse, Sprint Selectors & F022 Glossary — Brief §§4.4, 7, 8.2, `A6`, `A7`)*: Clicking a row title opens F007's shared Work Item modal (`5w-m`), notifying the Backlog on successful mutation (`onMutated`, plus `onClose` fallback) to refresh affected rows/totals immediately while preserving `/backlog` context. `+ Work item` opens F007's two-step creation modal with `teamId` defaulted to the selected Team and `sprintId` defaulted to none. Filter ended Sprints out of all Sprint selectors (`readPickerOptions` in `work-item-read-service.ts`) while displaying an item's own already-assigned ended Sprint as its current value. Preserve `/work-items` and `/work-items/[id]`. Integrate F022 `GlossaryTerm` contextual help and promote `team-backlog` in `src/domain/glossary/destinations.ts` to implemented (`'/backlog'`) when `/backlog` is live.
- **FR-010** *(Migration `0011`, Concurrency, Backup & Living Docs — Brief §§9.1–9.4)*: Ship additive Drizzle migration `0011_team_backlog_ranking.sql` (with journal and snapshot) upgrading cleanly from `0010_allow_unassigned_sprint_work_items.sql` and deterministically backfilling `backlog_rank` for all existing F007 work items. Protect reorder, move, and transfer writes with Zod server validation, atomic transactions, canonical Team-scoped locking (two-Team lexicographical lock order on transfers), and `mutationVersion`/anchor conflict checks (`409 CONFLICT`), attributing audit provenance to the active F021 local operator. Verify `db:backup`/`db:restore` round-trips. Update `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0010-team-backlog.md`, `docs/REPO_MAP.md`, `docs/feature-roadmap.md`, and `CHANGELOG.md`.

### System & Quality Requirements

- **SR-001 (Atomicity, Rebalance Safety & Rank Determinism)**: Reorder, cross-section move, and bottom-append operations MUST execute in a single database transaction holding canonical Team locks (`teams FOR UPDATE` before `work_items FOR UPDATE`; two Teams locked in ascending `id` order during transfers) so concurrent requests cannot produce duplicate ranks or deadlocks. Rebalancing MUST preserve `updated_at` and `mutation_version` on unrelated Team items and handle `INT4` overflow on both midpoint and bottom-append writes.
- **SR-002 (Domain Integrity — Constitution Principle III)**: All scheduling, ranking, Stretch-reset, ended-Sprint, and Team-scoped started-Sprint rules MUST be enforced in `src/domain/` and `src/application/` services (never solely in React components) so F007, F008, and future F009/F013 surfaces inherit identical invariants.
- **SR-003 (Accessibility & Responsive Behavior — Constitution Principle VII)**: `/backlog` MUST pass `@axe-core/playwright` with zero violations, support full keyboard reordering and `⋯` menu navigation, maintain non-colour cues for flags/badges, and render without horizontal overflow at `1440px` (prototype fidelity baseline), `1024px`, and `768px`.

### Measurable Success Criteria

- **SC-001**: 100% of Vitest unit and integration tests pass, covering deterministic `0010 → 0011` rank backfill, within-section reorder (preserving SP/State/Owner/Stretch), cross-section drag/menu/modal moves, shared Sprint-change Stretch auto-reset + single visible History entry (including Team transfers and PATCH precedence), Backlog `pi_id` preservation, bottom-append insertion across all 6 entry points (`A4`, `A7`), ended-Sprint visibility & `409` rejection (`A6`), Team-scoped started-Sprint guard (`409` for started Team only), Closed-item Sprint-change `409` vs. same-section reorder, gap-exhaustion & bottom-append overflow rebalancing (preserving unrelated `updated_at` and `mutation_version`), stale `mutationVersion` / stale-anchor / wrong-section-anchor `409` rejection, viewer-local `today` & near-midnight Aging/Missed-target derivations, and `503 DB_UNAVAILABLE` API handling.
- **SC-002**: Upgrade migration `0010 → 0011` preserves 100% of existing M0/F020/F021/F006/F007 data while assigning deterministic ranks, and `db:backup` → `db:restore` round-trips 100% of Backlog rankings and work items.
- **SC-003**: Playwright E2E tests verify full operator workflows on `/backlog`: section grouping (including Ended Sprint disappearing when last open item is closed/moved out) and Team/PI context switching, drag-and-drop and keyboard/`Move up`/`Move down` reordering across page reload, cross-section move via drag and `⋯` menu (including Stretch auto-reset, Backlog `pi_id` preservation, Closed-item menu rules, and `409` authoritative refetch), always-visible filter bar combinations and filtered-list reorder safety, `+ Work item` creation appending to bottom (and ended Sprints absent from selectors), shared F007 modal edit refreshing on save + bottom-append on Sprint change, and F022 Glossary `team-backlog` link resolution.
- **SC-004**: `/backlog` passes Playwright visual verification at `1440px` against Board 5b (respecting documented deviations `D1–D8`) and `@axe-core/playwright` zero-violation + no-overflow checks at `1440px`, `1024px`, and `768px`.
- **SC-005**: All repository quality gates (`npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, `npm run test:e2e`) exit `0`, and all required living documentation (`FR-010`) is updated.

---

## Edge Cases

- **Weekend or gap between Sprints (no Current Sprint) / Past PI / Future PI / No PI**:
  - *Weekend between Sprints* (e.g. Saturday after Sprint 1 ends Friday, before Sprint 2 starts Monday): No Current Sprint renders; Sprint 1 renders as an `ENDED` section above Sprint 2 if Sprint 1 still has at least one non-`Closed` item (`A6`); Sprint 2 renders as `UPCOMING`.
  - *Future PI*: All active Sprints are `UPCOMING`; Backlog renders below them.
  - *Past PI (all Sprints ended)*: Any ended Sprint with at least one non-`Closed` item renders as an `ENDED` section (movable out only); ended Sprints with zero non-`Closed` items are omitted; Backlog still renders with selected-PI unscheduled and fully unscheduled items.
  - *No active PI configured for the ART*: Render the Backlog section with all fully unscheduled active Team items (`pi_id IS NULL, sprint_id IS NULL`) without crashing.
- **Unrelated edits to an item already in an Ended Sprint**: Editing Title, SP, Owner, Description, Checklists, or Blocked status on an item already assigned to an ended Sprint succeeds because the ended-Sprint check runs **only** when `sprint_id` is being set or changed to an ended Sprint (`A6`).
- **Items assigned to an archived Sprint**: Not shown in active Sprint sections or silently moved to Backlog; remain accessible via `/work-items` and `/work-items/[id]` and retain their `backlog_rank`.
- **Items with unset Story Points (`size_sp IS NULL`)**: Count toward the section's item count (`N items`), contribute `0` to the SP sum without `NaN`, and display `—` in the row's SP column.
- **Same-Sprint reorder of a Stretch item**: Reordering a `stretch` item within its own Sprint keeps `commitment_type = 'stretch'` and `stretch_reason` intact.
- **Moving a Stretch item to Backlog or transferring Teams**: Clearing `sprint_id` (to Backlog or during `moveWorkItemTeam`) resets `commitment_type` to `committed`, clears `stretch_reason`, and logs the reset visibly in History (`A2`).
- **PATCH changing `sprintId` and `commitmentType: 'stretch'` together**: The Sprint-change Stretch reset wins (`commitmentType` becomes `'committed'`, `stretchReason` becomes `null`).
- **Filtered-list reorder with hidden items between visible rows**: Moving visible item `C` before visible item `A` (via drag or `Move up`) when hidden item `B` sits between them places `C` immediately before `A`'s persisted rank anchor without disturbing `B`'s relative order; `Move up` / `Move down` are disabled at the visible top/bottom of the section (`D8`).
- **Stale anchor or wrong-section anchor**: If another edit moves or removes the anchor item before `POST /api/backlog/move` executes (or an API caller passes an anchor belonging to a different Sprint/section), the server rejects with `409 CONFLICT` and the UI refetches authoritative `/api/backlog` state.
- **Two Teams sharing an ART Sprint where only one has started**: Because the started-Sprint guard is keyed by `(teamId, sprintId)`, moves into/out of that Sprint fail (`409`) for the started Team while succeeding for the other Team.
- **Near-midnight timezone boundary**: Viewer-local `today` (`YYYY-MM-DD`) and `changed_at` converted in the same timezone determine Ended/Current Sprint classification and Aging days consistently without off-by-one UTC drift.
- **Closed items**: Remain visible in their assigned section (including visible Ended Sprints), count in section totals, never display Aging or Missed-target flags (`done`-type state), allow same-section rank-only reorder, and reject cross-section Sprint moves with `409 CONFLICT` until reopened.
- **Advisory Feature/PI mismatch on Sprint move**: Moving a Story linked to a Feature planned in `PI-1` into a non-ended, non-started Sprint belonging to `PI-2` succeeds via API and surfaces a non-blocking amber advisory warning without unlinking the Feature.

---

## Data Considerations

### 1. Constitution Principle III Alignment

- **Separation of Planning Levels**: F008 operates strictly on mutable work-item scheduling (`sprint_id`, `pi_id`, `commitment_type`, `stretch_reason`) and priority ordering (`backlog_rank`). It creates **zero** `PlanVersion`, `PICommitment`, `SprintCommitment`, or `SprintClose` / `Actuals` records, and never interprets section SP totals as committed or completed scope.
- **Traceable Transitions**: Every Sprint change writes **one** immutable `work_item_history_events` record whose human-readable `summary` explicitly names the Sprint change and any automatic `stretch → committed` reset (and cleared `stretch_reason`), attributed to the active F021 local operator.
- **Immutable Identity**: All ordering and move operations reference `work_items.id` (UUIDv4) and never mutate `work_items.work_item_key` (`WI-N`).
- **Single Authoritative Engine**: Aging (`≥ 3d` amber / `≥ 5d` red from `work_item_state_changes`, excluding `done`-type states), Missed-target (`today > target_date` before workflow `target_state_id`), ended-Sprint checks, Team-scoped started-Sprint checks, and Sprint-change rules live in pure domain/application services reused across `/backlog`, `/work-items`, and future F009/F013/F014.

### 2. Persistence Additions (Migration `0011_team_backlog_ranking.sql`)

- **`work_items.backlog_rank`** *(additive column on `work_items`)*:
  - `INTEGER NOT NULL` with default gap step `1024`, enforced by `UNIQUE (team_id, backlog_rank)` (no positive `CHECK`, allowing collision-free two-phase negative-shift rebalancing natively in PostgreSQL/PGlite while maintaining strict total order).
  - Lower numeric value = higher priority.
  - Backfilled deterministically in migration `0011_team_backlog_ranking.sql` for all existing F007 work items partitioned by `team_id`, ordered stably by `(created_at ASC, CAST(substring(work_item_key FROM 4) AS INTEGER) ASC, id ASC)` multiplied by `1024`, without modifying `updated_at` or `mutation_version`.
  - Supporting composite index on `(team_id, is_removed, backlog_rank)` for fast Team Backlog reads.
- **Sprint Lifecycle Guard Contract**:
  - `assertSprintMutableForBacklog(tx, teamId, sprintId, options)` keyed by **`(teamId, sprintId)`** enforces the `A3` mid-Sprint replanning block once F013 persists Team Sprint lifecycle state (defaults to `false` in F008; injectable in tests).
  - `assertSprintNotEndedForAssignment(sprint, teamOffsetWorkdays, today)` enforces `A6` across `POST /api/work-items`, `PATCH /api/work-items/[id]`, and `POST /api/backlog/move` (`409 CONFLICT`).
- **Carry-Over Presentation Contract**:
  - Read-model-only metadata (`isCarriedOver: boolean`, `carriedOverFromSprintId: string | null`, `carriedOverFromSprintName: string | null`, defaulting to `false`/`null` in F008) so F015 supplies authoritative carry-over data from `SprintClose` without adding a speculative mutable column to `work_items`.

### 3. Migration, Backup & Downstream Compatibility

- Migration `0011_team_backlog_ranking.sql` MUST upgrade cleanly from `0010_allow_unassigned_sprint_work_items.sql` with zero data loss and deterministic rank initialization.
- F007 work-item creation (`createWorkItem`), duplication (`duplicateWorkItem`), restoration (`restoreWorkItem`), Team transfer (`moveWorkItemTeam`), and modal/page Sprint updates (`updateWorkItem` when `sprintId` changes) MUST assign the next bottom `backlog_rank` within the target Team transactionally (`A4`, `A7`), handling `INT4` overflow via automatic Team rebalancing.
- `db:backup` and `db:restore` MUST round-trip `work_items.backlog_rank` and all existing tables without loss.
- F009 (Team PI Board), F013 (Sprint Planning), and F015 (Sprint Closure) build directly on F008's `backlog_rank`, shared `applySprintChangeInTx`, Team-scoped Sprint-lifecycle guard, and carry-over read-model contract.
