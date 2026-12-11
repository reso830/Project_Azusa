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

1. **ART Isolation**: Confirm the page-level ART selector defaults to **ART A** (`Payments ART`, the ART of the active header Team). Switch the page-level selector to **ART B** (`Platform ART`) and confirm the header's active Team, PI, and Sprint do **not** change. Switch the page-level selector back to **ART A** (`Payments ART`) before continuing.
2. **Project Lifecycle**: Create a Project with a name, description, and colour (try both a preset swatch and a custom hex colour). Confirm it displays `0` Features. Edit its name/colour and reload to confirm persistence.
3. **Multi-Team / Multi-PI Features & Keys**:
   - Create a Feature under the Project leaving the key blank → verify automatic key `F-1` and one of the 16 pastel colours.
   - Create a second Feature under the same Project for a different Team and PI in the same ART with a manual key override (e.g. `PAY-100`) → confirm the Project shows both Teams as derived participating Teams.
   - Create a third Feature with automatic key → confirm `F-2`.
   - Edit `F-1`'s key to `F-1A` and reload → confirm key update persists.
4. **Search & Filters**: Select `"All projects"`, search by key or title, and filter by Project, Team, and PI.
5. **High-Level Estimate & Estimate History**:
   - Open a Feature with no estimate → record **Revision 1** (`15 days`, optional note).
   - Record **Revision 2** (`4.5 weeks`, optional note) → verify **Revision 1** remains untouched with its original timestamp/actor, **Revision 2** becomes the **Current High-Level Estimate**, and no automatic unit conversion to `SP` occurs.
6. **Safe Permanent Deletion & Key Non-Reuse**:
   - Attempt to delete the Project while it still has Features → verify deletion is blocked with a clear conflict message.
   - Delete an unreferenced Feature (e.g. `F-2`, with confirmation) → confirm it and its Estimate History are removed, then create a new auto-keyed Feature and verify the deleted automatic key (`F-2`) is **not** reused (it receives `F-3`).
   - Delete every remaining Feature under the Project (`F-1A`, `PAY-100`, and `F-3`, each with confirmation), then delete the now-empty Project (with confirmation).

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
