# API Contracts: F020 Settings Consolidation & M0 Alignment

**Updated**: 2026-12-04 (Review Pass 7)

All endpoints return JSON with `Cache-Control: no-store`, validate request bodies with strict Zod v4 schemas (`.strict()` — unknown fields rejected with `400 VALIDATION_ERROR`), never accept actor IDs from HTTP bodies, and use Azusa's uniform error envelope `{ error: { code, message, details? } }` (`400`, `404`, `409`, `503`).

---

## 1. New Endpoints

### 1.1 `GET /api/about`
Returns live application metadata for the `About` dialog (`FR-009`). Does NOT fail with `503` if health reports a DB issue (uses `readHealth()` + `listCompletedBackups()`).

**Response `200 OK`**:
```json
{
  "appVersion": "0.6.0",
  "buildId": "2026.12.03",
  "tagline": "SAFe planning for Scrum Masters",
  "databasePath": "D:/Alvin/_CodeProjects/Project_Azusa/.azusa/data/db",
  "lastBackup": {
    "backupId": "backup-20261203-0900-auto",
    "kind": "automatic",
    "createdAt": "2026-12-03T01:00:00.000Z"
  }
}
```
*(When no completed backup exists yet, `lastBackup` is `null`.)*

---

### 1.2 `GET /api/settings/backup-data`
Returns database health, completed snapshots list (sorted by `createdAt` descending), and exact CLI recovery commands from `docs/operations/database-and-recovery.md` (`FR-011`, `A5`).

**Database failure status-code contract**:
- MUST NOT call `organizationDb()` (which throws `503` on DB failure). Calls `readHealth()` and `listCompletedBackups(backupDir)` directly.
- Returns **`200 OK`** with `database.status = "healthy"` when `readHealth()` is healthy.
- Returns **`200 OK`** with `database.status = "problem_found"` (populating `issue` and `nextSteps`) whenever `readHealth()` reports a database/lock/migration/integrity failure so the Backup and data UI renders the red `Problem found` card (`A5`).
- Returns **`503 SERVICE_UNAVAILABLE`** (with `Cache-Control: no-store` and uniform error envelope) only if an unexpected unrecoverable runtime/filesystem error occurs outside `readHealth()`'s structured health payload.

**Response `200 OK`**:
```json
{
  "database": {
    "status": "healthy",
    "location": "D:/Alvin/_CodeProjects/Project_Azusa/.azusa/data/db",
    "schemaVersion": "0006_sprint_archive",
    "lastCheckedAt": "2026-12-03T09:15:00.000Z",
    "issue": null,
    "nextSteps": null
  },
  "backupDirectory": "D:/Alvin/_CodeProjects/Project_Azusa/.azusa/data/backups",
  "startupBackupTrigger": "auto",
  "backups": [
    {
      "backupId": "backup-20261203-0900-auto",
      "kind": "automatic",
      "createdAt": "2026-12-03T01:00:00.000Z",
      "fileCount": 42,
      "totalBytes": 1048576
    }
  ],
  "retention": {
    "maxAutomatic": 10,
    "automaticCount": 1,
    "manualCount": 0
  },
  "cliCommands": {
    "backup": "npm run db:backup",
    "verifyRestore": "npm run db:restore -- --from latest",
    "activeRestore": "npm run db:restore -- --from <backup-id> --to \"D:/Alvin/_CodeProjects/Project_Azusa/.azusa/data/db\" --force-overwrite-active"
  }
}
```

---

### 1.3 `GET /api/settings/team-defaults?teamId=<uuid>`
Returns the selected Team's Planning & Capacity settings, single Team `deductionMode`, Overhead deduction defaults (with both stored `fixedHoursValue` and `percentValue`), and Team allocation defaults (`FR-004`, `R3`). Performs **zero writes**.

**Response `200 OK`**:
```json
{
  "team": {
    "id": "<uuid>",
    "name": "Palawan",
    "trainId": "<uuid>",
    "trainName": "Payments ART",
    "recordStatus": "active",
    "planningStyle": "distributed",
    "hoursPerDay": 8,
    "dailyStandupMinutes": 15,
    "velocityRollingWindow": 4,
    "seedNormalizedVelocity": 0.9,
    "deductionMode": "fixed_hours"
  },
  "overheadDefaults": [
    {
      "categoryId": "<uuid>",
      "categoryName": "Training",
      "shortLabel": "Training",
      "color": "#00B0F0",
      "fixedHoursValue": 4,
      "percentValue": 5
    },
    {
      "categoryId": "<uuid>",
      "categoryName": "General work",
      "shortLabel": "General",
      "color": "#A39C93",
      "fixedHoursValue": 8,
      "percentValue": 10
    }
  ],
  "allocationDefaults": {
    "rows": [
      {
        "categoryId": "<uuid>",
        "categoryName": "Feature development",
        "shortLabel": "FEAT",
        "color": "#2E8B57",
        "artDefaultPct": 60,
        "teamOverridePct": null,
        "effectivePct": 60,
        "source": "art_default"
      }
    ],
    "effectiveTotalPct": 100,
    "isValid": true,
    "hasDrift": false
  }
}
```

---

### 1.4 `PATCH /api/settings/team-defaults`
Single canonical endpoint for updating any subset of a Team's Planning & Capacity settings, `deductionMode`, overhead defaults, and allocation defaults atomically without mutating existing PI allocations or PI overhead deductions (`FR-004`, `FR-005`, `A3`, `R3`).

**Request Body (strict Zod)**:
```json
{
  "teamId": "<uuid>",
  "planningStyle": "owner",
  "hoursPerDay": 8,
  "dailyStandupMinutes": 15,
  "velocityRollingWindow": 4,
  "seedNormalizedVelocity": 0.95,
  "deductionMode": "percent",
  "overheadDefaults": [
    { "categoryId": "<uuid>", "fixedHoursValue": 4, "percentValue": 5 },
    { "categoryId": "<uuid>", "fixedHoursValue": 8, "percentValue": 10 }
  ],
  "allocationOverrides": [
    { "categoryId": "<uuid>", "overridePct": 55 },
    { "categoryId": "<uuid>", "overridePct": null }
  ]
}
```
- **Validation**:
  - Rejects archived Team (`409 CONFLICT`).
  - `planningStyle`: `'owner' | 'distributed'`.
  - `hoursPerDay`: `1..24` in `0.5` steps.
  - `dailyStandupMinutes`: integer `0..120` in `15`-min steps (`% 15 === 0`).
  - `velocityRollingWindow`: integer `1..12`.
  - `seedNormalizedVelocity`: `null` or `0..1000`.
  - `deductionMode`: `'fixed_hours' | 'percent'` (changing mode never alters stored values or existing `overhead_deductions`).
  - `overheadDefaults`: each `categoryId` must be an active `overhead` category in the Team's ART; `fixedHoursValue` nullable `0..744` (`0.25` steps); `percentValue` nullable `0..100`.
  - `allocationOverrides`: each `categoryId` must be an active `development` category in the Team's ART; `overridePct` is `null` (inherit ART default) or integer `0..100`; resulting effective percentages across all active development categories MUST sum to `100` (`400 VALIDATION_ERROR` otherwise).
- **Response `200 OK`**: Updated `GET /api/settings/team-defaults` payload.

---

### 1.5 `POST /api/capacity/review-acknowledge` (New — `R4`, `D8`)
Persistently dismisses the pre-0005 General Work review notice for a specific `(teamId, piId)`.

**Request Body (strict Zod)**:
```json
{ "teamId": "<uuid>", "piId": "<uuid>" }
```
- Validates Team and PI exist (`404 NOT_FOUND` if either is missing).
- **Undismissed review row exists**: Sets `dismissed_at = now()` and returns **`200 OK`**: `{ "teamId": "<uuid>", "piId": "<uuid>", "acknowledged": true, "dismissedAt": "2026-12-04T00:10:00.000Z" }`.
- **Already-dismissed review row exists (repeat call)**: Idempotent no-op preserving the **original** `dismissed_at` timestamp; returns **`200 OK`**: `{ "teamId": "<uuid>", "piId": "<uuid>", "acknowledged": true, "dismissedAt": "<original-iso>" }`.
- **No review row exists (e.g., new PI or pre-0005 PI with no ceremonies/meetings)**: **`200 OK`** no-op with **zero row inserted**, returning `{ "teamId": "<uuid>", "piId": "<uuid>", "acknowledged": false, "dismissedAt": null }`.

---

## 2. Extended & Updated Existing Endpoints

### 2.1 `POST /api/capacity/overhead-deductions/bulk` (Updated — `R2`, `R3`)
Sole endpoint that resolves overhead defaults into per-Member × Iteration `overhead_deductions` hours.

**Request Body (strict Zod)**:
```json
{
  "teamId": "<uuid>",
  "piId": "<uuid>",
  "mode": "fixed_hours",
  "entries": [
    { "categoryId": "<uuid>", "value": 4 },
    { "categoryId": "<uuid>", "value": 8 }
  ]
}
```
- `mode`: `'fixed_hours' | 'percent'` (replaces `'fixed_days'`). Must match `team.deduction_mode` (`409 CONFLICT` otherwise).
- `entries[].value`:
  - When `mode === 'fixed_hours'`: hours per Sprint (`0..744` in `0.25` steps), resolved per Member × Iteration as `snapToQuarterHour(value * assignedWeekdays / scheduledWeekdays)`.
  - When `mode === 'percent'`: percentage (`0..100`), resolved against **post-FTE available hours** as `snapToQuarterHour(((Gross − Leave) × FTE) × value / 100)` (`A2`, `R3`).
- **Response `200 OK`**: `{ "teamId": "<uuid>", "piId": "<uuid>", "mode": "fixed_hours", "appliedCount": 12, "clearedCount": 0 }` (exact existing `bulkApplyOverheadDeductions` return shape).

---

### 2.2 `GET / PUT / DELETE /api/categories/allocations` (Semantics Updated — `R1`, `R2`)
Reused directly by `/capacity`'s now-editable `TeamAllocationMatrix`.
- `GET /api/categories/allocations?teamId=<uuid>&piId=<uuid>`: Performs zero writes. Returns explicit `team_category_allocations` rows; any active development category added/reactivated/kind-changed after PI creation with no stored row is returned as **`overridePct: 0, effectivePct: 0, source: 'unallocated_in_pi'`** (so submitting the editable matrix unchanged to `PUT` preserves `0%` and keeps the 100% total valid).
- `PUT /api/categories/allocations`: Updates explicit `team_category_allocations` rows for `(teamId, piId)`. Passing `overridePct: null` for a category resolves to the Team's current default (or ART default if no Team default exists) and stores that resolved integer explicitly (no live inheritance). Total across all active development categories must equal `100%`.
- `DELETE /api/categories/allocations?teamId=<uuid>&piId=<uuid>`: Resets the PI's explicit `team_category_allocations` rows to the Team's current defaults (falling back to ART defaults) rather than leaving zero rows for live inheritance.

The Work categories editor sends optional `defaultPct` (an integer from 0 to 100) on `POST /api/categories` or `PATCH /api/categories/:id` for Development categories. A nonzero new default or a change to an active default must leave the active ART total at 100%, or the API returns `400` with the proposed and required totals. New Development categories can still start at 0%, and F003 D-2 lifecycle exceptions still apply. The bulk editor rebalances multiple percentages in one save. Existing PI allocations are unchanged.

---

### 2.3 `PATCH /api/capacity/team-settings` (Compatibility Delegate — `R4`)
Inline Team capacity controls on `/capacity` are removed (`R4`, superseding F004 `D5`). `PATCH /api/capacity/team-settings` remains as a thin compatibility delegate calling `updateTeamDefaults()` (accepting `'fixed_hours' | 'percent'` for `deductionMode`) so no duplicate persistence path exists.

---

### 2.4 `POST /api/calendar/absences` (Extended for Multi-Day Range — `FR-008`, `A4`)
Accepts either existing single-day `{ memberId, date, absenceTypeId, portion, planned, note? }` or multi-day `{ memberId, fromDate, toDate, absenceTypeId, portion, planned, note? }`:
- Validates `fromDate <= toDate` (`400 VALIDATION_ERROR`).
- Expands `[fromDate .. toDate]` into eligible assigned Mon–Fri working weekdays skipping weekends and full-day Location holidays (`A4`). `AM`/`PM` portion applies uniformly to every expanded weekday.
- Rejects with `400 VALIDATION_ERROR` if zero eligible assigned weekdays exist.
- Rejects the entire range atomically with `409 CONFLICT` (naming conflicting date(s)) if any target weekday overlaps an existing active capacity-affecting absence (`A4`).
- **Response `201 Created`**:
```json
{
  "absence": { "...first created row (single-day compatibility)..." },
  "absences": [ "...all created rows in chronological order..." ],
  "warnings": ["overlaps_planned_overtime"],
  "warningDetails": [
    { "code": "overlaps_planned_overtime", "date": "2027-02-09" }
  ]
}
```
*(Keeps `warnings: string[]` wire-compatible with existing callers such as `TeamCalendarWorkspace.tsx`; `warningDetails` supplies per-date details for ranges; overlap check filters strictly to `planned_overtime.kind = 'planned'` so `actual` overtime never triggers a warning.)*

---

### 2.5 `DELETE /api/calendar/absences/[id]` (New — `FR-008`)
Hard-deletes a single absence entry made by mistake (distinct from `PATCH { status: 'cancelled' }` which preserves history). Validates absence exists (`404`) and Member is active (`409`).
- **Response `200 OK`**: `{ "deleted": true, "id": "<uuid>" }`.

---

### 2.6 `PUT /api/calendar/overtime`, `PATCH /api/calendar/overtime/[id]`, `DELETE /api/calendar/overtime/[id]` & `DELETE /api/calendar/overtime` (`FR-008`, `R5`)
- **`PUT /api/calendar/overtime`** (create/upsert):
  - Clock: "today" is the server-local ISO date from `getServerTodayIsoDate()`.
  - Body: `{ memberId, date, kind?: 'planned' | 'actual', durationMinutes, note? }` (`kind` defaults to `'planned'`).
  - Domain rules (`R5`):
    - `durationMinutes`: integer `60..1440`, `% 15 === 0` (`400 VALIDATION_ERROR` otherwise).
    - `kind === 'actual'` requires `date < today` (`400 VALIDATION_ERROR` if `date >= today`).
    - Creating a **new** `kind === 'planned'` row requires `date >= today` (`400 VALIDATION_ERROR` for past dates — use `actual`).
  - Upserts on `(memberId, date, kind)`. Returns `200 OK` `{ overtime, warnings }` (`warnings: []` for `'actual'`).
- **`PATCH /api/calendar/overtime/[id]`** (edit existing entry safely by ID — `R5`):
  - Body: `{ date?, durationMinutes?, note? }` (strict Zod; cannot change `memberId` or `kind`).
  - Preserves original `memberId` and `kind` — editing a past `planned` entry never overwrites or writes an `actual` row.
  - If `date` is supplied and changes: enforces `actual => newDate < today` (`400`) and `planned => newDate >= today` (`400`), and rejects (`409 CONFLICT`) if `(memberId, newDate, kind)` already exists. If `date` is omitted, in-place note/duration edits on an existing past `planned` entry remain allowed.
  - Enforces `durationMinutes >= 60 && <= 1440 && % 15 === 0` **only when `durationMinutes` is supplied** (so note-only edits on legacy F005 rows `< 60` min still succeed).
  - Returns `200 OK` `{ overtime, warnings }`.
- **`DELETE /api/calendar/overtime/[id]`**: Deletes the exact overtime entry by ID (`404` if missing, `409` if Member archived). Returns `200 OK` `{ deleted: true, id }`.
- **`DELETE /api/calendar/overtime?memberId=<uuid>&date=YYYY-MM-DD&kind=planned|actual`** (query string only; `kind` defaults to `'planned'`): Backward-compatible delete by composite key.

---

## 3. Extended Organization & Category Delete Confirmation Contract (`[OP 2026-12-04]`)

Applies to `DELETE /api/categories/[id]`, `DELETE /api/organization/teams/[id]`, and `DELETE /api/organization/pis/[id]` (optional query param `?confirm=true`):

1. **Protected history guards first (`409 CONFLICT`)**: Rejects immediately if any historical/operational reference exists (`overhead_deductions`, `member_team_assignments`, `team_pi_velocity_overrides`, `iterations`, `sprint_ceremonies`, `meetings`, `milestones`).
2. **Configuration-disclosure check (when `?confirm=true` is omitted)**: If dependent generated or editable configuration rows exist (`team_category_allocations`, `team_category_defaults`, `team_overhead_defaults`, `team_pi_capacity_reviews`), returns **`409 CONFLICT`** with `error.code = "CONFIRMATION_REQUIRED"` (added to `OrganizationError`'s code union in `src/application/organization/errors.ts`) and array-shaped `error.details` (preserving the exact existing `readonly unknown[]` envelope shape):
   ```json
   {
     "error": {
       "code": "CONFIRMATION_REQUIRED",
       "message": "Deleting this record will discard dependent PI allocations or Team defaults.",
       "details": [
         {
           "affectedPiAllocations": [
             { "teamId": "<uuid>", "teamName": "Palawan", "piId": "<uuid>", "piName": "PI-2027.1", "overridePct": 60 }
           ],
           "affectedTeamDefaults": [
             { "teamId": "<uuid>", "teamName": "Palawan", "kind": "allocation" }
           ]
         }
       ]
     }
   }
   ```
   The delete modal renders `details[0]` and, once the operator confirms, resends the `DELETE` request with `?confirm=true`.
3. **Confirmed delete (`?confirm=true`, or zero dependent config rows)**: Recomputes and atomically deletes whatever dependent config rows exist at delete time inside the delete transaction before deleting the target row, returning `200 OK`.

## 4. Reused & Health Endpoints
- `GET /api/health` returns `backup.startupBackupTrigger` for the current startup decision. A same-day restart reports `skipped_daily_exists` here while `backup.lastBackupTrigger` continues to describe the latest snapshot when one exists. Backup and data also exposes the startup decision.
- `/api/organization/*` (with `createPi` and `createTeam` atomically copying Team/ART allocation defaults into `team_category_allocations` per `R2`, and `DELETE` on teams/PIs honoring §3 above).
- `/api/categories/*` (catalog CRUD, reorder, sample, ART defaults; `DELETE /api/categories/[id]` honoring §3 above).
- `/api/calendar/holidays/*` (annual view, company/manual CRUD, library override/suppression, refresh).
- `/api/capacity/velocity-override` (PI velocity override `✎` / `↺`).
