# Physical Data Model: Project & Feature Registry (F006)

**Feature**: `006-project-feature-registry` | **Migration**: `0008_project_feature_registry.sql` | **App Version**: `0.8.0`

All new tables use the shared `auditColumns()` helper (`id` text UUIDv4 PK, `created_at` timestamptz, `updated_at` timestamptz, `created_by` text default `'local:sm'`, `updated_by` text default `'local:sm'`), except `feature_key_sequences` which uses `train_id` as its natural primary key alongside `created_at`, `updated_at`, `created_by`, and `updated_by`.

---

## Entity-Relationship Overview

```mermaid
erDiagram
  trains ||--o{ projects : owns
  trains ||--o| feature_key_sequences : tracks
  trains ||--o{ features : scopes
  projects ||--o{ features : contains
  teams ||--o{ features : owns
  pis ||--o{ features : schedules
  features ||--o{ feature_estimate_revisions : records
```

---

## Tables

### 1. `projects`

Long-lived ART-scoped container for related Features (and future F007 Stories and Bugs).

| Column | SQL Type | Drizzle Property | Constraints |
|---|---|---|---|
| `id` | `text` | `id` | `PRIMARY KEY` (UUIDv4 via ORM `$defaultFn`) |
| `train_id` | `text` | `trainId` | `NOT NULL REFERENCES trains(id) ON DELETE RESTRICT` |
| `name` | `text` | `name` | `NOT NULL`, `CHECK (length(trim(name)) > 0)` |
| `description` | `text` | `description` | Nullable |
| `color` | `text` | `color` | `NOT NULL`, `CHECK (color ~ '^#[0-9A-Fa-f]{6}$')` |
| `created_at` | `timestamptz` | `createdAt` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `updatedAt` | `NOT NULL DEFAULT now()` |
| `created_by` | `text` | `createdBy` | `NOT NULL DEFAULT 'local:sm'` |
| `updated_by` | `text` | `updatedBy` | `NOT NULL DEFAULT 'local:sm'` |

**Indexes & Unique Constraints**:
- `projects_train_name_unique`: `UNIQUE (train_id, lower(trim(name)))`
- `projects_train_idx`: `INDEX (train_id)`

**Domain Invariants**:
- Belongs to exactly one ART (`train_id` is immutable on edit in F006).
- Empty Projects (0 Features) are valid.
- Participating Teams are derived at read time from `features.owning_team_id` (and later F007 work items), never stored on `projects`.
- Permanent deletion allowed only when zero Features (and zero future work items) reference `projects.id` (`ON DELETE RESTRICT`).

---

### 2. `feature_key_sequences`

Per-ART monotonic sequence counter for automatic `F-<n>` Feature key generation.

| Column | SQL Type | Drizzle Property | Constraints |
|---|---|---|---|
| `train_id` | `text` | `trainId` | `PRIMARY KEY REFERENCES trains(id) ON DELETE CASCADE` |
| `last_number` | `integer` | `lastNumber` | `NOT NULL DEFAULT 0`, `CHECK (last_number >= 0)` |
| `created_at` | `timestamptz` | `createdAt` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `updatedAt` | `NOT NULL DEFAULT now()` |
| `created_by` | `text` | `createdBy` | `NOT NULL DEFAULT 'local:sm'` |
| `updated_by` | `text` | `updatedBy` | `NOT NULL DEFAULT 'local:sm'` |

**Domain Invariants**:
- Strictly monotonic: `last_number` never decreases, even when Features are deleted or their keys are edited.
- Uses `ON DELETE CASCADE` on `train_id` so deleting an empty ART (after all Projects and Features have been removed) succeeds cleanly; `projects.train_id` and `features.train_id` remain `ON DELETE RESTRICT` so an ART with work cannot be deleted.
- On automatic key generation, the service locks/upserts the row for `train_id`, advances `n = last_number + 1`, skips any `F-<n>` already occupied case-insensitively in `features` for that `train_id`, updates `last_number = n`, and returns `F-<n>` atomically.

---

### 3. `features`

Planned deliverable owned by one Team within one PI under one Project. Single conceptual entity for Feature/Epic; no `priority` column.

| Column | SQL Type | Drizzle Property | Constraints |
|---|---|---|---|
| `id` | `text` | `id` | `PRIMARY KEY` (immutable UUIDv4 used for all relationships) |
| `train_id` | `text` | `trainId` | `NOT NULL REFERENCES trains(id) ON DELETE RESTRICT` |
| `project_id` | `text` | `projectId` | `NOT NULL REFERENCES projects(id) ON DELETE RESTRICT` |
| `owning_team_id` | `text` | `owningTeamId` | `NOT NULL REFERENCES teams(id) ON DELETE RESTRICT` |
| `pi_id` | `text` | `piId` | `NOT NULL REFERENCES pis(id) ON DELETE RESTRICT` |
| `feature_key` | `text` | `featureKey` | `NOT NULL`, `CHECK (length(trim(feature_key)) > 0)` |
| `name` | `text` | `name` | `NOT NULL`, `CHECK (length(trim(name)) > 0)` |
| `description` | `text` | `description` | Nullable |
| `target_date` | `text` | `targetDate` | Nullable, `CHECK (target_date IS NULL OR target_date ~ '^\d{4}-\d{2}-\d{2}$')` |
| `color_token` | `text` | `colorToken` | `NOT NULL`, `CHECK (color_token IN ('sky','aqua','lilac','sand','rose','moss','slate','clay','coral','butter','mint','ice','periwinkle','orchid','tangerine','olive'))` |
| `created_at` | `timestamptz` | `createdAt` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `updatedAt` | `NOT NULL DEFAULT now()` |
| `created_by` | `text` | `createdBy` | `NOT NULL DEFAULT 'local:sm'` |
| `updated_by` | `text` | `updatedBy` | `NOT NULL DEFAULT 'local:sm'` |

**Indexes & Unique Constraints**:
- `features_train_key_unique`: `UNIQUE (train_id, lower(trim(feature_key)))`
- `features_train_project_idx`: `INDEX (train_id, project_id)`
- `features_train_team_idx`: `INDEX (train_id, owning_team_id)`
- `features_train_pi_idx`: `INDEX (train_id, pi_id)`

**Domain Invariants**:
- `train_id === project.train_id === owning_team.train_id === pi.train_id`.
- Editing `feature_key` preserves `id` and updates `updated_at`/`updated_by`.
- `target_date` (when non-null) is validated as a real ISO calendar date in the domain layer.
- Permanent deletion allowed only when no external work/planning records reference `features.id` (future FKs use `ON DELETE RESTRICT`), cascading solely to `feature_estimate_revisions`.

---

### 4. `feature_estimate_revisions`

Audited **High-Level Estimate** revision history with editing limited to the latest revision for a Feature (`Revision 1`, `Revision 2`, …).

| Column | SQL Type | Drizzle Property | Constraints |
|---|---|---|---|
| `id` | `text` | `id` | `PRIMARY KEY` (UUIDv4 via ORM `$defaultFn`) |
| `feature_id` | `text` | `featureId` | `NOT NULL REFERENCES features(id) ON DELETE CASCADE` |
| `revision_number` | `integer` | `revisionNumber` | `NOT NULL`, `CHECK (revision_number >= 1)` |
| `estimate_value` | `numeric(10, 2)` | `estimateValue` | `NOT NULL`, `CHECK (estimate_value > 0)` |
| `estimate_unit` | `text` | `estimateUnit` | `NOT NULL`, `CHECK (estimate_unit IN ('days', 'weeks', 'sp'))` |
| `note` | `text` | `note` | Nullable |
| `created_at` | `timestamptz` | `createdAt` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `updatedAt` | `NOT NULL DEFAULT now()` |
| `created_by` | `text` | `createdBy` | `NOT NULL DEFAULT 'local:sm'` |
| `updated_by` | `text` | `updatedBy` | `NOT NULL DEFAULT 'local:sm'` |

**Indexes & Unique Constraints**:
- `feature_estimate_revisions_feature_rev_unique`: `UNIQUE (feature_id, revision_number)`
- `feature_estimate_revisions_feature_idx`: `INDEX (feature_id)`

**Domain Invariants**:
- Append-only during a Feature's lifetime, **except the latest revision, which can be edited until the next revision is added** (Handoff v3.2 §1.1). Editing the latest revision preserves `revision_number`, `created_at`, and `created_by`, and updates `updated_at` and `updated_by`. A revision counts as **edited** when `updated_at` differs from `created_at` (exposed as `editedAt` / `editedBy` in the read model, `null` when unedited). Earlier revisions are read-only (`409 CONFLICT`), and individual revisions are never deleted.
- The row with the maximum `revision_number` for a `feature_id` is the **Current High-Level Estimate**.
- Never converted automatically to Story Points; never used to compute Planned, Committed, or Actual SP or Sprint capacity.

---

## Migration & Recovery Notes (`0008_project_feature_registry.sql`)

- **Additive only**: Creates the 4 tables, checks, foreign keys, and indexes above without modifying any F001–F005, F020, or F021 table.
- **Upgrade safety**: Existing `0007_preferences` clusters upgrade cleanly with zero data loss; pre-migration automatic backup runs via `getDbContext()` as established in F020.
- **Backup/Restore**: Standard PGlite cluster copy (`npm run db:backup` / `npm run db:restore`) captures all four tables, including `feature_key_sequences` so key non-reuse survives restore.
