# Data Model & Migration Design: F020 Settings Consolidation & M0 Alignment

**Feature**: `020-settings-m0-alignment` | **Migration**: `0005_settings_m0_alignment.sql` | **App Version**: `0.6.0` | **Updated**: 2026-12-04 (Review Pass 7)

---

## 1. Schema Changes Overview

All changes are additive or backward-compatible on top of `0004_team_calendar_availability.sql` (v0.5.1). Every new table includes F001's `auditColumns()` (`id` text UUIDv4 PK, `created_at`, `updated_at`, `created_by`, `updated_by`) and `ON DELETE RESTRICT` foreign keys.

### 1.1 `teams` (Extended & Mode Migrated — `src/persistence/schema/organization.ts`)

| Column | SQL Type | Default & Constraint | Purpose |
|---|---|---|---|
| `planning_style` | `text` | `NOT NULL DEFAULT 'distributed' CHECK (planning_style IN ('owner', 'distributed'))` | Team default planning model (`A3`). Applies from the next Sprint; snapshotted per Sprint in F013. |
| `daily_standup_minutes` | `integer` | `NOT NULL DEFAULT 15 CHECK (daily_standup_minutes >= 0 AND daily_standup_minutes <= 120 AND daily_standup_minutes % 15 = 0)` | Team default Daily stand-up duration in minutes (`15`-min steps, matching `CreateCeremonySchema`). Prefills new recurring Daily stand-up creation on `/calendar` (`0` = no prefill, falling back to `15` min on manual add) (`R7`). |
| `velocity_rolling_window` | `integer` | `NOT NULL DEFAULT 4 CHECK (velocity_rolling_window >= 1 AND velocity_rolling_window <= 12)` | Rolling Sprint window wired into `resolveNormalizedVelocity()` (`R7`). |
| `deduction_mode` *(updated)* | `text` | `NOT NULL DEFAULT 'fixed_hours' CHECK (deduction_mode IN ('fixed_hours', 'percent'))` | Single Team-level overhead default & bulk-apply mode (`R3`). Migration `0005` drops the old `fixed_days` check, updates `UPDATE teams SET deduction_mode = 'fixed_hours' WHERE deduction_mode = 'fixed_days'`, updates default to `'fixed_hours'`, and adds the new check. |

- Existing `hours_per_day` (default `8.0`) and `seed_normalized_velocity` remain intact.

### 1.2 `team_category_defaults` (New — `src/persistence/schema/capacity.ts`)

Stores Team-level category allocation percentage overrides, strictly separate from PI-specific `team_category_allocations` (`A3`, `R2`).

| Column | SQL Type | Constraint |
|---|---|---|
| `id` | `text` | `PRIMARY KEY` (UUIDv4) |
| `team_id` | `text` | `NOT NULL REFERENCES teams(id) ON DELETE RESTRICT` |
| `category_id` | `text` | `NOT NULL REFERENCES categories(id) ON DELETE RESTRICT` |
| `override_pct` | `integer` | `NOT NULL CHECK (override_pct >= 0 AND override_pct <= 100)` |
| *audit columns* | `auditColumns()` | `created_at`, `updated_at`, `created_by`, `updated_by` |

- **Unique index**: `team_category_defaults_unique` on `(team_id, category_id)`.
- **Index**: `team_category_defaults_category_idx` on `(category_id)`.
- **Invariants**:
  - Sparse overrides: absent row inherits `categories.default_pct`.
  - Application service validates `category.kind === 'development'`, `category.recordStatus === 'active'`, `category.trainId === team.trainId`, and that effective percentages across active development categories sum to `100`.
  - Updating `team_category_defaults` NEVER mutates existing `team_category_allocations`.

### 1.3 `team_overhead_defaults` (New — `src/persistence/schema/capacity.ts`)

Stores Team-level overhead deduction default values per overhead category under the Team's single `teams.deduction_mode` (`R3`), strictly separate from per-Member × Iteration `overhead_deductions`.

| Column | SQL Type | Constraint |
|---|---|---|
| `id` | `text` | `PRIMARY KEY` (UUIDv4) |
| `team_id` | `text` | `NOT NULL REFERENCES teams(id) ON DELETE RESTRICT` |
| `category_id` | `text` | `NOT NULL REFERENCES categories(id) ON DELETE RESTRICT` |
| `fixed_hours_value` | `double precision` | `NULLABLE CHECK (fixed_hours_value IS NULL OR (fixed_hours_value >= 0 AND fixed_hours_value <= 744 AND round(fixed_hours_value * 4) = fixed_hours_value * 4))` |
| `percent_value` | `double precision` | `NULLABLE CHECK (percent_value IS NULL OR (percent_value >= 0 AND percent_value <= 100))` |
| *audit columns* | `auditColumns()` | `created_at`, `updated_at`, `created_by`, `updated_by` |

- **Unique index**: `team_overhead_defaults_unique` on `(team_id, category_id)`.
- **Index**: `team_overhead_defaults_category_idx` on `(category_id)`.
- **Invariants (`R3`)**:
  - **No per-category `mode` column**: `teams.deduction_mode` governs the active mode for the whole Team.
  - **Separate columns prevent silent reinterpretation**: Switching `teams.deduction_mode` between `'fixed_hours'` and `'percent'` leaves both `fixed_hours_value` and `percent_value` intact and never mutates existing `overhead_deductions`.
  - Prefills `/capacity`'s bulk-apply dialog (`POST /api/capacity/overhead-deductions/bulk`), which remains the sole path resolving defaults into `overhead_deductions.deducted_hours` (`fixed_hours`: `snapToQuarterHour(value * assignedWeekdays / scheduledWeekdays)`; `percent`: `snapToQuarterHour(((Gross − Leave) × FTE) × value / 100)`).

### 1.4 `team_category_allocations` Backfill (Data Migration — `R2`)

To establish a clean write boundary with zero live inheritance after migration `0005`, backfill missing explicit rows for every existing `(team, pi, active_development_category)` tuple in the same ART. `COALESCE(tcd.override_pct, c.default_pct)` evaluates to `c.default_pct` because `team_category_defaults` is created empty in the same migration, while remaining resilient to any future ordering change; `gen_random_uuid()` is core PostgreSQL (PGlite ships PG17) and produces valid UUIDv4 IDs passing `db:restore`'s `z.uuidv4()` check:
```sql
INSERT INTO team_category_allocations (id, team_id, pi_id, category_id, override_pct, created_by, updated_by)
SELECT
  gen_random_uuid()::text,
  t.id,
  p.id,
  c.id,
  COALESCE(tcd.override_pct, c.default_pct),
  'system:migration',
  'system:migration'
FROM teams t
JOIN pis p ON p.train_id = t.train_id
JOIN categories c ON c.train_id = t.train_id
LEFT JOIN team_category_defaults tcd
  ON tcd.team_id = t.id AND tcd.category_id = c.id
WHERE c.kind = 'development'
  AND c.record_status = 'active'
  AND c.default_pct IS NOT NULL
ON CONFLICT (team_id, pi_id, category_id) DO NOTHING;
```
- Partially configured pairs keep all existing `override_pct` values untouched and fill only missing categories (`ON CONFLICT DO NOTHING`).
- Existing `overhead_deductions.deducted_hours` rows are preserved verbatim without scaling (`R4`).

### 1.4b `team_pi_capacity_reviews` (New — Pre-0005 General Work Review Flag, `R4`, `D8`)

| Column | SQL Type | Constraint |
|---|---|---|
| `id` | `text` | `PRIMARY KEY` (UUIDv4) |
| `team_id` | `text` | `NOT NULL REFERENCES teams(id) ON DELETE RESTRICT` |
| `pi_id` | `text` | `NOT NULL REFERENCES pis(id) ON DELETE RESTRICT` |
| `review_kind` | `text` | `NOT NULL CHECK (review_kind IN ('post_fte_general_work'))` |
| `dismissed_at` | `timestamp with time zone` | `NULLABLE` (`NULL` = banner visible; non-null = dismissed via `"Reviewed"`) |
| *audit columns* | `auditColumns()` | `created_at`, `updated_at`, `created_by`, `updated_by` |

- **Unique index**: `team_pi_capacity_reviews_unique` on `(team_id, pi_id, review_kind)`.
- **Migration `0005` crash-safe seed (`[OP 2026-12-03]`)**: `0005_settings_m0_alignment.sql` creates `team_pi_capacity_reviews`. After SQL migrations finish, `migrate.ts` first checks `to_regclass('public.team_pi_capacity_reviews') IS NOT NULL` (matching `seedReferenceData` at `migrate.ts:47-50` so fixtures stopping at `0000`–`0004` keep working), then checks `app_metadata` for the one-time completion key `f020.capacity_review_seed` (`{ seededAt: "<iso>", seededCount: <number> }`, registered in `AppMetadataEntrySchema` in `src/domain/health/schemas.ts` so `db:restore` validation passes). Whenever the table exists and the key is absent, `migrate.ts` runs a single transaction that:
  1. Seeds one row (`dismissed_at = NULL`, `ON CONFLICT DO NOTHING`) per distinct pre-0005 `(team_id, pi_id)` pair that has **any** `sprint_ceremonies` row (including `is_recurring_daily = true` Daily stand-ups, because the old engine deducted them at `engine.ts:307-315`) for any Iteration of that PI, **OR** **any** `meetings` row whose `date` falls within that Team's **Team-shifted** Iteration windows computed via `computeTeamIterationSchedule()` (`capacity-service.ts:125-138`); and
  2. Inserts `f020.capacity_review_seed` into `app_metadata` in the **same transaction**.
  - On a fresh install (zero pre-0005 ceremonies/meetings), `0` rows are inserted and `f020.capacity_review_seed` is recorded immediately.
  - On an interrupted upgrade (crash after `0005` SQL commits but before post-SQL seeding), the next startup sees `f020.capacity_review_seed` missing and runs the seed exactly once before any requests are served, preserving the pre-0005-only invariant.
- **Delete cleanup**: `deleteTeam` and `deletePi` delete dependent `team_pi_capacity_reviews` rows inside the delete transaction after all protected history guards pass.

### 1.5 `planned_overtime` (Extended — `src/persistence/schema/calendar.ts`)

| Column Change | SQL Definition | Purpose |
|---|---|---|
| Add `kind` | `text NOT NULL DEFAULT 'planned' CHECK (kind IN ('planned', 'actual'))` | Distinguishes forecast-contributing `planned` overtime from record-only `actual` overtime. Existing F005 rows migrate cleanly as `'planned'`. |
| Replace unique index | Drop `planned_overtime_member_date_unique (member_id, date)`; create `planned_overtime_member_date_kind_unique (member_id, date, kind)` | Allows `actual` overtime on a past date to coexist without overwriting a historical `planned` record. |

- SQL `CHECK (duration_minutes >= 15 AND duration_minutes <= 1440 AND duration_minutes % 15 = 0)` is preserved for upgrade safety of legacy `< 60` min F005 rows; Zod write schemas enforce `durationMinutes >= 60`.

### 1.6 `categories` Conditional Recolour (`R8`)

```sql
UPDATE categories
SET color = '#00B0F0'
WHERE lower(trim(name)) = 'training'
  AND upper(color) = '#5C7A1F';
```
- Explicitly approved broader match because overhead categories have `semantic_role IS NULL` and seeded vs. identically-named user rows with `#5C7A1F` are indistinguishable; any custom colour is preserved untouched.

---

## 2. Backup Metadata & Marker Evolution

### 2.1 `.azusa-last-healthy.json` & Precedence Rule
```json
{
  "verifiedAt": "2026-12-03T10:00:00.000Z",
  "appVersion": "0.6.0",
  "latestMigrationTag": "0005_settings_m0_alignment"
}
```
- **Precedence**:
  1. If an existing cluster (`PG_VERSION` present) has a **missing or invalid** `.azusa-last-healthy.json`, `skipped_unverified` **wins** even if a migration is pending (never snapshot an unverified cluster or prune healthy recovery points).
  2. If `.azusa-last-healthy.json` is **valid**, compare `latestMigrationTag` against `meta/_journal.json`'s final tag. If absent (valid pre-F020 marker) or different, `migrationPending = true` → take a pre-migration automatic snapshot before opening PGlite.

### 2.2 Snapshot Naming, Timezone & Sorting
- New automatic snapshots: `backup-YYYYMMDD-HHMM-auto` (server-local calendar date & time, with `-1`, `-2`, … collision suffix if taken in the same minute).
- Local-date extraction for daily check:
  - `-auto` snapshots: parse `YYYYMMDD` directly from directory name (`backup-(\d{8})-\d{4}(?:-\d+)?-auto$`).
  - Legacy `-startup` snapshots (whose directory name carried UTC): parse `manifest.createdAt` and convert to server-local `YYYYMMDD` so snapshots near UTC midnight are never misclassified.
- Backups list sorting: sort by `manifest.createdAt` descending (tie-break by `backupId` descending), NOT by filename, because `-auto` IDs omit seconds.
- `BackupManifestSchema.trigger` accepts `'auto' | 'startup' | 'manual'`, and `HealthResponseSchema.backup.lastBackupTrigger` (`src/domain/health/schemas.ts:90-92`) accepts `'auto' | 'startup' | 'manual' | 'skipped_cold_start' | 'skipped_unverified' | 'skipped_daily_exists'` (nullable) so `GET /api/health` parses both automatic backups and same-day restarts cleanly.
- Pruning: retain newest **10** automatic snapshots (`auto` + legacy `startup` combined, sorted by `createdAt` desc); retain all `manual` snapshots indefinitely.

---

## 3. Delete Guards & Referential Integrity (`[OP 2026-12-04]`)
- **Protected historical & operational guards (`409 CONFLICT`)**:
  - `deleteTeam`: rejects (`409`) if referenced by `member_team_assignments`, `overhead_deductions`, `team_pi_velocity_overrides`, `sprint_ceremonies`, `meetings`, or `milestones`.
  - `deletePi`: rejects (`409`) if referenced by `iterations`, `overhead_deductions`, or `team_pi_velocity_overrides`.
  - `deleteCategory`: rejects (`409`) if referenced by `overhead_deductions` (and later work items / commitments). Existing F003 kind-immutability guard remains unchanged.
  - `deleteMember`: existing `planned_overtime` guard covers both `planned` and `actual` rows.
- **Atomic configuration cleanup inside delete transaction**: Once all protected history guards pass, `deleteCategory`, `deleteTeam`, and `deletePi` atomically delete dependent generated or editable configuration rows before deleting the target row:
  - `deleteCategory`: deletes referencing `team_category_allocations`, `team_category_defaults`, and `team_overhead_defaults` (affected remaining PIs whose total ≠ 100% are flagged `isValid: false, hasDrift: true`; percentages are never auto-redistributed).
  - `deleteTeam`: deletes referencing `team_category_allocations`, `team_category_defaults`, `team_overhead_defaults`, and `team_pi_capacity_reviews`.
  - `deletePi`: deletes referencing `team_category_allocations` and `team_pi_capacity_reviews`.
