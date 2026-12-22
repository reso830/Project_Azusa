# Quickstart & Manual Verification Guide: Dependencies & Delivery Flow (F010)

**Feature Branch**: `010-dependencies-delivery-flow`  
**Date**: 2026-12-22

---

## 1. Local Setup, Migration, Throwaway Seeding & Backup/Restore

F010 introduces no new npm packages and runs completely locally against embedded PGlite.

### A. Upgrade an existing local database (`0013 → 0014`)
```powershell
npm run db:migrate
npm run dev
```

### B. Create a fresh seeded throwaway database with F010 dependency scenarios
`scripts/db/seed.ts` refuses already-initialized databases and requires explicit throwaway paths so mock snapshots never rotate real backups:
```powershell
$env:AZUSA_DB_DIR = '.azusa/demo-f010/db'
$env:AZUSA_BACKUP_DIR = '.azusa/demo-f010/backups'
npm run db:seed
```

### C. Verify backup and restore into a fresh target directory
`scripts/db/restore.ts` requires `--from <name|latest>` and a target directory (`--to`) or `--force-overwrite-active`:
```powershell
npm run db:backup
npm run db:restore -- --from latest --to .azusa/restore-check/db
```

*(Note: When visiting `/` directly while a local operator has a saved start-up screen in F021 Preferences, navigate via **PI → Team PI board** in the Azusa menu — or pre-seed `sessionStorage.setItem('azusa:launch-handled', '1')` in automated fixtures as in F009.)*

---

## 2. Automated Verification Commands

```powershell
# Pure domain + routing unit tests (fast, zero DB/browser)
npx vitest run tests/unit/dependencies-domain.test.ts tests/unit/dependency-routing.test.ts tests/unit/pi-board-domain.test.ts

# Real-PGlite migration, backup, service, concurrency & API tests
npx vitest run tests/integration/dependencies-migration-backup.test.ts tests/integration/dependencies-service.test.ts tests/integration/dependencies-api.test.ts

# Full repository quality gates
npm run lint
npm run format:check
npm run typecheck
npm run test:run
npm run build
npm run test:visual
npm run test:e2e
```

---

## 3. Manual UAT Checklist (Mapped to Spec Acceptance Criteria)

1. **Work Item Internal Dependencies (Full Story, Light Story & Bug — Page & Modal)**:
   - Open any Story/Bug → click **+ Add link** in right-column **Dependencies**.
   - Add a `Needs` link to another item (same Feature, cross-Feature, cross-Team, cross-ART); verify Predecessor appears on current item and Successor appears on the other item.
   - Attempt to add a duplicate link or a cycle (`B → A` or transitive cycle including a `Removed` intermediary); verify rejection with clear error.
   - Add a valid link where predecessor Sprint > successor Sprint; verify inline advisory warning appears and link still saves.
   - Edit custom dependency Name/Note; remove the link from either endpoint and verify both views update and History records the events (and hard-deleting a linked item records `dependency_removed` on the surviving counterpart).
   - Open **Duplicate work item**; confirm **Dependencies** is unchecked by default, check it, duplicate, and verify internal directions copy and existing same-ART `ExternalDependency` records are reused (not cloned).
2. **External Dependencies (ART-Scoped Reuse, `OD1–OD3`, Expected Date vs. Landing Sprint, `Arrived`)**:
   - In **+ Add link**, switch Type to **External**; verify **Direction** locks to **Needs**.
   - Create a new External dependency (Title + Provider + in-PI Expected date); confirm `Landing Sprint` auto-initializes. Verify an out-of-PI Expected date leaves `Landing Sprint` blank.
   - Confirm Backlog counts, Planned SP, Capacity Planner, and Feature progress are unchanged.
   - Link the same External dependency to a second Work Item by searching and reusing the existing ART record.
   - Click the External dependency to open the shared **Edit External Dependency** modal: change `Expected date` and verify `Landing Sprint` is NOT overwritten; click **Mark arrived** and verify the Work Item pill turns green, Late/`Cross-team` checks clear, the line returns to normal style, tracker/links remain (with no status icon on the tracker per `OD3`), and dependent items' states/Blocked flags are unchanged.
   - Test **Unlink** (affects one item only; removing the last active consumer on a Team removes the tracker from that Team's board while keeping the record searchable in the ART per `OD1`) vs. **Delete** (confirmation dialog lists all affected items and rejects with `409` if another item linked concurrently, then deletes canonical record).
3. **Feature Page (`/features/[id]`)**:
   - Open a Feature whose child Stories have internal, incoming, outgoing, and external dependencies (plus a `Removed` child with a link).
   - Verify **Linked → Dependencies** renders a flat list matching `WorkItemFeature.dc.html` with direction icons + tooltips (`Internal`, `Incoming`, `Outgoing`, `External`), excludes the `Removed` child's link, shows accurate timing pills, and opens the underlying Work Item or Edit External Dependency modal on click.
4. **Team PI Board (`/`) — `Stories` View**:
   - Verify **Lines** dropdown (`All` / `Selected card` / `None`), **Legend** `Lines` row, and **`+ Work item`** dropdown (`Work item` · `External dependency` opening `AddDependencyDialog` with required Team consumer picker `OD1`) beside **`+ Buffer`** (verifying `+ Buffer` offers only Project/`Team buffers` lanes and never defaults to External dependencies).
   - Verify resizable bottom **External dependencies** swimlane (`200px` default height, faint warm tint, height persists across reload) displays strictly non-draggable cross-Team mirrors (lock icon, `"Planned on <Team>'s board"`, `"For <WI-N>"` / `"+N"`) and draggable outside-Azusa trackers (no status icon `OD3`).
   - Verify `All` shows curved arrowheads (solid Feature colour / dashed ink / solid red when late) and Feature `Highlight` dims unrelated lines (`25%`); `Selected card` shows `2px` Persimmon ring + full transitive upstream/downstream chain + `35%` dimming of non-chain items on body clicks (`< 4px`) while title/open clicks still open modals in every mode; `None` hides lines and body clicks do nothing.
   - At `75%` and `100%` zoom, hover cards, mirrors, and trackers to verify 8 anchors appear (hidden `< 75%` zoom and on Buffers); draw a connector, verify nearest-anchor snapping and **Add dependency?** confirmation with **Swap** (disabled when dragging from a cross-Team mirror or outside-Azusa tracker; neither is a valid drop target), verify `Escape`/empty cancel creates nothing, and verify drawn duplicate and hidden-`Removed` cycle links are blocked.
   - Drag an outside-Azusa tracker directly to another Sprint (including an Ended Sprint) and drop spanning a fence; verify majority-width Sprint updates `landing_sprint_id` directly with no confirmation dialog, no Stretch, and without changing `expected_date`/`status`, lines and Plan Checks update live, and reload preserves position.
   - Attempt to drag a Work Item/Buffer into the External dependencies lane or a tracker out of it; verify hatched lock cancels cleanly.
   - Switch **Filters → View** to **Features**; verify F009's Features view renders unchanged with no dependency lines or External dependencies lane.
5. **Live `Order` & `Cross-team` Plan Checks & Keyboard Accessibility**:
   - Trigger an `Order` conflict (same-Team) and a `Cross-team` conflict (cross-Team mirror, off-board later-PI predecessor, cross-ART late predecessor, and `Upcoming` external tracker — including after a cross-ART `moveWorkItemTeam` `OD2`).
   - Open **Plan checks** modal; verify `Order`, `Cross-team`, and `Load` dark pills, plain sentences, updated `#F4F1EC` footer key, and crosshair **Locate** zooming to `100%`, centering the consuming card, and highlighting it with the `2px` Persimmon ring.
   - Verify keyboard focus, activation, `Escape` dismissal, and focus return across `+ Add link`, tracker edit modal, `Lines` dropdown, `+ Work item` dropdown, and `PlanChecksModal` Locate.
   - Fix each conflict (replan item, drag tracker, or mark `Arrived`) and confirm red lines, card triangles, and Plan Check rows clear automatically.
