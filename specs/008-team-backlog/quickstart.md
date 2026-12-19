# Quickstart & Verification Guide: Team Backlog (F008)

**Feature**: F008 — Team Backlog (`008-team-backlog`)  
**Date**: 2026-12-16

---

## 1. Dependencies & Migration Setup

1. Install new drag-and-drop dependencies (added in F008):
   ```powershell
   npm install
   ```
   *(Adds `@dnd-kit/core`, `@dnd-kit/sortable`, and `@dnd-kit/utilities`.)*

2. Apply additive database migration `0011_team_backlog_ranking.sql` (upgrades cleanly from `0010_allow_unassigned_sprint_work_items.sql` and deterministically backfills `work_items.backlog_rank`):
   ```powershell
   npm run db:migrate
   ```

3. Start the local application:
   ```powershell
   npm run dev
   ```

---

## 2. Manual UAT Verification Flow (`/backlog`)

1. **Navigation & Section Grouping**:
   - Open Azusa → **Sprint → Team backlog** (`/backlog`).
   - Verify the page respects the active header `ART › Team › PI` selection and renders sections in order: **Ended Sprints** (only while containing ≥ 1 non-Closed item, `ENDED` pill, never accepts incoming moves from other sections while within-section reordering stays enabled) → **Current Sprint** → **Upcoming Sprints** (chronological) → **Backlog**.
   - Verify disabled Sprint Board and Plan Sprint buttons beside Current and first Upcoming totals respectively. Confirm no fabricated goal or carry-over appears.
2. **Row Details, Stretch Badge & Flags**:
   - Verify rows use F007 `WI-N` keys, Category bars, Feature swatches, Owner avatars, SP (`08 SP` / `—`), and `⋯` menu.
   - Verify Stretch items show the 16px yellow Stretch hexagon (`#F2C230`, ink tilde) after the title with tooltip.
   - Verify Ended & Current Sprints show State, Blocked, Aging (`≥ 3d` amber / `≥ 5d` red, never on `Closed`/`Verification`), and Missed-target flags; Upcoming Sprints and Backlog show Blocked only; Closed items remain visible; Removed items are excluded.
   - Move out or close the last open item in an Ended Sprint and verify the Ended Sprint section disappears.
3. **Reordering (Drag, Keyboard & `Move up`/`Move down`)**:
   - Drag an item to a new position within the same Sprint; reload the page and confirm the new order persists while SP, State, Owner, and Stretch status are unchanged.
   - Reorder an item using keyboard drag (`Space` + Arrow keys + `Space`) and the `⋯` menu `Move up` / `Move down` actions (disabled at visible section ends).
4. **Cross-Section Moves, Ended/Closed Rules & Stretch Auto-Reset**:
   - Drag a `Stretch` item into another Sprint; confirm it moves directly without a dialog, resets to `Committed` (Stretch hexagon removed), derives `pi_id`, updates both sections' counts/SP, and records **one** History entry whose summary visibly names the automatic Stretch reset.
   - Use the `⋯` menu to move an item to **Backlog**; confirm it appends to the bottom of Backlog, clears `sprint_id`, and **preserves `pi_id`**.
   - Verify Ended Sprints are never listed in the `⋯` menu and reject incoming drops from other sections (while reordering within the Ended Sprint works); verify Closed items show no Sprint/Backlog destinations in `⋯` and reject cross-section drops with `"Reopen the work item before changing its Sprint."`.
5. **Round 1 UAT**
   - Check the PI selector remains, the filter bar is absent and columns scale from 1440px to 2560px.
   - Open a Feature from a row and close it. Check Move up/down, destination dates, Here now, Unscheduled and transient move feedback.
   - Open Team backlog help and check the selected term scrolls into view in the Glossary list.
   - In New work item, move off a category and verify its tooltip closes. Verify the inline Tag field has check and cancel icons without suggestions.
   - Compare the action menu with Board 5w, including disabled Follow. On the full page verify there is no extra breadcrumb, Sprint board is disabled and Team backlog opens the item’s Team.
6. **Shared F007 Modals, Sprint Selectors & F022 Glossary**:
   - Click a row title → verify F007 `WorkItemModal` opens over `/backlog`; change Sprint in the modal → verify ended Sprints are excluded from the picker, the item appends to the bottom of the destination section, and `/backlog` refreshes immediately on save.
   - Click `+ Work item` → verify ended Sprints are excluded from the Sprint picker, create an unscheduled Story → verify it appends to the bottom of Backlog.
   - Open `/glossary` → verify **Team backlog** is an implemented link pointing to `/backlog`.

---

## 3. Automated Verification Commands

```powershell
npm run lint
npm run format:check
npm run typecheck
npm run test:run
npm run build
npm run test:visual
npm run test:e2e
```
