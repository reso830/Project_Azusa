# Tasks: Project & Feature Registry (F006)

**Branch**: `006-project-feature-registry` | **Date**: 2026-12-12 (Handoff v3.2 update)  
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Data Model**: [data-model.md](./data-model.md) · **Contracts**: [contracts/api.md](./contracts/api.md)

## Conventions

- **Status legend**: `[x]` done · `[ ]` pending · `[~]` skipped
- **Parallel marker**: `[P]` indicates tasks touching distinct files with no shared edits that can run in parallel within the same phase
- **Phase dependencies**: `01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → 09` (every phase is additive and leaves the test suite, typecheck, and linter green)
- **Verification commands**: `npm run test:run` · `npm run lint` · `npm run format:check` · `npm run typecheck` · `npm run build` · `npm run test:visual` · `npm run test:e2e`

## Phase Summary

| Phase | Focus | Task IDs | User Stories |
|---|---|---|---|
| **Phase 01** | Pure Domain Rules, 16-Colour Feature Pastel Palette, Zod Schemas & Unit Tests | `T001–T003` | `US1, US2, US3, US4` |
| **Phase 02** | Drizzle Schema, Migration `0008_project_feature_registry.sql` & Migration/Backup Tests | `T004–T005` | `US1, US2, US4, US5` |
| **Phase 03** | Registry Application Service, Local HTTP API Routes & Persistence/Contract Tests | `T006–T009` | `US1, US2, US3, US4, US5` |
| **Phase 04** | Navigation Entry, `/projects` Workspace, Modals, Estimate History & E2E/A11y Suite | `T010–T015` | `US1, US2, US3, US4, US5` |
| **Phase 05** | Release Prep (Version Sync `0.8.0`, Living Documentation & Quality Gates) | `T016–T020` | `US5` |
| **Phase 06** | Browser Smoke Test (Real-Browser Verification of Merge State) | `T021–T026` | `US1, US2, US3, US4, US5` |
| **Phase 07** | Handoff v3.2 Update — Amendments 1.1–1.3, Visual-Fidelity UI Rebuild (Boards 4f & 4f.1) & Tests | `T027–T038` | `US1, US2, US3, US4, US5` |
| **Phase 08** | v3.2 Release Prep (Living Documentation & Quality Gates) | `T039–T041` | `US5` |
| **Phase 09** | v3.2 Browser Smoke Test (Boards 4f & 4f.1 Real-Browser Verification) | `T042–T045` | `US1, US2, US3, US4, US5` |

---

Phases 01–06 record the original v3.1 implementation and verification. Phase 07 supersedes their Project preset list, registry icon, and estimate revision editing rules. See the current [specification](spec.md).

## Phase 01: Pure Domain Rules, 16-Colour Feature Pastel Palette, Zod Schemas & Unit Tests

**Purpose**: Establish pure TypeScript domain contracts, the canonical 16-colour Feature pastel palette, Project hex presets, strict Zod validation schemas, and derived read-model helpers — verified deterministically with Vitest.

- [x] **T001** `[P]` `[US1, US2, US3, US4]` Create Feature pastel palette, Project colour presets, and registry read-model helpers
  - **Target files/components**: `src/domain/registry/feature-palette.ts`, `src/domain/registry/read-models.ts`
  - **Expected behavior**:
    - `feature-palette.ts`: Export `FEATURE_PASTEL_TOKENS` and `FEATURE_PASTEL_PALETTE` with all 16 predefined pastel entries (original 8 from Handoff §14.2 unchanged: `sky`, `aqua`, `lilac`, `sand`, `rose`, `moss`, `slate`, `clay`; plus 8 extended entries from `A4`: `coral`, `butter`, `mint`, `ice`, `periwinkle`, `orchid`, `tangerine`, `olive` with exact `bg`, `border`, and `swatch` hex values), `DEFAULT_FEATURE_COLOR_TOKEN = 'sky'`, `FEATURE_PASTEL_BY_TOKEN`, `getFeaturePastel(token)`, and `PROJECT_COLOR_PRESETS` (10 preset 6-digit hex swatches: `#2F62C8`, `#2E8B57`, `#C93A3A`, `#E8890C`, `#7A4CC2`, `#11806F`, `#B8407E`, `#3F4148`, `#A39C93`, `#00B0F0`).
    - `read-models.ts`: Export TypeScript contracts (`RegistryTrainOption`, `RegistryTeamOption`, `RegistryPiOption`, `ProjectSummary`, `EstimateRevisionView`, `FeatureSummary`, `FeatureDetail`, `RegistryView`) and pure helpers `deriveParticipatingTeams(featuresForProject)` (deduplicated, deterministically sorted by name) and `formatHighLevelEstimate(value, unit)` (e.g. `"15 days"`, `"4.5 weeks"`, `"20 SP"`, trimming trailing `.00` where whole).
  - **Constraints**: Pure TypeScript only; zero DB/React/Next.js imports; zero legacy abbreviated estimate labels (`A2`); never convert `days`/`weeks` to `SP`.
  - **Validation/test location**: `tests/unit/registry-domain.test.ts` (`T003`).
  - **Out-of-scope files/components**: Persistence (`Phase 02`), UI (`Phase 04`).

- [x] **T002** `[P]` `[US1, US2, US4]` Create strict Zod schemas for Projects, Features, and High-Level Estimate revisions
  - **Target files/components**: `src/domain/registry/schemas.ts`
  - **Expected behavior**:
    - Export `.strict()` Zod schemas:
      - `RegistryQuerySchema`: optional `trainId` UUID.
      - `CreateProjectSchema`: `trainId` (UUID), `name` (trimmed nonblank, 1–120 chars), optional nullable `description` (trimmed, blank → `null`, max 2000 chars), `color` (`^#[0-9A-Fa-f]{6}$`, normalized uppercase).
      - `UpdateProjectSchema`: at least one of `name`, `description`, `color` (`trainId` explicitly disallowed so Project ART is immutable in F006).
      - `HighLevelEstimateInputSchema`: `value` (finite number `> 0`, `<= 99999999.99`, at most 2 decimal places validated via the decimal-string check `/^\d+(\.\d{1,2})?$/` on `String(value)` — NOT `Math.round(v * 100) === v * 100` and NOT a float tolerance check), `unit` (`'days' | 'weeks' | 'sp'`), optional nullable `note` (trimmed, blank → `null`, max 500 chars).
      - `CreateFeatureSchema`: `projectId` (UUID), `owningTeamId` (UUID), `piId` (UUID), optional nullable `featureKey` (trimmed, blank → `undefined` for auto-generation, else 1–32 chars with no control/newline chars), `name` (trimmed nonblank, 1–160 chars), optional nullable `description` (max 4000 chars), optional nullable `targetDate` (real ISO calendar date `YYYY-MM-DD`, rejecting impossible dates like `2027-02-30`), `colorToken` (enum of the 16 `FEATURE_PASTEL_TOKENS`), optional nullable `initialEstimate` (`HighLevelEstimateInputSchema`).
      - `UpdateFeatureSchema`: at least one of `featureKey` (nonblank 1–32 chars), `name`, `projectId`, `owningTeamId`, `piId`, `description`, `targetDate`, `colorToken`.
      - `CreateEstimateRevisionSchema`: alias/wrapper around `HighLevelEstimateInputSchema`.
    - Export `normalizeKeyForCompare(key)` (`key.trim().toLowerCase()`) and `formatAutoFeatureKey(n)` (`F-${n}`).
  - **Constraints**: Pure TypeScript + `zod` only; reject unknown fields (including `priority` or `trainId` on Project update).
  - **Validation/test location**: `tests/unit/registry-domain.test.ts` (`T003`).
  - **Out-of-scope files/components**: Service/HTTP (`Phase 03`).

- [x] **T003** `[US1, US2, US3, US4]` Add comprehensive pure domain unit tests (`tests/unit/registry-domain.test.ts`)
  - **Target files/components**: `tests/unit/registry-domain.test.ts`
  - **Expected behavior**:
    - Verify all 16 `FEATURE_PASTEL_PALETTE` tokens match exact `bg`/`border`/`swatch` hex codes from `spec.md` (original 8 Handoff §14.2 + 8 new `A4` tokens) and unknown tokens fail validation.
    - Verify `CreateProjectSchema` and `UpdateProjectSchema` (valid hex, lowercase hex normalization, blank name rejected, unknown `trainId` rejected on update, empty update rejected).
    - Verify `CreateFeatureSchema` and `UpdateFeatureSchema` (blank/omitted `featureKey` normalizes for auto-gen, manual key trimmed, `> 32` chars or control chars rejected, `priority` rejected as unknown field, valid ISO `targetDate` accepted, `2027-02-30` and `2027-13-01` rejected).
    - Verify `HighLevelEstimateInputSchema` (and both `CreateFeatureSchema.initialEstimate` and `CreateEstimateRevisionSchema`): `0`, `-1`, `1.234`, `1.000000000001`, `100000000`, `NaN`, `Infinity`, invalid unit rejected; `0.25`, `0.29`, `1.1`, `1.13`, `4.35`, `4.5`, `15`, `99999999.99` with `days`/`weeks`/`sp` accepted, and `formatHighLevelEstimate` formatting (`"15 days"`, `"4.5 weeks"`, `"20 SP"`).
    - Verify `deriveParticipatingTeams` deduplicates and sorts Teams deterministically across multi-Team Features and returns `[]` for empty Projects.
  - **Constraints**: Zero DB/network/React imports; deterministic inputs.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Integration/E2E suites (`Phase 02`–`04`).

---

## Phase 02: Drizzle Schema, Migration `0008_project_feature_registry.sql` & Migration/Backup Tests

**Purpose**: Add `projects`, `feature_key_sequences`, `features`, and `feature_estimate_revisions` via additive migration `0008_project_feature_registry.sql` and verify `0007 → 0008` upgrades, SQL constraints, and CLI `db:backup`/`db:restore` round-trips.

- [x] **T004** `[US1, US2, US4, US5]` Add Registry Drizzle schema and commit additive migration `0008_project_feature_registry.sql`
  - **Target files/components**: `src/persistence/schema/registry.ts`, `src/persistence/schema/index.ts`, `src/persistence/migrations/0008_project_feature_registry.sql`, `src/persistence/migrations/meta/_journal.json`, `src/persistence/migrations/meta/0008_snapshot.json`
  - **Expected behavior**:
    - `registry.ts`: Define `projects`, `featureKeySequences`, `features`, and `featureEstimateRevisions` matching `data-model.md` exactly:
      - `projects`: `auditColumns()`, `trainId` FK → `trains.id` (`ON DELETE RESTRICT`), `name` nonblank check, `description`, `color` 6-digit hex check, `projects_train_name_unique` on `(train_id, lower(trim(name)))`, `projects_train_idx`.
      - `feature_key_sequences`: `trainId` PK/FK → `trains.id` (`ON DELETE CASCADE` so an empty ART can still be deleted after issuing auto keys), `lastNumber` integer `>= 0` default `0`, plus `created_at`/`updated_at`/`created_by`/`updated_by`.
      - `features`: `auditColumns()`, `trainId` / `projectId` / `owningTeamId` / `piId` FKs (`ON DELETE RESTRICT`), `featureKey` nonblank check, `name` nonblank check, `description`, `targetDate` ISO regex check, `colorToken` 16-token `IN (...)` check, `features_train_key_unique` on `(train_id, lower(trim(feature_key)))`, and ART-scoped indexes. No `priority` column.
      - `feature_estimate_revisions`: `auditColumns()`, `featureId` FK → `features.id` (`ON DELETE CASCADE`), `revisionNumber` integer `>= 1`, `estimateValue` `numeric(10, 2)` `> 0`, `estimateUnit` `IN ('days', 'weeks', 'sp')`, `note`, `feature_estimate_revisions_feature_rev_unique` on `(feature_id, revision_number)`.
    - Export `registry` from `src/persistence/schema/index.ts`.
    - Generate/commit reviewed `0008_project_feature_registry.sql`, update `_journal.json`, and commit `0008_snapshot.json`.
    - Update `tests/integration/settings-persistence.test.ts` and `tests/integration/preferences-migration-backup.test.ts` where they assert the latest migration tag (`0007_preferences` → `0008_project_feature_registry`).
  - **Constraints**: Never modify `0000`–`0007` migrations; zero changes to existing M0/F020/F021 tables.
  - **Validation/test location**: `tests/integration/registry-migration-backup.test.ts` (`T005`).
  - **Out-of-scope files/components**: `APP_VERSION` bump (`Phase 05`).

- [x] **T005** `[US5]` Add upgrade migration, SQL constraint & CLI backup/restore integration tests (`tests/integration/registry-migration-backup.test.ts`)
  - **Target files/components**: `tests/integration/registry-migration-backup.test.ts`
  - **Expected behavior**:
    - Upgrade a populated `0007_preferences` PGlite cluster through `0008_project_feature_registry.sql` and verify 100% of existing M0, F020, and F021 records survive intact.
    - Verify SQL constraints: case-insensitive per-ART unique Project name and Feature key, invalid hex/pastel token/estimate unit/`estimate_value <= 0`/`revision_number < 1` rejected, `ON DELETE RESTRICT` blocks deleting a Project with Features, `ON DELETE CASCADE` deletes `feature_estimate_revisions` when a Feature is deleted, and `feature_key_sequences.train_id` `ON DELETE CASCADE` allows deleting an ART after deleting its Feature(s) and Project(s).
    - Populate all 4 tables and verify CLI `db:backup` → `db:restore` round-trips every row (including `feature_key_sequences.last_number`) cleanly.
  - **Constraints**: Real PGlite in isolated temp directory; clean up temp dirs.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Service/HTTP routes (`Phase 03`).

---

## Phase 03: Registry Application Service, Local HTTP API Routes & Persistence/Contract Tests

**Purpose**: Implement transactional registry business logic and `/api/registry/*` HTTP route adapters with full real-PGlite service and API contract tests.

- [x] **T006** `[US1, US2, US3, US4, US5]` Implement `src/application/registry/registry-service.ts` and add Project/Feature delete guards to `organization-service.ts` and `cadence-service.ts`
  - **Target files/components**: `src/application/registry/registry-service.ts`, `src/application/organization/organization-service.ts`, `src/application/organization/cadence-service.ts`
  - **Expected behavior**:
    - `getRegistryView(db, query)` (**read-only**): Lists active ARTs, resolves `selectedTrainId` (explicit active ART, or first active ART, or `null` if none; `404` if missing, `409` via `requireActive` if archived), loads Projects with derived `featureCount` and `participatingTeams`, loads Features with resolved Project/Team/PI labels (including `(Archived)` status for any archived Team/PI still referenced by an existing Feature) and `currentEstimate` + `estimateRevisionCount`.
    - `createProject(db, input)`: Validates `CreateProjectSchema`, verifies ART exists (`404`) and is active (`409` via `requireActive`), wraps insert in `writeOrganization` (mapping duplicate name `23505` to `ConflictError`).
    - `updateProject(db, id, input)`: Validates `UpdateProjectSchema`, verifies Project exists (`404`) and parent ART is active (`409` via `requireActive`), updates only `name`, `description`, `color`, `updated_at`, `updated_by` (`train_id` immutable) via `writeOrganization`.
    - `deleteProject(db, id)`: Inside `writeOrganization`, verifies Project exists (`404`) and parent ART is active (`409` via `requireActive`), checks child Feature count (`409 CONFLICT` with clear count message if `> 0`), deletes permanently.
    - `getFeatureDetail(db, id)`: Verifies Feature exists (`404`) and parent ART is active (`409` via `requireActive`, consistent with `getRegistryView`), and returns full Feature summary plus ordered `estimateHistory` (`revision_number ASC`, Revision 1, 2, …) with `createdAt`/`createdBy`.
    - `createFeature(db, input)`: Inside `writeOrganization`: validates `CreateFeatureSchema`, verifies Project, Team, and PI exist (`404`), all belong to the **same ART** (`400 VALIDATION_ERROR` on mismatch), and ART/Team/PI are all active (`409 CONFLICT` via `requireActive`); generates monotonic `F-<n>` via `feature_key_sequences` (skipping any `F-<n>` already claimed case-insensitively by a manual key and saving the final `last_number`) when `featureKey` is omitted/blank, or validates manual key uniqueness (`409 CONFLICT`); inserts Feature and optional `Revision 1` High-Level Estimate.
    - `updateFeature(db, id, input)`: Inside `writeOrganization`: validates `UpdateFeatureSchema`, verifies Feature exists (`404`) and parent ART is active (`409` via `requireActive`), enforces that `projectId`/`owningTeamId`/`piId` all match the Feature's **persisted `train_id`** (`400 VALIDATION_ERROR` even if all three are switched to another ART together), allows keeping an already-archived Team/PI unchanged while rejecting reassignment to a different archived Team/PI (`409` via `requireActive`), enforces case-insensitive per-ART key uniqueness (`409`) without altering `id`, and updates audit metadata.
    - `deleteFeature(db, id)`: Inside `writeOrganization` (which maps SQLSTATE `23505`/`23503`/`23001` to `409 CONFLICT`), verifies Feature exists (`404`) and parent ART is active (`409` via `requireActive`), deletes Feature (cascading `feature_estimate_revisions`), and preserves `feature_key_sequences.last_number`.
    - `addFeatureEstimateRevision(db, featureId, input)`: Inside `writeOrganization`, verifies Feature exists (`404`) and parent ART is active (`409` via `requireActive`), computes `nextRevision = max(revision_number) + 1` (or `1`), appends row to `feature_estimate_revisions` without modifying prior rows, and returns `{ revision, feature }`.
    - Upstream delete guards: add explicit `$count(projects)` / `$count(features)` checks in `deleteTrain` and `deleteTeam` (`organization-service.ts`) and `deletePi` (`cadence-service.ts`) throwing `ConflictError` with accurate messages mentioning Projects/Features before executing `DELETE`.
  - **Constraints**: Reuse `OrganizationError` subclasses, `requireActive()`, `writeOrganization()`, and `resolveActor()`; zero modifications to `PlanVersion`/commitment/capacity/calendar tables; no `update`/`delete` methods for individual estimate revisions.
  - **Validation/test location**: `tests/integration/registry-service.test.ts` (`T008`).
  - **Out-of-scope files/components**: HTTP routes (`T007`), UI (`Phase 04`).

- [x] **T007** `[US1, US2, US3, US4, US5]` Implement `/api/registry/*` HTTP route handlers
  - **Target files/components**: `src/app/api/registry/route.ts`, `src/app/api/registry/projects/route.ts`, `src/app/api/registry/projects/[id]/route.ts`, `src/app/api/registry/features/route.ts`, `src/app/api/registry/features/[id]/route.ts`, `src/app/api/registry/features/[id]/estimates/route.ts`
  - **Expected behavior**:
    - Wire all 9 endpoints exactly as specified in `contracts/api.md`, reusing `src/app/api/organization/http.ts` (`readQuery`, `readBody`, `readId`, `requireNoQuery`, `organizationDb`, `organizationResponse`) with `Cache-Control: no-store`, `201` on `POST` creates, `200` on `GET`/`PATCH`/`DELETE`, and standard error envelopes (`400`/`404`/`409`/`503`).
  - **Constraints**: No `PATCH` or `DELETE` route for estimate revisions.
  - **Validation/test location**: `tests/integration/registry-api.test.ts` (`T009`).
  - **Out-of-scope files/components**: UI (`Phase 04`).

- [x] **T008** `[P]` `[US1, US2, US3, US4, US5]` Add real-PGlite service integration tests (`tests/integration/registry-service.test.ts`)
  - **Target files/components**: `tests/integration/registry-service.test.ts`
  - **Expected behavior**:
    - Build deterministic fixtures matching Brief §8: one ART with multiple Projects, one Project with Features from different Teams and across different PIs, a Feature with multiple High-Level Estimate revisions, invalid cross-ART ownership, and empty Projects/Features.
    - Verify automatic key monotonicity (`F-1`, `F-2`), manual key override + collision skipping (`F-3` entered manually → next auto key is `F-4`), key editing preserving immutable `id` and updating `updated_at`/`updated_by`, case-insensitive per-ART uniqueness (while allowing the same key in another ART), cross-ART move rejection when `updateFeature` changes `projectId`, `owningTeamId`, and `piId` simultaneously to valid `ART B` IDs (`400`), archived ART/Team/PI rejection (`409` across `getRegistryView`, `getFeatureDetail`, `createProject`, `updateProject`, `deleteProject`, `createFeature`, `updateFeature`, `deleteFeature`, and `addFeatureEstimateRevision`) vs allowing unrelated edits on an existing Feature whose Team/PI was archived later, append-only Estimate History preserving earlier revisions and audit fields, blocked Project deletion (`409`), blocked Feature deletion using a **test-only** dependent table (`CREATE TABLE probe (feature_id text REFERENCES features(id) ON DELETE RESTRICT)`) asserting `409` and confirming the Feature, its `feature_estimate_revisions`, and `feature_key_sequences.last_number` remain unchanged (never adding `probe` to schema or migrations), unreferenced Feature deletion cascading estimates while never reusing deleted automatic keys, deleting Feature → Project → ART succeeding after auto-key issuance (verifying `feature_key_sequences` cascade), and accurate `409` messages from `deleteTrain`, `deleteTeam`, and `deletePi` when referenced by Projects/Features.
  - **Constraints**: Isolated temp PGlite per test file.
  - **Validation/test location**: `npm run test:run` exits `0`.
  - **Out-of-scope files/components**: UI tests (`Phase 04`).

- [x] **T009** `[P]` `[US1, US2, US3, US4, US5]` Add HTTP contract tests (`tests/integration/registry-api.test.ts`)
  - **Target files/components**: `tests/integration/registry-api.test.ts`
  - **Expected behavior**:
    - Exercise every endpoint in `contracts/api.md` covering `200`, `201` (including float-sensitive estimates `0.29`, `1.1`, `1.13`, `4.35`), `400 VALIDATION_ERROR` (cross-ART mismatch including `PATCH` switching `projectId`, `owningTeamId`, and `piId` together to `ART B`, invalid estimate precision/unit including `1.000000000001`, invalid calendar date, unknown fields like `trainId` on Project `PATCH` or `priority` on Feature), `404 NOT_FOUND`, `409 CONFLICT` (archived ART on `GET /api/registry`, `GET /api/registry/features/[id]`, `DELETE /api/registry/projects/[id]`, `DELETE /api/registry/features/[id]`, and all `POST`/`PATCH` writes; archived Team/PI via `requireActive`; duplicate Project name; duplicate Feature key; deleting non-empty Project), `503 DB_UNAVAILABLE`, and `Cache-Control: no-store`.
  - **Constraints**: Verify response JSON matches `contracts/api.md` shapes.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: UI (`Phase 04`).

---

## Phase 04: Navigation Entry, `/projects` Workspace, Modals, Estimate History & E2E/A11y Suite

**Purpose**: Expose **Projects & features** (`/projects`) under the **PI** navigation group, implement the lightweight Azusa v3 registry workspace and modals, and verify all user stories + accessibility in Playwright.

- [x] **T010** `[US1]` Add **Projects & features** (`/projects`) to the **PI** navigation group, refactor placeholder lookups by `href`, and update shell tests
  - **Target files/components**: `src/ui/shell/nav-config.ts`, `src/app/{page,program-board,pi-brief,backlog,sprint-planning,iteration,dashboard}/page.tsx`, `tests/e2e/foundation-smoke.spec.ts`, `tests/visual/shell-fidelity.spec.ts`
  - **Expected behavior**:
    - Insert `{ group: 'PI', title: 'Projects & features', href: '/projects', icon: 'legend', milestone: 'M1', feature: 'F006' }` as the **4th entry** (index 3, immediately after `Team PI brief`) in `destinations` in `src/ui/shell/nav-config.ts`, and export `getDestinationByHref(href)`.
    - Update all 7 placeholder pages (`src/app/{page,program-board,pi-brief,backlog,sprint-planning,iteration,dashboard}/page.tsx`) to look up their nav entry via `getDestinationByHref(...)` instead of positional `destinations[N]` indexing.
    - Update `tests/e2e/foundation-smoke.spec.ts` (menu order and treating `/projects` as an implemented route alongside `/capacity` and `/calendar`, not a placeholder) and `tests/visual/shell-fidelity.spec.ts` (`toHaveCount(10)` and skipping placeholder assertions for `/projects`).
    - Leave `FloatingHeader.tsx`, `OrganizationContext.tsx`, and F021 Preferences (`Open on launch`) untouched (`A5`).
  - **Constraints**: Reuse existing canonical Kumiko icon `'legend'`; zero changes to `kumiko-icons.ts`.
  - **Validation/test location**: `npm run test:run`, `npm run test:visual`, and `tests/e2e/foundation-smoke.spec.ts` exit `0`.
  - **Out-of-scope files/components**: `src/app/preferences/`, `src/ui/preferences/`.

- [x] **T011** `[US1, US3]` Build `/projects` route, `RegistryWorkspace`, `ProjectsPanel`, and `FeaturesPanel`
  - **Target files/components**: `src/app/projects/page.tsx`, `src/ui/registry/RegistryWorkspace.tsx`, `src/ui/registry/ProjectsPanel.tsx`, `src/ui/registry/FeaturesPanel.tsx`, `src/ui/registry/registry.module.css`
  - **Expected behavior**:
    - `page.tsx`: Set `metadata = { title: 'Projects & features · Azusa' }` and render page `<h1>Projects & features</h1>` hosting `RegistryWorkspace`.
    - `RegistryWorkspace`: Waits for `OrganizationContext.loading === false` (which already waits for `preferencesSettled`), then initializes local `selectedTrainId` from `OrganizationContext.selected.train?.id` (falling back to the first active ART if none is active), fetches `GET /api/registry?trainId=...`, allows switching active ARTs in local component state (no `?art=` URL query param) without mutating global header Team/PI/Sprint (`A5`), and renders actionable empty states (no active ARTs → link to `/settings/organization/arts-and-teams`; no Projects; no Features; no filter matches with reset button).
    - `ProjectsPanel`: Displays `"All projects"` option + ART-scoped Project list showing colour swatch, Project name, description preview, Feature count, derived participating Teams pills, and Create / Edit / Delete actions.
    - `FeaturesPanel`: Displays search input (key or title) + Project, Team, and PI filter dropdowns, Feature rows with pastel swatch/key (monospace tabular), title, Project badge, owning Team (with `(Archived)` badge when applicable), PI (with `(Archived)` badge when applicable), optional Target date, **Current High-Level Estimate** (or `"No estimate"`), and Create / Inspect & Edit / Delete actions.
    - Style using Azusa v3 warm-light tokens, `14px` white cards, `#EFEAE3` hairlines, `#E07F24` focus rings, and clean responsive layout across `1440px`, `1024px`, and `768px`.
  - **Constraints**: No kanban boards, timelines, dashboards, or Story Point roll-ups; no legacy abbreviated estimate labels.
  - **Validation/test location**: `tests/e2e/project-feature-registry.spec.ts` (`T015`).
  - **Out-of-scope files/components**: Modals (`T012`–`T014`).

- [x] **T012** `[P]` `[US1, US5]` Build `ProjectModal` and `DeleteConfirmModal`
  - **Target files/components**: `src/ui/registry/ProjectModal.tsx`, `src/ui/registry/DeleteConfirmModal.tsx`
  - **Expected behavior**:
    - `ProjectModal`: Compact Create/Edit Project modal displaying current ART context read-only, Name input, optional Description textarea, and Colour picker (`PROJECT_COLOR_PRESETS` rounded-square swatches `role="radiogroup"` + native `<input type="color">` custom hex picker), with inline validation and server error handling.
    - `DeleteConfirmModal`: Reusable confirmation dialog explicitly warning that deletion is permanent and cannot be undone, displaying any `409 CONFLICT` message cleanly if blocked by dependent records.
  - **Constraints**: Keyboard-accessible (`Escape` closes, focus management, proper `role="dialog"` / `aria-modal="true"` / `aria-labelledby`).
  - **Validation/test location**: `tests/e2e/project-feature-registry.spec.ts` (`T015`).
  - **Out-of-scope files/components**: Feature modals (`T013`–`T014`).

- [x] **T013** `[P]` `[US2, US4]` Build `FeatureModal` (Create Feature with auto/manual key, 16-pastel picker & optional initial High-Level Estimate)
  - **Target files/components**: `src/ui/registry/FeatureModal.tsx`
  - **Expected behavior**:
    - Compact modal scoped to the registry's selected ART: Project selector (defaults to currently selected Project if any), Owning Team selector (active Teams in ART only), PI selector (active PIs in ART only), Title input, optional Feature key input with helper copy explaining automatic `F-<n>` generation when left blank, optional Description, optional Target date (`<input type="date">`), 16-colour Feature pastel picker (`role="radiogroup"` with `role="radio"` and `aria-checked`, defaulting to `'sky'`, rendering each swatch's `bg`/`border`/`swatch` and accessible token label), and optional collapsible/inline **Initial High-Level Estimate** fields (value, unit `days`/`weeks`/`SP`, optional note).
    - When the selected ART has no active Teams or no active PIs, show an actionable inline notice linking to Settings rather than permitting an invalid submit.
  - **Constraints**: Zero `priority` field; zero custom hex Feature colour input (`A4`); strict canonical terminology (`A2`).
  - **Validation/test location**: `tests/e2e/project-feature-registry.spec.ts` (`T015`).
  - **Out-of-scope files/components**: Feature inspect/edit & Estimate History (`T014`).

- [x] **T014** `[US2, US3, US4]` Build `FeatureDetailModal` (Inspect/Edit Feature + Append-Only Estimate History)
  - **Target files/components**: `src/ui/registry/FeatureDetailModal.tsx`
  - **Expected behavior**:
    - Loads `GET /api/registry/features/[id]` to display full Feature details (ART, Project, Owning Team, PI, Feature key, Name, Description, Target date, 16-colour pastel swatch, creation/update audit metadata) with inline edit form calling `PATCH /api/registry/features/[id]`.
    - If the Feature's current Owning Team or PI is archived, display it as the current selected option labeled `(Archived)` so unrelated edits succeed while keeping other selectable options restricted to active Teams/PIs.
    - Displays **Current High-Level Estimate** summary and chronological **Estimate History** (`Revision 1`, `Revision 2`, …) with numeric value, unit (`days`/`weeks`/`SP`), optional note, timestamp, and actor — strictly read-only with zero edit/delete buttons on past revisions.
    - Includes an **Add Estimate Revision** form (`POST /api/registry/features/[id]/estimates`) that appends `Revision N+1`, refreshes history immediately, and shows clear inline validation/server errors on invalid input.
  - **Constraints**: Consistent terminology (**High-Level Estimate**, **Estimate History**, **Revision N**, **Current High-Level Estimate**); no unit conversion to `SP`.
  - **Validation/test location**: `tests/e2e/project-feature-registry.spec.ts` (`T015`).
  - **Out-of-scope files/components**: Stories, Bugs, Dependencies (`F007`+).

- [x] **T015** `[US1, US2, US3, US4, US5]` Add Playwright E2E and accessibility test suite (`tests/e2e/project-feature-registry.spec.ts`)
  - **Target files/components**: `tests/e2e/project-feature-registry.spec.ts`
  - **Expected behavior**:
    - Walk US1–US5 end-to-end: navigate via **PI → Projects & features** (`/projects`), verify direct navigation to `/projects` defaults to the global header Team's ART even when that ART is **not** the first ART in the list, verify ART selector isolation from global header, create/edit Project (preset + custom colour), create multi-Team and multi-PI Features under one Project (verifying auto-key `F-1`/`F-2`, manual key override, key edit, 16-colour pastel swatches defaulting to `'sky'`, and derived participating Teams), test ART-wide search and Project/Team/PI filters, record initial and subsequent High-Level Estimate revisions (verifying Revision 1 preservation and canonical terminology), verify blocked Project deletion when Features exist, delete unreferenced Feature and verify key non-reuse on next auto-generated Feature, delete empty Project, verify reload persistence, and run `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px`.
    - Clean up all test-created records in `afterAll` so shared Playwright DB state stays clean.
  - **Constraints**: Never import helpers from another `.spec.ts` file; follow existing `tests/e2e/` isolation conventions.
  - **Validation/test location**: `npm run test:e2e`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Existing F001–F021 E2E specs (except `T010` nav count update if needed).

---

## Phase 05: Release Prep (MANDATORY)

**Purpose**: Synchronize version (`0.8.0`) and all affected living documentation per Constitution Principle VI and the Definition of Done, then verify all repository quality gates.

- [x] **T016** `[US5]` Bump application version to `0.8.0`
  - **Target files/components**: `package.json`, `package-lock.json` (root `version` and `packages[""].version`), `src/persistence/version.ts` (`APP_VERSION = '0.8.0'`), plus update any version assertion in existing unit/integration tests
  - **Expected behavior**: All version surfaces consistently report `0.8.0` without altering any dependency versions.
  - **Constraints**: Zero new dependencies; `npm run test:run` green.
  - **Validation/test location**: `npm run test:run` and `/api/about` / `/api/health` version check.

- [x] **T017** `[P]` `[US5]` Update architecture & operations documentation and add ADR 0007
  - **Target files/components**: `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/operations/database-and-recovery.md`, `docs/architecture/decisions/0007-project-feature-registry.md`
  - **Expected behavior**:
    - `domain-model.md`: Reflect F006 implementation status, canonical High-Level Estimate terminology (replacing any legacy abbreviated estimate terms), 16-colour Feature pastel palette, and safe permanent deletion rules.
    - `data-dictionary.md`: Document `projects`, `feature_key_sequences`, `features`, `feature_estimate_revisions`, and migration `0008_project_feature_registry.sql` under `0.8.0`.
    - `overview.md`: Add F006 `/projects` registry route, `/api/registry/*`, and `src/domain/registry/` + `src/application/registry/` boundaries.
    - `database-and-recovery.md`: Update version to `0.8.0` and latest migration to `0008_project_feature_registry`.
    - `0007-project-feature-registry.md`: Record F006 architectural decisions (`A1`–`A5`: monotonic non-reused per-ART keys with `ON DELETE CASCADE` on `feature_key_sequences.train_id`, High-Level Estimate terminology & append-only history, safe permanent deletion without archival UI, 16-colour shared pastel palette, ART-scoped `/projects` isolation, and reusing the canonical `legend` Kumiko icon because the 47-icon set has no dedicated project icon).
  - **Constraints**: Explain why/what/where concisely; avoid duplicating full spec prose.
  - **Validation/test location**: `tests/unit/docs-completeness.test.ts` (`T019`).

- [x] **T018** `[P]` `[US5]` Update `README.md`, `docs/REPO_MAP.md`, `docs/features/006-project-feature-registry.md`, `docs/feature-roadmap.md`, and `CHANGELOG.md`
  - **Target files/components**: `README.md`, `docs/REPO_MAP.md`, `docs/features/006-project-feature-registry.md`, `docs/feature-roadmap.md`, `CHANGELOG.md`
  - **Expected behavior**:
    - `README.md`: Update implemented feature summary (`F001–F006`, `F020`, `F021`, `0.8.0`) and `/projects` route description.
    - `docs/REPO_MAP.md`: Add F006 entry points (`src/app/projects/`, `src/ui/registry/`, `src/app/api/registry/`, `src/domain/registry/`, `src/application/registry/`, `src/persistence/schema/registry.ts`, `0008_project_feature_registry.sql`, `specs/006-project-feature-registry/`).
    - `docs/features/006-project-feature-registry.md`: Replace the draft brief's legacy abbreviated estimate labels (`EEv1`/`EEv2`/`EEv3`) with canonical `Revision 1 / 2 / 3` and `High-Level Estimate` per `A2`.
    - `docs/feature-roadmap.md`: Link `docs/features/006-project-feature-registry.md` and `specs/006-project-feature-registry/tasks.md` (leave `[ ]` unticked until explicit operator UAT acceptance per roadmap rule, or tick when operator confirms UAT).
    - `CHANGELOG.md`: Add `0.8.0` entry summarizing F006 Project & Feature Registry additions.
  - **Constraints**: Accurate relative links; no broken markdown links.
  - **Validation/test location**: `tests/unit/docs-completeness.test.ts` (`T019`).

- [x] **T019** `[US5]` Docs sanity check
  - **Target files/components**: All updated docs in `T017`–`T018` and `tests/unit/docs-completeness.test.ts`
  - **Expected behavior**: Verify zero stale references, zero broken links, consistent `0.8.0` version references, and zero legacy abbreviated estimate labels in F006 docs/UI/code.
  - **Constraints**: `npx vitest run tests/unit/docs-completeness.test.ts` passes.
  - **Validation/test location**: `npm run test:run`.

- [x] **T020** `[US5]` Run all repository quality gates
  - **Target files/components**: Full repository
  - **Expected behavior**: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, and `npm run test:e2e` all exit `0`.
  - **Constraints**: Fix any regression before proceeding to Phase 06.
  - **Validation/test location**: CLI exit codes (`0` for every gate).

### Phase 05 verification (2026-12-11)

- Lint, formatting, typecheck, and the production build passed. Vitest passed all 283 tests. On the isolated instance, About and the database healthy marker reported `0.8.0`, and `/api/health` reported `0008_project_feature_registry` as the latest migration.
- Both Playwright projects (`test:visual` and `test:e2e`) ran together on the isolated database and exited `0` after 17.1 minutes. All 30 visual tests and 25 end-to-end tests passed on the first attempt in that run. The remaining end-to-end test, F020 Team defaults, passed on retry after a navigation timeout. The run used one worker and a temporary 15-second assertion timeout. The checked-in Playwright configuration was unchanged.

---

## Phase 06: Browser Smoke Test (MANDATORY)

**Purpose**: Walk each user story's **Independent Test** in a real browser against the to-be-merged `0.8.0` state. Ordered AFTER Release Prep so it exercises the actual merge state.

- [x] **T021** `[US1]` Walk US1 Independent Test in a real browser (PI navigation → `/projects`, ART selector isolation from global header, Project create/edit with preset & custom colour, empty Project validity, duplicate name rejection); record result.
- [x] **T022** `[US2]` Walk US2 Independent Test in a real browser (multi-Team & multi-PI Features under one Project, auto-key `F-1`/`F-2` + manual override + key edit, 16-colour pastel picker, derived participating Teams, ART-scoped Team/PI selectors); record result.
- [x] **T023** `[US3]` Walk US3 Independent Test in a real browser (`"All projects"` view, search by key/title, Project/Team/PI filters, empty filter reset, Feature inspect view); record result.
- [x] **T024** `[US4]` Walk US4 Independent Test in a real browser (Feature with no estimate → **Revision 1** → **Revision 2**, verify **Revision 1** preserved with audit metadata, **Current High-Level Estimate** updates, canonical terminology, no unit conversion to `SP`, reload persistence); record result.
- [x] **T025** `[US5]` Walk US5 Independent Test in a real browser (blocked Project delete when Features exist, unreferenced Feature permanent delete + key non-reuse on next auto-generated Feature, empty Project permanent delete, full reload persistence); record result.
- [x] **T026** `[US1, US2, US3, US4, US5]` Confirm empty, loading, and error states, keyboard navigation (Tab, Enter, Escape on modals and swatch radiogroups), non-colour status cues, and clean responsive rendering at `1440px`, `1024px`, and `768px`; record result.

### Phase 06 verification (2026-12-11)

Chromium (Playwright) drove a production `0.8.0` build on an isolated, freshly migrated database. Two ARTs were seeded through the organization API. The global header was set to a Team in the ART that sorts second, so the registry's default ART could be told apart from the first ART.

- **T021 (US1):** Passed. The registry opened on the header's ART, not the first ART. Switching ARTs on the page left the header, the stored context, and the URL unchanged. Projects were created with a preset colour and edited with a custom colour, and an empty Project stayed valid. A blank name was blocked, and a duplicate name differing only in case and spacing returned `409`. Changes persisted after reload.
- **T022 (US2):** Passed. Owning Team and PI selectors listed only the ART's active records. The colour picker offered 16 swatches, defaulted to `sky`, and responded to the arrow, Home, and End keys. Keys were issued as `F-1`, `F-2`, manual `F-3`, then automatic `F-4`, skipping the manual key. A duplicate `f-1` returned `409`. Changing a key kept the Feature's ID and estimate. Participating Teams were derived from the Project's Features.
- **T023 (US3):** Passed. All projects, case-insensitive search by key or title, and combined Project, Team, and PI filters worked. The no-match state offered a reset that also cleared the Project selection, and filters survived the inspect view.
- **T024 (US4):** Passed. A Feature went from "No estimate" to Revision 1 (15 days) to Revision 2 (4.5 weeks). Revision 1 kept its value, timestamp, and actor after Revision 2 and after reload. Revisions have no edit or delete control, and the API returned `405`/`404` for those methods. `0`, `-5`, `1.234`, `hours`, and `SP` returned `400`, and the browser also blocked invalid values.
- **T025 (US5):** Passed. Deleting a Project with Features was blocked with a count of its Features. Deleting a Team, PI, or ART with registry references returned `409` with specific messages. Deleting Features removed their revisions. The next automatic key was `F-6` after `F-5` was deleted. The empty Project was deleted, and every change persisted after reload.
- **T026:** Passed. The loading, empty, error (with Retry and Use default ART), and no-match states rendered. Archived Teams showed "(Archived)" in rows and filters, stayed selected in Feature details so unrelated edits saved, and were excluded from Create Feature. Selected states have non-colour cues. No viewport showed horizontal overflow at `1440px`, `1024px`, or `768px`.
- **Fixes after the first walk:** The Create Feature fields now span the 620px dialog instead of a narrow grid column. Revision labels read "Revision 1 15 days" rather than running together. Dialogs and action menus return focus to the control that opened them, in the registry and in Settings. Project presets have colour names. About reads the build ID from the configured build directory. A rebuilt production build confirmed each fix in the browser.
- The loading and error states used intercepted requests rather than a real database failure. No screen reader was used. After the shared dialog and About fixes, CI passed Vitest and both Playwright projects on `12a0452`.

---

## Phase 07: Handoff v3.2 Update — Amendments 1.1–1.3, Visual-Fidelity UI Rebuild (Boards 4f & 4f.1) & Tests

**Purpose**: Apply `docs/handoffs/azusa-handoff-v3.2.zip` (`AZUSA_HANDOFF_UPDATE_v3.2.md`) on top of baseline `91882c8`: three domain/API amendments (`1.1` editable latest estimate revision, `1.2` 16 Project swatch presets derived from `feature-palette.ts`, `1.3` Move-all features on blocked Project delete + `nextFeatureKey` read-only preview) and a full Visual-Fidelity UI rebuild matching Boards **4f** (`ProjectsRegistry.dc.html`) and **4f.1** (`ProjectsDialogs.dc.html`), with **zero database migration changes**.

- [x] **T027** `[US1, US4, US5]` Update domain contracts for v3.2 amendments (`1.1`–`1.3`, singular units, `nextFeatureKey`)
  - **Target files/components**: `src/domain/registry/feature-palette.ts`, `src/domain/registry/schemas.ts`, `src/domain/registry/read-models.ts`, `tests/unit/registry-domain.test.ts`
  - **Expected behavior**:
    - `feature-palette.ts`: Derive `PROJECT_COLOR_PRESETS` directly from `FEATURE_PASTEL_PALETTE.map((p) => p.swatch)` (16 swatch tones in palette order; single palette source of truth, v3.2 §1.2) and export a helper resolving a hex colour to its preset token label or `'Custom'`.
    - `schemas.ts`: Add `UpdateEstimateRevisionSchema` (`.strict()` partial of `HighLevelEstimateInputSchema` requiring at least one field, v3.2 §1.1) and `MoveProjectFeaturesSchema` (`z.strictObject({ targetProjectId: uuid })`, v3.2 §1.3).
    - `read-models.ts`: Add `editedAt: string | null` and `editedBy: string | null` to `EstimateRevisionView`, add `nextFeatureKey: string | null` to `RegistryView`, and update `formatHighLevelEstimate(value, unit)` so `1` renders singular (`1 day`, `1 week`, `1 SP`, v3.2 §6).
    - Update `tests/unit/registry-domain.test.ts` to cover the 16 derived Project presets, custom hex acceptance, `UpdateEstimateRevisionSchema`, `MoveProjectFeaturesSchema`, and singular/plural unit formatting.
  - **Constraints**: Zero DB schema/migration changes; pure TypeScript + Zod only.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Persistence migrations (`0008_project_feature_registry.sql` unchanged).

- [x] **T028** `[US4, US5]` Implement v3.2 service operations (`updateLatestEstimateRevision`, `moveProjectFeatures`, `nextFeatureKey` preview) and new API routes
  - **Target files/components**: `src/application/registry/registry-service.ts`, `src/app/api/registry/features/[id]/estimates/[revisionId]/route.ts`, `src/app/api/registry/projects/[id]/move-features/route.ts`, `tests/integration/registry-service.test.ts`, `tests/integration/registry-api.test.ts`
  - **Expected behavior**:
    - `getRegistryView`: Compute read-only `nextFeatureKey` (next unused `F-<n>` without mutating `feature_key_sequences`, or `null` when `selectedTrainId` is `null`).
    - `mapEstimate`: Set `editedAt` / `editedBy` from `updatedAt.toISOString()` / `updatedBy` when `updatedAt.getTime() !== createdAt.getTime()`, otherwise `null` (v3.2 §1.1).
    - `updateLatestEstimateRevision(db, featureId, revisionId, input, options)`: Inside `writeOrganization` (row-locking the Feature `FOR UPDATE`), verify Feature exists (`404`), parent ART is active (`409` via `requireActive`), revision exists on that Feature (`404`), and `revision.revisionNumber === max(revisionNumber)` (`409 CONFLICT` on any earlier revision); update `estimateValue`/`estimateUnit`/`note`/`updatedAt`/`updatedBy` (preserving `revisionNumber`, `createdAt`, `createdBy`) and touch `features.updatedBy`; return `{ revision, feature }`.
    - `moveProjectFeatures(db, projectId, input, options)`: Inside `writeOrganization`, verify source and target Projects exist (`404`), `targetProjectId !== projectId` (`400`), same ART (`400`), and parent ART is active (`409` via `requireActive`); update `features.projectId`, `updatedAt`, `updatedBy` for all features in source Project in one transaction (leaving keys, owning Teams, PIs, and Estimate History untouched); return `{ moved, project, target }`.
    - Wire `PATCH /api/registry/features/[id]/estimates/[revisionId]` (`200`) and `POST /api/registry/projects/[id]/move-features` (`200`).
    - Add full service & HTTP contract tests covering v3.2 §7 (latest revision edit succeeds & sets `editedAt`/`editedBy`, `409` on earlier revision and once a newer revision is added, `404` on wrong feature/revision pair, `409` on archived ART; move-features same-ART only, same-id `400`, cross-ART `400`, archived ART `409`, counts & untouched keys/owners/estimates, source deletable afterwards).
  - **Constraints**: Reuse `writeOrganization`, `requireActive`, and `src/app/api/organization/http.ts`; zero DB migration changes.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: UI components (`T029`–`T037`).

- [x] **T029** `[P]` `[US1]` Add canonical Kumiko `projects` icon and shared Toast & Error box components
  - **Target files/components**: `src/ui/icons/kumiko-icons.ts`, `src/ui/shell/nav-config.ts`, `src/ui/registry/RegistryToast.tsx` (or shared shell Toast), `src/ui/registry/RegistryErrorBox.tsx`, `src/ui/registry/registry.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `azusa-handoff-v3.2/icons/svg/projects.svg`, `prototype/ProjectsDialogs.dc.html#L28` (Toast: sumi-ink `12px` radius, `44px` height, mint `#9FD8B0` kumiko check, bottom-left, 4s auto-dismiss, `role="status"`, one at a time, mono semibold keys), and `prototype/ProjectsDialogs.dc.html#L24` (Error box: `#FDECEA`, `10px` radius, `#8E1B12` text, 16px warning icon, `role="alert"`, linked via `aria-describedby`).
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: toast visible/replaced, error box attached below invalid field.
    - **Provenance**: lifted from prototype CSS (`ProjectsDialogs.dc.html#L13-L28`) and canonical `icons/svg/projects.svg`.
    - **Done when**: Tier 1 (`test:visual` geometry) green at `1440px` and Tier 2 screenshots reviewed against `04f.1-projects-features-dialogs.png`.
  - **Constraints**: Update `nav-config.ts` `/projects` icon from `'legend'` to `'projects'`.
  - **Validation/test location**: `tests/visual/project-feature-registry.spec.ts` (`T037`) and `tests/e2e/project-feature-registry.spec.ts` (`T038`).

- [x] **T030** `[US1]` Header page-specific ART switcher pill & `/projects` title row with single `+ New ⌄` menu
  - **Target files/components**: `src/ui/shell/FloatingHeader.tsx`, `src/ui/shell/shell.module.css`, `src/ui/registry/RegistryWorkspace.tsx`, `src/ui/registry/registry.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/ProjectsRegistry.dc.html#L25-L63` and `screenshots/04f-projects-features.png` — page-specific ART switcher pill in the floating header (`Payments ART ⌄`, persimmon tint `#FCEFE2` when browsing another ART, 290px dropdown with active ARTs and persimmon check, exact tooltips from v3.2 §2.1), replacing the page-level `artBar`; title row with `Projects & features` on left and single `44px` ink `+ New ⌄` button on right (`New feature`, `New project`) with inline muted disabled reasons when a feature cannot be created.
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: default ART, browsing other ART (`#FCEFE2` tint), `+ New` menu open (enabled & disabled `New feature` states).
    - **Provenance**: lifted from prototype CSS (`ProjectsRegistry.dc.html#L13-L63`).
    - **Done when**: Tier 1 (`test:visual` geometry) green at `1440px` and Tier 2 screenshots reviewed against `04f-projects-features.png`, `04f-projects-features-1024.png`, and `04f-projects-features-768.png`.
  - **Constraints**: Switching ART in the header pill MUST NOT mutate global `OrganizationContext` Team, PI, or Sprint (`A5`).
  - **Validation/test location**: `tests/visual/project-feature-registry.spec.ts` (`T037`), `tests/visual/shell-fidelity.spec.ts`, and `tests/e2e/project-feature-registry.spec.ts` (`T038`).

- [x] **T031** `[P]` `[US1]` Rebuild `ProjectsPanel` to match Board 4f left Projects card (`300px`)
  - **Target files/components**: `src/ui/registry/ProjectsPanel.tsx`, `src/ui/registry/registry.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/ProjectsRegistry.dc.html#L64-L82` and `screenshots/04f-projects-features.png` / `04f-projects-features-project.png` — `300px` (`248px` at `<=1180px`, hidden into filter pill at `<=900px`) card with `"Projects"` header + uppercase `"FEATURES"` count label, `All projects` row + compact project rows (10px colour square, name, right-aligned mono count with tooltip, Persimmon Tint selected state, hover/focus/selected `⋯` menu with `Edit project` and red `Delete project`), and first-run empty state (`"No projects in <ART> yet"` + `+ Project`).
    - **Breakpoints/checkpoints**: `1440px`, `1024px` (`<=1180px`), `768px` (`<=900px`); states: all-projects selected, single-project selected, row `⋯` menu open, first-run empty.
    - **Provenance**: lifted from prototype CSS (`ProjectsRegistry.dc.html#L64-L82`).
    - **Done when**: Tier 1 (`test:visual` geometry) green at `1440px` and Tier 2 screenshots reviewed against `04f-projects-features*.png`.
  - **Constraints**: Description and derived Teams move to `FeaturesPanel` header (`T032`); remove duplicate Project filter dropdown at desktop widths.
  - **Validation/test location**: `tests/visual/project-feature-registry.spec.ts` (`T037`) and `tests/e2e/project-feature-registry.spec.ts` (`T038`).

- [x] **T032** `[P]` `[US2, US3]` Rebuild `FeaturesPanel` to match Board 4f right Features card & sortable table
  - **Target files/components**: `src/ui/registry/FeaturesPanel.tsx`, `src/ui/registry/registry.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/ProjectsRegistry.dc.html#L83-L405` and `screenshots/04f-projects-features*.png` — header (`All features` + count, OR selected project square/name/count/`⋯` menu/description/derived `Teams` chips with dotted-underline tooltip), right-aligned filters (`Search key or title`, `Team` pill, `PI` pill, `Project` pill at `<=900px`, `Clear` link), sortable table (`Key` default asc, `Feature`, `Project` in all-projects view, `Team`, `PI`, `Target`, non-sortable `High-Level Estimate` with `aria-sort` on active column), stretched full-row click to open Feature details, hover/focus `⋯` menu (`Edit feature`, `Add estimate revision`, red `Delete feature`), muted `—` empty values with aria-label/tooltip, singular/plural units, empty states (including `D1`: `Settings › Iterations` link for "No active PI"), and `<=1180px` / `<=900px` responsive column collapse.
    - **Breakpoints/checkpoints**: `1440px`, `1024px` (`<=1180px`), `768px` (`<=900px`); states: all-projects, single-project, sorted column, filtered empty, project empty, first-run empty.
    - **Provenance**: lifted from prototype CSS (`ProjectsRegistry.dc.html#L83-L405`).
    - **Done when**: Tier 1 (`test:visual` geometry) green at `1440px` and Tier 2 screenshots reviewed against `04f-projects-features*.png`.
  - **Constraints**: Sentence-case buttons (`v3.2 §6`); keep canonical domain terms capitalized.
  - **Validation/test location**: `tests/visual/project-feature-registry.spec.ts` (`T037`) and `tests/e2e/project-feature-registry.spec.ts` (`T038`).

- [x] **T033** `[US2, US3, US4]` Rebuild `FeatureDetailModal` on the `960px` work-item modal skeleton with reusable parts & inline autosave
  - **Target files/components**: `src/ui/registry/FeatureDetailModal.tsx`, reusable work-item modal skeleton primitives (e.g. `src/ui/registry/WorkItemModalLayout.tsx` or `src/ui/modals/`), `src/ui/registry/registry.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/ProjectsDialogs.dc.html#L21` and `screenshots/04f.1-projects-features-dialogs.png` — `960px` modal, `16px` radius, **no footer**, instant inline autosave with toast on every change; header with `4px` `swatch` bar, mono key, inline-editable `24/600` title (Enter/blur), `40px` washi `⋯` menu (`Delete feature`) + divider + `40px` Close; meta strip (`Project`, `Team`, `PI`, `Target date`, read-only `High-Level Estimate` with dotted-underline tooltip); 2-column body (`1fr` / `300px`): left `Description` (inline Edit → textarea + Save/Cancel) and `Estimate History` (`+ Add revision`, hairline rows with `CURRENT` chip + `28px` pencil button on latest revision only, `· edited <date>` when edited); right `Details` panel (`Key` blur-saved `96px` mono input with `#FDECEA` error box on `409`, `Colour` 16-pastel picker, `ART`, `Created`, `Updated`).
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: view, inline title/key edit, `409` duplicate key error box, description edit, Estimate History with edited latest revision and read-only earlier revisions.
    - **Provenance**: lifted from prototype CSS (`ProjectsDialogs.dc.html#L21`).
    - **Done when**: Tier 1 (`test:visual` geometry) green at `1440px` and Tier 2 screenshots reviewed against `04f.1-projects-features-dialogs.png`.
  - **Constraints**: Build header, meta strip, and label/value Details panel as clean reusable parts for F007 (`v3.2 §3`).
  - **Validation/test location**: `tests/visual/project-feature-registry.spec.ts` (`T037`) and `tests/e2e/project-feature-registry.spec.ts` (`T038`).

- [x] **T034** `[P]` `[US1]` Update `ProjectModal` to match Board 4f.1 New/Edit project (`460px`, 16 swatch tones, error box)
  - **Target files/components**: `src/ui/registry/ProjectModal.tsx`, `src/ui/registry/registry.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/ProjectsDialogs.dc.html#L19` & `#L24` and `screenshots/04f.1-projects-features-dialogs.png` — `460px` standard dialog (no `ART · <name>` subtitle), Name, Description (optional), 16 swatch tones in an 8 × 2 grid (`Colour · <Token>` / `Colour · Custom`), persimmon **Custom colour…** link opening native colour input, `#FDECEA` Error box linked via `aria-invalid`/`aria-describedby` on duplicate name, sentence-case buttons (`Cancel` / `Create project` or `Save changes`).
    - **Breakpoints/checkpoints**: `1440px`, `768px`; states: create, edit, duplicate-name error box, custom colour selected.
    - **Provenance**: lifted from prototype CSS (`ProjectsDialogs.dc.html#L19,#L24`).
    - **Done when**: Tier 1 (`test:visual` geometry) green at `1440px` and Tier 2 screenshots reviewed against `04f.1-projects-features-dialogs.png`.
  - **Validation/test location**: `tests/visual/project-feature-registry.spec.ts` (`T037`) and `tests/e2e/project-feature-registry.spec.ts` (`T038`).

- [x] **T035** `[P]` `[US2, US4]` Update `FeatureModal` (`540px`, `Next: F-<n>` placeholder, collapsed estimate) and add `EstimateRevisionModal` (`460px`, segmented Days/Weeks/SP control)
  - **Target files/components**: `src/ui/registry/FeatureModal.tsx`, `src/ui/registry/EstimateRevisionModal.tsx`, `src/ui/registry/registry-form.tsx`, `src/ui/registry/registry.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/ProjectsDialogs.dc.html#L20` (New feature `540px`: no subtitle, Name, Project, Team | PI, Key with `"Next: F-<n>"` placeholder and dotted-underline label | Target date, 16 pastels 8 × 2 grid `"Colour · Sky"`, Description, collapsed **+ Add a High-Level Estimate** button, `Create feature`) and `prototype/ProjectsDialogs.dc.html#L22-L23` (`460px` Add estimate revision / Edit Revision n led by key chip, context line `"Current: <value> (Revision n)"`, `80px` mono value field + Days/Weeks/SP segmented control, labelled `Note · optional` field, `Add revision` / `Save revision`, no footnotes).
    - **Breakpoints/checkpoints**: `1440px`, `768px`; states: new feature collapsed/expanded estimate, add revision, edit latest revision.
    - **Provenance**: lifted from prototype CSS (`ProjectsDialogs.dc.html#L20,#L22,#L23`).
    - **Done when**: Tier 1 (`test:visual` geometry) green at `1440px` and Tier 2 screenshots reviewed against `04f.1-projects-features-dialogs.png`.
  - **Validation/test location**: `tests/visual/project-feature-registry.spec.ts` (`T037`) and `tests/e2e/project-feature-registry.spec.ts` (`T038`).

- [x] **T036** `[P]` `[US5]` Update `DeleteConfirmModal` for v3.2 copy and blocked-Project Move-all dialog (`v3.2 §1.3, §4.4–4.5`)
  - **Target files/components**: `src/ui/registry/DeleteConfirmModal.tsx`, `src/ui/registry/registry.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/ProjectsDialogs.dc.html#L25-L27` and `screenshots/04f.1-projects-features-dialogs.png` — plain Delete project (`"Delete <name>?"`, red `Delete project`), Delete feature (key chip, `"Delete <key> <name>?"`, revision count & key non-reuse copy, red `Delete feature`), and blocked Delete project Move-all dialog (`"<name> still has features"`, hairline list of up to 5 features + `"and n more"`, `Move them to` same-ART project dropdown, left `Show its features` link, right `Close` / ink `Move N features` button calling `POST /api/registry/projects/[id]/move-features` with toast).
    - **Breakpoints/checkpoints**: `1440px`, `768px`; states: delete empty project, delete feature, blocked project move-all (with and without >5 features).
    - **Provenance**: lifted from prototype CSS (`ProjectsDialogs.dc.html#L25-L27`).
    - **Done when**: Tier 1 (`test:visual` geometry) green at `1440px` and Tier 2 screenshots reviewed against `04f.1-projects-features-dialogs.png`.
  - **Validation/test location**: `tests/visual/project-feature-registry.spec.ts` (`T037`) and `tests/e2e/project-feature-registry.spec.ts` (`T038`).

- [x] **T037** `[US1, US2, US3, US4, US5]` Add Visual-Fidelity Playwright suite (`tests/visual/project-feature-registry.spec.ts`)
  - **Target files/components**: `tests/visual/project-feature-registry.spec.ts`
  - **Expected behavior**:
    - Seed a deterministic v3.2-style fixture (or sample Payments ART fixture) and verify Tier 1 geometry & layout assertions for Board 4f (`1440px` all-projects & single-project, `1024px` `<=1180px` adaptation, `768px` `<=900px` single-column adaptation) and Board 4f.1 dialogs (`FeatureDetailModal` `960px`, `ProjectModal` `460px`, `FeatureModal` `540px`, `EstimateRevisionModal` `460px`, Move-all delete dialog, Toast & Error box) with zero overlap/overflow.
    - Clean up seeded records in `afterAll`.
  - **Constraints**: Follow existing `tests/visual/` conventions (`npm run test:visual` green).
  - **Validation/test location**: `npm run test:visual` exits `0`.

- [x] **T038** `[US1, US2, US3, US4, US5]` Update E2E & accessibility suite (`tests/e2e/project-feature-registry.spec.ts`) for all v3.2 scenarios
  - **Target files/components**: `tests/e2e/project-feature-registry.spec.ts`
  - **Expected behavior**:
    - Cover all v3.2 §7 E2E & axe checks: US4 (4) as amended (Revision 1 read-only / `409`, edit latest Revision 2 & see `"edited"`, append Revision 3 & verify Revision 2 now `409`), block-then-move-then-delete a Project, `+ New ⌄` menu with disabled `New feature` and its reason, column sorting with `aria-sort`, full-row click opening Feature details, inline edit in Feature details saving with toast, header ART switcher leaving Team/PI/Sprint unchanged, and `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px` (error box `aria-describedby`, toast `role="status"`, named swatch radiogroups, labelled estimate note, `aria-sort`).
  - **Constraints**: Clean up seeded records in `afterAll`.
  - **Validation/test location**: `npm run test:e2e`, `npm run lint`, `npm run typecheck` exit `0`.

### Phase 07 verification (2026-12-12)

- Lint and typecheck passed. Vitest passed all 286 tests. No database schema or migration changes were required.
- Playwright ran both complete projects on a fresh isolated database and exited 0 in 11.8 minutes. All 34 visual tests and 26 end-to-end tests passed on the first attempt in the completed run. The run used a temporary 15-second assertion timeout and left the checked-in Playwright configuration in place.
- Compared the registry captures with Boards 4f and 4f.1 at 1440, 1024, and 768 px using the seeded registry fixture. Geometry checks covered the responsive table, dialog widths, error box, and toast. Registry and Feature details scans reported zero Axe violations at all three widths.

---

## Phase 08: v3.2 Release Prep (MANDATORY)

**Purpose**: Synchronize living documentation with Handoff v3.2 amendments (`1.1`–`1.3`, `projects` icon, Board 4f/4f.1 UI) and run all repository quality gates.

- [x] **T039** `[P]` `[US5]` Update living docs for v3.2 (`docs/architecture/decisions/0007-project-feature-registry.md`, `docs/architecture/data-dictionary.md`, `docs/REPO_MAP.md`, `CHANGELOG.md`)
  - **Target files/components**: `docs/architecture/decisions/0007-project-feature-registry.md`, `docs/architecture/data-dictionary.md`, `docs/REPO_MAP.md`, `CHANGELOG.md`
  - **Expected behavior**:
    - `0007-project-feature-registry.md`: Record v3.2 amendments `1.1`–`1.3`, `projects` Kumiko icon superseding `legend`, and Visual-Fidelity Boards 4f & 4f.1 (`D1`).
    - `data-dictionary.md`: Document the rule for when a `feature_estimate_revisions` row counts as edited (`updated_at !== created_at` → `editedAt`/`editedBy`).
    - `REPO_MAP.md`: Add the two new API routes, `EstimateRevisionModal`, reusable work-item modal skeleton, and `tests/visual/project-feature-registry.spec.ts`.
    - `CHANGELOG.md`: Update the `0.8.0` entry to reflect editable latest High-Level Estimate revision, 16-tone Project palette, Move-all blocked Project delete, `projects` icon, and v3.2 Visual-Fidelity registry UI.
  - **Constraints**: Zero broken links; `tests/unit/docs-completeness.test.ts` passes.
  - **Validation/test location**: `npm run test:run`.

- [x] **T040** `[US5]` Docs sanity check
  - **Target files/components**: All updated docs in `T039` and `specs/006-project-feature-registry/*`
  - **Expected behavior**: Verify zero stale references to the superseded 10-preset Project palette, `legend` nav icon, or strictly-unedited latest revision.
  - **Validation/test location**: `npx vitest run tests/unit/docs-completeness.test.ts`.

- [x] **T041** `[US5]` Run all repository quality gates
  - **Target files/components**: Full repository
  - **Expected behavior**: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, and `npm run test:e2e` all exit `0`.
  - **Validation/test location**: CLI exit codes (`0` for every gate).

### Phase 08 verification (2026-12-12)

- Lint, formatting, typecheck, production build, and all 286 Vitest tests passed. The focused docs run passed all 26 tests, including local links and `0.8.0` version consistency.
- `npm run test:visual` passed all 34 tests in 5.2 minutes. `npm run test:e2e` passed all 26 tests in 8.8 minutes. Each command exited `0` with a fresh isolated database and a temporary 15-second assertion timeout. No tests required a retry.

---

## Phase 09: v3.2 Browser Smoke Test (MANDATORY)

**Purpose**: Walk the amended US1–US5 Independent Tests and inspect Boards 4f & 4f.1 fidelity in a real browser against the rebuilt `0.8.0` merge state.

- [x] **T042** `[US1, US2]` Walk header ART switcher pill (default ART, `#FCEFE2` tint on alternate ART, unchanged global Team/PI/Sprint), `+ New ⌄` menu (enabled & disabled `New feature` reasons), Project creation/edit (16 swatch tones + Custom colour… + duplicate-name error box), and Feature creation (`Next: F-<n>` placeholder, collapsed estimate, `sky` default); record result.
- [x] **T043** `[US3, US4]` Walk Features table sorting (`aria-sort`), full-row click → `960px` Feature details inline autosave + toast, Estimate History (`Revision 1` read-only / `409`, edit latest `Revision 2` → `"edited"`, append `Revision 3` → `Revision 2` now read-only, singular/plural units); record result.
- [x] **T044** `[US5]` Walk blocked Project delete → Move-all dialog (`Show its features`, `Move N features` + toast) → delete now-empty Project, Feature delete + key non-reuse, and full reload persistence; record result.
- [x] **T045** `[US1, US2, US3, US4, US5]` Verify Tier 2 visual fidelity against Boards 4f & 4f.1 at `1440px`, responsive narrow layouts at `1024px` (`<=1180px`) and `768px` (`<=900px`), keyboard navigation, and zero console/axe errors; record result.

### Phase 09 verification (2026-12-12)

- **T042:** Confirmed the header ART switcher defaults to the global Team's ART, tints when browsing another ART, and preserves the stored Team, PI, and Sprint. Verified the disabled New feature reason, all 16 Project presets, custom-colour editing, duplicate-name feedback, the next-key preview, the default Sky swatch, and the collapsed estimate form.
- **T043:** Verified table sorting and its accessible state, row clicks, inline autosave and toast, and estimate history. Revision 1 rejected edits, editing Revision 2 displayed its edited marker, and appending Revision 3 made Revision 2 read-only. Verified singular and plural units and mouse and arrow-key unit selection.
- **T044:** Verified Show its features, move-all with confirmation feedback, deletion of the emptied Project, Feature deletion and automatic key non-reuse, and persistence after reload.
- **T045:** Reviewed the updated registry and dialog captures at 1440, 1024, and 768 px. PAY-100 stayed on one line, the estimate controls had a 12 px gap, and the estimate values aligned with the column heading. The six focused Chromium tests passed. A separate workflow pass found no unexpected browser console errors beyond the intentional duplicate-name 409. Axe found zero violations in the registry and Feature details at all three widths.

**Operator UAT** (2026-12-19): The operator confirmed that F006 had passed UAT.
