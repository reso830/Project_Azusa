# Quickstart & Verification Guide: Work Item Management (F007)

**Feature**: `007-work-item-management` | **Date**: 2026-12-14

---

## 1. Local Development & Disposable Verification Environment

To replay the manual smoke walkthrough without touching your primary local database, use isolated disposable directories:

```powershell
$env:AZUSA_DB_DIR = ".azusa/smoke-f007/db"
$env:AZUSA_BACKUP_DIR = ".azusa/smoke-f007/backups"
$env:NEXT_TELEMETRY_DISABLED = "1"

npm run db:migrate
npm run dev
```

Verify migration `0009_work_item_management.sql` applies cleanly and seeds the 10 canonical v4.0 States plus per-ART `Delivery` and `Bug` workflows.

---

## 2. Manual Smoke Walkthrough (All 15 UAT Journeys)

**Reproducible fixture setup** (in the running disposable app before Step 1):
1. Open **Settings → Organization → ARTs and teams** (`/settings/organization/arts-and-teams`): create `ART A` with active Teams `Team 1` and `Team 2` and an active Member assigned to `Team 1`; create `ART B` with active Team `Team B1`.
2. Open **Settings → Organization → Iterations** (`/settings/organization/iterations`): in `ART A`, create `PI 1` (with 1 active development Sprint `2702`) and `PI 2`.
3. Open **Settings → ART settings → Work categories** (`/settings/art/work-categories`): apply the sample catalog to both `ART A` and `ART B` (verifying development + overhead categories are created and automatically bound to Delivery/Bug workflows).
4. Open **Projects & features** (`/projects`): in `ART A`, create Project `Saved Payments` and Feature `F-1` (`Team 1`, `PI 1`); switch header ART switcher to `ART B` and create Project `Lending Core`.
5. Ensure the global shell header Team is `Team 1` (`ART A`).

1. **Full Story under a Feature (`/projects` → `+ Work item`)**:
   - Open `/projects`, select `Saved Payments` in `ART A`, click `+ New ⌄ → New work item`.
   - Confirm Step 1 defaults to `ART A` and shows only active `development` categories (no `General work` / `Training`) with resulting layouts (`Full Story`, `Light Story`, `Bug`).
   - Pick `Feature development`, verify Step 2 prefills `Project = Saved Payments` and `Team = Team 1` (editable in create mode), fill Title, User Story (`As a…`, `I want to…`, `So that…`), Description, and Feature `F-1`, leave Sprint empty, and create.
   - Verify key `WI-1`, initial state `New`, and `AC · DoR · DoD` tabs.
2. **Standalone Light Story (`/work-items` → `+ Work item`)**:
   - Open `/work-items` (unfiltered), click `+ Work item`, confirm Step 1 defaults to the shell header's active ART (`ART A`) and Step 2 prefills `Team = Team 1`, pick `Enablers` / `Technical debt`, select `Saved Payments`, create without a Feature or Sprint.
   - Verify key `WI-2`, Description + `AC · DoD` (no User Story statement, no `DoR`), and category-labelled Close button.
3. **Bug create & triage**:
   - Create a Bug in the ART's Bugs category (`SW maintenance`), fill Environment (`Production`), Version, Device/OS, 3 Repro Steps (edit & reorder), Expected/Actual Results, Severity (`S2 · Major`), and Size (`3 SP`).
   - Verify key `WI-3`, initial state `Triage`, `DoR · DoD` tabs (no `AC`), and `Close bug` action.
4. **Team Work Item Templates (`/settings/team/work-item-templates`)**:
   - Open Settings › Team settings › Work item templates, select `Team 1`, add a DoD item to `Full story`, create a new Full Story (`WI-4`), confirm the template item appears as template-derived (no delete button).
   - Edit/delete the template in Settings and confirm `WI-4`'s checklist did **not** change.
5. **Three-state checklist & `N/A`**:
   - On `WI-4`, cycle a template item `Not done → Done → N/A`, add a custom item via `+ Add item`, verify progress excludes `N/A` from denominator, and delete the custom item.
6. **Universal Tags (`/settings/app/tags`)**:
   - Create `"API Migration"` → `api-migration` and `"Payments"` → `payments`; attach both to `WI-1` and `api-migration` to `WI-2`.
   - Confirm deleting `api-migration` is blocked while in use (`409`).
   - Rename `payments` → `checkout-payments`, merge `checkout-payments` into `api-migration`, confirm zero duplicate tags on `WI-1` and `checkout-payments` removed.
7. **Discussion**:
   - Post a comment on `WI-1`; reload and confirm chronological display with local operator name and timestamp.
8. **Bug Root Cause**:
   - On `WI-3`, verify unset Root Cause Type displays `"Not identified yet"`, set Type = `Code` and Cause description, close the Bug, confirm Root Cause is read-only, then reopen and verify it is editable.
9. **Full ↔ Light recategorization & `Story ↔ Bug` Change type**:
   - Switch `WI-1` Category to `Enablers` (Light Story) and back to `Feature development` — verify User Story and DoR are preserved.
   - Open `⋯ → Change type` on `WI-1` to convert to Bug — inspect Kept / Dropped preview and state mapping, confirm, verify `WI-1` key/comments/Tags survive, Bug templates apply, and History shows the read-only dropped-content snapshot.
10. **Duplicate + Undo**:
    - Run `⋯ → Duplicate` on `WI-2` with selected copy options; confirm unscheduled copy (`WI-5`) opens with `Not done` checklists and click **Undo** on the toast to delete the copy.
11. **Move to another team (same-ART & cross-ART)**:
    - On `WI-4` (Full Story in `Team 1`), assign `Feature = F-1`, `Owner = Team 1 Member`, and `Sprint = 2702` first so the item has active relationships to clear.
    - Open `⋯ → Move to another team` on `WI-4` to move from `Team 1` to `Team 2` in `ART A` (confirming the preview lists cleared Feature, Owner, and PI/Sprint scheduling, and preserved Project/Category).
    - Move `WI-4` from `ART A` to `ART B` selecting destination Project `Lending Core` and compatible Category; verify `WI-4` key and History (`TeamChange`) persist.
12. **Close advisory, Reopen, Remove & Restore**:
    - On `WI-4` (or `WI-2`), add a `Not done` Acceptance Criteria item (e.g. `"Verify edge-case validation"`) via `+ Add item` so at least one incomplete criterion exists.
    - Click Close on that Story → confirm the advisory dialog lists the `Not done` item → click **Close anyway** → click **Reopen** (returns to `Acceptance`; Bug returns to `Verification`).
    - Remove an item with a required reason + note → verify hidden from `/work-items` default active view, visible when including Removed, and **Restore** via State picker.
13. **History timeline**:
    - Inspect the **History** tab and confirm newest-first events with timestamps, operator identity, and read-only type-conversion snapshot.
14. **Page & Modal parity + F006 delete guard**:
    - Open the same item in modal (`5w-m`) and full page (`/work-items/[id]`); confirm identical fields and copy-link behavior.
    - Attempt to delete a Project or Feature in `/projects` referenced by a Work Item and confirm `409` block.
15. **F022 Glossary contextual help**:
    - Hover/focus dotted-underline terms (`Story`, `Bug`, `Story Points`, `Definition of Ready`, `Definition of Done`, `Removed`, `Severity`, `Root Cause`) and follow **Open in Glossary →**.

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

Backup/restore round-trip check (against disposable dirs — stop the dev server first):

```powershell
npm run db:backup
npm run db:restore -- --from <backup-id> --to .azusa/smoke-f007/db-restored
```

Then start the app pointing `$env:AZUSA_DB_DIR = ".azusa/smoke-f007/db-restored"` and verify all created Work Items (`WI-1`–`WI-4`), Tags, Templates, comments, and History snapshots load identically and a newly created Work Item receives the next monotonic `WI-N` key without collision.
