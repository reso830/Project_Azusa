# Data Model: Preferences (F021)

**Feature**: `021-preferences` | **Migration**: `0007_preferences.sql` | **App Version**: `0.7.0`

## 1. Entity Relationship Overview

```mermaid
erDiagram
  APP_METADATA {
    text id PK
    text key UK "local_operator_member_id"
    jsonb value "{ memberId: string }"
  }

  MEMBERS {
    text id PK
    text location_id FK
    text full_name "Display name (editable in Profile)"
    text nickname "Short name (editable in Profile)"
    text initials "Initials (editable in Profile)"
    text avatar_color "Hex #RRGGBB (editable in Profile)"
    text role "Read-only in Preferences"
    double fte_factor "Read-only in Preferences"
    text record_status "active | archived"
  }

  MEMBER_PREFERENCES {
    text id PK
    text member_id FK,UK "ON DELETE CASCADE"
    text home_time_zone "IANA timezone ID"
    jsonb additional_time_zones "string[] max 2"
    text week_starts_on "monday | sunday"
    text startup_screen "capacity | calendar"
    text default_team_id FK "nullable, ON DELETE SET NULL"
    timestamp created_at
    text created_by
    timestamp updated_at
    text updated_by
  }

  TEAMS {
    text id PK
    text train_id FK
    text name
    text record_status "active | archived"
  }

  MEMBERS ||--o| MEMBER_PREFERENCES : "owns"
  TEAMS ||--o{ MEMBER_PREFERENCES : "preferred default"
```

---

## 2. Table Specifications

### 2.1 `member_preferences` (New Table — Migration `0007_preferences.sql`)

| Column | SQL Type | Nullable | Default | Constraints & Invariants |
|---|---|---|---|---|
| `id` | `text` | No | — | Primary key (UUID) via `auditColumns()` |
| `member_id` | `text` | No | — | Unique FK → `members(id)` `ON DELETE CASCADE` |
| `home_time_zone` | `text` | No | — | `CHECK (length(trim(home_time_zone)) > 0)`; Zod validates valid IANA time-zone identifier |
| `additional_time_zones` | `jsonb` | No | `'[]'::jsonb` | `CHECK (jsonb_typeof(additional_time_zones) = 'array' AND jsonb_array_length(additional_time_zones) <= 2)`; Zod validates 0..2 unique valid IANA identifiers distinct from `home_time_zone` |
| `week_starts_on` | `text` | No | `'monday'` | `CHECK (week_starts_on IN ('monday', 'sunday'))` |
| `startup_screen` | `text` | No | `'capacity'` | `CHECK (length(trim(startup_screen)) > 0)`; Zod validates `'capacity' \| 'calendar'` on write (extensible for F014 `'iteration'`; unknown slugs fall back safely to `'capacity'` on read without overwriting) |
| `default_team_id` | `text` | Yes | `NULL` | FK → `teams(id)` `ON DELETE SET NULL`; Zod/service enforces target Team exists and `record_status = 'active'` on write |
| `created_at` | `timestamp with time zone` | No | `now()` | `auditColumns()` |
| `created_by` | `text` | No | — | `auditColumns()` (`local:sm`) |
| `updated_at` | `timestamp with time zone` | No | `now()` | `auditColumns()` |
| `updated_by` | `text` | No | — | `auditColumns()` (`local:sm`) |

**Indexes**:
- `member_preferences_member_id_unique` (unique index on `member_id`)
- `member_preferences_default_team_id_idx` (index on `default_team_id`)

### 2.2 `app_metadata` (Existing Table — No Schema Change)

- **Key**: `'local_operator_member_id'`
- **Value**: `{ "memberId": "<uuid>" }`
- **Lifecycle**: Created/updated only by explicit user action via `PUT /api/preferences/operator`, and cleared only by explicit user confirmation via `DELETE /api/preferences/operator` (`"Not you? Unlink"`). Never populated silently on startup.

### 2.3 `members` (Existing Table — No Schema Change)

Editable via `PATCH /api/preferences/profile` (reusing Settings member field validation from `src/domain/organization/schemas.ts`):
- `full_name` ← Display name (non-empty trimmed string)
- `nickname` ← Short name (trimmed string, may be empty)
- `initials` ← Initials (`1..4` trimmed chars validated **after** uppercasing on server so Unicode expansions such as `ßßß` → `SSSSSS` return `400 VALIDATION_ERROR` instead of violating `members_initials_valid`; UI input keeps `maxLength={3}` per Prototype Board 9 so Members created in Settings with 4-char initials remain re-saveable)
- `avatar_color` ← Avatar colour (`^#[0-9A-Fa-f]{6}$`, normalized uppercase)

Read-only (never writable via Preferences):
- `role`, `location_id`, `fte_factor`, `record_status`, and `member_team_assignments`.

---

## 3. Lifecycle & Referential Integrity Rules

1. **Member Archival (`members.record_status = 'archived'`)**:
   - `member_preferences` row is **preserved** untouched.
   - If the archived Member was the `local_operator_member_id`, `GET /api/preferences` returns `status: 'archived_or_missing'` and prompts the user to select an active Member (or restore the archived Member in Settings).
   - If the archived Member is later reactivated and re-selected, their saved `member_preferences` row is still intact.
2. **Member Hard Delete (unreferenced mistake Member)**:
   - `ON DELETE CASCADE` removes the orphaned `member_preferences` row automatically so existing F002/F020 `deleteMember` is not blocked.
3. **Team Archival (`teams.record_status = 'archived'`)**:
   - `default_team_id` remains on the row (not silently destroyed), but read/resolution logic reports `defaultTeamStatus: 'unavailable'` and excludes archived Teams from selection and `OrganizationContext` precedence (`A4`).
4. **Team Hard Delete**:
   - `ON DELETE SET NULL` clears `default_team_id` automatically without blocking `deleteTeam` (`A4`).
5. **Constitution Principle III**:
   - Zero impact on `PlanVersion`, `PICommitment`, `SprintCommitment`, `Actuals`, `iterations`, `absences`, `planned_overtime`, or `overhead_deductions`.

---

## 4. Migration & Backup/Recovery Impact

- **Additive migration**: `0007_preferences.sql` creates only `member_preferences` and its indexes; no existing table columns are altered or dropped.
- **Upgrade safety**: Existing `0006_sprint_archive` databases upgrade with zero data loss; automatic pre-migration startup backup (`backup-YYYYMMDD-HHMM-auto`) triggers automatically per F020's backup rule.
- **Backup/Restore**: `db:backup` and `db:restore` snapshot and restore the full PGlite cluster including `member_preferences` and `app_metadata`.
