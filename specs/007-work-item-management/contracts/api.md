# API Contract: Work Item Management (F007)

**Feature**: `007-work-item-management` | **Date**: 2026-12-14

All endpoints reuse `src/app/api/organization/http.ts` conventions:
- Responses set `Cache-Control: no-store`.
- Payloads are validated strictly with Zod on the server (`400 VALIDATION_ERROR` on invalid fields/IDs/enums).
- **Persisted actor format & display**: Audit actor is resolved server-side via `resolveWorkItemActor(db)`: when `app_metadata['local_operator_member_id']` points to an active Member, persist the canonical format `member:<memberId>`; when unlinked, missing, or archived, fall back to `resolveActor()` (`AZUSA_ACTOR_ID` → `'local:sm'`). Never accept actor from request bodies. On read (`GET /api/work-items/[id]`), History and Discussion resolve `member:<id>` against `members` (regardless of `record_status`) to display the Member's current `full_name` (reflecting renames), appending ` (Archived)` when archived, or `"Former member"` if absent; `'local:sm'` displays as `"Local Scrum Master"`.
- **Concurrency & durable edit tracking**: Every mutation to a work item or any child table (`PATCH`, checklists, repro steps, comments, inline Tags, lifecycle/consequential actions, and F006 Feature Project reconciliation) acquires `SELECT ... FOR UPDATE` on `work_items` and atomically increments `work_items.mutation_version` (`+ 1`) and updates `updated_at`/`updated_by`. `GET /api/work-items/[id]` exposes `mutationVersion`.
- Standard error envelope (matching `src/app/api/organization/http.ts`): `{ "error": { "code": "VALIDATION_ERROR" | "NOT_FOUND" | "CONFLICT" | "DB_UNAVAILABLE" | "INTERNAL_ERROR", "message": "...", "details"?: ... } }`.

---

## 1. Work Item Lookup & Creation

### `GET /api/work-items`
Minimal lookup list for `/work-items` and `/projects` contextual link (`A4`).

- **Query parameters** (all optional):
  - `q`: case-insensitive substring match against `work_item_key` or `title`
  - `trainId`: filter by ART UUID
  - `teamId`: filter by owning Team UUID
  - `projectId`: filter by Project UUID
  - `featureId`: filter by Feature UUID
  - `itemType`: `story | bug`
  - `stateId`: filter by workflow state UUID
  - `includeRemoved`: `true | false` (default `false` — active work items only)
- **Response `200 OK`**:
  ```json
  {
    "items": [
      {
        "id": "uuid",
        "workItemKey": "WI-1",
        "itemType": "story",
        "layout": "full_story",
        "title": "Default card selection",
        "trainId": "uuid",
        "trainName": "Payments ART",
        "projectId": "uuid",
        "projectName": "Saved Payments",
        "projectColor": "#4A7FD4",
        "teamId": "uuid",
        "teamName": "Palawan",
        "featureId": "uuid",
        "featureKey": "F-1",
        "featureName": "Saved cards",
        "featureColorToken": "sky",
        "categoryId": "uuid",
        "categoryName": "Feature development",
        "categoryShortLabel": "Feature",
        "categoryColor": "#2E8B57",
        "piId": "uuid",
        "piName": "PI-2027.1",
        "sprintId": "uuid",
        "sprintName": "2706",
        "ownerId": "uuid",
        "ownerName": "Andrea Santos",
        "ownerInitials": "AS",
        "ownerAvatarColor": "#2F62C8",
        "sizeSp": 5,
        "state": { "id": "uuid", "slug": "active", "name": "Active", "stateType": "active", "color": "#2F62C8" },
        "isRemoved": false,
        "removedReason": null,
        "bugSeverity": null,
        "commitmentType": "committed",
        "isBlocked": false,
        "blockedReason": null,
        "tags": [{ "id": "uuid", "name": "checkout" }],
        "updatedAt": "2026-12-14T00:00:00.000Z"
      }
    ],
    "filters": {
      "trains": [...],
      "teams": [...],
      "projects": [...],
      "states": [...]
    }
  }
  ```

### `GET /api/work-items/draft-options`

Query `teamId` (required UUID). Returns the Work Item detail `pickerOptions` shape for that Team and its ART, including eligible owners and Team milestones. Team template previews use the existing Settings template endpoint. This read creates no record.

### `POST /api/work-items`
Creates a Story or Bug (Step 2 of Board `5.1`), atomically issuing `WI-N` and copying Team templates.

- **Request body**:
  ```json
  {
    "projectId": "uuid",
    "teamId": "uuid",
    "categoryId": "uuid",
    "title": "Default card selection",
    "featureId": "uuid | null",
    "piId": "uuid | null",
    "sprintId": "uuid | null",
    "ownerId": "uuid | null",
    "sizeSp": 5,
    "commitmentType": "committed",
    "stretchReason": null,
    "description": "...",
    "targetDate": "2027-02-12 | null",
    "milestoneId": "uuid | null",
    "isBlocked": false,
    "blockedReason": null,
    "userStory": { "asA": "...", "iWant": "...", "soThat": "..." },
    "bug": {
      "severity": "s2 | null",
      "environment": "production | null",
      "version": "...",
      "deviceOs": "...",
      "expectedResult": "...",
      "actualResult": "...",
      "rootCauseType": "code | null",
      "rootCause": "...",
      "reproSteps": ["Step 1", "Step 2"]
    },
    "acceptanceCriteria": ["AC 1"],
    "tagNames": ["checkout", "mobile"]
  }
  ```
- **Validation**:
  - `projectId` must belong to an active ART (`409` if ART is archived; `projects` and `features` have no `record_status` column of their own).
  - `categoryId` must be active `development` in `project.trainId` (`400` if `overhead`, `409` if archived).
  - `teamId` must be active in `project.trainId` (`400` on cross-ART, `409` if archived).
  - `featureId` (if set) must match `projectId` and `teamId` (`400` on mismatch).
  - `ownerId` (if set) must be an active Member with a current (`as of server-local today`, `start_date <= today AND (end_date IS NULL OR end_date >= today)`) assignment to `teamId` (`400` if not currently assigned to `teamId`, `409` if archived).
  - `sprintId` (if set) derives `piId`. `ownerId` remains optional.
  - `commitmentType`: F007 accepts `'committed' | 'stretch'` (`'unplanned'` is reserved for F013 post-Start-Sprint items).
  - `sizeSp` ∈ `{0, 1, 2, 3, 5, 8, 13, 20}` or `null`.
  - `tagNames`: each normalized (trim, lowercase, whitespace/underscore → `-`, `1–48` chars matching `^[a-z0-9]+(?:-[a-z0-9]+)*$`; punctuation rejected with `400`).
- **Response `201 Created`**: Full `WorkItemDetail` payload (same shape as `GET /api/work-items/[id]`).

---

## 2. Work Item Detail, Editing & Permanent Deletion

### `GET /api/work-items/[id]`
Returns the full `WorkItemDetail` read model shared by `/work-items/[id]` and `WorkItemModal` (`5w-m`), including:
- Core metadata, resolved labels/badges (`(Archived)` flags where applicable), derived `layout` (`full_story | light_story | bug`), and `closeActionLabel`.
- Advisory warnings array: e.g. `featurePiMismatch` (`"Feature F-1 is planned in PI-2027.1"`) and `targetAfterMilestone`.
- Assigned workflow states (`workflow.states[]` in order) + `canDelete` / `deleteBlockedReason`.
- Applicable `checklists` (`ac`, `dor`, `dod` — `dor` omitted from Light Story active counts/view, `ac` omitted for Bug) with `{ completed, applicable }` counts.
- `reproSteps[]` (ordered, Bugs only).
- `tags[]`, `comments[]` (chronological ASC), `history[]` (newest-first DESC, including `payloadJson.droppedSnapshot` on `type_changed`), and `relatedSourceItem` (summary if linked).
- Detail footers use `createdByDisplayName` and `updatedByDisplayName`. Comments include `authorInitials` and an optional avatar colour in `authorAvatarColor` (null when unavailable).
- Scoped picker options for the item's ART/Team (`projects`, `features`, `categories`, `pis`, `sprints`, `members`, `milestones`).
- Feature options include `colorToken` for the swatch. Sprint options include `piId`, `startDate`, and `endDate` for the grouped picker.
- **Errors**: `400` invalid UUID, `404` not found.

### `PATCH /api/work-items/[id]`
In-place partial update of metadata, layout fields, or state within the current ART and work-item type (locks row `FOR UPDATE`, field-level last-write-wins with full merged-state validation).

- Supports updating: `title`, `description`, `projectId` (same ART only), `featureId` (same Project & Team or `null`), `categoryId` (same ART & same `itemType` only — e.g. `Full ↔ Light` Story), `piId`, `sprintId` (derives `piId`), `ownerId` (when changing `ownerId` to a new non-null Member, must be an active Member currently assigned to `item.teamId` as of server-local today; when `ownerId` is unchanged, an existing Owner who later transferred Teams via an F002 effective-dated move or was archived does not block unrelated edits), `sizeSp`, `stateId` (non-`Closed` states in assigned workflow on non-`Closed`, non-`Removed` items), `commitmentType` (`committed | stretch`), `stretchReason`, `targetDate`, `milestoneId`, `isBlocked`, `blockedReason`, `userStory` (`asA`, `iWant`, `soThat`), and `bug` (`severity`, `environment`, `version`, `deviceOs`, `expectedResult`, `actualResult`, `rootCauseType`, `rootCause`).
- **Dependent-field validation rules (atomic on merged state)**:
  - Changing `projectId` while `featureId` points at the old Project: reject with `400 VALIDATION_ERROR` unless `featureId` is also set to `null` or a valid Feature in the new Project & Team in the same `PATCH`.
  - Changing `piId` while `sprintId` belongs to a different PI: reject with `400 VALIDATION_ERROR` unless `sprintId` is also cleared (`null`) or updated to a Sprint in the new PI in the same `PATCH`.
  - Clearing `sprintId` (`sprintId: null`): preserves existing `piId` unless `piId: null` is also passed.
  - Clearing `ownerId` (`ownerId: null`) preserves any existing Sprint and PI.
- **Unified lifecycle transition policy**:
  - `stateId` targeting `Closed`: reject with `400 VALIDATION_ERROR` (`"Use /close to close a work item"`).
  - Editing a Closed item returns `409 CONFLICT` with `"Reopen the work item before editing it."` This also applies to checklist, repro-step, discussion, Tag association, type conversion, Team move, and Remove writes.
  - Changing `stateId` on a `Removed` item: reject with `409 CONFLICT` (`"Work item is Removed; use /restore"`).
- Rejects `categoryId` that would change `Story ↔ Bug` (`400 VALIDATION_ERROR`: `"Use Change type to convert between Story and Bug"`) and rejects `teamId` changes (`400`: `"Use Move to another team"`).
- On `Full ↔ Light` Story recategorization: preserves hidden `userStory` and `dor` rows; if a Light-born Story with zero `dor` rows switches to Full Story, copies the Team's Full Story `dor` template rows (`not_done`) and logs it in History.
- **Response `200 OK`**: Updated `WorkItemDetail`.

### `DELETE /api/work-items/[id]`
Permanent deletion for mistake records only.

- Checks `hasCommitmentHistory(tx, id)` and referential dependencies (`409 CONFLICT` if blocked, preserving all records).
- Deletes work item and cascades owned children without decrementing `work_item_key_sequences`.
- **Response `200 OK`**: `{ "deleted": true, "id": "uuid", "workItemKey": "WI-5" }`.

---

## 3. Checklists, Repro Steps, Comments & Inline Tags

Every endpoint in §3 acquires `SELECT ... FOR UPDATE` on the parent `work_items` row in the same transaction and increments `work_items.mutation_version` (`+ 1`) + `updated_at`/`updated_by` so child edits (including attach-then-detach or deleting a copied child) deterministically invalidate stale Change Type/Move previews and Duplicate Undo.

- `POST /api/work-items/[id]/checklists` — Add item-specific checklist entry (`checklistKind`: `ac | dor | dod`, `label`). Rejects `ac` on Bug, `dor` on Light Story. Returns `201`.
- `PATCH /api/work-items/[id]/checklists/[itemId]` — Cycle/set `status` (`not_done | done | na`), edit `label` (custom items only; template items reject label edit with `409`), or reorder `sortOrder`. Returns `200`.
- `DELETE /api/work-items/[id]/checklists/[itemId]` — Delete custom checklist item (`source = 'custom'`); rejects template-derived items with `409 CONFLICT` (`"Template items cannot be removed; mark as N/A instead"`).
- `POST /api/work-items/[id]/repro-steps` — Add Bug repro step (`stepText`); rejects on Story (`400`). Returns `201`.
- `PUT /api/work-items/[id]/repro-steps` — Reorder Bug repro steps (`orderedIds: uuid[]`). Returns `200`.
- `PATCH /api/work-items/[id]/repro-steps/[stepId]` — Edit `stepText`. Returns `200`.
- `DELETE /api/work-items/[id]/repro-steps/[stepId]` — Remove Bug repro step and compact `sort_order`. Returns `200`.
- `POST /api/work-items/[id]/comments` — Append discussion comment (`body`, nonblank) attributed to active local operator. Returns `201`.
- `POST /api/work-items/[id]/tags` — Attach Tag by `tagId` or normalized `name` (auto-creates universal Tag if not found; idempotent if already attached). Returns `200` / `201`.
- `DELETE /api/work-items/[id]/tags/[tagId]` — Detach Tag from work item (does not delete the universal Tag). Returns `200`.

---

## 4. Lifecycle & Consequential Action Endpoints

### `POST /api/work-items/[id]/close`
- Body: `{ "force"?: boolean }` (default `false`). Locks row `FOR UPDATE`.
- Rejects `Removed` or already-`Closed` items with `409 CONFLICT`.
- Inspects applicable `AC` (Full/Light Story) and `DoD` (all layouts) for `status === 'not_done'` (`na` excluded).
- If incomplete items exist and `force !== true`: returns `200 OK` `{ "requiresConfirmation": true, "incompleteItems": [{ "id", "checklistKind", "label" }] }` without changing state.
- Otherwise transitions to workflow's `Closed` state, writes `StateChange` + History (`closed`), and returns `200 OK` `{ "requiresConfirmation": false, "workItem": WorkItemDetail }`.

### `POST /api/work-items/[id]/reopen`
- Locks row `FOR UPDATE`. Valid only when item is currently in `Closed` and not `Removed` (`409 CONFLICT` otherwise).
- Transitions Story → `Acceptance`, Bug → `Verification`; writes `StateChange` + History (`reopened`). Returns `200 OK` `WorkItemDetail`.

### `POST /api/work-items/[id]/remove`
- Body: `{ "reason": string, "note"?: string | null }`. Locks row `FOR UPDATE`.
- Rejects already-`Removed` items with `409 CONFLICT`. Validates `reason` against the item type's allowed reasons (`400` if invalid or blank).
- Sets `is_removed = true`, `state_id = null`, `removed_reason`, `removed_note`; writes `StateChange` + History (`removed`). Returns `200 OK` `WorkItemDetail`.

### `POST /api/work-items/[id]/restore`
- Body: `{ "stateId"?: uuid }` (optional; defaults to workflow's first state). Locks row `FOR UPDATE`.
- Valid only when `is_removed = true` (`409` otherwise). Validates `stateId` belongs to item's workflow and is not `Closed` (`400`).
- Sets `is_removed = false`, clears `removed_reason`/`removed_note`, sets `state_id`; writes `StateChange` + History (`restored`). Returns `200 OK` `WorkItemDetail`.

### `POST /api/work-items/[id]/change-type`
- Body: `{ "targetCategoryId": uuid, "preview"?: boolean, "confirmationToken"?: string }`. Locks row `FOR UPDATE`.
- Rejects `Removed` items with `409 CONFLICT` (`"Restore the work item before changing its type"`).
- Validates `targetCategoryId` is an active development category in the same ART that resolves to a different `itemType` (`story ↔ bug`).
- When `preview: true`: returns `200 OK` `{ "targetCategoryId", "targetItemType", "targetLayout", "keptFields": string[], "droppedFields": [{ "field", "label", "count"?, "content": ... }], "stateMapping": { "fromState", "toState" }, "confirmationToken": string }` where `droppedFields` includes actual content of User Story/AC/Bug fields AND any custom or non-`not_done` DoR/DoD checklist items with their statuses, and `confirmationToken` is a SHA-256 digest bound to `{ workItemId, mutationVersion, targetCategoryId, targetItemType, targetLayout, fromStateId, toStateId, droppedSnapshot }`.
- When `preview: false`: requires `confirmationToken` matching the freshly computed token for the requested `targetCategoryId` under `FOR UPDATE` (`409 CONFLICT` if intervening parent/child edits occurred or destination differs from preview); executes transactionally — snapshots all dropped content into `work_item_history_events.payload_json`, clears incompatible active columns/repro steps/AC, resets `dor`/`dod` from target Team templates, updates `item_type`, `category_id`, `state_id`, increments `mutation_version`, and writes `StateChange`.

### `POST /api/work-items/[id]/move-team`
- Body: `{ "targetTrainId": uuid, "targetTeamId": uuid, "targetProjectId"?: uuid, "targetCategoryId"?: uuid, "expectedMutationVersion": number }`. Locks row `FOR UPDATE`.
- Rejects stale requests where `row.mutation_version !== expectedMutationVersion` with `409 CONFLICT` (`"Work item changed since preview; refresh Move dialog before confirming"`) so intervening edits to Feature, Owner, Milestone, or PI/Sprint scheduling are never cleared without confirmation.
- Rejects moving to the same Team (`400`) or archived destination ART/Team (`409`).
- Same-ART move (`targetTrainId === item.trainId`): preserves existing `projectId` and `categoryId` (even if the existing category was later archived); clears `featureId`, `ownerId`, `piId`, `sprintId`, `milestoneId`.
- Cross-ART move (`targetTrainId !== item.trainId`): requires an active destination ART, an existing `targetProjectId` in `targetTrainId`, and an active `targetCategoryId` in `targetTrainId` matching `item.itemType` (`400`/`409` if missing or incompatible); clears `featureId`, `ownerId`, `piId`, `sprintId`, `milestoneId`; maps state per v4.0 §11.1 unless `is_removed = true` (in which case `Removed` state and reason are preserved).
- Increments `mutation_version`, writes `work_item_team_changes` (recording cleared Feature key/name snapshot text), `work_item_history_events` (`team_moved`), and `StateChange` if state changed. Returns `200 OK` `WorkItemDetail`.

### `POST /api/work-items/[id]/duplicate`
- Body: `{ "title": string, "copyDescription"?: boolean, "copyAc"?: boolean, "copyChecklists"?: boolean, "copyTags"?: boolean, "linkRelated"?: boolean }`.
- Rejects with `409 CONFLICT` if the source item's ART, Team, or Category is `archived` (new work items cannot be created under archived organizational/category records).
- Retains the same `projectId`, `teamId`, `categoryId`, and `featureId`, creating an unscheduled copy (`piId = null, sprintId = null, ownerId = null`, initial workflow state, `createdByDuplicate = true`, `mutationVersion = 0`) with new UUID and `WI-N` key, resetting copied AC, DoR and DoD items to `not_done`. For Bugs, `copyDescription: true` also copies Bug report fields (`environment`, `version`, `deviceOs`, `reproSteps`, `expectedResult`, `actualResult`, `severity`, `rootCauseType`, `rootCause`).
- Returns `201 Created` `WorkItemDetail`.

### `POST /api/work-items/[id]/undo-duplicate`
- Locks the copy `FOR UPDATE`. Verifies **all three** preconditions:
  1. `created_by_duplicate === true` (if `false`, returns `409 CONFLICT` `"Only items created by Duplicate can be undone"` so a normally created untouched item can never be deleted via Undo).
  2. Ordinary Delete eligibility (`hasCommitmentHistory(tx, id)` → `409`).
  3. `mutation_version === 0` (exact creation state — zero subsequent edits to the copy or any child table, including attach-then-detach of Tags or deletion of copied checklist/repro rows).
- App-level Tag merges (`POST /api/tags/[id]/merge`) and deletion of the original item (`related_source_item_id ON DELETE SET NULL`) intentionally do **not** increment `mutation_version` and therefore do **not** block Duplicate Undo or invalidate open Change Type / Move Team previews.
- If any precondition fails, returns `409 CONFLICT` leaving the work item intact.
- **Response `200 OK`**: `{ "undone": true, "id": "uuid", "workItemKey": "WI-6" }`.

---

## 5. Settings APIs (Work Item Templates & Universal Tags)

### Work Item Templates (`/api/settings/work-item-templates`)
- `GET /api/settings/work-item-templates?teamId=<uuid>` — Returns `{ team, templates: { full_story: { dor, dod }, light_story: { dod }, bug: { dor, dod } } }`.
- `POST /api/settings/work-item-templates` — Body `{ teamId, layoutKind, checklistKind, label }` (rejects `light_story` + `dor` with `400`). Returns `201`.
- `PUT /api/settings/work-item-templates` — Reorder `{ teamId, layoutKind, checklistKind, orderedIds: uuid[] }`. Returns `200`.
- `PATCH /api/settings/work-item-templates/[id]` — Edit `{ label }`. Returns `200`.
- `DELETE /api/settings/work-item-templates/[id]` — Delete template row (never mutates existing work items). Returns `200`.

### Universal Tags (`/api/tags`)
- `GET /api/tags?q=<search>` — Lists all Tags ordered alphabetically with derived `itemCount` (`COUNT(work_item_tags)`).
- `POST /api/tags` — Body `{ name }`; normalizes to lowercase hyphenated slug; `409 CONFLICT` on duplicate. Returns `201`.
- `PATCH /api/tags/[id]` — Rename `{ name }`; normalizes and enforces uniqueness (`409` on collision). Returns `200`.
- `POST /api/tags/[id]/merge` — Body `{ targetTagId: uuid }`; rejects self-merge (`400`); transactionally reassigns `work_item_tags` to `targetTagId` (`ON CONFLICT DO NOTHING` deduplication) and deletes source Tag. Intentionally does **not** increment `work_items.mutation_version` and does **not** invalidate open Change Type/Move previews or Duplicate Undo. Returns `200` `{ mergedInto, transferredCount, targetItemCount }`.
- `DELETE /api/tags/[id]` — Deletes unused Tag; returns `409 CONFLICT` if `itemCount > 0`.
