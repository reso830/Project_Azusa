# Quickstart & Verification Guide: Team PI Brief (F011)

**Feature**: F011 — Team PI Brief (`011-team-pi-brief`)  
**Migration**: `0015_team_pi_brief.sql` (`APP_VERSION = '0.14.0'`)

---

## 1. Fresh Seed vs. Upgrade & Backup/Restore Verification

### 1.1 Fresh Throwaway Database with F011 Seed Data
`scripts/db/seed.ts` requires an uninitialized throwaway directory and populates the canonical F001–F011 dataset (including PI objectives, confidence vote tallies/history/comments, Team risks/links/history/outcomes, and both incoming and outgoing external dependencies):

```powershell
$env:AZUSA_DATA_DIR = ".azusa/f011-seed-smoke"
$env:AZUSA_BACKUP_DIR = ".azusa/f011-seed-backups"
npm run db:seed
```

### 1.2 Upgrade from `0014` + Backup & Restore Round-Trip
Against an existing populated `0014` database:

```powershell
# 1. Upgrade 0014 -> 0015 (automatic pre-migration backup runs via db:migrate)
npm run db:migrate

# 2. Create an explicit backup of the upgraded 0015 database
npm run db:backup

# 3. Restore latest backup into a fresh target directory and verify integrity
npm run db:restore -- --from latest --to .azusa/f011-restore-verify
```

Expected verification invariants after `0014 → 0015`:
- Every pre-existing `external_dependencies` row has `direction = 'predecessor'`.
- Rows with non-null `landing_sprint_id` migrate with `landing_sprint_manual = true`; null rows migrate with `landing_sprint_manual = false`.
- `last_arrived_at` stays `NULL` for pre-`0015` migrated arrived rows (recorded on post-`0015` arrival transitions rather than approximated from `updated_at`).
- Legacy `work_item_dependencies.name` / `note` and `external_dependencies.note` remain intact.

---

## 2. Automated Verification Commands

Run focused suites during implementation, then full gates before completion:

```powershell
# Phase 01 — Pure domain unit tests
npx vitest run tests/unit/pi-brief-domain.test.ts tests/unit/capacity-raw-domain.test.ts tests/unit/dependencies-domain.test.ts tests/unit/dependency-routing.test.ts

# Phases 02, 03 & 05 — Real-PGlite migration, service, API & seed tests
npx vitest run tests/integration/pi-brief-migration-backup.test.ts tests/integration/dependencies-service.test.ts tests/integration/dependencies-api.test.ts tests/integration/pi-brief-service.test.ts tests/integration/pi-brief-api.test.ts tests/integration/feature-page-service.test.ts tests/integration/seed-mock-data.test.ts

# Full quality gates
npm run lint
npm run format:check
npm run typecheck
npm run test:run
npm run build
npm run test:visual
npm run test:e2e
```

---

## 3. Manual UAT Walkthrough (Slices 1–3)

1. **Slice 1 — Dependency Alignment (`/`, `/work-items/[id]`, `/features/[id]`)**:
   - Open `/` → verify **`+ New`** dropdown replaces `+ Work item` and `+ Buffer` and offers **Work item**, **Buffer**, and **Dependency**.
   - Open `+ New → Dependency`, switch to **External**, click **Swap** (`Successor is`, `Expected on`), create a new outgoing outside need linked to a scheduled item, verify the arrow runs **from** the work item **to** the tracker, verify late outgoing dependencies trigger `Cross-team` Plan Checks, and verify **Mark arrived** is absent.
   - Click any dependency line on `/` or any dependency **name** on `/work-items/[id]`, `/features/[id]`, or `/pi-brief` → opens shared **Edit dependency**; click a `WI-N` ID → opens that Work Item.
   - Test internal Edit dependency (reselect endpoint, Swap, edit optional Display name, Cancel vs. Save) and external Edit dependency (Swap incoming `Arrived` → outgoing → incoming, verifying status resets to `Upcoming` while post-`0015` arrival history persists; test direction-aware undated auto-placement — earliest for incoming, latest for outgoing — vs. manual tracker drag vs. explicit date edit including same-PI inter-Sprint gap → preceding Sprint).
2. **Slice 2 — Live Team PI Brief (`/pi-brief`)**:
   - Open **PI → Team PI brief** (`/pi-brief`) and verify 2 × 3 grid without F012 step bar/locks and without Export PDF / Present controls (`A1`).
   - **PI objectives**: Add Committed and Uncommitted objectives (multi-Feature and Featureless `No feature · Platform Hygiene`), check live BV totals (`31 BV committed · 9 uncommitted`), edit via pencil, confirm-delete verifying Features stay intact.
   - **Confidence vote**: Record `[0, 0, 2, 5, 1]` → `8 votes`, `3.9 / 5.0`; retally and verify comments persist and zero author attribution appears; verify unrecorded Team/PI does not show `0.0`.
   - **Features this PI**: Verify dynamic Sprint-span cells match actual PI Sprint count (not hardcoded to 5), unscheduled Features have no fabricated span, and clicking navigates to `/features/[id]`.
   - **Capacity**: Verify **Development** (`242 / 265 = 91.3%`, including archived planned categories summing strictly to `Total plannedSp`), **Raw** (FTE-adjusted gross breakdown matching Capacity Planner; zero-forecast Team falls back to **Available capacity** with gauge `availableDevDays / fteGrossDays * 100` and `band = 'none'`), and **Sprints** (`Committed+Buffer` non-hatched + hatched `Stretch`, full tooltip, `—` on zero forecast with neutral track).
   - **Dependencies**: Verify `In`/`Out` cross-Team and external rows only, distinct Sprint-timing & calendar-date urgency on incoming external rows (`Late · <LandingSprintName>` even when date is upcoming; tooltip reporting both overdue date & late landing Sprint when both apply), canonical F010 statuses + subtle `Done` cue for completed internal predecessors, name-click Edit, ID-click navigation, and scoped `+ Dependency` (including reusing existing external dependencies).
   - **Risks**: Raise a risk with **Title only** (`R-01`, `Not ROAMed`); edit ROAM (`Resolved`/`Owned`/`Accepted`/`Mitigated` switching Plan label), Owner combobox (`"CR"`, `"PO"`), Due (`Sprint | Date`), Link items (`All / Features / Stories / Dependencies / Sprints`), independent Outcome (`Avoided` / `Happened`), inspect History, and confirm-delete verifying deleted key is never reused.
3. **Slice 3 — Feature Detail, `/projects` Registry & Responsive Check (`/features/[id]`, `/projects`)**:
   - Verify `Linked → PI objective` shows all direct objectives and `Linked → Risks` shows **only direct Feature-linked risks** (no child Story risk roll-up), and clicking a linked Objective or Risk switches `OrganizationContext` to `(feature.owningTeamId, feature.piId)` before navigating to `/pi-brief`.
   - Test Feature move to another PI / Team change / Delete on both `/features/[id]` and `/projects` → verify impact confirmation lists affected Objective and Risk links and reconciles them atomically while keeping parent Objectives/Risks intact.
   - Check `/pi-brief` at `1440px`, `1024px`, and `768px` (clean single-column reflow, zero clipped controls, zero horizontal page overflow).
