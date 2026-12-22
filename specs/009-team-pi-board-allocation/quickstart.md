# Quickstart & Manual Verification Guide: Team PI Board & Allocation (F009)

**Feature Branch**: `009-team-pi-board-allocation`  
**Migration**: `0012_team_pi_board_allocation.sql` (`APP_VERSION = 0.12.0`)

---

## 1. Local Setup, Upgrade & Optional Fresh Throwaway Seed

1. Install dependencies (adds `@xyflow/react`):
   ```powershell
   npm install
   ```
2. **Option A — Upgrade an existing local database** (applies `0011 → 0012` with automatic pre-migration snapshot):
   ```powershell
   npm run db:migrate
   npm run dev
   ```
3. **Option B — Fresh throwaway seeded database** (`db:seed` requires both `AZUSA_DB_DIR` and `AZUSA_BACKUP_DIR` pointing to a **new, non-existent** database directory so it never rotates real backups or overwrites an existing cluster):
   ```powershell
   $env:AZUSA_DB_DIR = ".azusa/demo-f009/db"
   $env:AZUSA_BACKUP_DIR = ".azusa/demo-f009/backups"
   npm run db:seed
   npm run dev
   ```

---

## 2. Manual Verification Walkthrough (Operator UAT Checklist)

### A. Team PI Board (`/`, **PI → Team PI board**)
1. Open `http://127.0.0.1:3000/` *(note: if a local operator is linked — including after `db:seed` — F021's `StartupRedirect` redirects the first visit to `/` in a fresh browser session to your saved Start-up screen; open **PI → Team PI board** from the navigation menu to land on `/`)* and confirm the Team PI Board loads for the selected ART, Team, and PI without outer page vertical scroll at `1440 × 900`.
2. Scroll vertically and horizontally inside the board; verify `58px` Sprint headers stay frozen at top, `44px` rotated Project names stay frozen on the left, and Sprint fences + Current Sprint warm tint extend to the bottom.
3. Click Sprint header load numbers (`Committed + Stretch / Capacity`) to toggle all columns between SP and load % coloured by band (`<85%` amber, `85–115%` green, `>115%` red); verify `3px` solid + hatched edge gauges match.
4. Exercise Zoom (`Fit`, `50%`, `75%`, `100%`, `125%`, and Zoom-to-Sprint `+`/`−`): verify compact cards below `70%`, full cards from `70%` upward, and screen-sized headers/controls.
5. Drag one Story card within its Sprint and Project lane on a fresh board, reload, and verify exact coordinates persist while **no other card shifted** and Backlog rank on `/backlog` is unchanged.
6. Drag a Project lane boundary grip taller (and test keyboard `ArrowUp`/`ArrowDown` resizing on the separator), attempt to shrink below its cards (confirm clamping), reload, and verify persisted height.
7. Drag a Story over another Project lane: verify invalid lanes hatch, cursor turns `not-allowed`, dark message follows the card, and dropping cancels cleanly.
8. Drag an open Story into another active Sprint: verify confirmation dialog shows planned SP before → after and updated load % while card waits at drop spot with dashed origin placeholder; test both **Cancel** and **Confirm**.
9. Drag an open Story across an eligible Sprint fence (≥25% on each side): confirm **Make stretch**, verify it counts in full in the earlier Sprint (`+ Stretch` + hatched gauge + yellow hexagon); drag it back inside its Sprint and confirm **Commit**.
10. Verify Ended-Sprint & Closed-item rules (`A5`): layout-only drag within the same Sprint works, while cross-Sprint drops into an Ended Sprint, Closed-item Sprint changes, or Stretch across Ended/final Sprint fences are rejected cleanly.
11. Click **`+ Buffer`** beside `+ Work item` (`A1`): create a Bugfix buffer, verify dashed card with hatched category bar & `"Buffer · outside the commitment"`, verify load increases without creating commitments or appearing in `/backlog`, drag visually across Project lanes (no dialog), drag into another active Sprint (load-impact confirmation dialog, no Stretch), edit and delete it.
12. Open **Plan Checks**: verify live Load issues (`<85%` / `>115%`), click crosshair to zoom to `100%` and center that Sprint, resolve all load issues to verify the quiet green check.
13. Open **Filters → View → Features** (`A4`): verify derived-span Feature bars, vertical-only drag persisted independently of Stories view, quiet unscheduled-Feature count, hidden no-Feature items & Buffers, and click-to-open `/features/[id]`.
14. Open **Legend** and **Filters → Highlight**: verify Categories/Cards legend (no `Lines` row), Feature highlight dimming unrelated cards to `35%`, and Escape/outside-click dismissal.

### B. Capacity Planner (`/capacity`, Board 3 Alignment — `A2`)
1. Open `/capacity` for the same Team and PI.
2. Hover and keyboard-focus the PI velocity value and its edit, save, cancel and reset actions. Verify white-on-ink tooltips, including the current source and reset value. Confirm FTE appears on member rows and the team FTE indicator is absent above Member capacity.
3. Toggle the title-row **Deduction mode** switch (`Fixed hours | % of available`): verify tooltip clarifies Team default deduction mode, existing PI `overhead_deductions` remain unchanged, and stored fixed-hour values are not reinterpreted.
4. Verify **Team allocation** displays live `Planned / Budget SP` per category (including Stories, Bugs, and Buffers) and Sprint load % pills in the `Planned SP` footer row; edit percentages, confirm non-100% rejection, save a valid 100% split, modify Team defaults in Settings, and verify existing PI snapshot stays independent until clicking **Reset to Team defaults**.

### C. Full Feature Page (`/features/[id]` — `A3`)
1. Open a Feature from `/projects` (`FeatureDetailModal`) via **"Open as page"** (or from Team PI Board `Features` view).
2. Verify Status roll-up (`A3`), Progress bar & per-Sprint tiles (`NOW`, `"Nothing planned"`), Stories table (clicking opens F007 Work Item modal and refreshes Feature on save), `+ Story` / `+ Add story` prefilling Project/Team/Feature/PI with Sprint unassigned, persistent Discussion comments, Estimate History (latest-only edit), and newest-first History tab.
3. Test **Change project** on a Feature with child Stories: confirm impact-preview dialog lists child Story count & `BoardPlacement` reset, confirm atomic update, and verify Sprint/rank/identity stayed intact while board placements auto-place in the destination Project lane.
4. Test **Move to another PI** on a Feature with scheduled Stories: confirm advisory mismatch warning without rewriting Story Sprints or board placements.

### D. Backup, Restore & Quality Gates

Stop `npm run dev` before running backup or restore commands (PGlite uses an exclusive database lock). Restore into a fresh directory with `--from latest --to <fresh-directory>`:
```powershell
npm run db:backup
npm run db:restore -- --from latest --to .azusa/restore-verify-f009
npm run lint
npm run format:check
npm run typecheck
npm run test:run
npm run build
npm run test:visual
npm run test:e2e
```
