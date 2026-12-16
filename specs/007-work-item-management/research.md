# Research & Design Decisions: Work Item Management (F007)

**Feature**: `007-work-item-management` | **Date**: 2026-12-14

---

## 1. Type-Neutral Global Work Item Keys (`A1`)

- **Decision**: Issue globally unique, immutable `WI-1`, `WI-2`, `WI-3`, … keys from a singleton `work_item_key_sequences` table (`scope = 'global'`), updated atomically via `UPDATE work_item_key_sequences SET last_number = last_number + 1 WHERE scope = 'global' RETURNING last_number` inside the creation transaction.
- **Why**:
  - Avoids key churn or misleading prefixes when an item moves across Teams/ARTs or converts `Story ↔ Bug`.
  - Guarantees no key reuse across the lifetime of an active database (including restarts and permanent deletes, unlike `MAX(number) + 1`). Restoring an older physical backup rolls the database and `work_item_key_sequences` back to that snapshot's point in time, from which subsequent creations continue monotonically without colliding with restored items.
  - PostgreSQL row-level locking on the singleton row serializes concurrent creations cleanly in PGlite and server Postgres without introducing an unportable PostgreSQL `SEQUENCE` outside Drizzle schema tracking.
  - Supersedes prototype examples (`PAY-439`, `PAY-D97`) per operator decision `A1`.

## 2. Canonical State Library & Built-In `Removed` Representation (`A2`)

- **Decision**: Seed the 10 canonical v4.0 states in `workflow_states` and per-ART `Delivery` and `Bug` workflows in `workflows` + `workflow_state_order`, link `categories.workflow_id` to them, and model `Removed` as `is_removed boolean` + nullable `state_id` with a SQL `CHECK` constraint rather than inserting a fake `Removed` row into `workflow_states`.
- **Why**:
  - Handoff v4.0 §11.1 specifies that `Removed` is built-in, always last, and never stored in `workflow_state_order`.
  - Keeping `Removed` out of `workflow_states` prevents F014's State Library CRUD from ever editing, recolouring, or deleting a synthetic `Removed` state while keeping every non-removed `work_items.state_id` and `work_item_state_changes` FK 100% valid.
  - F014 can activate `Settings › ART settings › Workflows` directly on `workflow_states`, `workflows`, and `workflow_state_order` without migrating work-item state columns or rewriting `StateChange` history.

## 3. Derived Layout & Category Role Mapping

- **Decision**: Reuse F003's `categories.semantic_role` (`feature` | `standard` | `maintenance_bugs`) to derive both `item_type` (`bug` iff `maintenance_bugs`, else `story`) and UI layout (`full_story` | `light_story` | `bug`) in one pure domain function `deriveWorkItemLayout(itemType, categorySemanticRole)`.
- **Why**:
  - Zero new columns on `categories` for layout selection; guaranteed single active `maintenance_bugs` category per ART via existing `categories_train_active_bugs_unique` index.
  - Overhead categories (`kind = 'overhead'`, `semantic_role IS NULL`) are structurally rejected at both domain and service layers.

## 4. Ordinary Story Recategorization vs. `Story ↔ Bug` Type Conversion (`A5`)

- **Decision**:
  - **Ordinary Story recategorization (`Full ↔ Light` via `PATCH /api/work-items/[id]`)**: Keeps `user_story_*` columns and `dor` checklist rows in place, hiding them from Light Story UI, checklist progress counts, and Close advisory checks, and restoring them automatically if switched back to a Full Story category. If a Story created as Light (zero `dor` rows) switches to Full Story, copies the Team's Full Story `dor` template rows (`not_done`) and logs it in History.
  - **Explicit `Story ↔ Bug` conversion (`POST /api/work-items/[id]/change-type`)**: Runs a preview/confirm workflow with a SHA-256 `confirmationToken` bound to `{ workItemId, mutationVersion, targetCategoryId, targetItemType, targetLayout, fromStateId, toStateId, droppedSnapshot }` (`409` on intervening parent/child edits or mismatched destination), rejects `Removed` items (`409`), captures all non-empty dropped fields (including hidden Story fields on `Light → Bug` and any custom or non-`not_done` DoR/DoD items with their statuses) into an immutable structured JSON snapshot inside `work_item_history_events.payload_json`, clears incompatible active columns and child rows, resets `dor`/`dod` to target Team templates, and remaps workflow state via v4.0 §11.1 rules (`same state if in target workflow → first state of same state_type → first state of target workflow`).
- **Why**:
  - Preserves reversibility for casual Story recategorization while keeping active Bug/Story database invariants (`work_items_story_excludes_bug_fields`, `work_items_bug_excludes_story_fields`) strictly clean after true type conversion.

## 5. Tag Normalization & Transactional Merge

- **Decision**: Normalize all Tag names with a single pure helper `normalizeTagName(input)`: trim, lowercase, replace internal whitespace and underscore runs with `-`, collapse repeated hyphens, strip leading/trailing hyphens, reject any punctuation/character outside `[a-z0-9-]` with `400 VALIDATION_ERROR`, and require `1–48` chars matching `^[a-z0-9]+(?:-[a-z0-9]+)*$`. Example: `"  API   Migration "` → `api-migration`; `"High Priority!!"` → rejected (`400`). Merge executes in one transaction: `INSERT INTO work_item_tags (work_item_id, tag_id, created_at, created_by) SELECT work_item_id, $targetId, created_at, created_by FROM work_item_tags WHERE tag_id = $sourceId ON CONFLICT (work_item_id, tag_id) DO NOTHING`, followed by deleting source associations and deleting the source Tag.
- **Why**:
  - Prevents duplicate `(work_item_id, tag_id)` primary-key collisions when a work item carries both source and target Tags before merge.
  - `work_item_tags.tag_id REFERENCES tags(id) ON DELETE RESTRICT` reinforces the delete-in-use guard at the database layer.

## 6. F006 Referential Integrity & Commitment Delete Guard

- **Decision**:
  - Add explicit `$count(workItems)` guards to F006 `deleteProject` and `deleteFeature` (and upstream F002/F003/F005 delete services) so deleting any parent referenced by a Work Item (including `Removed` items) returns a clear `409 CONFLICT` message alongside the DB `ON DELETE RESTRICT` constraint.
  - Isolate commitment-participation checking behind `hasCommitmentHistory(tx, workItemId)` in `work-item-lifecycle-service.ts` (returning `false` in F007, injectable in tests to verify the `409 CONFLICT` rejection contract, and wired to real commitment tables in F012/F013).
- **Why**:
  - Guarantees downstream F012/F013 integration and prevents accidental deletion of Projects/Features or committed work items.

## 7. Pre-F008 Entry Point & Shared Modal Reuse (`A4`)

- **Decision**: Build one `WorkItemDetailView` component used by both `/work-items/[id]/page.tsx` and `WorkItemModal.tsx` (`5w-m`), plus a minimal `/work-items` lookup page and contextual `+ Work item` / `View work items` triggers on `/projects`. Keep `src/ui/shell/nav-config.ts` and `/backlog` untouched.
- **Why**:
  - Eliminates UI/validation drift between page and modal, makes F007 immediately usable and testable in isolation, and gives F008's Team Backlog a drop-in modal and creation flow.
