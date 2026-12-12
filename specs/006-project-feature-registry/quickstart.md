# Quickstart & Verification Guide: Project & Feature Registry (F006)

**Feature**: `006-project-feature-registry` | **Branch**: `006-project-feature-registry`

---

## 1. Disposable Database Setup & Local Dev

Use a disposable database directory so the walkthrough starts from a clean state where the first automatic Feature key is `F-1`:

```powershell
$env:AZUSA_DB_DIR = ".azusa/dev-f006-smoke"
$env:AZUSA_BACKUP_DIR = ".azusa/dev-f006-smoke-backups"

# Run migrations (applies 0008_project_feature_registry.sql cleanly on fresh or 0007 databases)
npm run db:migrate

# Start the local Next.js dev server
npm run dev
```

### Prerequisite Setup in Settings (2 minutes)

Before walking through `/projects`, open `http://127.0.0.1:3000/settings/organization/arts-and-teams` and create:
1. **ART A** (`Payments ART`) with two active Teams (**Team Palawan**, **Team Siargao**), then open **Settings › Iterations** (`/settings/organization/iterations`) to create two active PIs (**PI 2027.1**, **PI 2027.2**) and at least one Iteration inside **PI 2027.1** (so the global header has an active Sprint to verify).
2. **ART B** (`Platform ART`) with one active Team (**Team Bohol**) and one active PI (**PI 2027.1**) in **Settings › Iterations**.
3. Select **Team Palawan** (`Payments ART`) in the global header Team selector.

Then open `http://127.0.0.1:3000/projects` directly, or click the Azusa logo button → **PI** → **Projects & features**.

---

## 2. Manual Smoke Walkthrough

1. **ART Isolation**: Confirm the header's ART switcher pill (`Payments ART ⌄`) defaults to **ART A** (`Payments ART`, the ART of the active header Team). Switch it to **ART B** (`Platform ART`) — verify the pill tints `#FCEFE2` and the global active Team, PI, and Sprint do **not** change. Switch back to **ART A** (`Payments ART`) before continuing.
2. **Project Lifecycle**: Use **+ New ⌄ → New project** to create a Project with a name, description, and colour (try both a preset from the 16 swatch tones and **Custom colour…**). Confirm it appears in the left Projects card with `0` Features and shows a toast. Edit its name/colour via its `⋯` menu and reload to confirm persistence.
3. **Multi-Team / Multi-PI Features & Keys**:
   - Use **+ New ⌄ → New feature** under the Project leaving the key blank (placeholder `"Next: F-1"`) → verify automatic key `F-1` and default pastel `sky`.
   - Create a second Feature under the same Project for a different Team and PI in the same ART with a manual key override (e.g. `PAY-100`) → select the Project in the left card and confirm the Features card header shows both Teams as derived `Teams` chips.
   - Create a third Feature with automatic key → confirm `F-2`.
   - Click the `F-1` row to open **Feature details**, edit the key inline in the right `Details` panel to `F-1A` (blur to save, confirm toast), and reload to confirm persistence.
4. **Search, Filters & Sorting**: Select `"All projects"` in the left card, search by key or title, filter by Team and PI pills, click sortable column headers (`Key`, `Feature`, `Project`, `Team`, `PI`, `Target`) to verify `aria-sort` and ordering, and click **Clear**.
5. **High-Level Estimate, Edit Latest Revision & Estimate History**:
   - Open a Feature with no estimate (shows `—`) → click **+ Add revision** and record **Revision 1** (`15 days`, optional note).
   - Record **Revision 2** (`4.5 weeks`, optional note) → verify **Revision 1** has no edit pencil and remains untouched, while **Revision 2** shows `CURRENT` and a pencil button.
   - Click the pencil button on **Revision 2**, update it (e.g. `5 weeks`), and verify `"edited"` appears while `Revision 2` keeps its original creation timestamp/actor.
   - Append **Revision 3** (`1 week`) and verify **Revision 2** is now read-only and no automatic conversion to `SP` occurs.
6. **Blocked Project Delete → Move All, Feature Delete & Key Non-Reuse**:
   - Create a second Project in **ART A**, then attempt to delete the first Project while it still has Features → verify the **still has features** dialog lists its Features and offers **Move N features** and **Show its features**.
   - Move the Features to the second Project (confirm toast), then delete the now-empty first Project (confirm permanent-delete dialog).
   - Delete an unreferenced Feature (e.g. `F-2`, with confirmation) → create a new auto-keyed Feature and verify `F-2` is **not** reused (it receives `F-3`).

---

## 3. Automated Quality Gates

```powershell
npm run lint
npm run format:check
npm run typecheck
npm run test:run
npm run build
npm run test:visual
npm run test:e2e
```
