# Quickstart and Manual Verification: Plan Versioning and PI Commitment (F012)

**Branch**: `012-plan-versioning-pi-commitment` | **Date**: 2027-01-02 | **Spec**: [spec.md](./spec.md)

Use this guide after implementation to migrate, seed, run targeted tests, and complete a local browser walkthrough.

---

## 1. Local Database Migration, Backup, and Seed

Run each command from the repository root in PowerShell:

```powershell
# Upgrade an existing database from 0015 to 0016
npm run db:migrate

# Create a local backup snapshot and test clean restore
npm run db:backup
npm run db:restore -- --from latest --to .azusa/restore-check

# Seed a throwaway database with canonical F012 fixtures
# Both AZUSA_DB_DIR and AZUSA_BACKUP_DIR are required by scripts/db/seed.ts
$env:AZUSA_DB_DIR = '.azusa/seed-f012'
$env:AZUSA_BACKUP_DIR = '.azusa/seed-f012-backups'
npm run db:seed
```

---

## 2. Targeted Verification Commands

```powershell
# Static gates
npm run lint
npm run format:check
npm run typecheck

# Pure domain unit tests
npx vitest run tests/unit/plan-versions-domain.test.ts tests/unit/plan-compare-domain.test.ts tests/unit/pi-results-domain.test.ts tests/unit/glossary-integrity.test.ts

# Real-PGlite integration, trigger, migration, backup, and API tests
npx vitest run tests/integration/plan-versions-migration-backup.test.ts tests/integration/plan-versions-service.test.ts tests/integration/plan-versions-api.test.ts tests/integration/start-pi-service.test.ts tests/integration/pi-brief-steps-results.test.ts tests/integration/seed-mock-data.test.ts

# Full Vitest suite and production build
npm run test:run
npm run build

# Playwright visual and E2E suites (run sequentially)
npm run test:visual
npm run test:e2e
```

---

## 3. Manual Browser Walkthrough (1440px Baseline)

Start the local server (`npm run dev` on `http://127.0.0.1:3000`) using the seeded throwaway database directories above.

1. **Inspect the version chip and menu on `/`**:
   - Select `Payments ART`, `Palawan`, and `PI-2027.1`.
   - Make sure that the version chip shows `Current plan · 6 changes`.
   - Click the version chip. Make sure that `Live`, `PI Planning`, and `Saved` groups appear.
   - Click `v1` to open it read-only. Make sure that the dark lock chip and top banner appear.
   - Make sure that `+ New` and dragging are disabled. Click `Back to current plan`.
2. **Test Save, Replace, Edit note, and Delete**:
   - Open the chip menu. Click `Save as new version`.
   - Type a note. Click `Save`. Make sure that `v3` becomes the base and Save becomes disabled.
   - Click `⋯` on `v3`. Edit the note. Click `⋯` on `v3` again. Confirm `Delete` on `v3`. Make sure that the base falls back to `v2`.
   - Edit the board. Save the plan again. Make sure that Azusa creates `v4` without reusing `v3`.
3. **Test Guarded Restore and Undo**:
   - Open `⋯` on `v1`. Click `Restore…`.
   - Make sure that the preview lists eligible work item and Buffer changes. Make sure that it also lists protected Sprint `2706`, skipped items, and the `2708` warning.
   - Confirm `Restore v1`. Make sure that the toast names the safety version and offers `Undo`.
   - Click `Undo`. Make sure that Azusa creates no new version and restores the pre-Restore base.
4. **Test Compare plan versions (`/plan-compare`)**:
   - Open `Compare` from the version menu. Select `Final` to `Current plan`.
   - Check Sprint `2708` (`59 / 51 SP` red against `44 / 47 SP` green). Check PI totals (`244 / 265` to `245 / 261`).
   - Open each of the five tabs (`Work items`, `Objectives`, `Risks`, `Dependencies`, `Capacity`). Test the filter chips.
   - Click one live record name. Make sure that the live dialog saves and refreshes. Click one removed record name. Make sure that the removed dialog stays read-only.
5. **Test Team PI Brief steps, locks, and live PI results (`/pi-brief`)**:
   - Open `/pi-brief` on `PI-2027.2`. Make sure that all six empty states appear and Draft lock permits `Lock anyway`.
   - Select `PI-2027.1`. Check `Draft → Final` tinting. Click the `N changes since draft` replay button.
   - Open the locked Final step. Make sure that live risk controls show the `Live risks` label and Final objectives stay read-only.
   - Open `③ PI results`. Type Actual BV values (`0–10`). Make sure that `PI predictability` updates live.
6. **Test ART-level Start PI and Commitment trail (`/program-board` and `/work-items/[id]`)**:
   - Open `/program-board` for a `planning` PI. Click `Start PI`. Inspect the Team table. Confirm `Start PI`.
   - Make sure that the header shows `PI started <date>` and the toast reports the commitment count.
   - Open a committed work item at `/work-items/[id]`. Make sure that `Commitment trail` shows its original PI name and captured SP.
7. **Test empty and closed-PI boards**:
   - Open `/` on an empty PI. Make sure that the `Nothing planned yet · Team backlog` overlay appears and the version chip stays accessible.
   - Open `/` on the seeded closed PI. Make sure that `PI closed <date>`, `At PI close`, `CLOSED` Sprints, and `Not done` strips appear read-only.
