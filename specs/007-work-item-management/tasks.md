# Tasks: Work Item Management (F007)

**Branch**: `007-work-item-management` | **Date**: 2026-12-14  
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Data Model**: [data-model.md](./data-model.md) · **Contracts**: [contracts/api.md](./contracts/api.md)

## Conventions

- **Status legend**: `[x]` done · `[ ]` pending · `[~]` skipped
- **Parallel marker**: `[P]` indicates tasks touching distinct files with no shared edits that can run in parallel within the same phase
- **Phase dependencies**: `01 → 02 → 03 → 04 → 05 → 06 → 07 → 08` (every phase is additive and leaves the test suite, typecheck, and linter green)
- **Verification commands**: `npm run test:run` · `npm run lint` · `npm run format:check` · `npm run typecheck` · `npm run build` · `npm run test:visual` · `npm run test:e2e`

## Phase Summary

| Phase | Focus | Task IDs | User Stories |
|---|---|---|---|
| **Phase 01** | Pure Domain Rules, Zod Schemas, Workflow/Conversion/Checklist/Tag Logic & Unit Tests | `T001–T004` | `US1, US2, US3, US4, US5, US6` |
| **Phase 02** | Persistence Schema, Additive Migration `0009`, Workflow Seeding & Migration/Backup Tests | `T005–T008` | `US5, US8` |
| **Phase 03** | Application Services, F006/Upstream Delete Guards, HTTP API Routes & Persistence/Contract Tests | `T009–T015` | `US1, US2, US3, US4, US5, US6, US7, US8` |
| **Phase 04** | Settings UI — Work Item Templates & Universal Tags (Boards `7` & `7.7`) + F022 Glossary Updates | `T016–T019` | `US3, US4, US7` |
| **Phase 05** | Shared Work Item Detail View (`5w` / `5w-b` / `5w-l` / `5w-m`), Custom Pickers, Checklists, Discussion & History | `T020–T025` | `US1, US2, US3, US4, US7` |
| **Phase 06** | Two-Step Creation (`5.1`), Consequential Dialogs (`5w.1`), `/work-items` Lookup, `/projects` Links & Playwright Suites | `T026–T031` | `US1, US2, US5, US6, US7` |
| **Phase 07** | Release Prep (Version Sync `0.10.0`, Living Documentation & Full Quality Gates) | `T032–T035` | `US8` |
| **Phase 08** | Browser Smoke Test (Real-Browser Verification of Merge State) | `T036–T043` | `US1, US2, US3, US4, US5, US6, US7, US8` |

---

## Phase 01: Pure Domain Rules, Zod Schemas, Workflow/Conversion/Checklist/Tag Logic & Unit Tests

**Purpose**: Establish all authoritative, framework-free domain rules and Zod contracts under `src/domain/work-items/` with comprehensive Vitest unit coverage (`Constitution Principles III & V`) before touching persistence or UI.

- [x] **T001** `[P]` `[US1, US2, US5]` Create Work Item constants, canonical State/Workflow seeds, and layout derivation helpers
  - **Target files/components**: `src/domain/work-items/constants.ts`, `src/domain/work-items/layout.ts`
  - **Expected behavior**:
    - `constants.ts`: Define `WORK_ITEM_TYPES` (`'story' | 'bug'`), `WORK_ITEM_LAYOUTS` (`'full_story' | 'light_story' | 'bug'`), `APPROVED_STORY_POINTS` (`[0, 1, 2, 3, 5, 8, 13, 20]`), `COMMITMENT_TYPES` (`'committed' | 'stretch' | 'unplanned'`), `BUG_SEVERITIES` (`s1`–`s4` with labels, descriptions, and hex swatches), `BUG_ENVIRONMENTS` (`production | staging | qa | development`), `BUG_ROOT_CAUSE_TYPES` (8 fixed types + `"Not identified yet"` unset display helper), `STORY_REMOVED_REASONS` (4), `BUG_REMOVED_REASONS` (5), `CANONICAL_WORKFLOW_STATES` (10 v4.0 states with deterministic UUIDv4 seed IDs, slugs, names, `state_type`, and hex colours), and `CANONICAL_WORKFLOW_DEFINITIONS` (`Delivery` with target `Acceptance`, `Bug` with target `Verification`).
    - `layout.ts`: Export `deriveWorkItemTypeFromCategory(category)` (rejects `overhead`, maps `maintenance_bugs → 'bug'`, `feature | standard → 'story'`), `deriveWorkItemLayout(itemType, semanticRole)` (`full_story | light_story | bug`), and `getCloseActionLabel(layout, categoryShortLabel)` (`Close story`, `Close bug`, `Close <short label>`).
  - **Constraints**: Pure TypeScript only; zero React/Next/DB imports; never persist layout separately.
  - **Validation/test location**: `tests/unit/work-items-domain.test.ts` (`T004`).
  - **Out-of-scope files/components**: `src/persistence/`, `src/ui/`.

- [x] **T002** `[P]` `[US3, US4, US5, US6]` Create pure Checklist, Tag normalization, Workflow state-mapping, and Type-conversion helpers
  - **Target files/components**: `src/domain/work-items/checklists.ts`, `src/domain/work-items/tags.ts`, `src/domain/work-items/workflow-rules.ts`, `src/domain/work-items/conversion.ts`
  - **Expected behavior**:
    - `checklists.ts`: Implement `cycleChecklistStatus(status)` (`not_done → done → na → not_done`), `getVisibleChecklistKinds(layout)` (`['ac','dor','dod']` for Full Story, `['ac','dod']` for Light Story, `['dor','dod']` for Bug), `computeChecklistProgress(items)` (excludes `na`, returns `{ completed, applicable }` handling `0/0` cleanly), and `findIncompleteCloseItems(layout, items)` (inspects applicable `AC` + `DoD`, ignores `na` and hidden Light Story `dor`).
    - `tags.ts`: Implement `normalizeTagName(raw)` (trim, lowercase, whitespace/underscore runs → `-`, collapse hyphens, strip edges, reject any punctuation outside `[a-z0-9-]`, validate `^[a-z0-9]+(?:-[a-z0-9]+)*$`, 1–48 chars; e.g. `"  API   Migration "` → `api-migration`, `"High Priority!!"` → rejected).
    - `workflow-rules.ts`: Implement `resolveRecategorizedState(currentState, targetWorkflowStates)` per Handoff v4.0 §11.1 (retain if in target workflow → else first state of same `state_type` → else first state of target workflow) and `resolveReopenState(itemType, workflowStates)` (`Acceptance` for Story, `Verification` for Bug).
    - `conversion.ts`: Implement `buildChangeTypePreview(item, reproSteps, checklistItems, targetCategory, targetWorkflowStates)` returning `{ targetCategoryId, targetItemType, targetLayout, keptFields, droppedFields, stateMapping, confirmationToken }` where `droppedFields` includes actual content of non-empty incompatible fields (User Story text, AC labels/statuses, Bug environment/repro steps/expected/actual/severity/root cause, AND custom or non-`not_done` DoR/DoD checklist items with their statuses) plus a deterministic SHA-256 `confirmationToken` bound to `{ workItemId, mutationVersion, targetCategoryId, targetItemType, targetLayout, fromStateId, toStateId, droppedSnapshot }`, and `buildDroppedFieldsSnapshot(...)` for immutable History JSON.
  - **Constraints**: Pure functions only; deterministic output ordering.
  - **Validation/test location**: `tests/unit/work-items-domain.test.ts` (`T004`).
  - **Out-of-scope files/components**: `src/application/`, `src/persistence/`.

- [x] **T003** `[US1, US2, US3, US4, US5, US6]` Create strict Zod request/query schemas and read-model contracts
  - **Target files/components**: `src/domain/work-items/schemas.ts`, `src/domain/work-items/read-models.ts`, `src/domain/work-items/index.ts`
  - **Expected behavior**:
    - `schemas.ts`: Define strict Zod schemas matching `contracts/api.md` for `ListWorkItemsQuerySchema`, `CreateWorkItemSchema`, `UpdateWorkItemSchema`, `CreateChecklistItemSchema`, `UpdateChecklistItemSchema`, `CreateReproStepSchema`, `UpdateReproStepSchema`, `ReorderIdsSchema`, `CreateCommentSchema`, `AttachTagSchema`, `CloseWorkItemSchema`, `RemoveWorkItemSchema`, `RestoreWorkItemSchema`, `ChangeTypeSchema`, `MoveTeamSchema`, `DuplicateWorkItemSchema`, `ChecklistTemplateCreateSchema`, `ChecklistTemplateUpdateSchema`, `ChecklistTemplateReorderSchema`, `TagCreateSchema`, `TagRenameSchema`, and `TagMergeSchema`. Enforce real ISO calendar date validation for `targetDate` and approved SP values (`0, 1, 2, 3, 5, 8, 13, 20`).
    - `read-models.ts`: Define TypeScript read-model interfaces (`WorkItemSummary`, `WorkItemDetail`, `WorkItemAdvisoryWarning`, `WorkItemHistoryEntry`, `ChecklistGroupView`, `TeamTemplatesView`, `TagSummary`).
    - `index.ts`: Barrel exports for domain consumers.
  - **Constraints**: Strict object parsing (`.strict()` where appropriate); zero `any`; no `priority` field anywhere.
  - **Validation/test location**: `tests/unit/work-items-domain.test.ts` (`T004`).
  - **Out-of-scope files/components**: HTTP route adapters (`Phase 03`).

- [x] **T004** `[US1, US2, US3, US4, US5, US6]` Add comprehensive pure domain unit test suite
  - **Target files/components**: `tests/unit/work-items-domain.test.ts`
  - **Expected behavior**:
    - Test every invariant and boundary condition: layout derivation across all `semantic_role` values, overhead rejection, SP scale acceptance/rejection (`0, 1, 2, 3, 5, 8, 13, 20` vs `-1, 4, 7, 21, 1.5`), invalid ISO calendar dates (`2027-02-30`), Bug Severity/Environment/Root Cause validation and `"Not identified yet"` fallback, checklist cycling & progress math (including all-`N/A` `0/0` and hidden Light Story `dor` exclusion), Close incomplete detection, Tag normalization edge cases (whitespace, punctuation, empty string rejection, max length), Story vs Bug Removed reasons, v4.0 §11.1 state mapping (exact match, same-type fallback, first-state fallback), Reopen destinations (`Acceptance` / `Verification`), and `Story ↔ Bug` preview & snapshot generation (including `Full → Bug`, `Light → Bug` with hidden User Story/DoR, and `Bug → Full`).
  - **Constraints**: Pure Vitest tests; zero DB/browser dependencies.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Integration/E2E tests (`Phases 02, 03, 06`).

---

## Phase 02: Persistence Schema, Additive Migration `0009`, Workflow Seeding & Migration/Backup Tests

**Purpose**: Establish the Drizzle schema, additive SQL migration `0009_work_item_management.sql` (with journal & snapshot), workflow seed service, and verified `0008 → 0009` upgrade + `db:backup`/`db:restore` round-trip tests (`Constitution Principle IV`).

- [x] **T005** `[P]` `[US5, US8]` Add Drizzle schema modules for Workflows (`workflows.ts`), Work Items (`work-items.ts`), and `categories.workflowId`
  - **Target files/components**: `src/persistence/schema/workflows.ts`, `src/persistence/schema/work-items.ts`, `src/persistence/schema/categories.ts`, `src/persistence/schema/index.ts`
  - **Expected behavior**:
    - `workflows.ts`: Define `workflowStates`, `workflows`, and `workflowStateOrder` with all SQL `CHECK`s, FKs (`ON DELETE RESTRICT` on `workflow_states` refs; `ON DELETE CASCADE` on `workflows.train_id` and `workflow_state_order.workflow_id`), and unique indexes per `data-model.md §1`.
    - `work-items.ts`: Define `workItemKeySequences`, `workItems`, `workItemReproSteps`, `workItemChecklistTemplates`, `workItemChecklistItems`, `tags`, `workItemTags`, `workItemComments`, `workItemStateChanges`, `workItemTeamChanges`, and `workItemHistoryEvents` with every SQL `CHECK` (`work_items_removed_state_valid`, `work_items_sprint_requires_pi_and_owner`, `work_items_story_excludes_bug_fields`, `work_items_bug_excludes_story_fields`, Light Story `dor` template prohibition, Tag slug regex, `StateChange` removed checks) and FK policy per `data-model.md §§2–5`.
    - `categories.ts`: Add nullable `workflowId` referencing `workflows.id` (`ON DELETE RESTRICT`).
    - `index.ts`: Export `workflows` and `work-items` schemas.
  - **Constraints**: Keep all existing M0/F020/F021/F006 table definitions untouched aside from additive `categories.workflowId`.
  - **Validation/test location**: `npm run typecheck` and `tests/integration/work-item-migration-backup.test.ts` (`T008`).
  - **Out-of-scope files/components**: `PlanVersion`, `PICommitment`, `SprintCommitment`, `Actuals`, `Tasks`, `Dependencies`.

- [x] **T006** `[US5, US8]` Author additive migration `0009_work_item_management.sql`, Drizzle journal/snapshot, and `workflow-seed-service.ts` — *depends on `T005`*
  - **Target files/components**: `src/persistence/migrations/0009_work_item_management.sql`, `src/persistence/migrations/meta/_journal.json`, `src/persistence/migrations/meta/0009_snapshot.json`, `src/application/work-items/workflow-seed-service.ts`
  - **Expected behavior**:
    - `0009_work_item_management.sql`: Create all F007 tables, indexes, and constraints; alter `categories` to add `workflow_id`; seed the 10 canonical `workflow_states` rows; seed singleton `work_item_key_sequences ('global', 0)`; backfill per-ART `Delivery` and `Bug` workflows + `workflow_state_order` for every existing row in `trains` (active and archived); backfill `categories.workflow_id` for all existing `development` categories (`feature`/`standard` → ART Delivery, `maintenance_bugs` → ART Bug).
    - Update `meta/_journal.json` and add `meta/0009_snapshot.json` matching the generated Drizzle schema.
    - `workflow-seed-service.ts`: Implement `ensureDefaultWorkflowsForTrain(tx, trainId, actor)` (idempotent seeding of Delivery/Bug workflows for newly created ARTs) and `resolveDefaultWorkflowIdForCategory(tx, trainId, semanticRole)`.
  - **Constraints**: Zero data loss on upgrade from `0008_project_feature_registry`; idempotent seed helpers; no write APIs for `workflow_states` or `workflows`.
  - **Validation/test location**: `tests/integration/work-item-migration-backup.test.ts` (`T008`).
  - **Out-of-scope files/components**: Settings › Workflows UI (`F014`).

- [x] **T007** `[US5, US8]` Wire automatic workflow seeding into `createTrain`, `createCategory`, `applySampleCatalog`, and `updateCategory` — *depends on `T006`*
  - **Target files/components**: `src/application/organization/organization-service.ts`, `src/application/categories/category-service.ts`
  - **Expected behavior**:
    - In `organization-service.ts` (`createTrain`): call `ensureDefaultWorkflowsForTrain(tx, train.id, actor)` inside the ART-creation transaction.
    - In `category-service.ts` (`createCategory` and `applySampleCatalog`): when `kind === 'development'`, call `resolveDefaultWorkflowIdForCategory(tx, trainId, semanticRole)` and persist `workflowId` on every inserted development category.
    - In `category-service.ts` (`updateCategory`): when an *unreferenced* category changes `semanticRole` or `kind`, rebind `workflowId` (`null` if `overhead`, Delivery/Bug workflow if `development`); referenced-category `409` guard is added in `T012`.
  - **Constraints**: Preserve all existing F002/F003 behavior and tests; never break empty ART deletion (cascades seeded workflows when no categories/work items exist).
  - **Validation/test location**: Existing F002/F003 integration tests + `tests/integration/work-item-migration-backup.test.ts` (`T008`).
  - **Out-of-scope files/components**: F002/F003 UI components.

- [x] **T008** `[US8]` Add `0008 → 0009` upgrade migration and `db:backup`/`db:restore` round-trip integration tests — *depends on `T006, T007`*
  - **Target files/components**: `tests/integration/work-item-migration-backup.test.ts`, `tests/integration/registry-migration-backup.test.ts`, `tests/integration/settings-persistence.test.ts`
  - **Expected behavior**:
    - `work-item-migration-backup.test.ts`: Upgrade a populated `0008` database (with active/archived ARTs, Teams, Categories, Projects, Features, Estimate Revisions) to `0009`; verify 100% prior data preserved, 10 canonical `workflow_states` seeded, per-ART Delivery & Bug workflows backfilled, `categories.workflow_id` bound, `createTrain`/`createCategory`/`applySampleCatalog` auto-seeding works, and CLI `db:backup` → `db:restore` round-trips all F007 tables (work items, key sequence, repro steps, checklists, templates, Tags, comments, state/team changes, history snapshots), confirming point-in-time physical restore restores `work_item_key_sequences` to the snapshot counter so subsequent creation continues monotonically without colliding with restored items.
    - Update existing migration-tag assertions (`0008_project_feature_registry` → `0009_work_item_management`) where tests assert the latest applied migration tag.
  - **Constraints**: Use isolated temporary directories per test (`tests/support/backup-fixture.ts`).
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Browser E2E tests (`Phase 06`).

---

## Phase 03: Application Services, F006/Upstream Delete Guards, HTTP API Routes & Persistence/Contract Tests

**Purpose**: Implement all transactional application services, parent delete guards, local HTTP API routes per `contracts/api.md`, and real-PGlite service & API contract test suites (`Constitution Principles III, IV, V`).

- [x] **T009** `[P]` `[US3, US4]` Implement `checklist-template-service.ts` and `tag-service.ts`
  - **Target files/components**: `src/application/work-items/checklist-template-service.ts`, `src/application/work-items/tag-service.ts`
  - **Expected behavior**:
    - `checklist-template-service.ts`: `getTeamTemplates(teamId)`, `createTemplateItem(...)` (rejects `light_story` + `dor`), `updateTemplateItem(id, label)`, `reorderTemplateItems(...)`, `deleteTemplateItem(id)` — never mutates existing work items.
    - `tag-service.ts`: `listTags(q)` (with grouped `itemCount`), `createTag(name)` (normalized, `409` on duplicate), `renameTag(id, name)` (normalized, `409` on collision), `mergeTag(sourceId, targetId)` (transactional transfer with `ON CONFLICT DO NOTHING` deduplication + source delete, rejects self-merge; intentionally does NOT increment `work_items.mutation_version` so app-level Tag consolidation does not invalidate open previews or Duplicate Undo), `deleteTag(id)` (`409 CONFLICT` when `itemCount > 0`).
  - **Constraints**: Reuse `writeOrganization` conflict mapping and server-side local operator actor resolution.
  - **Validation/test location**: `tests/integration/work-item-service.test.ts` (`T014`).
  - **Out-of-scope files/components**: UI components (`Phase 04`).

- [x] **T010** `[US1, US2, US3, US4, US7]` Implement F021 actor resolver and core `work-item-service.ts` (Lookup, Detail, Create, In-Place Patch, Checklists, Repro Steps, Comments, Inline Tags)
  - **Target files/components**: `src/application/work-items/actor-resolver.ts`, `src/application/work-items/work-item-service.ts`
  - **Expected behavior**:
    - `actor-resolver.ts`: Implement `resolveWorkItemActor(db)` returning canonical `member:<memberId>` when `app_metadata['local_operator_member_id']` points to an active Member, falling back to `resolveActor()` (`AZUSA_ACTOR_ID` → `'local:sm'`) when unlinked, missing, or archived; also export `formatActorDisplay(actorId, memberMap)` resolving `member:<id>` to current `full_name` (reflecting renames, appending ` (Archived)` when archived, or `"Former member"` if absent) and `'local:sm'` to `"Local Scrum Master"`.
    - `listWorkItems(query)`: Filter by `q` (key/title), `trainId`, `teamId`, `projectId`, `featureId`, `itemType`, `stateId`, `includeRemoved` (default `false`), returning summaries and filter options.
    - `getWorkItemDetail(id)`: Full `WorkItemDetail` including `mutationVersion`, derived layout, `closeActionLabel`, advisory warnings (`featurePiMismatch`, `targetAfterMilestone`), workflow states, visible checklists with progress counts (hiding Light Story `dor`), repro steps, Tags, chronological comments (with resolved actor display names), newest-first History (with resolved actor display names and `payloadJson`), `canDelete`, and ART/Team-scoped picker options (including `(Archived)` / `(Transferred)` indicators for existing archived/transferred references).
    - `createWorkItem(input)`: Transactional — validates active ART (`project.train_id` active; `projects`/`features` have no `record_status`), active `teamId`, active `categoryId` (`development` only), optional `featureId` (matching Project & Team), optional `ownerId` (active Member currently assigned to `teamId` as of server-local today; `400` if not currently assigned, `409` if archived), Sprint → PI derivation & required Owner, SP scale, `commitmentType` (`committed | stretch`), atomic `WI-N` sequence increment, `mutation_version = 0`, copies Team `work_item_checklist_templates` (`source = 'template'`), inserts repro steps / AC / Tags, writes initial `StateChange` + `created` History event.
    - `updateWorkItem(id, patch)`: Transactional (`SELECT ... FOR UPDATE`, increments `mutation_version`, field-level last-write-wins with merged-state validation) — validates same ART & same `itemType` (rejects `Story ↔ Bug` and Team moves), enforces dependent-field rules (`projectId` vs `featureId`, `piId` vs `sprintId`, `ownerId: null` while `sprintId` set → `400`; `sprintId: null` keeps `piId`), validates `ownerId` current Team membership (`as of server-local today`) only when assigning/changing `ownerId` (allowing unrelated edits when an existing Owner later transferred Teams via an F002 effective-dated move or was archived), enforces unified lifecycle policy (`stateId` → `Closed` returns `400`; leaving `Closed` returns `400`; state change on `Removed` returns `409`), preserves hidden `user_story_*` and `dor` on `Full ↔ Light` Story recategorization (and if a Light-born Story with zero `dor` rows moves to Full Story, copies the Team's Full Story `dor` template rows and logs it in History), allows unrelated edits when an existing parent is archived while rejecting reassignment to a different archived record, and records structured `StateChange` and History events.
    - Sub-resource mutations (`addChecklistItem`, `updateChecklistItem`, `deleteChecklistItem`, `addReproStep`, `updateReproStep`, `reorderReproSteps`, `deleteReproStep`, `addComment`, `attachTag`, `detachTag`): EVERY sub-resource mutation acquires `SELECT ... FOR UPDATE` on the parent `work_items` row in the same transaction and atomically increments `work_items.mutation_version` (`+ 1`) + updates `updated_at`/`updated_by`, so child writes (including attach-then-detach or deleting a copied child) deterministically invalidate stale Change Type/Move previews and Duplicate Undo.
  - **Constraints**: Never accept actor from client; never fabricate commitment values; enforce all invariants server-side.
  - **Validation/test location**: `tests/integration/work-item-service.test.ts` (`T014`).
  - **Out-of-scope files/components**: Lifecycle & consequential actions (`T011`).

- [x] **T011** `[US5, US6, US7]` Implement `work-item-lifecycle-service.ts` (Close, Reopen, Remove, Restore, Delete, Change Type, Move Team, Duplicate, Conditional Undo) — *depends on `T010`*
  - **Target files/components**: `src/application/work-items/work-item-lifecycle-service.ts`
  - **Expected behavior**:
    - Acquire `SELECT ... FOR UPDATE` on `work_items` inside every transaction so concurrent lifecycle/consequential actions serialize deterministically.
    - `closeWorkItem(id, { force })`: Rejects `Removed` or already-`Closed` (`409`); checks applicable `AC` + `DoD` for `not_done` (`na` excluded); returns `{ requiresConfirmation: true, incompleteItems }` unless `force === true`; transitions to workflow `Closed`, writes `StateChange` + History.
    - `reopenWorkItem(id)`: Validates currently `Closed` and not `Removed` (`409`); transitions Story → `Acceptance` and Bug → `Verification`; writes `StateChange` + History.
    - `removeWorkItem(id, { reason, note })`: Rejects already-`Removed` (`409`); validates type-specific reason; sets `is_removed = true`, `state_id = null`, `removed_reason`, `removed_note`; writes `StateChange` (`to_is_removed = true`) + History.
    - `restoreWorkItem(id, { stateId })`: Validates `is_removed = true` (`409`) and target state is in workflow and not `Closed` (`400`); restores `is_removed = false`, clears `removed_reason`/`removed_note`, writes `StateChange` (`from_is_removed = true`) + History.
    - `deleteWorkItem(id, { hasCommitmentHistory? })`: Checks extensible commitment-participation guard (`409 CONFLICT` if committed), permanently deletes work item cascading owned children while keeping `work_item_key_sequences` untouched.
    - `changeWorkItemType(id, { targetCategoryId, preview, confirmationToken })`: Rejects `Removed` items (`409`). Preview returns target category/layout, kept fields, actual dropped content (including custom/modified DoR/DoD items and statuses), v4.0 §11.1 state mapping, and SHA-256 `confirmationToken` bound to `{ workItemId, mutationVersion, targetCategoryId, targetItemType, targetLayout, fromStateId, toStateId, droppedSnapshot }`; execution verifies `confirmationToken` for the requested `targetCategoryId` under `FOR UPDATE` (`409` on intervening parent/child edits or mismatched destination), writes immutable JSON dropped-content snapshot in `work_item_history_events`, clears incompatible active fields/repro/AC, resets `dor`/`dod` to target Team templates, updates `item_type`/`category_id`/`state_id`, increments `mutation_version`, and writes `StateChange`.
    - `moveWorkItemTeam(id, input)`: Verifies `expectedMutationVersion` under `FOR UPDATE` (`409` if intervening edits changed the reviewed assignment); transactional same-ART (preserves existing Project/Category even if category was later archived; clears Feature/Owner/PI/Sprint/Milestone) and cross-ART (requires active destination ART/Team, existing destination Project in that ART, active type-compatible Category, blocking with `409` if unavailable; clears Feature/Owner/PI/Sprint/Milestone; preserves `Removed` state/reason if `is_removed = true` or maps state per §11.1 otherwise) move, incrementing `mutation_version`, preserving `id`/`WI-N`/checklists/Tags/comments/history and writing `work_item_team_changes` (with immutable `cleared_feature_key`/`cleared_feature_name` snapshot) + History.
    - `duplicateWorkItem(id, options)`: Rejects with `409 CONFLICT` if source ART, Team, or Category is `archived`; retains `projectId`, `teamId`, `categoryId`, and `featureId`, creates unscheduled copy (`piId = null, sprintId = null, ownerId = null`, initial state, `created_by_duplicate = true`, `mutation_version = 0`) with fresh UUID + atomic `WI-N`, copying selected options (for Bugs, `copyDescription` copies Bug report fields; `DoR`/`DoD` reset to `not_done`), zero inherited commitments.
    - `undoDuplicateWorkItem(id)`: Locks copy `FOR UPDATE`, verifies `created_by_duplicate === true` (`409` for normally created untouched items), ordinary Delete eligibility (`hasCommitmentHistory(tx, id)` → `409`), AND `mutation_version === 0` (exact creation state — zero subsequent direct parent or child writes, including attach-then-detach or deleting a copied child; app-level Tag merges and original-item deletion via `related_source_item_id ON DELETE SET NULL` do not increment `mutation_version` and do not block Undo; `409 CONFLICT` otherwise, leaving the item intact).
  - **Constraints**: All consequential mutations run in a single DB transaction; never rewrite commitment snapshots.
  - **Validation/test location**: `tests/integration/work-item-service.test.ts` (`T014`).
  - **Out-of-scope files/components**: HTTP route handlers (`T013`).

- [x] **T012** `[P]` `[US8]` Add work-item/history delete guards and parent-mutation reconciliation to F006 Registry and F002/F003/F005 services
  - **Target files/components**: `src/application/registry/registry-service.ts`, `src/application/organization/organization-service.ts`, `src/application/organization/cadence-service.ts`, `src/application/categories/category-service.ts`, `src/application/calendar/calendar-service.ts`
  - **Expected behavior**:
    - `registry-service.ts`:
      - `deleteProject`: count both `work_items` and `work_item_team_changes` (`from_project_id` / `to_project_id`) and throw `ConflictError` (`409`) with a clear message.
      - `deleteFeature`: count `work_items` (including `Removed` items) and throw `ConflictError` (`409`) with a clear message.
      - `moveProjectFeatures` and `updateFeature` (when `projectId` changes): in the same transaction, update `work_items.project_id` for all work items referencing the moved Feature(s) and append a `planning_changed` History event on each affected work item.
      - `updateFeature` (when `owningTeamId` changes): reject with `409 CONFLICT` while any work item references the Feature.
    - `category-service.ts`:
      - `updateCategory`: reject with `409 CONFLICT` if `semanticRole` or `kind` changes while any work item references the category.
      - `deleteCategory`: add explicit `$count(workItems)` guard (`409`).
    - `organization-service.ts` (`deleteTrain`, `deleteTeam`, `deleteMember`), `cadence-service.ts` (`deletePi`, `deleteIteration`), `calendar-service.ts` (`deleteMilestone`): Add explicit `$count(workItems)` (and `$count(workItemTeamChanges)` on `deleteTrain`/`deleteTeam`) guards returning clear `409 CONFLICT` messages before delete.
  - **Constraints**: Preserve all existing behavior when zero work items or team-change records reference the entity.
  - **Validation/test location**: `tests/integration/work-item-service.test.ts` (`T014`) + existing F002–F006 integration suites.
  - **Out-of-scope files/components**: UI delete dialogs outside F007.

- [x] **T013** `[US1, US2, US3, US4, US5, US6, US7]` Create local HTTP API route handlers matching `contracts/api.md` — *depends on `T009, T010, T011`*
  - **Target files/components**:
    - `src/app/api/work-items/route.ts` (`GET`, `POST`)
    - `src/app/api/work-items/[id]/route.ts` (`GET`, `PATCH`, `DELETE`)
    - `src/app/api/work-items/[id]/checklists/route.ts` (`POST`) & `src/app/api/work-items/[id]/checklists/[itemId]/route.ts` (`PATCH`, `DELETE`)
    - `src/app/api/work-items/[id]/repro-steps/route.ts` (`POST`, `PUT`) & `src/app/api/work-items/[id]/repro-steps/[stepId]/route.ts` (`PATCH`, `DELETE`)
    - `src/app/api/work-items/[id]/comments/route.ts` (`POST`)
    - `src/app/api/work-items/[id]/tags/route.ts` (`POST`) & `src/app/api/work-items/[id]/tags/[tagId]/route.ts` (`DELETE`)
    - `src/app/api/work-items/[id]/close/route.ts`, `reopen/route.ts`, `remove/route.ts`, `restore/route.ts`, `change-type/route.ts`, `move-team/route.ts`, `duplicate/route.ts`, `undo-duplicate/route.ts` (`POST`)
    - `src/app/api/settings/work-item-templates/route.ts` (`GET`, `POST`, `PUT`) & `src/app/api/settings/work-item-templates/[id]/route.ts` (`PATCH`, `DELETE`)
    - `src/app/api/tags/route.ts` (`GET`, `POST`), `src/app/api/tags/[id]/route.ts` (`PATCH`, `DELETE`), `src/app/api/tags/[id]/merge/route.ts` (`POST`)
  - **Expected behavior**:
    - Adapt all routes cleanly using `src/app/api/organization/http.ts` (`readQuery`, `readBody`, `readId`, `organizationDb`, `organizationResponse`, `Cache-Control: no-store`) and `resolveWorkItemActor(db)` for F021 operator attribution.
  - **Constraints**: Thin HTTP adapters only; zero business logic in route files.
  - **Validation/test location**: `tests/integration/work-item-api.test.ts` (`T015`).
  - **Out-of-scope files/components**: UI components (`Phases 04–06`).

- [x] **T014** `[US1–US8]` Add real-PGlite Work Item service integration test suite — *depends on `T009–T012`*
  - **Target files/components**: `tests/integration/work-item-service.test.ts`
  - **Expected behavior**:
    - Test all service invariants with deterministic fixtures: Full Story / Light Story / Bug creation, concurrent `WI-N` creation with zero duplicates, concurrent Move/Change Type/child-edit serialization (`FOR UPDATE`), key non-reuse after delete, cross-ART/cross-Team/Feature/overhead/Team-assigned-Owner/Sprint-Owner validation, effective-dated Member transfer out of Team allowing unrelated edits on scheduled item while rejecting reassignment to a non-Team Member, dependent `PATCH` rules (`projectId`/`featureId`, `piId`/`sprintId`, `sprintId: null` keeping `piId`, `ownerId: null` with Sprint), `PATCH` lifecycle bypass rejections (`Closed`/`Removed`), Feature/PI mismatch & Milestone advisory warnings, archived parent readability vs reassignment block, SP sizing & Bug Root Cause edits in any state, checklist cycling/template-copy isolation/template delete block, Light-born Story → Full Story DoR template copy, Tag CRUD/normalization (rejecting punctuation)/merge deduplication/in-use delete block, Discussion persistence across category/type/Team moves, Close advisory/force/repeated-Close `409`/Reopen/Removed/repeated-Remove `409`/Restore/Delete (including commitment-guard `409`), Full↔Light hidden field preservation, `Story ↔ Bug` preview content + destination-bound `confirmationToken` (preview target A then submit target B → `409`; child edit racing Change Type → `409`) + Removed `409` + read-only History snapshot (with custom/modified DoR/DoD), same-ART & cross-ART Move Team (including `expectedMutationVersion` `409` after intervening `PATCH` of Owner/Feature/Milestone/Sprint, missing Project/Category blocks, Removed item move, deleting former Project/Team blocked with clear `409` via `TeamChange`, deleting former cleared Feature succeeding while immutable key/name snapshot survives), Duplicate (including Bug report fields + rejecting archived source ART/Team/Category with `409`) + conditional Undo (deleting unedited copy; returning `409` on normally created untouched item with `created_by_duplicate = false`, parent edit, tag attach-then-detach, copied child deletion, or commitment-guard block; confirming app-level Tag merge and deleting the original source item do NOT increment `mutation_version` and do NOT block Undo or invalidate open previews), F006 `moveProjectFeatures` & `updateFeature` reconciliation/guards, F003 `applySampleCatalog` & `updateCategory` guards, and F021 linked (`member:<id>`) vs unlinked (`local:sm`) actor storage and presentation after Member rename and archival.
  - **Constraints**: Real PGlite instance per test suite; deterministic cleanup.
  - **Validation/test location**: `npm run test:run` exits `0`.
  - **Out-of-scope files/components**: Browser E2E tests (`Phase 06`).

- [x] **T015** `[US1–US7]` Add HTTP API contract integration test suite — *depends on `T013`*
  - **Target files/components**: `tests/integration/work-item-api.test.ts`
  - **Expected behavior**:
    - Verify `200`, `201`, `400 VALIDATION_ERROR`, `404 NOT_FOUND`, `409 CONFLICT`, `503 DB_UNAVAILABLE`, `500 INTERNAL_ERROR` envelope parity, `Cache-Control: no-store`, and linked vs unlinked F021 actor attribution across `/api/work-items/**`, `/api/settings/work-item-templates/**`, and `/api/tags/**`.
  - **Constraints**: Real route handler invocations against isolated PGlite DB.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Browser UI tests (`Phase 06`).

---

## Phase 04: Settings UI — Work Item Templates & Universal Tags (Boards `7` & `7.7`) + F022 Glossary Updates

**Purpose**: Activate both F007 Settings navigation sections (`Work item templates` and `Tags`) matching Boards `7` and `7.7`, and update F022 Glossary destinations and terminology for newly implemented F007 screens.

- [x] **T016** `[P]` `[US3, US4]` Activate `Work item templates` and `Tags` in Settings navigation config
  - **Target files/components**: `src/domain/settings/nav.ts`
  - **Expected behavior**:
    - Enable **Work item templates** (`href: '/settings/team/work-item-templates'`, `disabled: false`) under `Team settings` and **Tags** (`href: '/settings/app/tags'`, `disabled: false`) under `App settings`. Keep `Workflows`, `Flags and thresholds`, and `Iteration board` disabled for F014/F016.
  - **Constraints**: Do not alter `src/ui/shell/nav-config.ts`.
  - **Validation/test location**: `npm run typecheck` and `tests/e2e/work-items.spec.ts` (`T031`).
  - **Out-of-scope files/components**: `src/ui/shell/nav-config.ts`.

- [x] **T017** `[US7]` Promote F007 Settings destinations in F022 Glossary registry and verify required Glossary term IDs — *depends on `T018, T019`*
  - **Target files/components**: `src/domain/glossary/destinations.ts`, `src/domain/glossary/data/glossary-data.json`, `tests/unit/glossary-integrity.test.ts`
  - **Expected behavior**:
    - Promote `settings-work-item-templates` (`/settings/team/work-item-templates`) and `settings-tags` (`/settings/app/tags`) to `implemented: true` in `destinations.ts` now that `T018` and `T019` exist on disk (keeping `work-item` and `work-item-bug` deferred until `T028` creates `src/app/work-items/page.tsx` so Phase 04 passes `glossary-integrity.test.ts` cleanly).
    - Verify all 8 required Brief §11.2 terms (`story`, `bug`, `story-point` — reusing the existing canonical ID without adding a duplicate — `definition-of-ready`, `definition-of-done`, `removed`, `severity`, `root-cause`) exist in `glossary-data.json` and update any missing F007 wording cleanly.
    - Update `tests/unit/glossary-integrity.test.ts` for the newly implemented Settings destinations.
  - **Constraints**: Zero `EE`/`EEv1`/`EEv2` terms; zero duplicate `story-points` entry; zero broken destination links.
  - **Validation/test location**: `tests/unit/glossary-integrity.test.ts` passes (`npm run test:run` green at Phase 04 exit).
  - **Out-of-scope files/components**: `src/ui/glossary/GlossaryTerm.tsx`.

- [x] **T018** `[US3]` Implement **Settings → Team settings → Work item templates** page and modals (Board `7`) — *depends on `T013, T016`*
  - **Target files/components**: `src/app/settings/team/work-item-templates/page.tsx`, `src/ui/settings/WorkItemTemplatesSection.tsx`, `src/ui/settings/settings-detail.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/Settings.dc.html#work-item-templates` and `screenshots/07-settings-h-work-item-templates.png` — F020 `ART › [Team ▾]` scope breadcrumb, underline tabs **Full story · Light story · Bug**, side-by-side **Definition of Ready** and **Definition of Done** cards (with F022 `<GlossaryTerm>` on DoR/DoD headings), Light story amber note explaining no DoR and no User Story statement, grey info box beneath lists explaining template-copy isolation, modal-driven Add/Edit/Delete and reorder controls, `#FDECEA` error box, and toast feedback.
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: Full story tab, Light story tab (DoD only + amber note), Bug tab, Add/Edit/Delete template item modals, empty template state.
    - **Translation note**: Reuse F020 `SettingsShell`, `SettingsHeading`, `settings-detail.module.css`, and `MutationDialog`; lift tab/card/info-box spacing and tokens from `Settings.dc.html`.
    - **Provenance**: lifted from prototype CSS (`Settings.dc.html`); responsive 1-column stack at `<= 900px` recreated manually for Principle VII.
    - **Done when**: Tier 1 (`test:visual` geometry) green at `1440px`, `1024px`, `768px` AND Tier 2 screenshots reviewed against `07-settings-h-work-item-templates.png`.
  - **Constraints**: Modal-driven editing consistent with F020 Settings; never mutate existing work items when editing templates.
  - **Validation/test location**: `tests/visual/work-items.spec.ts` (`T030`) & `tests/e2e/work-items.spec.ts` (`T031`).
  - **Out-of-scope files/components**: Acceptance Criteria templates (AC is item-specific).

- [x] **T019** `[US4]` Implement **Settings → App settings → Tags** page and Tag dialogs (Boards `7` & `7.7`) — *depends on `T013, T016`*
  - **Target files/components**: `src/app/settings/app/tags/page.tsx`, `src/ui/settings/TagsSection.tsx`, `src/ui/settings/settings-detail.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/Settings.dc.html#tags`, `prototype/SettingsTagDialogs.dc.html`, `screenshots/07-settings-j-tags.png`, and `screenshots/07.7-settings-tags-dialogs.png` — search input + ink `+ Tag` button above table (`Tag · Items · ⋯`), row `⋯` menu (**Rename**, **Merge into another tag**, **Delete** disabled with explanatory note when `itemCount > 0`), and New / Rename / Merge (red destructive confirm) / Delete (red confirm) modals with `#FDECEA` error box and normalized preview.
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: populated table, search filtered, New Tag modal, Rename modal, Merge modal, Delete blocked vs allowed modal.
    - **Translation note**: Reuse F020 `SettingsShell` and `MutationDialog`; lift table, pill, and dialog layout from `Settings.dc.html` & `SettingsTagDialogs.dc.html`.
    - **Provenance**: lifted from prototype CSS (`Settings.dc.html` / `SettingsTagDialogs.dc.html`).
    - **Done when**: Tier 1 (`test:visual` geometry) green at `1440px`, `1024px`, `768px` AND Tier 2 screenshots reviewed against `07-settings-j-tags.png` and `07.7-settings-tags-dialogs.png`.
  - **Constraints**: Universal app scope (no ART/Team picker); red destructive confirm on Merge and Delete (`DESIGN.md` "Red Means Gone").
  - **Validation/test location**: `tests/visual/work-items.spec.ts` (`T030`) & `tests/e2e/work-items.spec.ts` (`T031`).
  - **Out-of-scope files/components**: Tag hierarchies or taxonomy editors.

---

## Phase 05: Shared Work Item Detail View (`5w` / `5w-b` / `5w-l` / `5w-m`), Custom Pickers, Checklists, Discussion & History

**Purpose**: Build the reusable custom picker and single shared `WorkItemDetailView` supporting all three derived layouts (**Full Story**, **Light Story**, **Bug**) rendered identically in `/work-items/[id]` and `WorkItemModal` (`5w-m`).

- [x] **T020** `[P]` `[US2]` Extend F006's existing `WorkItemSelect` and `WorkItemDatePicker` into shared custom pickers (no native `<select>` on Work Item views)
  - **Target files/components**: `src/ui/registry/WorkItemPickers.tsx`, `src/ui/work-items/work-items.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `docs/azusa-work-item-view.md#Pickers` and `prototype/WorkItem.dc.html` — extend F006's existing `WorkItemSelect` and `WorkItemDatePicker` in `src/ui/registry/WorkItemPickers.tsx` (rather than building a redundant second picker) to support optional grouped headers (e.g. Sprints grouped by PI with muted dates), avatar/dot/swatch/sub-label rows, dialog-aware portal clamping when inside `<dialog>`, header borderless variant and Planning-column `1px` bordered field variant, Persimmon Tint `#FCEFE2` + check on current value, and one-open-at-a-time behavior while keeping all existing F006 `/projects` callers 100% compatible.
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: closed, open, grouped Sprint picker, keyboard `ArrowDown`/`ArrowUp`/`Enter`/`Escape`, inside modal `<dialog>`.
    - **Translation note**: Reuse `WorkItemSelect` / `WorkItemDatePicker` + `RegistryMenu` foundation; lift any additional Work Item row styles from `WorkItem.dc.html`.
    - **Provenance**: lifted from prototype CSS (`WorkItem.dc.html` & existing `registry.module.css`); ARIA listbox/portal clamping `recreated manually` for Principle VII.
    - **Done when**: Tier 1 (`test:visual` geometry) green AND existing F006 visual/E2E tests + keyboard/axe checks pass.
  - **Constraints**: Zero native `<select>` elements on the Work Item view; `:focus-visible` `2px #A65307` outline; zero regressions in F006 `/projects`.
  - **Validation/test location**: `tests/visual/work-items.spec.ts` (`T030`), `tests/e2e/work-items.spec.ts` (`T031`), and existing `tests/e2e/project-feature-registry.spec.ts`.
  - **Out-of-scope files/components**: Legacy Settings/Capacity native selects.

- [x] **T021** `[P]` `[US3, US4, US7]` Build `ChecklistTabs`, `ReproStepsEditor`, `DiscussionPanel`, and `HistoryTimeline` subcomponents
  - **Target files/components**: `src/ui/work-items/ChecklistTabs.tsx`, `src/ui/work-items/ReproStepsEditor.tsx`, `src/ui/work-items/DiscussionPanel.tsx`, `src/ui/work-items/HistoryTimeline.tsx`, `src/ui/work-items/work-items.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/WorkItem.dc.html` (checklists, discussion, history) and `prototype/WorkItemBug.dc.html` (numbered repro steps):
      - `ChecklistTabs`: Underline tabs (`AC · DoR · DoD` per derived layout) with `<GlossaryTerm>` on DoR/DoD, muted `<done>/<applicable>` counts (excluding `N/A`), three-state checkbox (empty / green ✓ / grey dash + struck text + `N/A`), no delete button on `source === 'template'` items, edit/delete on `source === 'custom'` items, and orange `+ Add item` revealing inline input.
      - `ReproStepsEditor`: Numbered mono badges in beige circles, step count, edit/remove/move-up/move-down controls, and `+ Add step` showing dashed next number + input.
      - `DiscussionPanel`: Chronological comments with avatar/author name (F021 local operator) and timestamp, plus composer.
      - `HistoryTimeline`: Newest-first event list with timestamp, actor, summary, and expandable read-only dropped-fields snapshot card on `type_changed` events (`A5`).
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: mixed checklist statuses (`Not done`/`Done`/`N/A`), all-`N/A` `0/0`, repro step reorder, populated comments, expanded `type_changed` snapshot.
    - **Translation note**: Lift styling, spacing, badges, and strike-through tokens from `WorkItem.dc.html` & `WorkItemBug.dc.html`.
    - **Provenance**: lifted from prototype CSS (`WorkItem.dc.html`, `WorkItemBug.dc.html`).
    - **Done when**: Tier 1 (`test:visual` geometry) green AND Tier 2 screenshots reviewed against `05w-work-item-page.png` and `05w-b-work-item-bug.png`.
  - **Constraints**: Template items must never show a delete control; History snapshots must be strictly read-only.
  - **Validation/test location**: `tests/visual/work-items.spec.ts` (`T030`) & `tests/e2e/work-items.spec.ts` (`T031`).
  - **Out-of-scope files/components**: Tasks composer (`F013`), real-time notifications.

- [x] **T022** `[US1, US2, US7]` Build shared `WorkItemDetailView` — Header, Status Strip, Universal Tags & Right-Hand Planning Column (`5w`) — *depends on `T020, T021`*
  - **Target files/components**: `src/ui/work-items/WorkItemDetailView.tsx`, `src/ui/work-items/work-items.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/WorkItem.dc.html` (`screenshots/05w-work-item-page.png`) — white card (`16px` radius, no inner cards), 4px category colour bar spanning mono `WI-N` eyebrow (`D1`) + inline-editable Title, primary ink Close/Reopen button (hidden while `Removed`), `40px` washi icon action buttons (`Copy link`, `⋯` menu containing `Move to another team`, `Change type`, `Duplicate`, `Remove…`, `Delete` — `Follow` omitted per `D2`, `Delete` disabled with note when blocked), status strip (`State · [Severity for Bug] · Owner · Size · Sprint · Commitment [Committed | Stretch] · Flags`), universal `TAGS:` row with pills (`✕`) and inline `+ Tag`, `Details | History` underline tabs, and 2/3 – 1/3 split with vertical hairline. State picker routes selecting `Closed` through `/close` (triggering advisory), leaving `Closed` through `/reopen` or `/remove`, and selecting a state while `Removed` through `/restore`.
    - Right column: **Planning** (`Project`, **Team** [editable picker in create mode; read-only afterwards since transfers go through Move to another team], `Feature`, `Category`, `PI`, `Sprint`, `Target date`, `Milestone`, conditional `Stretch reason` when Stretch — never duplicating Size/Commitment), advisory amber warnings (`Feature/PI mismatch`, `Target after Milestone`), read-only unavailable states for **Commitment trail** (`F012–F015`, never `0 SP`) and **Dependencies** (`F010`) per `D3`, **Status** (`Blocked` switch + reason, status line, Created/Reported & Updated footer).
    - Attach F022 `<GlossaryTerm>` triggers (zero `ⓘ` icons) for **Story** (`story`), **Bug** (`bug`), **Story Points** (`story-point`), **Definition of Ready** (`definition-of-ready`), **Definition of Done** (`definition-of-done`), **Removed** (`removed`), **Severity** (`severity`), and **Root Cause** (`root-cause`).
    - **Breakpoints/checkpoints**: `1440px` (2/3–1/3 split), `1024px`, `768px` (single-column stack); states: Full Story, Blocked on, Stretch reason visible, Feature/PI mismatch warning, Removed banner, History tab.
    - **Translation note**: Lift layout, tokens, spacing, and typography from `WorkItem.dc.html` (reusing `WorkItemModalLayout` patterns where clean); implement `D1–D3` explicitly.
    - **Provenance**: lifted from prototype CSS (`WorkItem.dc.html`); read-only future-section unavailable states (`D3`) and responsive `< 900px` stack recreated manually.
    - **Done when**: Tier 1 (`test:visual` geometry) green at `1440px`, `1024px`, `768px` AND Tier 2 screenshots reviewed against `05w-work-item-page.png`.
  - **Constraints**: Single shared component for Page, Modal, and Create-step-2; no duplicated Size/Commitment in Planning column.
  - **Validation/test location**: `tests/visual/work-items.spec.ts` (`T030`) & `tests/e2e/work-items.spec.ts` (`T031`).
  - **Out-of-scope files/components**: Tasks creation (`F013`), Dependency creation (`F010`), Follow (`D2`).

- [x] **T023** `[US1, US2]` Implement Full Story, Light Story (`5w-l`), and Bug (`5w-b`) Main-Column Layouts inside `WorkItemDetailView` — *depends on `T022`*
  - **Target files/components**: `src/ui/work-items/WorkItemDetailView.tsx`, `src/ui/work-items/work-items.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/WorkItem.dc.html` (Full Story: 3-line User Story read view with `✎ Edit` toggling `As a / I want to / So that` fields → Description → `AC · DoR · DoD` → read-only Tasks placeholder → Discussion), `prototype/WorkItemLite.dc.html` (`screenshots/05w-l-work-item-light.png`: Description → `AC · DoD` → Tasks placeholder → Discussion, no User Story, no DoR, category-named Close button), and `prototype/WorkItemBug.dc.html` (`screenshots/05w-b-work-item-bug.png`: Environment key/value block with `✎ Edit` → `ReproStepsEditor` → side-by-side Expected [green bar] | Actual [red bar] → **Root Cause** [purple bar, always-editable Type picker defaulting to `"Not identified yet"` + optional Cause text editable in any state] → Description → `DoR · DoD` [no AC] → Tasks placeholder → Discussion).
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px` across all 3 layouts (read & edit modes).
    - **Translation note**: Lift section headers, left-accent bars (green/red/purple), and spacing directly from `WorkItem.dc.html`, `WorkItemLite.dc.html`, and `WorkItemBug.dc.html`.
    - **Provenance**: lifted from prototype CSS (`WorkItem.dc.html`, `WorkItemLite.dc.html`, `WorkItemBug.dc.html`).
    - **Done when**: Tier 1 (`test:visual` geometry) green AND Tier 2 screenshots reviewed against `05w-work-item-page.png`, `05w-l-work-item-light.png`, and `05w-b-work-item-bug.png`.
  - **Constraints**: Layout derived strictly from `detail.layout`; zero separate layout toggle.
  - **Validation/test location**: `tests/visual/work-items.spec.ts` (`T030`) & `tests/e2e/work-items.spec.ts` (`T031`).
  - **Out-of-scope files/components**: Consequential dialogs (`Phase 06`).

- [x] **T024** `[P]` `[US2]` Create canonical `/work-items/[id]` full-page route (`5w`) — *depends on `T023`*
  - **Target files/components**: `src/app/work-items/[id]/page.tsx`, `src/ui/work-items/WorkItemPageClient.tsx`
  - **Expected behavior**:
    - Deep-linkable, shareable route inside `AppShell` displaying `ART › Team` breadcrumb, loading `WorkItemDetailView` in full-page mode, handling `404` cleanly with a `"Work item not found"` state linking to `/work-items`, and refreshing/updating browser title (`<WI-N> · Azusa`).
  - **Constraints**: Uses the exact same `WorkItemDetailView` component as `WorkItemModal`.
  - **Validation/test location**: `tests/e2e/work-items.spec.ts` (`T031`).
  - **Out-of-scope files/components**: Primary navigation menu (`src/ui/shell/nav-config.ts`).

- [x] **T025** `[P]` `[US2]` Create shared `WorkItemModal` container (`5w-m`) — *depends on `T023`*
  - **Target files/components**: `src/ui/work-items/WorkItemModal.tsx`, `src/ui/work-items/work-items.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/WorkItemModal.dc.html` and `screenshots/05w-m-work-item-modal.png` — native `<dialog>` (`max-width: 1180px`, `max-height: 860px`, `16px` radius) over dimmed source view, fixed header block with **Open as page** (`expand` icon → `/work-items/[id]`), **Copy link**, `⋯`, divider, and **Close** (`✕`), internally scrolling body, and `Escape` / backdrop close while preserving background page state (and respecting F022 GlossaryCard capture-phase `Escape`).
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: Full Story modal, Bug modal, Light Story modal, Glossary card open inside modal.
    - **Translation note**: Lift modal dimensions, padding, scroll behavior, and header-action bar from `WorkItemModal.dc.html`.
    - **Provenance**: lifted from prototype CSS (`WorkItemModal.dc.html`).
    - **Done when**: Tier 1 (`test:visual` geometry) green AND Tier 2 screenshots reviewed against `05w-m-work-item-modal.png`.
  - **Constraints**: Zero duplicated field/validation logic; F008 Backlog can mount `<WorkItemModal workItemId={...} />` directly.
  - **Validation/test location**: `tests/visual/work-items.spec.ts` (`T030`) & `tests/e2e/work-items.spec.ts` (`T031`).
  - **Out-of-scope files/components**: Team Backlog (`F008`).

---

## Phase 06: Two-Step Creation (`5.1`), Consequential Dialogs (`5w.1`), `/work-items` Lookup, `/projects` Links & Playwright Suites

**Purpose**: Deliver the two-step creation modal, all consequential action dialogs (`5w.1`), the lightweight `/work-items` lookup page, contextual `/projects` integration (`A4`), and full Playwright visual, E2E, and accessibility verification.

- [x] **T026** `[P]` `[US1]` Build two-step `NewWorkItemModal` (Board `5.1`) — *depends on `T023`*
  - **Target files/components**: `src/ui/work-items/NewWorkItemModal.tsx`, `src/ui/work-items/work-items.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/SprintDialogs.dc.html#new-work-item` and `screenshots/05.1-sprint-dialogs.png` — Step 1 defaults ART from shell `OrganizationContext` on `/work-items` (falling back to first active ART) or from the selected Project's ART on `/projects` (showing an actionable empty/disabled state linking to Settings if no active ART or no active development categories exist), and displays a compact selectable list of active `development` categories for that ART (colour square, name, derived layout `Full Story` / `Light Story` / `Bug`, workflow name in tooltip; `overhead` categories omitted per `D8`; Persimmon Tint + check on selected row; `Cancel` / `Next`); Step 2 renders the shared `1180px` create layout with **Team** editable in the Planning column (prefilled from shell `OrganizationContext` Team when in the same ART, otherwise first active Team in that ART), Project prefilled when launched from `/projects`, Team template checklists preloaded as `Not done`, Discussion/History/Dependencies/Status hidden until created, and footer `← Change type · Cancel · Create and add another · Create`.
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: Step 1 category list, Step 2 Full Story / Light Story / Bug create modes, inline validation error box.
    - **Translation note**: Lift Step 1 list and Step 2 create shell from `SprintDialogs.dc.html`.
    - **Provenance**: lifted from prototype CSS (`SprintDialogs.dc.html`).
    - **Done when**: Tier 1 (`test:visual` geometry) green AND Tier 2 screenshots reviewed against `05.1-sprint-dialogs.png`.
  - **Constraints**: Must work with no Sprint selected; overhead categories must never create Stories or Bugs.
  - **Validation/test location**: `tests/visual/work-items.spec.ts` (`T030`) & `tests/e2e/work-items.spec.ts` (`T031`).
  - **Out-of-scope files/components**: Overhead tickets (`F013`), Start/Close Sprint dialogs (`F013`/`F015`).

- [x] **T027** `[P]` `[US5, US6]` Build lifecycle & consequential dialogs (`5w.1`): Close Advisory, Remove, Delete, Change Type, Move Team, Duplicate — *depends on `T013, T020`*
  - **Target files/components**: `src/ui/work-items/CloseWorkItemDialog.tsx`, `src/ui/work-items/RemoveWorkItemDialog.tsx`, `src/ui/work-items/DeleteWorkItemDialog.tsx`, `src/ui/work-items/ChangeTypeDialog.tsx`, `src/ui/work-items/MoveTeamDialog.tsx`, `src/ui/work-items/DuplicateWorkItemDialog.tsx`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/WorkItemDialogs.dc.html` and `screenshots/05w.1-work-item-dialogs.png`:
      - Generic titles without item ID (`"Move to another team"`, `"Change to a bug?"`, `"Delete work item?"`, `"Duplicate work item"`, etc.).
      - `CloseWorkItemDialog`: Lists `Not done` AC/DoD items (`N/A` excluded) with `Cancel` / ink `Close anyway`.
      - `RemoveWorkItemDialog`: Required type-specific reason picker + optional note + ink `Remove`.
      - `DeleteWorkItemDialog`: Red confirm (`#B42318`) explaining Delete is for mistakes only and pointing to Remove for out-of-scope work.
      - `ChangeTypeDialog`: Target category picker, live preview from `/change-type` (`preview: true`) showing **Kept** / **Dropped** (actual dropped field content including custom/modified DoR/DoD items and statuses) + state mapping + `confirmationToken`, ink confirm (refreshing preview with clear message if `409` stale conflict occurs); disabled with explanation on `Removed` items.
      - `MoveTeamDialog`: `ART › Team` breadcrumb pickers; same-ART preview showing cleared Feature, Owner, Milestone, and PI/Sprint scheduling; cross-ART adds required existing destination Project + active type-compatible Category pickers (disabling confirm with `#FDECEA` / info box if target ART lacks an eligible Project or Category, `D6`); sends `expectedMutationVersion` and refreshes the preview with a clear message on `409` if intervening edits changed the reviewed assignment; ink confirm.
      - `DuplicateWorkItemDialog`: Title (`"Copy of …"`) + F007 copy checkboxes (Description/User Story [and Bug report fields for Bugs], AC, DoR/DoD reset to Not done, Tags, Link to original as related — omitting Tasks & Dependencies per `D7`); ink confirm; triggers `"Copy created · Undo"` toast where **Undo** calls `POST /api/work-items/[copyId]/undo-duplicate` (showing an informative message if `409` because the copy was already edited).
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; all 6 dialogs open.
    - **Translation note**: Lift dialog geometry, small-caps section labels, checkbox list spacing, and button colours (`Red Means Gone`) from `WorkItemDialogs.dc.html`.
    - **Provenance**: lifted from prototype CSS (`WorkItemDialogs.dc.html`); cross-ART Project picker (`D6`) styled with existing Azusa custom-picker tokens.
    - **Done when**: Tier 1 (`test:visual` geometry) green AND Tier 2 screenshots reviewed against `05w.1-work-item-dialogs.png`.
  - **Constraints**: Wire all 6 dialogs into `WorkItemDetailView.tsx`.
  - **Validation/test location**: `tests/visual/work-items.spec.ts` (`T030`) & `tests/e2e/work-items.spec.ts` (`T031`).
  - **Out-of-scope files/components**: Add Dependency dialog (`F010`), Split Story (dropped).

- [x] **T028** `[US1, US2, US7]` Implement minimal `/work-items` lookup page (`A4`) and promote `/work-items` Glossary destinations — *depends on `T025, T026, T027`*
  - **Target files/components**: `src/app/work-items/page.tsx`, `src/ui/work-items/WorkItemsLookupWorkspace.tsx`, `src/ui/work-items/work-items.module.css`, `src/domain/glossary/destinations.ts`, `tests/unit/glossary-integrity.test.ts`
  - **Expected behavior**:
    - Lightweight lookup page (`<title>: Work items · Azusa`, `<h1>Work items</h1>`) supporting URL query initialization (e.g. `/work-items?projectId=<uuid>` from `/projects`), search by Work Item Key or title, filters for Team, Project, Type (`Story` / `Bug`), State, and `"Show removed"` toggle, ink `+ Work item` button opening `NewWorkItemModal` (defaulting ART/Team from shell `OrganizationContext`), flat table rows showing category colour bar, mono `WI-N` key, title, Project, Feature chip (if any), Team, State pill, Size (`SP`), and Owner; clicking any row opens `WorkItemModal` (`5w-m`).
    - Clear empty states (no active ART/categories linking to Settings; no work items yet with `+ Work item`; no matches with **Clear filters**).
    - Now that `src/app/work-items/page.tsx` exists on disk, promote `work-item` and `work-item-bug` to `implemented: true` (`/work-items`) in `src/domain/glossary/destinations.ts` and update `tests/unit/glossary-integrity.test.ts`.
  - **Constraints**: Strictly a lookup/management surface (`A4`) — no drag-and-drop ranking, no Priority column, no Current/Upcoming/Backlog Sprint groupings, no changes to `src/ui/shell/nav-config.ts`, and `/backlog` stays F008 placeholder.
  - **Validation/test location**: `tests/unit/glossary-integrity.test.ts`, `tests/visual/work-items.spec.ts` (`T030`) & `tests/e2e/work-items.spec.ts` (`T031`).
  - **Out-of-scope files/components**: `src/ui/shell/nav-config.ts`, `src/app/backlog/page.tsx`.

- [x] **T029** `[P]` `[US1]` Add contextual `+ Work item` and `View work items` entry points on `/projects` (`A4`) — *depends on `T026, T028`*
  - **Target files/components**: `src/ui/registry/RegistryWorkspace.tsx`, `src/ui/registry/FeaturesPanel.tsx`
  - **Expected behavior**:
    - Add **New work item** to `/projects`'s `+ New ⌄` menu (opening `NewWorkItemModal` pre-scoped to the selected ART and selected Project if one is active) and a contextual **View work items** link on the selected Project header (navigating to `/work-items?projectId=<id>`).
    - Preserve all existing F006 `/projects` behavior, visual layout, and tests.
  - **Constraints**: Minimal additive triggers only; do not turn `/projects` into a backlog.
  - **Validation/test location**: Existing `tests/e2e/project-feature-registry.spec.ts` & `tests/visual/project-feature-registry.spec.ts` stay green + new assertions in `tests/e2e/work-items.spec.ts` (`T031`).
  - **Out-of-scope files/components**: `src/domain/registry/`, `src/application/registry/` (already updated in `T012`).

- [x] **T030** `[US1–US7]` Add Playwright visual-fidelity suite (`tests/visual/work-items.spec.ts`) — *depends on `T018, T019, T024, T025, T026, T027, T028, T029`*
  - **Target files/components**: `tests/visual/work-items.spec.ts`
  - **Expected behavior**:
    - Verify Tier 1 geometry, zero horizontal overflow, and frozen-state screenshots at `1440px`, `1024px`, and `768px` across: Full Story page (`5w`), Bug page (`5w-b`), Light Story page (`5w-l`), Work Item modal (`5w-m`), Two-step New work item (`5.1`), Consequential dialogs (`5w.1`), Settings › Work item templates (`7`), and Settings › Tags + Tag dialogs (`7` & `7.7`).
  - **Constraints**: Clean up seeded test records; deterministic assertions.
  - **Validation/test location**: `npm run test:visual` exits `0`.
  - **Out-of-scope files/components**: Unrelated visual specs.

- [x] **T031** `[US1–US8]` Add Playwright E2E + accessibility suite (`tests/e2e/work-items.spec.ts`) covering all 15 UAT journeys — *depends on `T028, T029`*
  - **Target files/components**: `tests/e2e/work-items.spec.ts`, `tests/e2e/settings.spec.ts` (update only if asserting disabled state of `Work item templates` / `Tags`)
  - **Expected behavior**:
    - Automate all 15 Brief §14 UAT journeys: (1) Full Story under Feature from `/projects`; (2) standalone Light Story from `/work-items`; (3) Bug create & triage with Repro Steps & Severity; (4) Team DoD template configure, copy & isolation; (5) checklist `Not done → Done → N/A` cycling & `0/0` / denominator counts; (6) universal Tags create/normalize/attach/merge/in-use delete block; (7) chronological Discussion comments persisting across moves; (8) Bug Root Cause edit (including `"Not identified yet"` and editing after Close); (9) Full↔Light preservation + `Story → Bug` Change type with dropped-content snapshot in History; (10) Duplicate + Undo toast; (11) same-ART & cross-ART Move Team; (12) Close advisory + Reopen + Remove & Restore; (13) History timeline newest-first verification; (14) Page (`/work-items/[id]`) and Modal (`5w-m`) parity + F006 Project/Feature blocked-delete check; (15) F022 Glossary contextual cards + `/glossary` implemented destination links.
    - Run `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px` across `/work-items`, `/work-items/[id]`, `WorkItemModal`, `/settings/team/work-item-templates`, and `/settings/app/tags`.
  - **Constraints**: Deterministic setup/teardown; zero flaky timeouts.
  - **Validation/test location**: `npm run test:e2e`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Unrelated E2E specs.

---

## Phase 07: Release Prep (Mandatory)

**Purpose**: Synchronize version metadata to `0.10.0`, update all living architecture/operations/user documentation (`Constitution Principle VI`), and verify every automated quality gate before the final Browser Smoke Test.

- [X] **T032** `[P]` `[US8]` Bump application version to `0.10.0` across package manifests and app metadata
  - **Target files/components**: `package.json`, `package-lock.json` (root `version` and `packages[""].version`), `src/persistence/version.ts`, and any unit/integration tests asserting `APP_VERSION === '0.9.0'`
  - **Expected behavior**:
    - Update version consistently to `0.10.0` so `/api/about`, the About dialog, and migration metadata report `0.10.0`.
  - **Constraints**: Zero new npm packages; keep lockfile clean.
  - **Validation/test location**: `npm run test:run`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Unrelated dependencies.

- [X] **T033** `[P]` `[US8]` Write ADR `0009-work-item-management.md` and update architecture & operations docs
  - **Target files/components**: `docs/architecture/decisions/0009-work-item-management.md`, `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/operations/database-and-recovery.md`
  - **Expected behavior**:
    - `0009-work-item-management.md`: Record decisions `A1–A5` and `D1–D7` (type-neutral `WI-N` keys, canonical 10-state library + read-only Delivery/Bug workflows + `is_removed` modeling, type-preserving Move Team, pre-F008 `/work-items` lookup, Full↔Light preservation vs `Story ↔ Bug` immutable History snapshot, and F006/commitment delete guards).
    - `domain-model.md` & `data-dictionary.md`: Document all F007 tables, constraints, `0009_work_item_management.sql`, and workflow seeding rules.
    - `overview.md` & `database-and-recovery.md`: Reflect `0.10.0`, migration `0009`, and F007 backup/restore coverage.
  - **Constraints**: Accurate against actual implemented code and schema.
  - **Validation/test location**: `tests/unit/docs-completeness.test.ts` passes.
  - **Out-of-scope files/components**: Historical ADRs (`0001`–`0008`).

- [X] **T034** `[P]` `[US8]` Update `CHANGELOG.md`, `README.md`, `docs/REPO_MAP.md`, and `docs/feature-roadmap.md`
  - **Target files/components**: `CHANGELOG.md`, `README.md`, `docs/REPO_MAP.md`, `docs/feature-roadmap.md`
  - **Expected behavior**:
    - Add `0.10.0` entry to `CHANGELOG.md` summarizing F007.
    - Update `README.md` with new user-facing routes (`/work-items`, `/work-items/[id]`, Settings › Work item templates, Settings › Tags).
    - Update `docs/REPO_MAP.md` with F007 domain, application, persistence, API, UI, and test entry points.
    - Update `docs/feature-roadmap.md` status for F007 (mark implemented/ready for UAT, note Bug SP sizing is settled in F007 with Bug velocity treatment deferred to F016; **check the acceptance box only after explicit operator UAT acceptance**).
  - **Constraints**: Keep documentation concise and accurate.
  - **Validation/test location**: `tests/unit/docs-completeness.test.ts` passes.
  - **Out-of-scope files/components**: Unrelated feature briefs.

- [X] **T035** `[US8]` Run full Release Prep quality gates — *depends on `T032, T033, T034`*
  - **Target files/components**: Entire workspace (verification only)
  - **Expected behavior**:
    - Run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, and `npm run test:e2e`; confirm every gate exits `0` with zero skipped/broken F007 tests.
  - **Constraints**: Fix any lint/format/doc/test discrepancies before proceeding to Phase 08.
  - **Validation/test location**: All 7 CLI verification commands exit `0`.
  - **Out-of-scope files/components**: Feature scope expansion.

**Phase 07 verification** (2026-12-14): All seven npm gates exited 0. Vitest passed 349 tests, Playwright visual passed 38, and Playwright E2E passed 39. The Windows browser runs used the existing disposable server and project configuration with server startup and shutdown managed outside Playwright. The successful runs reported zero skipped tests.

---

## Phase 08: Browser Smoke Test (Mandatory — Merge-State Verification)

**Purpose**: Walk every user story's **Independent Test** (`US1–US8`) in a real browser against the built, to-be-merged `0.10.0` state using disposable storage per `quickstart.md`, confirming zero console/network errors and full operator UAT readiness.

- [x] **T036** `[US1]` Smoke-test US1 Independent Test — Discovery, Two-Step Creation & Three Derived Layouts (`/projects` → `+ Work item`, `/work-items`, Full Story, Light Story, Bug, overhead exclusion, primary nav unchanged)
  - **Target files/components**: Live app at `/projects` and `/work-items`
  - **Expected behavior**: All steps of `spec.md` US1 Independent Test pass cleanly in a real browser with zero console or HTTP 5xx errors.
  - **Constraints**: Disposable DB per `quickstart.md §1`.
  - **Validation/test location**: Recorded in Phase 08 smoke-test verification log.

- [x] **T037** `[US2]` Smoke-test US2 Independent Test — Shared Page (`/work-items/[id]`) & Modal (`5w-m`) Parity, Custom Pickers, Sprint→PI Derivation, Feature/PI Mismatch Warning, SP Sizing & Bug Root Cause
  - **Target files/components**: Live app at `/work-items` and `/work-items/[id]`
  - **Expected behavior**: All steps of `spec.md` US2 Independent Test pass cleanly across reload and modal/page transitions.
  - **Constraints**: Verify zero duplicated Size/Commitment controls in Planning column and zero fake `0 SP` commitments.
  - **Validation/test location**: Recorded in Phase 08 smoke-test verification log.

- [x] **T038** `[US3]` Smoke-test US3 Independent Test — Three-State Checklists & `/settings/team/work-item-templates` Isolation
  - **Target files/components**: Live app at `/settings/team/work-item-templates` and Work Item detail views
  - **Expected behavior**: All steps of `spec.md` US3 Independent Test pass cleanly (template add/edit/reorder/delete, copy isolation, `Not done → Done → N/A`, excluded `N/A` denominator, template items non-deletable).
  - **Constraints**: Disposable DB.
  - **Validation/test location**: Recorded in Phase 08 smoke-test verification log.

- [x] **T039** `[US4]` Smoke-test US4 Independent Test — Universal Tags (`/settings/app/tags`) & Work Item Discussion Persistence
  - **Target files/components**: Live app at `/settings/app/tags` and Work Item detail views
  - **Expected behavior**: All steps of `spec.md` US4 Independent Test pass cleanly (normalization, duplicate rejection, in-use delete block, rename, merge deduplication, unused delete, chronological comments surviving edits/moves).
  - **Constraints**: Disposable DB.
  - **Validation/test location**: Recorded in Phase 08 smoke-test verification log.

- [x] **T040** `[US5]` Smoke-test US5 Independent Test — Canonical Workflows, Close Advisory, Reopen, Removed (Reasons + Restore) & Delete Protection
  - **Target files/components**: Live app at `/work-items` and `/work-items/[id]`
  - **Expected behavior**: All steps of `spec.md` US5 Independent Test pass cleanly (Delivery/Bug state pickers, Close advisory with `N/A` accepted, Reopen to `Acceptance`/`Verification`, Story/Bug Removed reasons + hide from active default + Restore, mistake Delete with `WI-N` non-reuse).
  - **Constraints**: Disposable DB.
  - **Validation/test location**: Recorded in Phase 08 smoke-test verification log.

- [x] **T041** `[US6]` Smoke-test US6 Independent Test — Full↔Light Preservation, `Story ↔ Bug` Change Type Snapshot, Same-ART & Cross-ART Move Team, and Duplicate + Undo
  - **Target files/components**: Live app at `/work-items` and `/work-items/[id]`
  - **Expected behavior**: All steps of `spec.md` US6 Independent Test pass cleanly.
  - **Constraints**: Verify `WI-N` key preservation across moves/conversions and read-only History snapshot.
  - **Validation/test location**: Recorded in Phase 08 smoke-test verification log.

- [x] **T042** `[US7]` Smoke-test US7 Independent Test — History Timeline & F022 Glossary Contextual Help
  - **Target files/components**: Live app at `/work-items/[id]`, `/settings/team/work-item-templates`, `/settings/app/tags`, and `/glossary`
  - **Expected behavior**: All steps of `spec.md` US7 Independent Test pass cleanly (newest-first History, expandable conversion snapshot, dotted-underline `GlossaryTerm` cards with zero `ⓘ` icons, working deep links to `/glossary#<term-id>`, promoted implemented destinations in `/glossary`).
  - **Constraints**: Disposable DB.
  - **Validation/test location**: Recorded in Phase 08 smoke-test verification log.

- [x] **T043** `[US8]` Smoke-test US8 Independent Test — F006 Blocked Project/Feature Delete, `0.10.0` About Dialog & `db:backup`/`db:restore` Round-Trip
  - **Target files/components**: Live app at `/projects`, Profile menu → About, and CLI `db:backup` / `db:restore`
  - **Expected behavior**: All steps of `spec.md` US8 Independent Test pass cleanly (`409` blocked Project/Feature delete when work items reference them, About dialog displays `0.10.0`, backup/restore round-trips all F007 records cleanly).
  - **Constraints**: Disposable DB & backup directory per `quickstart.md`.
  - **Validation/test location**: Recorded in Phase 08 smoke-test verification log; ready for operator UAT sign-off.

**Phase 08 verification** (2026-12-14): The reviewer confirmed that all eight production smoke checks (US1–US8, T036–T043) passed. The reviewer also reported that the first Work Items request against the restored PGlite database took about 5.5 seconds, with subsequent requests under 200 ms.

Follow-up verification exercised the header fix in the focused Chromium creation journey using a disposable database. The Light Story and Bug modal headers each exposed the `WI-N` key as standalone text and the type badge as a separate glossary button.

**PR #16 follow-up** (2026-12-16): Focused Chromium checks on a disposable database passed for keyboard Target date edits, Escape and incomplete-date handling, and closing a Bug with an open editor followed by Reopen, Remove, and Restore. The Work Item service, API, and documentation suites passed, including the check that duplicated Acceptance Criteria start at Not done. This was a focused regression check. The eight-story production walkthrough is recorded above.

**Operator UAT** (2026-12-16): The operator confirmed completion of F007 UAT. F007 is accepted for Azusa 0.10.0.
