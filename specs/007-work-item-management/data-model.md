# Data Model: Work Item Management (F007)

**Feature**: `007-work-item-management` | **Migration**: `0009_work_item_management.sql` | **Date**: 2026-12-14

All new tables use Azusa's shared `auditColumns()` (`id` text UUIDv4 PK, `created_at`, `updated_at`, `created_by`, `updated_by`) except singleton/join/log tables noted below. All parent domain foreign keys use `ON DELETE RESTRICT`. Explicit `ON DELETE CASCADE` exceptions are limited strictly to owned child/config rows: `workflows.train_id` and `workflow_state_order.workflow_id` (empty ART/workflow cleanup), `work_item_checklist_templates.team_id` (empty Team cleanup), and work-item owned children (`work_item_repro_steps`, `work_item_checklist_items`, `work_item_comments`, `work_item_state_changes`, `work_item_team_changes`, `work_item_history_events`, `work_item_tags.work_item_id`) solely for permanent mistake deletion of an uncommitted work item (`DELETE /api/work-items/[id]`).

---

## Entity-Relationship Overview

```mermaid
erDiagram
  trains ||--o{ workflows : owns
  workflows ||--o{ workflow_state_order : orders
  workflow_states ||--o{ workflow_state_order : placed_in
  workflows ||--o{ categories : governs
  trains ||--o{ work_items : scopes
  projects ||--o{ work_items : parents
  teams ||--o{ work_items : owns
  features |o--o{ work_items : optional_parent
  categories ||--o{ work_items : classifies
  pis |o--o{ work_items : optional_pi
  iterations |o--o{ work_items : optional_sprint
  members |o--o{ work_items : optional_owner
  milestones |o--o{ work_items : optional_milestone
  workflow_states |o--o{ work_items : current_state
  work_items ||--o{ work_item_repro_steps : has
  work_items ||--o{ work_item_checklist_items : has
  teams ||--o{ work_item_checklist_templates : defines
  work_items ||--o{ work_item_tags : tagged_with
  tags ||--o{ work_item_tags : applied_to
  work_items ||--o{ work_item_comments : discusses
  work_items ||--o{ work_item_state_changes : transitions
  work_items ||--o{ work_item_team_changes : transfers
  work_items ||--o{ work_item_history_events : audits
```

---

## 1. Workflow & State Library Foundation (`src/persistence/schema/workflows.ts`)

Read-only in F007; F014 activates full CRUD in `Settings › ART settings › Workflows`.

### 1.1 `workflow_states`
Shared app-wide State library seeded with the 10 canonical v4.0 states.

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `id` | `text` PK | UUIDv4 (deterministic seed UUIDs in `0009` so references are stable across environments) |
| `slug` | `text` | `NOT NULL`, `UNIQUE`, lowercase slug (`new`, `parked`, `active`, `quality_check`, `acceptance`, `triage`, `investigating`, `correcting`, `verification`, `closed`) |
| `name` | `text` | `NOT NULL`, `CHECK (length(trim(name)) > 0)`, unique CI (`lower(trim(name))`) |
| `state_type` | `text` | `NOT NULL`, `CHECK (state_type IN ('waiting', 'active', 'done'))` |
| `color` | `text` | `NOT NULL`, `CHECK (color ~ '^#[0-9A-Fa-f]{6}$')` |
| `is_system_seed` | `boolean` | `NOT NULL DEFAULT false` |
| `created_*`, `updated_*` | audit | Shared `auditColumns()` |

**Canonical 10-state seed (Handoff v4.0 §11.1)**:
`New` (`waiting`, `#8A847C`), `Parked` (`waiting`, `#C3B1E6`), `Active` (`active`, `#2F62C8`), `Quality Check` (`active`, `#7A4CC2`), `Acceptance` (`waiting`, `#C27A10`), `Triage` (`waiting`, `#FFC8C8`), `Investigating` (`active`, `#F0C419`), `Correcting` (`active`, `#E9A23B`), `Verification` (`done`, `#2E8B57`), `Closed` (`done`, `#2E7D46`).

### 1.2 `workflows`
ART-scoped workflows. Seeded with `Delivery` and `Bug` per ART.

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `id` | `text` PK | UUIDv4 |
| `train_id` | `text` | `NOT NULL`, FK → `trains.id ON DELETE CASCADE` (empty ART cleanup allowed once categories/work items are removed) |
| `name` | `text` | `NOT NULL`, `CHECK (length(trim(name)) > 0)`, unique CI per `train_id` |
| `kind` | `text` | `NOT NULL`, `CHECK (kind IN ('delivery', 'bug', 'custom'))` |
| `target_state_id` | `text` | `NOT NULL`, FK → `workflow_states.id ON DELETE RESTRICT` (`Acceptance` for Delivery; `Verification` for Bug) |
| `created_*`, `updated_*` | audit | Shared `auditColumns()` |

### 1.3 `workflow_state_order`
Ordered states per workflow (`Removed` is built-in and excluded from this table).

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `id` | `text` PK | UUIDv4 |
| `workflow_id` | `text` | `NOT NULL`, FK → `workflows.id ON DELETE CASCADE` |
| `state_id` | `text` | `NOT NULL`, FK → `workflow_states.id ON DELETE RESTRICT` |
| `sort_order` | `integer` | `NOT NULL`, `CHECK (sort_order >= 0)` |
| Unique indexes | — | `UNIQUE (workflow_id, state_id)`, `UNIQUE (workflow_id, sort_order)` |

**Seeded orders**:
- **Delivery**: `0: New`, `1: Parked`, `2: Active`, `3: Quality Check`, `4: Acceptance`, `5: Closed`
- **Bug**: `0: Triage`, `1: Parked`, `2: Investigating`, `3: Correcting`, `4: Verification`, `5: Closed`

### 1.4 `categories` (Altered in `0009`)
- Add `workflow_id text REFERENCES workflows(id) ON DELETE RESTRICT`.
- Migration `0009` backfills every existing `development` category (`feature` / `standard` → ART's `Delivery` workflow; `maintenance_bugs` → ART's `Bug` workflow). `overhead` categories keep `workflow_id = NULL` in F007 (F013/F014 can bind Simple workflow if needed).

---

## 2. Work Item Core & Sequences (`src/persistence/schema/work-items.ts`)

### 2.1 `work_item_key_sequences`
Singleton global monotonic counter issuing `WI-1`, `WI-2`, ….

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `scope` | `text` PK | `'global'` (`CHECK (scope = 'global')`) |
| `last_number` | `integer` | `NOT NULL DEFAULT 0`, `CHECK (last_number >= 0)` |
| `created_*`, `updated_*` | audit | Standard audit timestamps/actors |

Seeded in `0009` with `('global', 0)`. Incremented atomically inside the creation transaction (`UPDATE ... SET last_number = last_number + 1 WHERE scope = 'global' RETURNING last_number`). Never decremented on delete. Non-reuse holds across the lifetime of an active database (restarts, deletes); restoring an older physical backup rolls the database and sequence back to that snapshot's point in time, and subsequent creations continue monotonically from the restored counter without colliding with restored items.

### 2.2 `work_items`

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `id` | `text` PK | Immutable UUIDv4 |
| `work_item_key` | `text` | `NOT NULL`, `UNIQUE`, `CHECK (work_item_key ~ '^WI-[1-9][0-9]*$')`; immutable after insert |
| `item_type` | `text` | `NOT NULL`, `CHECK (item_type IN ('story', 'bug'))` |
| `train_id` | `text` | `NOT NULL`, FK → `trains.id ON DELETE RESTRICT` (always matches `project.train_id` and `team.train_id`) |
| `project_id` | `text` | `NOT NULL`, FK → `projects.id ON DELETE RESTRICT` |
| `team_id` | `text` | `NOT NULL`, FK → `teams.id ON DELETE RESTRICT` |
| `feature_id` | `text` | Nullable, FK → `features.id ON DELETE RESTRICT` (if set, must match `project_id` and `team_id`) |
| `category_id` | `text` | `NOT NULL`, FK → `categories.id ON DELETE RESTRICT` (must be `development` in `train_id`; `maintenance_bugs` ⇔ `item_type = 'bug'`) |
| `pi_id` | `text` | Nullable, FK → `pis.id ON DELETE RESTRICT` (if set, must belong to `train_id`) |
| `sprint_id` | `text` | Nullable, FK → `iterations.id ON DELETE RESTRICT` (if set, `pi_id` MUST equal `sprint.pi_id` and `owner_id` MUST be non-null) |
| `owner_id` | `text` | Nullable, FK → `members.id ON DELETE RESTRICT` |
| `size_sp` | `integer` | Nullable, `CHECK (size_sp IS NULL OR size_sp IN (0, 1, 2, 3, 5, 8, 13, 20))` |
| `state_id` | `text` | Nullable, FK → `workflow_states.id ON DELETE RESTRICT` |
| `is_removed` | `boolean` | `NOT NULL DEFAULT false` |
| `removed_reason` | `text` | Nullable; required when `is_removed = true`, null when `is_removed = false` |
| `removed_note` | `text` | Nullable; optional when `is_removed = true`, null when `is_removed = false` |
| `commitment_type` | `text` | `NOT NULL DEFAULT 'committed'`, `CHECK (commitment_type IN ('committed', 'stretch', 'unplanned'))` |
| `stretch_reason` | `text` | Nullable |
| `title` | `text` | `NOT NULL`, `CHECK (length(trim(title)) > 0)` |
| `description` | `text` | `NOT NULL DEFAULT ''` |
| `user_story_as_a` | `text` | Nullable (Full Story field; preserved when hidden on Light Story; cleared on `Story → Bug`) |
| `user_story_i_want` | `text` | Nullable (same) |
| `user_story_so_that` | `text` | Nullable (same) |
| `bug_severity` | `text` | Nullable, `CHECK (bug_severity IS NULL OR bug_severity IN ('s1', 's2', 's3', 's4'))` |
| `bug_environment` | `text` | Nullable, `CHECK (bug_environment IS NULL OR bug_environment IN ('production', 'staging', 'qa', 'development'))` |
| `bug_version` | `text` | Nullable |
| `bug_device_os` | `text` | Nullable |
| `bug_expected_result` | `text` | Nullable |
| `bug_actual_result` | `text` | Nullable |
| `bug_root_cause_type` | `text` | Nullable, `CHECK (bug_root_cause_type IS NULL OR bug_root_cause_type IN ('requirements', 'design', 'code', 'integration', 'configuration', 'data', 'environment', 'third_party'))` |
| `bug_root_cause` | `text` | Nullable |
| `target_date` | `text` | Nullable, `CHECK (target_date IS NULL OR target_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')` |
| `milestone_id` | `text` | Nullable, FK → `milestones.id ON DELETE RESTRICT` |
| `is_blocked` | `boolean` | `NOT NULL DEFAULT false` |
| `blocked_reason` | `text` | Nullable |
| `related_source_item_id` | `text` | Nullable, self-FK → `work_items.id ON DELETE SET NULL` (Duplicate optional related link; deleting the original item clears this FK without incrementing the copy's `mutation_version` or invalidating open previews / Duplicate Undo) |
| `created_by_duplicate` | `boolean` | `NOT NULL DEFAULT false` — immutable provenance flag set `true` exclusively by `duplicateWorkItem` (always `false` on `createWorkItem`) so `undo-duplicate` can never delete a normally created item, even when `linkRelated: false` or after the original item is deleted |
| `mutation_version` | `integer` | `NOT NULL DEFAULT 0`, `CHECK (mutation_version >= 0)` — atomically incremented (`+ 1`) under `SELECT ... FOR UPDATE` by every direct mutation to `work_items` or any owned child table (`checklists`, `repro_steps`, `comments`, `work_item_tags` attach/detach, lifecycle/consequential actions, F006 Project reconciliation). Intentionally NOT incremented by app-level Tag merges (`POST /api/tags/[id]/merge`) or `ON DELETE SET NULL` when an original item referenced by `related_source_item_id` is deleted |
| `created_*`, `updated_*` | audit | Shared `auditColumns()` |

**Key SQL CHECKs & Indexes**:
- `work_items_removed_state_valid`: `(is_removed = false AND state_id IS NOT NULL AND removed_reason IS NULL AND removed_note IS NULL) OR (is_removed = true AND state_id IS NULL AND removed_reason IS NOT NULL AND length(trim(removed_reason)) > 0)`
- `work_items_sprint_requires_pi`: `sprint_id IS NULL OR pi_id IS NOT NULL` (migration `0010`). Owner is optional.
- `work_items_story_excludes_bug_fields`: `item_type = 'bug' OR (bug_severity IS NULL AND bug_environment IS NULL AND bug_version IS NULL AND bug_device_os IS NULL AND bug_expected_result IS NULL AND bug_actual_result IS NULL AND bug_root_cause_type IS NULL AND bug_root_cause IS NULL)`
- `work_items_bug_excludes_story_fields`: `item_type = 'story' OR (user_story_as_a IS NULL AND user_story_i_want IS NULL AND user_story_so_that IS NULL)`
- Indexes: `(train_id, team_id)`, `(project_id)`, `(feature_id)`, `(sprint_id)`, `(state_id)`, `(is_removed, updated_at)`.

### 2.3 `work_item_repro_steps`
Ordered Bug reproduction steps (`ON DELETE CASCADE` on `work_item_id`).

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `id` | `text` PK | UUIDv4 |
| `work_item_id` | `text` | `NOT NULL`, FK → `work_items.id ON DELETE CASCADE` |
| `sort_order` | `integer` | `NOT NULL`, `CHECK (sort_order >= 0)` |
| `step_text` | `text` | `NOT NULL`, `CHECK (length(trim(step_text)) > 0)` |
| `created_*`, `updated_*` | audit | Shared `auditColumns()` |

---

## 3. Checklists & Team Templates

### 3.1 `work_item_checklist_templates`
Per-Team DoR/DoD templates (`Settings › Team settings › Work item templates`).

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `id` | `text` PK | UUIDv4 |
| `team_id` | `text` | `NOT NULL`, FK → `teams.id ON DELETE CASCADE` |
| `layout_kind` | `text` | `NOT NULL`, `CHECK (layout_kind IN ('full_story', 'light_story', 'bug'))` |
| `checklist_kind` | `text` | `NOT NULL`, `CHECK (checklist_kind IN ('dor', 'dod'))` |
| `sort_order` | `integer` | `NOT NULL`, `CHECK (sort_order >= 0)` |
| `label` | `text` | `NOT NULL`, `CHECK (length(trim(label)) > 0)` |
| `created_*`, `updated_*` | audit | Shared `auditColumns()` |

- SQL CHECK: `NOT (layout_kind = 'light_story' AND checklist_kind = 'dor')`.
- Index: `(team_id, layout_kind, checklist_kind, sort_order)`.

### 3.2 `work_item_checklist_items`
Independent per-work-item checklist rows (`ON DELETE CASCADE` on `work_item_id`).

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `id` | `text` PK | UUIDv4 |
| `work_item_id` | `text` | `NOT NULL`, FK → `work_items.id ON DELETE CASCADE` |
| `checklist_kind` | `text` | `NOT NULL`, `CHECK (checklist_kind IN ('ac', 'dor', 'dod'))` |
| `source` | `text` | `NOT NULL`, `CHECK (source IN ('template', 'custom'))` |
| `sort_order` | `integer` | `NOT NULL`, `CHECK (sort_order >= 0)` |
| `label` | `text` | `NOT NULL`, `CHECK (length(trim(label)) > 0)` |
| `status` | `text` | `NOT NULL DEFAULT 'not_done'`, `CHECK (status IN ('not_done', 'done', 'na'))` |
| `created_*`, `updated_*` | audit | Shared `auditColumns()` |

---

## 4. Universal Tags & Discussion

### 4.1 `tags`
Universal app-wide Tags (`Settings › App settings › Tags`).

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `id` | `text` PK | UUIDv4 |
| `name` | `text` | `NOT NULL`, `UNIQUE`, `CHECK (name ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')` (normalized lowercase hyphenated slug, 1–48 chars) |
| `created_*`, `updated_*` | audit | Shared `auditColumns()` |

### 4.2 `work_item_tags`
| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `work_item_id` | `text` | `NOT NULL`, FK → `work_items.id ON DELETE CASCADE` |
| `tag_id` | `text` | `NOT NULL`, FK → `tags.id ON DELETE RESTRICT` (blocks deleting in-use Tags at DB layer too) |
| `created_at`, `created_by` | audit | Timestamp & actor of attachment |
| PK | — | `PRIMARY KEY (work_item_id, tag_id)` |

### 4.3 `work_item_comments`
Chronological discussion comments (`ON DELETE CASCADE` on `work_item_id`).

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `id` | `text` PK | UUIDv4 |
| `work_item_id` | `text` | `NOT NULL`, FK → `work_items.id ON DELETE CASCADE` |
| `body` | `text` | `NOT NULL`, `CHECK (length(trim(body)) > 0)` |
| `created_*`, `updated_*` | audit | Shared `auditColumns()` (author identity from F021 local operator) |

---

## 5. Immutable History & Lifecycle Logs

### 5.1 `work_item_state_changes`
Feeds future cycle time, throughput, and flow efficiency (F016–F017) without schema change.

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `id` | `text` PK | UUIDv4 |
| `work_item_id` | `text` | `NOT NULL`, FK → `work_items.id ON DELETE CASCADE` |
| `from_state_id` | `text` | Nullable, FK → `workflow_states.id ON DELETE RESTRICT` |
| `from_is_removed` | `boolean` | `NOT NULL DEFAULT false` |
| `to_state_id` | `text` | Nullable, FK → `workflow_states.id ON DELETE RESTRICT` |
| `to_is_removed` | `boolean` | `NOT NULL DEFAULT false` |
| `reason` | `text` | Nullable (populated on Remove / Reopen / Category remap) |
| `note` | `text` | Nullable |
| `changed_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `changed_by` | `text` | `NOT NULL` |

- SQL CHECK: `(to_is_removed = false AND to_state_id IS NOT NULL) OR (to_is_removed = true AND to_state_id IS NULL)`.
- SQL CHECK: `NOT (from_is_removed = true AND from_state_id IS NOT NULL)`.

### 5.2 `work_item_team_changes`
Feeds future Transferred bug metric and per-team inflow (F016–F017).

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `id` | `text` PK | UUIDv4 |
| `work_item_id` | `text` | `NOT NULL`, FK → `work_items.id ON DELETE CASCADE` |
| `from_train_id` | `text` | `NOT NULL`, FK → `trains.id ON DELETE RESTRICT` |
| `from_team_id` | `text` | `NOT NULL`, FK → `teams.id ON DELETE RESTRICT` |
| `to_train_id` | `text` | `NOT NULL`, FK → `trains.id ON DELETE RESTRICT` |
| `to_team_id` | `text` | `NOT NULL`, FK → `teams.id ON DELETE RESTRICT` |
| `from_project_id` | `text` | `NOT NULL`, FK → `projects.id ON DELETE RESTRICT` |
| `to_project_id` | `text` | `NOT NULL`, FK → `projects.id ON DELETE RESTRICT` |
| `cleared_feature_key` | `text` | Nullable immutable snapshot of the cleared Feature's display key (no FK so deleting a former Feature never mutates append-only history) |
| `cleared_feature_name` | `text` | Nullable immutable snapshot of the cleared Feature's name |
| `changed_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `changed_by` | `text` | `NOT NULL` |

**Historical reference delete policy**: `from_*` / `to_*` ART, Team, and Project FKs use `ON DELETE RESTRICT` so historical transfer provenance stays intact; `deleteTrain`, `deleteTeam`, and `deleteProject` explicitly count both `work_items` and `work_item_team_changes` to return a clear `409 CONFLICT` message. Cleared Features are stored as immutable key/name snapshot text (`cleared_feature_key`, `cleared_feature_name`) so unreferenced Features remain deletable without mutating history. Owned child tables (`work_item_repro_steps`, `work_item_checklist_items`, `work_item_comments`, `work_item_state_changes`, `work_item_team_changes`, `work_item_history_events`, `work_item_tags.work_item_id`) use `ON DELETE CASCADE` exclusively to support permanent mistake deletion of an uncommitted work item.

### 5.3 `work_item_history_events`
Unified newest-first History tab timeline extensible by F010–F015.

| Column | SQL Type | Constraints & Semantics |
|---|---|---|
| `id` | `text` PK | UUIDv4 |
| `work_item_id` | `text` | `NOT NULL`, FK → `work_items.id ON DELETE CASCADE` |
| `event_type` | `text` | `NOT NULL` (`created`, `state_changed`, `closed`, `reopened`, `removed`, `restored`, `size_changed`, `severity_changed`, `category_changed`, `type_changed`, `team_moved`, `planning_changed`, `blocked_changed`, `root_cause_changed`, `bug_report_changed`, `checklist_changed`, `duplicated`) |
| `summary` | `text` | `NOT NULL` (concise human-readable description) |
| `payload_json` | `jsonb` | `NOT NULL DEFAULT '{}'::jsonb` — for `type_changed`, holds `{ fromType, toType, fromCategoryName, toCategoryName, droppedSnapshot: { ... } }` as an immutable read-only record |
| `recorded_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `recorded_by` | `text` | `NOT NULL` |

Index: `(work_item_id, recorded_at DESC)`.
