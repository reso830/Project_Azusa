# Implementation Plan: Work Item Management (F007)

**Branch**: `007-work-item-management` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification `/specs/007-work-item-management/spec.md`, Feature Brief `/docs/features/007-work-item-management.md` (v0.1), and Design Handoff `/docs/handoffs/azusa-handoff-v4.0.zip`

---

## Summary

Deliver Azusa's local-first **Work Item Management** foundation for **Stories** and **Bugs** — with **zero new npm dependencies** — establishing the domain model, persistence schema, transactional services, HTTP APIs, shared Page/Modal UI, Settings sections (`Work item templates` and `Tags`), F022 Glossary contextual help, and pre-F008 `/work-items` lookup + `/projects` entry points.

Key architectural pillars:
1. **Additive Persistence & Workflow Foundation (`0009_work_item_management.sql`)**: Seed the canonical 10-state app-wide **State library** (`workflow_states`) and read-only ART-scoped **Delivery** and **Bug** workflows (`workflows`, `workflow_state_order`), add `categories.workflow_id` backfilled for all existing ARTs, add the atomic global `WI-N` sequence (`work_item_key_sequences`), and create normalized tables for `work_items`, `work_item_repro_steps`, `work_item_checklist_templates`, `work_item_checklist_items`, `tags`, `work_item_tags`, `work_item_comments`, `work_item_state_changes`, `work_item_team_changes`, and `work_item_history_events` (`APP_VERSION = '0.10.0'`).
2. **Authoritative Domain Layer (`src/domain/work-items/`)**: Pure TypeScript/Zod rules for Story/Bug typing, derived layouts (`full_story | light_story | bug`) from `itemType` + `category.semanticRole`, Story Point scale (`0, 1, 2, 3, 5, 8, 13, 20`), Bug Severity/Environment/Root Cause enums, three-state checklist cycling & progress math (excluding `N/A` and hidden Light Story DoR), Tag normalization (lowercase hyphenated), Removed reasons per type, v4.0 §11.1 category-change state mapping, and `Story ↔ Bug` kept/dropped preview & snapshot builders.
3. **Transactional Application Services (`src/application/work-items/`)**: Enforce all ownership, active-record, scheduling (Sprint → PI derivation, Sprint requires Owner), atomic `WI-N` issuance, template-copy isolation, Tag merge/delete-guard, Close/Reopen/Removed/Delete lifecycle, Full↔Light preservation, `Story ↔ Bug` conversion with immutable History snapshot, same-ART/cross-ART Move Team, Duplicate, and F006 Project/Feature delete protection in the application/domain layer.
4. **Shared UI & Settings Integration (`src/ui/work-items/`, `src/ui/settings/`)**: One shared `WorkItemDetailView` rendered in both `/work-items/[id]` (full page) and `WorkItemModal` (`5w-m`), reusing `WorkItemModalLayout` conventions and Azusa custom pickers; two-step `NewWorkItemModal` (`5.1`); consequential dialogs (`5w.1`); minimal `/work-items` lookup page + `/projects` `+ Work item` and `View work items` links (`A4`); activated Settings pages for **Team settings → Work item templates** (`/settings/team/work-item-templates`) and **App settings → Tags** (`/settings/app/tags`); and F022 `GlossaryTerm` contextual cards + destination promotion.

---

## Technical Context

- **Language / Version**: TypeScript 5.x (`strict: true`, `noUncheckedIndexedAccess: true`), Node.js 22.12+ / 24.x
- **Primary Dependencies**: Next.js 16 (App Router), React 19, Drizzle ORM, PGlite, Zod — **zero new npm dependencies**
- **Storage**: Embedded local PGlite (`0009_work_item_management.sql`, `APP_VERSION = '0.10.0'`)
- **Testing**: Vitest (pure domain tests, real-PGlite service/API/migration/backup tests) + Playwright (E2E acceptance, Board `5w`/`5w-m`/`5w-b`/`5w-l`/`5.1`/`5w.1`/`7`/`7.7` visual geometry, and `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px`)
- **Target Platform**: Localhost web app (`127.0.0.1`), `NEXT_TELEMETRY_DISABLED=1`, offline-capable
- **Prototype / Design Reference**: `docs/handoffs/azusa-handoff-v4.0.zip` — Boards `5w` (`WorkItem.dc.html`), `5w-m` (`WorkItemModal.dc.html`), `5w-b` (`WorkItemBug.dc.html`), `5w-l` (`WorkItemLite.dc.html`), `5w.1` (`WorkItemDialogs.dc.html`), `5.1` (`SprintDialogs.dc.html`), `7` (`Settings.dc.html`), `7.7` (`SettingsTagDialogs.dc.html`), and `DESIGN.md`.
- **Visual-Fidelity Mode**: **`Visual-fidelity`** (guaranteed at `1440px` against the approved v4.0 Boards; `1024px` and `768px` adapt cleanly without horizontal overflow under Constitution Principle VII).
  - **Planned Deviations from Prototype v4.0 (Operator Accepted in Spec `A1–A5`)**:
    - **D1 — Type-neutral global keys (`A1`)**: Keys are `WI-1, WI-2, …` (immutable, monotonic, global across Stories and Bugs) instead of prototype's `PAY-439` / `PAY-D97`.
    - **D2 — Follow omitted (`A5`)**: `Follow` is omitted from the `⋯` action menu until notifications exist.
    - **D3 — Read-only future sections (`A5`)**: `Tasks` (F013), `Dependencies` (F010), and `Commitment trail` (F012–F015) display accurate read-only empty/unavailable states with no fake data, zero commitments, or dead buttons.
    - **D4 — Pre-F008 lookup & `/projects` entry points (`A4`)**: Adds lightweight `/work-items` lookup page and `/projects` `+ Work item` / `View work items` links without altering primary nav or `/backlog`.
    - **D5 — Ordinary Full↔Light Story recategorization (`A5`)**: Category picker switches between Full and Light Story while preserving/hiding User Story & DoR; only `Story ↔ Bug` via **Change type** drops fields into an immutable History snapshot.
    - **D6 — Cross-ART Move Team Project selection (`A3`)**: Cross-ART moves require selecting an active destination Project and type-compatible Category; Task reassignment is deferred to F013.
    - **D7 — Duplicate copy options**: Excludes `Tasks` and `Dependencies` checkboxes until F013/F010 own those records.
    - **D8 — Step 1 omits Overhead group**: Board `5.1` shows an Overhead category group in Step 1, whereas F007 lists active `development` categories only because Brief §§3.1 & 5.1 prohibit creating Stories or Bugs from Overhead categories before F013 owns Overhead tickets.

---

## Constitution Check

- [x] **I. Purpose & Scope** — Local-only work-item management foundation for Stories and Bugs; no ranked Backlog (F008), PI Board (F009), Dependencies (F010), Commitments (F012–F013), Workflow CRUD / Sprint Board (F014), Actuals (F015), or Dashboards (F016–F018).
- [x] **II. Spec-Driven / Prototype Fidelity** — `Visual-Fidelity Mode: Visual-fidelity` targeting Boards `5w`, `5w-m`, `5w-b`, `5w-l`, `5w.1`, `5.1`, `7`, and `7.7` with deviations `D1–D7` explicitly justified and operator-accepted.
- [x] **III. Domain & Historical Integrity** — Keeps `PlanVersion`, `PICommitment`, `SprintCommitment`, and `Actuals` strictly separate (none created or fabricated in F007); current `size_sp` never overwrites or synthesizes commitments; every state transition writes an immutable `work_item_state_changes` row referencing real `workflow_states.id` values (with clean `is_removed` representation); every Team move writes `work_item_team_changes`; every `Story ↔ Bug` conversion writes an immutable structured JSON snapshot in `work_item_history_events`. All domain rules live in `src/domain/work-items/` and `src/application/work-items/`.
- [x] **IV. Architecture & Data Safety** — Zero new npm dependencies; strict `domain → application → persistence → app/ui` layering; additive migration `0009_work_item_management.sql` (with journal & snapshot); Zod validation on every API route; `ON DELETE RESTRICT` on parent domain FKs and explicit F006/F002/F003 delete guards; transactional consequential mutations; recoverable error handling (`400`/`404`/`409`/`503`); `db:backup`/`db:restore` round-trip verified.
- [x] **V. Deterministic Testing** — Pure domain unit tests, real-PGlite service/API/migration/backup integration tests (including concurrent `WI-N` creation, `0008 → 0009` upgrade, F006 blocked deletes, and commitment-guard delete hook), Playwright visual geometry tests, and Playwright E2E + `@axe-core/playwright` tests covering all 15 UAT journeys.
- [x] **VI. Documentation** — Updates `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/REPO_MAP.md`, `docs/feature-roadmap.md`, `docs/operations/database-and-recovery.md`, `README.md`, `CHANGELOG.md`, and adds ADR `docs/architecture/decisions/0009-work-item-management.md`.
- [x] **VII. UX & Accessibility** — Azusa v4.0 warm-light tokens, Kumiko icons, custom accessible pickers (listbox/combobox semantics, keyboard navigation, `:focus-visible`), `#FDECEA` error boxes linked via `aria-describedby`, `role="status"` toasts, F022 dotted-underline `GlossaryTerm` triggers (zero `ⓘ` icons), and zero `@axe-core/playwright` violations at `1440px`, `1024px`, and `768px`.

---

## Architecture

```mermaid
flowchart TD
  subgraph Entry["Entry Points & Settings (src/app/)"]
    ListPage["/work-items\nMinimal lookup + filters + modal"]
    FullPage["/work-items/[id]\nCanonical full-page Work Item"]
    ProjPage["/projects (F006)\n+ Work item & View work items links"]
    TplSettings["/settings/team/work-item-templates\nTeam DoR/DoD templates"]
    TagSettings["/settings/app/tags\nUniversal Tags management"]
  end

  subgraph UI["Shared UI Layer (src/ui/work-items/, src/ui/settings/)"]
    SharedDetail["WorkItemDetailView\n(Full Story | Light Story | Bug)\nHeader · Status Strip · Tags · Details/History Tabs"]
    ModalWrap["WorkItemModal (5w-m)\nMax 1180x860 · Open as page · Copy link · Close"]
    CreateFlow["NewWorkItemModal (5.1)\nStep 1 Category list → Step 2 Shared create view"]
    Dialogs["Consequential Dialogs (5w.1)\nClose Advisory · Remove · Delete · Change Type · Move Team · Duplicate"]
    Pickers["CustomPicker · ChecklistTabs · ReproStepsEditor · DiscussionPanel · HistoryTimeline"]
    Glossary["F022 GlossaryTerm / GlossaryCard"]
  end

  subgraph API["HTTP Adapters (src/app/api/)"]
    WiApi["/api/work-items/**\nCRUD · Checklists · Repro · Comments · Tags\nClose · Reopen · Remove · Restore · Change-Type · Move · Duplicate"]
    TplApi["/api/settings/work-item-templates/**"]
    TagApi["/api/tags/** (list, create, rename, merge, delete)"]
  end

  subgraph DomainApp["Domain & Application"]
    Dom["src/domain/work-items/\nschemas.ts · layout.ts · checklists.ts · tags.ts · workflow-rules.ts · conversion.ts"]
    Svc["src/application/work-items/\nwork-item-service.ts · lifecycle-service.ts · template-service.ts · tag-service.ts · workflow-seed-service.ts"]
  end

  subgraph DB["Persistence (0009_work_item_management.sql)"]
    WfTbl["workflow_states · workflows · workflow_state_order · categories.workflow_id"]
    CoreTbl["work_item_key_sequences · work_items · work_item_repro_steps"]
    ChkTbl["work_item_checklist_templates · work_item_checklist_items"]
    CollabTbl["tags · work_item_tags · work_item_comments"]
    HistTbl["work_item_state_changes · work_item_team_changes · work_item_history_events"]
  end

  ListPage --> ModalWrap
  ListPage --> CreateFlow
  ProjPage --> CreateFlow
  ProjPage --> ListPage
  FullPage --> SharedDetail
  ModalWrap --> SharedDetail
  CreateFlow --> SharedDetail
  SharedDetail --> Pickers
  SharedDetail --> Dialogs
  SharedDetail --> Glossary
  TplSettings --> TplApi
  TagSettings --> TagApi
  SharedDetail --> WiApi
  Dialogs --> WiApi
  WiApi --> Svc
  TplApi --> Svc
  TagApi --> Svc
  Svc --> Dom
  Svc --> DB
  UI --> Dom
```

### Data Flow

1. **Workflow Seed & Category Binding**:
   - Migration `0009` inserts the 10 canonical `workflow_states` rows, seeds per-ART `Delivery` and `Bug` workflows (`workflows` + `workflow_state_order`) for every existing ART, and backfills `categories.workflow_id` for all existing development categories (`feature`/`standard` → `Delivery`, `maintenance_bugs` → `Bug`).
   - `organization-service.ts` (`createTrain`) invokes `ensureDefaultWorkflowsForTrain(tx, trainId, actor)` inside its transaction so every newly created ART immediately has `Delivery` and `Bug` workflows.
   - `category-service.ts` (`createCategory` and `applySampleCatalog`) binds `workflowId` automatically for any newly created `development` category (`maintenance_bugs` → ART Bug workflow, `feature`/`standard` → ART Delivery workflow); `updateCategory` rejects `semanticRole` or `kind` changes with `409 CONFLICT` while work items reference the category and rebinds `workflowId` when an unreferenced category changes role/kind.
   - `registry-service.ts`: `moveProjectFeatures` and `updateFeature` (on `projectId` change) transactionally update `work_items.project_id` for child work items of moved Features and log `planning_changed` in History; `updateFeature` rejects `owningTeamId` changes with `409 CONFLICT` while work items reference the Feature.
2. **Two-Step Work Item Creation (`POST /api/work-items`)**:
   - Step 1 defaults ART from shell `OrganizationContext` on `/work-items` (falling back to the first active ART) or from the selected Project's ART on `/projects`, and fetches active `development` categories for that ART (excluding `overhead` categories). Step 2 includes **Team** in the Planning column (editable in create mode — prefilled from shell Team when in the same ART — and read-only afterwards).
   - Step 2 submits to `POST /api/work-items`. Inside one DB transaction:
     1. Validates active `trainId`, `projectId` (belonging to that active ART), active `teamId`, active `categoryId` (`kind = 'development'`), optional `featureId` (must match `projectId` and `teamId`), optional `ownerId` (active Member assigned to `teamId`), optional `piId`/`sprintId` (if `sprintId` given, derives `piId` and requires valid `ownerId`), optional `milestoneId` (same Team), `sizeSp` in approved scale, `commitmentType` (`committed | stretch`), and layout-valid fields.
     2. Derives `itemType` (`bug` if `category.semanticRole === 'maintenance_bugs'`, else `story`) and initial `stateId` (first state of the category's workflow: `New` for Delivery, `Triage` for Bug).
     3. Atomically increments `work_item_key_sequences` (`UPDATE work_item_key_sequences SET last_number = last_number + 1 WHERE scope = 'global' RETURNING last_number`) to produce `WI-<n>`.
     4. Inserts `work_items`, optional `work_item_repro_steps` (Bugs), optional item-specific `AC` rows, and copies Team `work_item_checklist_templates` for the derived layout into `work_item_checklist_items` (`source = 'template'`).
     5. Attaches normalized Tags (creating missing Tags atomically if supplied inline).
     6. Records initial `work_item_state_changes` (`from_state_id = null, to_state_id = initialStateId`) and `work_item_history_events` (`event_type = 'created'`).
3. **In-Place Updates & Ordinary Story Recategorization (`PATCH /api/work-items/[id]`)**:
   - Locks the `work_items` row `FOR UPDATE` (field-level last-write-wins with atomic merged-state validation).
   - Validates all changed fields against the persisted `work_items.train_id` (cross-ART changes must use Move Team) and `work_items.item_type` (type changes must use Change Type), and enforces dependent-field rules (`projectId` vs `featureId`, `piId` vs `sprintId`, `sprintId` requires Team-assigned `ownerId`, clearing `sprintId` keeps `piId` unless `piId: null` is also sent).
   - Enforces the unified lifecycle policy: rejects `stateId` → `Closed` (`400`, use `/close`), leaving `Closed` (`400`, use `/reopen` or `/remove`), and state changes on `Removed` (`409`, use `/restore`).
   - Changing a Story's Category between `feature` and `standard` (`Full ↔ Light`) preserves `user_story_*` columns and `dor` checklist rows without deleting them (if a Light-born Story with zero `dor` rows moves to Full Story, copies the Team's Full Story `dor` template rows and logs it in History), applies v4.0 §11.1 state mapping if the category's workflow differs, and logs `category_changed` (and `StateChange` if state changed) in History.
   - Records structured `work_item_history_events` for SP size, Severity, Category, Planning fields (Project, Feature, PI, Sprint, Owner, Commitment, Stretch reason, Target date, Milestone), Blocked toggle, and Bug report / Root Cause updates.
4. **Lifecycle Transitions (`Close`, `Reopen`, `Remove`, `Restore`, `Delete`)**:
   - **Close (`POST /api/work-items/[id]/close`)**: Computes incomplete (`not_done`) items across applicable `AC` (Full/Light Story only) and `DoD` (all layouts), ignoring `na` and hidden Light Story `DoR`. If `force !== true` and incomplete items exist, returns `200` with `{ requiresConfirmation: true, incompleteItems }` (or UI previews from current state and sends `{ force: true }` on **Close anyway**). Transitions to the workflow's `Closed` state and writes `StateChange` + History.
   - **Reopen (`POST /api/work-items/[id]/reopen`)**: Valid only when currently `Closed`. Transitions Stories to `Acceptance` and Bugs to `Verification` (resolved from the item's workflow states) and writes `StateChange` + History.
   - **Remove (`POST /api/work-items/[id]/remove`)**: Validates type-appropriate `reason` + optional `note`, sets `is_removed = true`, `state_id = null`, `removed_reason`, `removed_note`, and writes `StateChange` (`to_is_removed = true`) + History.
   - **Restore (`POST /api/work-items/[id]/restore`)**: Valid only when `is_removed = true`. Accepts a target `stateId` from the item's workflow (defaulting to the workflow's initial state if omitted), sets `is_removed = false`, clears `removed_reason`/`removed_note`, sets `state_id`, and writes `StateChange` (`from_is_removed = true`) + History.
   - **Delete (`DELETE /api/work-items/[id]`)**: Checks the extensible commitment-participation guard (`hasCommitmentHistory(tx, workItemId)` — returns `false` in F007 until F012/F013 add commitment tables, testable via a seam/hook) and referential integrity; if eligible, permanently deletes the work item (cascading owned children) without decrementing `work_item_key_sequences`.
5. **Consequential Actions (`Change Type`, `Move Team`, `Duplicate`)**:
   - **Change Type (`POST /api/work-items/[id]/change-type`)**: Locks row `FOR UPDATE`; rejects `Removed` items (`409`). Supports `preview: true` (dry run returning target category/layout, kept fields, actual dropped content including custom/modified DoR/DoD items and statuses, state mapping, and a SHA-256 `confirmationToken` bound to `{ workItemId, mutationVersion, targetCategoryId, targetItemType, targetLayout, fromStateId, toStateId, droppedSnapshot }`) and execution (`preview: false`, verifying `confirmationToken` for the requested destination or returning `409` on intervening parent/child edits or mismatched destination). Transactional: captures dropped content in an immutable JSON snapshot inside `work_item_history_events` (`event_type = 'type_changed'`), clears incompatible active columns and child rows, resets `dor`/`dod` checklists to target Team templates, updates `item_type`, `category_id`, `state_id`, increments `mutation_version`, and writes `StateChange`.
   - **Move Team (`POST /api/work-items/[id]/move-team`)**: Locks row `FOR UPDATE` and verifies `expectedMutationVersion` (`409` if intervening edits changed the reviewed assignment, requiring preview refresh). Transactional: validates active destination ART/Team (not same Team), preserves existing Project/Category on same-ART move or requires existing destination Project + active type-compatible Category on cross-ART move (`409` if unavailable), clears `feature_id`, `owner_id`, `pi_id`, `sprint_id`, and `milestone_id`, preserves `Removed` state/reason if `is_removed = true` or maps state per v4.0 §11.1 otherwise, increments `mutation_version`, and writes `work_item_team_changes` (with immutable `cleared_feature_key`/`cleared_feature_name` snapshot) + `work_item_history_events` (+ `StateChange` if state changed).
   - **Duplicate & Conditional Undo (`POST /api/work-items/[id]/duplicate`, `POST /api/work-items/[id]/undo-duplicate`)**: Duplicate rejects archived source ART/Team/Category (`409`), keeps `projectId`, `teamId`, `categoryId`, and `featureId`, creates an unscheduled copy (`pi_id = null, sprint_id = null, owner_id = null`, initial state, `created_by_duplicate = true`, `mutation_version = 0`) with fresh UUID + atomic `WI-N`, copying selected options (for Bugs, `copyDescription` includes Bug report fields; `DoR`/`DoD` reset to `not_done`). Undo locks the copy `FOR UPDATE`, verifies `created_by_duplicate === true` (rejecting normally created untouched items with `409`), ordinary Delete eligibility (`hasCommitmentHistory`), AND `mutation_version === 0` (exact creation state, detecting any direct parent or child write including attach-then-detach or child delete), returning `409` otherwise. App-level Tag merges and deletion of an original item (`related_source_item_id ON DELETE SET NULL`) intentionally do not increment `mutation_version` and do not invalidate open previews or Duplicate Undo.

---

## Risks & Tradeoffs

| Risk / Tradeoff | Mitigation |
|---|---|
| **Atomic `WI-N` generation under concurrent creation** | Use a single-row `work_item_key_sequences` table (`scope = 'global'`) updated via `UPDATE ... SET last_number = last_number + 1 RETURNING last_number` inside the creation transaction. PostgreSQL row-level locking serializes concurrent increments without gaps from failed commits or duplicate key errors; covered by an explicit concurrent-creation integration test. |
| **FK integrity for `Removed` vs `workflow_states`** | Rather than adding a pseudo-state row to `workflow_states` (which would pollute F014's State library), store `is_removed boolean` alongside nullable `state_id` with a SQL `CHECK` enforcing `is_removed = true ⇔ state_id IS NULL AND removed_reason IS NOT NULL`, and mirror `(from_state_id, from_is_removed)` / `(to_state_id, to_is_removed)` in `work_item_state_changes`. |
| **Existing ARTs/Categories created before or after F007** | Migration `0009` backfills Delivery/Bug workflows and `categories.workflow_id` for every existing ART (active and archived). `createTrain` and `createCategory` are updated to seed/assign workflows automatically for future ARTs and categories. |
| **F006 Project/Feature & F002/F003/F005 parent mutations/deletions** | Parent FKs on `work_items` and `work_item_team_changes` (`from_*`/`to_*` ART, Team, Project) use `ON DELETE RESTRICT`. Explicit `$count(workItems)` + `$count(workItemTeamChanges)` guards return actionable `409 CONFLICT` messages. F006 `moveProjectFeatures` / `updateFeature` Project changes reconcile child `work_items.project_id` transactionally; `updateFeature` Team changes and F003 `updateCategory` role/kind changes return `409` while referenced by work items. Cleared Features in `work_item_team_changes` store immutable key/name snapshot text. |
| **Concurrent lifecycle / consequential / child mutations** | Every mutation to `work_items` or any owned child table (`checklists`, `repro_steps`, `comments`, `work_item_tags`, lifecycle/consequential actions, F006 Project reconciliation) acquires `SELECT ... FOR UPDATE` on `work_items` and increments `mutation_version`. Change Type binds `confirmationToken` to `{ workItemId, mutationVersion, targetCategoryId, targetItemType, targetLayout, fromStateId, toStateId, droppedSnapshot }` (`409` if stale or destination differs); Move Team verifies `expectedMutationVersion` (`409` if stale); Duplicate Undo verifies ordinary Delete eligibility and `mutation_version === 0` (`409` if any parent/child edit occurred, even if later reversed). |
| **Checklist `dor` preservation on Full → Light → Bug** | On `Full → Light` (ordinary recategorization), `dor` rows remain in `work_item_checklist_items` and are filtered out of Light Story display, progress counts, and Close checks. On `Light → Bug` (**Change type**), the conversion service snapshots any non-empty hidden `user_story_*` / `ac` / `dor` content before clearing and resetting to Bug templates. |
| **Scope creep into F008–F014** | `/work-items` is strictly a flat filterable table (no rank column, no drag-and-drop, no Sprint sections). `Tasks`, `Dependencies`, and `Commitment trail` render static read-only unavailable states. `workflow_states` and `workflows` have zero write APIs in F007. |

---

## Validation Approach

1. **Unit & Domain Tests (Vitest)**:
   - `tests/unit/work-items-domain.test.ts`: Derived layout resolution (`feature` / `standard` / `maintenance_bugs`), overhead rejection, SP scale validation, Bug Severity/Environment/Root Cause validation, three-state checklist cycling & denominator math (all-N/A `0/0`, hidden Light Story DoR exclusion), Tag normalization edge cases, Removed reason per type, v4.0 §11.1 state mapping, and `Story ↔ Bug` kept/dropped preview & snapshot builders.
2. **Persistence, Service, Concurrency, Upgrade & Backup/Restore Tests (Vitest + real PGlite)**:
   - `tests/integration/work-item-service.test.ts`: Full CRUD for Full Story, Light Story, Bug; concurrent `WI-N` generation; key non-reuse after delete; ownership/cross-ART/Sprint-Owner validation; Feature/PI mismatch & Milestone advisory warnings; archived parent readability vs reassignment block; checklist template copy & isolation; Tag CRUD/merge/delete-block; Discussion persistence across edits/moves; Close advisory/Reopen/Removed/Restore/Delete (including commitment-guard rejection seam); Full↔Light preservation; `Story ↔ Bug` transactional snapshot; same-ART & cross-ART Move Team (including missing Project/Category blocks); Duplicate; and F006 Project/Feature blocked-delete guards.
   - `tests/integration/work-item-migration-backup.test.ts`: Upgrade `0008_project_feature_registry` → `0009_work_item_management` preserving all M0/F020/F021/F006 data and seeding canonical States/Workflows for existing ARTs, plus CLI `db:backup` → `db:restore` round-trip verifying all F007 tables survive intact.
3. **API Contract Tests (Vitest)**:
   - `tests/integration/work-item-api.test.ts`: HTTP contract tests for `/api/work-items/**`, `/api/settings/work-item-templates/**`, and `/api/tags/**` verifying `200`, `201`, `400 VALIDATION_ERROR`, `404 NOT_FOUND`, `409 CONFLICT`, `503 DB_UNAVAILABLE`, and `Cache-Control: no-store`.
4. **Glossary Integrity Tests (Vitest)**:
   - Existing `tests/unit/glossary-integrity.test.ts` updated to verify newly implemented destinations (`settings-work-item-templates`, `settings-tags`, `work-item`, `work-item-bug`) and any added F007 glossary entries.
5. **Browser E2E, Visual Fidelity & Accessibility Tests (Playwright)**:
   - `tests/e2e/work-items.spec.ts`: Exercises all 15 UAT journeys from Brief §14 + `@axe-core/playwright` zero-violation checks on `/work-items`, `/work-items/[id]`, Work Item modal (`5w-m`), `/settings/team/work-item-templates`, and `/settings/app/tags` at `1440px`, `1024px`, and `768px`.
   - `tests/visual/work-items.spec.ts`: Verifies Board `5w`, `5w-m`, `5w-b`, `5w-l`, `5.1`, `5w.1`, `7` (Templates & Tags), and `7.7` geometry and zero horizontal overflow at `1440px`, `1024px`, and `768px`.
6. **Required Quality Gates**: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, `npm run test:e2e`.

---

## Affected Areas

### Files / Components Likely to Be Inspected (Inspect Only)
- `src/persistence/schema/common.ts` — shared `auditColumns()` helper
- `src/persistence/schema/organization.ts`, `calendar.ts` — `trains`, `teams`, `members`, `pis`, `iterations`, `milestones` FKs and `record_status`
- `src/app/api/organization/http.ts` & `src/application/organization/errors.ts` — shared HTTP adapter, `requireActive`, `writeOrganization` SQLSTATE conflict mapping
- `src/ui/shell/OrganizationContext.tsx` & `src/ui/shell/PreferencesContext.tsx` — active Team/ART context and local operator identity
- `src/ui/registry/WorkItemModalLayout.tsx` — reusable modal header/meta/details skeleton
- `src/ui/glossary/GlossaryTerm.tsx` — shared F022 contextual Glossary trigger and card
- `src/ui/icons/kumiko-icons.ts` — existing 48 Kumiko icons (`close-item`, `copy-link`, `more`, `expand`, `close`, `edit`, `add`, `check`, `warning`, `flag-blocked`, `commit-committed`, `commit-stretch`, `drag`, etc.)

### Files / Components Likely to Be Added or Modified
- **Persistence**:
  - Add `src/persistence/schema/workflows.ts` (`workflowStates`, `workflows`, `workflowStateOrder`)
  - Add `src/persistence/schema/work-items.ts` (`workItemKeySequences`, `workItems`, `workItemReproSteps`, `workItemChecklistTemplates`, `workItemChecklistItems`, `tags`, `workItemTags`, `workItemComments`, `workItemStateChanges`, `workItemTeamChanges`, `workItemHistoryEvents`)
  - Modify `src/persistence/schema/categories.ts` (add nullable `workflowId` FK → `workflows.id`)
  - Modify `src/persistence/schema/index.ts` (export `workflows`, `work-items`)
  - Add `src/persistence/migrations/0009_work_item_management.sql` + update `meta/_journal.json` & add `meta/0009_snapshot.json`
  - Modify `src/persistence/version.ts` (`APP_VERSION = '0.10.0'`)
- **Domain**:
  - Add `src/domain/work-items/` (`constants.ts`, `schemas.ts`, `layout.ts`, `checklists.ts`, `tags.ts`, `workflow-rules.ts`, `conversion.ts`, `read-models.ts`)
  - Modify `src/domain/settings/nav.ts` (activate `/settings/team/work-item-templates` and `/settings/app/tags`)
  - Modify `src/domain/glossary/destinations.ts` (promote `settings-work-item-templates`, `settings-tags`, `work-item`, `work-item-bug` to implemented) and `src/domain/glossary/data/glossary-data.json` (if any missing F007 terms need additions)
- **Application Services**:
  - Add `src/application/work-items/actor-resolver.ts` (F021 linked local operator resolution with `resolveActor()` fallback)
  - Add `src/application/work-items/workflow-seed-service.ts`
  - Add `src/application/work-items/work-item-service.ts`
  - Add `src/application/work-items/work-item-lifecycle-service.ts` (Close, Reopen, Remove, Restore, Delete, Change Type, Move Team, Duplicate, Conditional Undo)
  - Add `src/application/work-items/checklist-template-service.ts`
  - Add `src/application/work-items/tag-service.ts`
  - Modify `src/application/organization/organization-service.ts` (seed Delivery/Bug workflows on `createTrain`; add work-item + `TeamChange` delete guards on `deleteTrain`, `deleteTeam`, `deleteMember`)
  - Modify `src/application/organization/cadence-service.ts` (add work-item delete guards on `deletePi`, `deleteIteration`)
  - Modify `src/application/categories/category-service.ts` (assign `workflowId` on `createCategory` and `applySampleCatalog`; guard `updateCategory` `semanticRole`/`kind` changes while referenced and rebind unreferenced categories; add work-item delete guard on `deleteCategory`)
  - Modify `src/application/calendar/calendar-service.ts` (add work-item delete guard on `deleteMilestone`)
  - Modify `src/application/registry/registry-service.ts` (reconcile child `work_items.project_id` on `moveProjectFeatures` & `updateFeature` Project changes; guard `updateFeature` `owningTeamId` changes while referenced; add work-item + `TeamChange` delete guards on `deleteProject` and `deleteFeature`)
- **API Routes**:
  - Add `src/app/api/work-items/route.ts` (`GET`, `POST`)
  - Add `src/app/api/work-items/[id]/route.ts` (`GET`, `PATCH`, `DELETE`)
  - Add `src/app/api/work-items/[id]/checklists/route.ts` (`POST`) & `[itemId]/route.ts` (`PATCH`, `DELETE`)
  - Add `src/app/api/work-items/[id]/repro-steps/route.ts` (`POST`, `PUT` reorder) & `[stepId]/route.ts` (`PATCH`, `DELETE`)
  - Add `src/app/api/work-items/[id]/comments/route.ts` (`POST`)
  - Add `src/app/api/work-items/[id]/tags/route.ts` (`POST`) & `[tagId]/route.ts` (`DELETE`)
  - Add `src/app/api/work-items/[id]/{close,reopen,remove,restore,change-type,move-team,duplicate,undo-duplicate}/route.ts` (`POST`)
  - Add `src/app/api/settings/work-item-templates/route.ts` (`GET`, `POST`, `PUT` reorder) & `[id]/route.ts` (`PATCH`, `DELETE`)
  - Add `src/app/api/tags/route.ts` (`GET`, `POST`), `[id]/route.ts` (`PATCH`, `DELETE`), and `[id]/merge/route.ts` (`POST`)
- **Pages & UI**:
  - Add `src/app/work-items/page.tsx` and `src/app/work-items/[id]/page.tsx`
  - Add `src/app/settings/team/work-item-templates/page.tsx` and `src/app/settings/app/tags/page.tsx`
  - Modify `src/ui/registry/WorkItemPickers.tsx` (extend F006 `WorkItemSelect` & `WorkItemDatePicker` for grouped/avatar/dialog-aware Work Item pickers)
  - Add `src/ui/work-items/` (`WorkItemsLookupWorkspace.tsx`, `WorkItemDetailView.tsx`, `WorkItemModal.tsx`, `NewWorkItemModal.tsx`, `ChecklistTabs.tsx`, `ReproStepsEditor.tsx`, `DiscussionPanel.tsx`, `HistoryTimeline.tsx`, `CloseWorkItemDialog.tsx`, `RemoveWorkItemDialog.tsx`, `DeleteWorkItemDialog.tsx`, `ChangeTypeDialog.tsx`, `MoveTeamDialog.tsx`, `DuplicateWorkItemDialog.tsx`, `work-items.module.css`)
  - Add `src/ui/settings/WorkItemTemplatesSection.tsx` and `src/ui/settings/TagsSection.tsx`
  - Modify `src/ui/registry/RegistryWorkspace.tsx` and `FeaturesPanel.tsx` (add contextual `+ Work item` action and `View work items` link carrying selected Project context)
- **Documentation**:
  - Modify `README.md`, `docs/REPO_MAP.md`, `docs/architecture/{overview,domain-model,data-dictionary}.md`, `docs/operations/database-and-recovery.md`, `docs/feature-roadmap.md`, `CHANGELOG.md`
  - Add `docs/architecture/decisions/0009-work-item-management.md`

### Tests Likely to Be Added or Updated
- Add `tests/unit/work-items-domain.test.ts`
- Add `tests/integration/work-item-service.test.ts`
- Add `tests/integration/work-item-api.test.ts`
- Add `tests/integration/work-item-migration-backup.test.ts`
- Add `tests/e2e/work-items.spec.ts`
- Add `tests/visual/work-items.spec.ts`
- Update `tests/unit/glossary-integrity.test.ts` (for newly implemented F007 destinations/terms)
- Update `tests/integration/registry-migration-backup.test.ts` / `settings-persistence.test.ts` (latest migration tag `0008` → `0009` and `APP_VERSION` `0.9.0` → `0.10.0`)
- Update `tests/e2e/settings.spec.ts` (if asserting disabled count for `Work item templates` / `Tags` in Settings nav)

### Areas Explicitly Out of Scope
- `src/ui/shell/nav-config.ts` and `src/app/backlog/page.tsx` (primary nav unchanged; `/backlog` remains F008 placeholder)
- `src/app/preferences/` and `src/ui/preferences/` (no F021 Preferences changes)
- `src/domain/capacity/engine.ts` and `src/domain/calendar/grid.ts` (no capacity/velocity/actuals calculations)
- `Settings › ART settings › Workflows`, `Settings › Team settings › Sprint board`, Kanban columns, WIP limits (`F014`)
- Tasks (`F013`), Dependencies (`F010`), Plan Versions & PI/Sprint Commitments (`F012`–`F013`), Sprint Closure & Actuals (`F015`), Dashboards (`F016`–`F018`), Follow/Notifications
