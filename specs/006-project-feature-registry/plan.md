# Implementation Plan: Project & Feature Registry (F006)

**Branch**: `006-project-feature-registry` | **Date**: 2026-12-12 (Handoff v3.2 update) | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification `/specs/006-project-feature-registry/spec.md`, Feature Brief `/docs/features/006-project-feature-registry.md` (v0.1), and Design Handoff `/docs/handoffs/azusa-handoff-v3.2.zip` (with `azusa-handoff-v3.1.zip` for everything outside F006)

---

## Summary

Deliver Azusa's local-first **Project & Feature Registry** at `/projects` (**Projects & features** under the **PI** navigation group), establishing ART-scoped **Projects**, Team- and PI-owned **Features** with monotonic per-ART keys and a shared 16-colour pastel palette, and **High-Level Estimate** history with latest-revision editing — with **zero new npm dependencies**.

Key architectural elements:
1. **Persistence & Additive Migration (`0008_project_feature_registry.sql`)**: Add four tables (`projects`, `feature_key_sequences`, `features`, `feature_estimate_revisions`) with standard `auditColumns()`, strict SQL `CHECK` constraints, case-insensitive per-ART unique indexes, `ON DELETE RESTRICT` foreign keys on parent work entities (`projects`, `features`), and `ON DELETE CASCADE` on `feature_estimate_revisions.feature_id` and `feature_key_sequences.train_id` (so an empty ART can still be deleted after issuing auto keys). Preserve immutable UUIDv4 IDs for downstream F007 Stories and Bugs without forcing all Project work to require a Feature.
2. **Authoritative Domain Layer (`src/domain/registry/`)**: Pure Zod schemas, the canonical **16-colour Feature pastel palette** (8 original Handoff §14.2 tokens unchanged + 8 extended tokens) and Project hex colour presets, Feature key normalization/formatting, High-Level Estimate value/unit validation (`days`, `weeks`, `sp`, positive up to 2 decimal places), real ISO calendar date validation, and derived read-model helpers (Project participating Teams and Current High-Level Estimate).
3. **Transactional Application Service (`src/application/registry/registry-service.ts`)**: Enforces all invariants in the application/domain layer: same-ART ownership across Project, Team, and PI; active-entity checks on creation and reassignment while allowing edits to unrelated fields on existing Features whose Team or PI was later archived; atomic monotonic per-ART `F-<n>` key generation that never reuses deleted automatic keys and skips numbers already claimed by manual keys; audited High-Level Estimate revisions with editing limited to the latest; and safe permanent deletion with transactional same-ART Feature moves before Project deletion.
4. **Lightweight Registry UI (`/projects`, `src/ui/registry/`)**: Single-page master-detail / split-panel registry adhering to the Azusa v3 warm-light design system, featuring a header ART switcher (defaulting to the global active Team's ART without mutating global header Team/PI/Sprint context), ART-scoped Project list with derived participating Teams, ART-wide Feature search and Project/Team/PI filters, compact modals for Create/Edit Project, Create/Edit Feature, Add High-Level Estimate Revision, and Permanent Delete Confirmation, and a lightweight Feature inspection drawer/modal displaying full **Estimate History**.

---

## Technical Context

- **Language / Version**: TypeScript 5.x (`strict: true`, `noUncheckedIndexedAccess: true`), Node.js 22.12+ / 24.x
- **Primary Dependencies**: Next.js 16 (App Router), React 19, Drizzle ORM, PGlite, Zod — **zero new npm dependencies**
- **Storage**: Embedded local PGlite (`0008_project_feature_registry.sql`, `APP_VERSION = '0.8.0'`)
- **Testing**: Vitest (domain unit tests, real-PGlite service & API contract tests, `0007 → 0008` upgrade migration & CLI `db:backup`/`db:restore` round-trip tests) + Playwright (E2E acceptance flows and `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px`)
- **Target Platform**: Localhost web app (`127.0.0.1`), `NEXT_TELEMETRY_DISABLED=1`, offline-capable
- **Prototype / Design Reference**: `docs/handoffs/azusa-handoff-v3.2.zip` (`AZUSA_HANDOFF_UPDATE_v3.2.md`, `prototype/ProjectsRegistry.dc.html` [Board 4f], `prototype/ProjectsDialogs.dc.html` [Board 4f.1], `screenshots/04f-projects-features*.png`, `screenshots/04f.1-projects-features-dialogs.png`, `icons/svg/projects.svg`).
- **Visual-Fidelity Mode**: **`Visual-fidelity`** (guaranteed at `1440px` against Boards 4f & 4f.1; `1024px` (`<=1180px`) and `768px` (`<=900px`) adapt per Board 4f narrow breakpoints and Principle VII).
  - **Planned Deviations from Prototype v3.2**:
    - **D1**: "No active PI" empty-state link uses `Settings › Iterations` (`/settings/organization/iterations`) instead of prototype wording `"Settings › Sprints"`, matching Azusa's shipped F020 Settings navigation hierarchy.

---

## Constitution Check

- [x] **I. Purpose & Scope** — Lightweight local-first registry only; no Project workspace, dashboards, analytics, portfolio layer, RBAC, or monetization.
- [x] **II. Spec-Driven / Prototype Fidelity** — `Visual-Fidelity Mode: Visual-fidelity` targets Boards 4f & 4f.1 at `1440px` (`1024px`/`768px` narrow adaptations under Principle VII). Deviation `D1` (`Settings › Iterations`) is documented. Preserves all 8 Handoff §14.2 Feature pastels verbatim + 8 extended tokens (`A4`), and derives the 16 Project presets from their `swatch` values (v3.2 §1.2).
- [x] **III. Domain & Historical Integrity** — Touches zero `PlanVersion`, `PICommitment`, `SprintCommitment`, or `Actuals` tables. Keeps **High-Level Estimate** strictly distinct from future bottom-up Planned, Committed, and Actual SP (no unit conversion, no roll-ups). Enforces same-ART ownership, monotonic non-reused auto-keys, Estimate History with read-only earlier revisions, and derived participating Teams in `src/domain/registry/` and `src/application/registry/` — never solely in UI controls.
- [x] **IV. Architecture & Data Safety** — Zero new dependencies; clean `domain → application → persistence → app/ui` boundaries; explicit additive migration `0008_project_feature_registry.sql` with SQL checks, unique indexes, and referential integrity (`ON DELETE RESTRICT` on parent work FKs, `ON DELETE CASCADE` on `feature_estimate_revisions.feature_id` and `feature_key_sequences.train_id`); strict Zod validation; recoverable error handling (`400`/`404`/`409`/`503`); CLI `db:backup`/`db:restore` verified.
- [x] **V. Deterministic Testing** — Pure domain unit tests, deterministic real-PGlite fixtures (multi-Project ART, multi-Team Project, multi-PI Project, multi-revision High-Level Estimate, cross-ART rejection, empty Projects/Features, key non-reuse, deletion guards), upgrade & backup/restore tests, HTTP contract tests, and Playwright E2E + accessibility tests.
- [x] **VI. Documentation** — Updates `README.md`, `docs/REPO_MAP.md`, `docs/architecture/{overview,domain-model,data-dictionary}.md`, `docs/architecture/decisions/0007-project-feature-registry.md`, `docs/operations/database-and-recovery.md`, `docs/feature-roadmap.md`, and `CHANGELOG.md`.
- [x] **VII. UX & Accessibility** — Azusa v3 warm-light tokens, Kumiko icons, tabular monospace keys/estimates, accessible labels and `role="radiogroup"` colour pickers, explicit permanent-delete confirmation dialogs, actionable empty/error states, and zero `@axe-core/playwright` violations at `1440px`, `1024px`, and `768px`.

---

## Architecture

```mermaid
flowchart TD
  subgraph Shell["App Shell (src/ui/shell/)"]
    Nav["NavigationMenu (nav-config.ts)\nPI group › Projects & features (/projects)"]
    OrgCtx["OrganizationContext\nSupplies default ART from active Team\n(read-only; never mutated by /projects)"]
  end

  subgraph UI["Registry UI (src/app/projects/, src/ui/registry/)"]
    Page["/projects page.tsx → RegistryWorkspace\nHeader ART switcher · Split Projects + Features view"]
    ProjPanel["ProjectsPanel\nList · Feature count · Derived Teams · Create/Edit/Delete"]
    FeatPanel["FeaturesPanel\nSearch + Project/Team/PI filters · Key/Title/Team/PI/Target/Current Estimate"]
    Modals["Compact Modals & Inspector\nProjectModal · FeatureModal · FeatureDetailModal (Estimate History + Add Revision) · DeleteConfirmModal"]
  end

  subgraph API["HTTP Adapters (src/app/api/registry/)"]
    RegGet["GET /api/registry?trainId=..."]
    ProjApi["POST /api/registry/projects\nPATCH & DELETE /api/registry/projects/[id]"]
    FeatApi["POST /api/registry/features\nGET, PATCH & DELETE /api/registry/features/[id]"]
    EstApi["POST /api/registry/features/[id]/estimates"]
  end

  subgraph DomainApp["Domain & Application"]
    Dom["src/domain/registry/\nfeature-palette.ts (16 pastels)\nschemas.ts (Zod + key/date/estimate rules)\nread-models.ts (derived Teams & current estimate)"]
    Svc["src/application/registry/registry-service.ts\nTransactional CRUD · Monotonic key seq · Cross-ART & archive guards · Safe delete"]
  end

  subgraph DB["Persistence (0008_project_feature_registry.sql)"]
    ProjTbl["projects (train_id FK RESTRICT)"]
    SeqTbl["feature_key_sequences (train_id PK/FK CASCADE)"]
    FeatTbl["features (train_id, project_id, owning_team_id, pi_id FKs RESTRICT)"]
    EstTbl["feature_estimate_revisions (feature_id FK CASCADE)"]
  end

  Nav --> Page
  OrgCtx -. default ART .-> Page
  Page --> ProjPanel
  Page --> FeatPanel
  ProjPanel --> Modals
  FeatPanel --> Modals
  Page --> API
  Modals --> API
  API --> Svc
  Svc --> Dom
  Svc --> DB
  UI --> Dom
```

### Data Flow

1. **Registry Bootstrap & ART Isolation (`GET /api/registry`)**:
   - On mount, `RegistryWorkspace` waits for `OrganizationContext.loading === false` (which already waits for `preferencesSettled`), then initializes local `selectedTrainId` from `OrganizationContext.selected.train?.id` (falling back to the first active ART returned by the API if none is active).
   - Switching the header ART switcher updates only local component state (no `?art=` URL query parameter, and never mutating `OrganizationContext` or `localStorage`), then fetches `GET /api/registry?trainId=<id>` (`Cache-Control: no-store`).
   - Browsing an archived ART in `/projects` is out of scope for F006: `GET /api/registry?trainId=<archived>`, `GET /api/registry/features/[id]` for a Feature in an archived ART, and all writes/deletes under an archived ART return `409 CONFLICT` via `requireActive`.
   - The read model returns:
     - Active ARTs list (for the header switcher) and the selected ART metadata.
     - Active Teams and active PIs in the selected ART (for filter dropdowns and Create/Edit Feature modals), plus any archived Teams/PIs still referenced by existing Features (flagged `recordStatus: 'archived'` so existing Features stay readable with an `(Archived)` badge).
     - Projects in the selected ART with derived `featureCount` and derived `participatingTeams` (sorted deterministically by Team name).
     - Features in the selected ART with resolved `projectName`/`projectColor`, `owningTeamName`/`owningTeamStatus`, `piName`/`piStatus`, `currentEstimate` (latest revision or `null`), and `revisionCount`.
2. **Project Lifecycle (`POST`, `PATCH`, `DELETE /api/registry/projects`)**:
   - `POST` validates nonblank `name`, active `trainId`, optional `description`, and 6-digit hex `color`. Enforces case-insensitive per-ART name uniqueness (`409 CONFLICT` on collision).
   - `PATCH` updates `name`, `description`, and `color` only (`trainId` is not accepted/mutable in F006 so existing Features cannot be silently invalidated).
   - `DELETE` runs inside a transaction: verifies the Project exists (`404`), checks for any child Features (`409 CONFLICT` with count if `> 0`), and executes a permanent `DELETE`.
   - `POST /api/registry/projects/[id]/move-features` moves all Features to another Project in the same active ART in one transaction. It preserves Feature keys, owning Teams, PIs, and Estimate History. The source Project can then be deleted separately.
3. **Feature Creation & Atomic Automatic Key Generation (`POST /api/registry/features`)**:
   - Inside a single DB transaction:
     1. Validates `projectId`, `owningTeamId`, `piId` all exist (`404` if missing), belong to the **same ART** (`400 VALIDATION_ERROR` on mismatch), and that the ART, Team, and PI are all `active` (`409 CONFLICT` via `requireActive` if archived).
     2. Resolves `featureKey`:
        - **Manual override provided**: trims, validates nonblank (1–32 chars), checks case-insensitive uniqueness in `train_id` (`409 CONFLICT` if taken). Does not decrement `feature_key_sequences`.
        - **Auto-generated (`featureKey` omitted or blank)**: locks/upserts `feature_key_sequences` for `train_id`, increments `last_number` until `F-<n>` does not collide case-insensitively with any existing Feature key in `train_id`, persists the new `last_number`, and uses `F-<n>`.
     3. Inserts the `features` row (immutable UUIDv4 `id`, `train_id` matching the Project's ART, `color_token` validated against the 16-colour palette).
     4. If an optional `initialEstimate` (`value`, `unit`, optional `note`) was supplied, inserts `Revision 1` into `feature_estimate_revisions` in the same transaction.
4. **Feature Inspection, Editing & Estimate History**:
   - `GET /api/registry/features/[id]` returns full Feature details plus ordered `estimateHistory` (`revision_number ASC`: Revision 1, Revision 2, …) with `createdAt` and `createdBy`.
   - `PATCH /api/registry/features/[id]` updates metadata (`featureKey`, `name`, `projectId`, `owningTeamId`, `piId`, `description`, `targetDate`, `colorToken`).
     - Re-validates that `projectId`, `owningTeamId`, and `piId` all match the Feature's **persisted `train_id`** (switching all three to another ART is rejected with `400 VALIDATION_ERROR`).
     - Allows keeping an already-archived `owningTeamId` or `piId` unchanged when editing unrelated fields, while rejecting reassignment *to* an archived Team or PI (`409 CONFLICT` via `requireActive`).
     - Enforces case-insensitive per-ART uniqueness if `featureKey` changes (`409 CONFLICT` on duplicate) while keeping `id` immutable and advancing `updated_at`/`updated_by`.
   - `POST /api/registry/features/[id]/estimates` atomically computes `nextRevision = max(revision_number) + 1` (or `1` if none) inside a transaction and appends a new row to `feature_estimate_revisions`. `PATCH /api/registry/features/[id]/estimates/[revisionId]` edits only the latest revision. It preserves creation audit fields and rejects edits to earlier revisions. Individual revisions cannot be deleted.
5. **Safe Feature Deletion & Upstream Delete Guards (`DELETE /api/registry/features/[id]`)**:
   - Inside `writeOrganization` (which maps SQLSTATE `23505`, `23503`, and `23001` to `409 CONFLICT`), verifies the Feature exists (`404`) and deletes the Feature — cascading its `feature_estimate_revisions` rows while leaving `feature_key_sequences.last_number` untouched. (No table references `features` yet in F006; future F007+ FKs with `ON DELETE RESTRICT` will trigger `23001`/`23503` → `409 CONFLICT`.)
   - Update `deleteTrain` and `deleteTeam` in `src/application/organization/organization-service.ts` and `deletePi` in `src/application/organization/cadence-service.ts` with explicit `$count(projects)` / `$count(features)` guards so deleting an ART, Team, or PI referenced by Projects or Features returns an accurate `409 CONFLICT` message instead of falling through to unrelated legacy messages.

---

## Risks & Tradeoffs

| Risk / Tradeoff | Mitigation |
|---|---|
| **Manual key colliding with future auto-generated key (`F-3` entered manually when counter is at `2`)** | Automatic generation loops from `last_number + 1`, checks case-insensitive existence in `features` for that `train_id`, and writes the final claimed number back to `feature_key_sequences` inside the transaction. Guarantees zero collisions and strict monotonicity without reuse. |
| **Storing `train_id` on `features` alongside `project_id`** | Denormalizing `train_id` on `features` lets PostgreSQL enforce `UNIQUE (train_id, lower(trim(feature_key)))` natively at the DB layer (including for future archived Features). To prevent drift, `projects.train_id` is immutable in F006 and `features.train_id` is always derived from `project.train_id` on write and validated against `team.train_id` and `pi.train_id`. |
| **Numeric precision for High-Level Estimates (`0.1 + 0.2` float issues vs Drizzle numeric strings)** | Store `estimate_value` as PostgreSQL `numeric(10, 2)` (exact decimal, `CHECK (estimate_value > 0)`), validate max 2 decimal places in Zod (`> 0` up to `99999999.99`), and parse/format cleanly to a finite JS number in the service mapper so `4.5` or `12.25` never drifts. |
| **Existing Feature referencing a Team or PI archived later in Settings** | Rather than blocking edits or silently reassigning, the read model joins referenced Teams/PIs regardless of `record_status` and tags them `(Archived)`. Edits that leave an archived Team/PI unchanged succeed; reassigning to a different archived Team/PI is rejected. |
| **Playwright test isolation on shared PGlite database** | E2E tests create uniquely named ARTs/Projects/Features (or clean up created records in `afterAll` in Feature-then-Project order) so existing F001–F021 Playwright suites remain unaffected. |

---

## Validation Approach

1. **Unit & Domain Tests (Vitest)**:
   - `tests/unit/registry-domain.test.ts`: 16-colour Feature pastel palette integrity (exact hex values for original 8 + new 8 tokens, rejection of unknown tokens), Project hex colour validation, Feature key trimming/normalization, High-Level Estimate value/precision/unit validation (`> 0`, max 2 decimals, `days | weeks | sp`), real ISO calendar date validation (`2027-02-30` rejected), and derived participating Teams / Current High-Level Estimate helpers.
2. **Persistence, Service, Upgrade & Backup/Restore Tests (Vitest + real PGlite)**:
   - `tests/integration/registry-service.test.ts`: Deterministic fixtures covering one ART with multiple Projects, one Project with Features across different Teams and PIs, empty Projects and Features, monotonic non-reused auto-keys + manual override collision skipping, case-insensitive per-ART uniqueness, cross-ART ownership rejection, archived Team/PI guards (create rejected; unrelated edit on existing Feature allowed), High-Level Estimate revisions with latest-only edits and audit provenance, blocked Project deletion (`409`), and unreferenced Feature deletion cascading revisions while preserving key sequence.
   - `tests/integration/registry-migration-backup.test.ts`: Upgrade `0007_preferences` → `0008_project_feature_registry` preserving all existing M0/F020/F021 data, plus CLI `db:backup` → `db:restore` round-trip verifying all 4 new tables survive intact.
3. **API Contract Tests (Vitest)**:
   - `tests/integration/registry-api.test.ts`: Full HTTP contract coverage for `/api/registry`, `/api/registry/projects`, `/api/registry/projects/[id]`, `/api/registry/features`, `/api/registry/features/[id]`, and `/api/registry/features/[id]/estimates` — `200`, `201`, `400 VALIDATION_ERROR`, `404 NOT_FOUND`, `409 CONFLICT`, `503 DB_UNAVAILABLE`, and `Cache-Control: no-store`.
4. **Browser E2E & Accessibility Tests (Playwright)**:
   - `tests/e2e/project-feature-registry.spec.ts`: Walks US1–US5 end-to-end (navigation from **PI** group → `/projects`, ART selector isolation from global header, Project create/edit/delete, multi-Team/multi-PI Feature create/edit with auto & manual keys and 16-pastel swatches, search & Project/Team/PI filters, High-Level Estimate initial + subsequent revisions + immutability check, blocked vs allowed permanent deletion with key non-reuse, reload persistence, and `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px`).
5. **Required Quality Gates**: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, `npm run test:e2e`.

---

## Affected Areas

### Files / Components Likely to Be Inspected (Inspect Only)
- `src/persistence/schema/common.ts` — shared `auditColumns()` helper
- `src/persistence/schema/organization.ts` — `trains`, `teams`, `pis` table shapes and `record_status` conventions
- `src/app/api/organization/http.ts` — shared HTTP adapter (`readQuery`, `readBody`, `readId`, `requireNoQuery`, `organizationDb`, `organizationResponse`)
- `src/application/organization/errors.ts` — `OrganizationError`, `ValidationError`, `NotFoundError`, `ConflictError`
- `src/ui/shell/OrganizationContext.tsx` — reading active Team's ART for initial `/projects` ART default (read-only)
- `src/ui/settings/SettingsArtPicker.tsx` & `src/ui/settings/settings-detail.module.css` — visual/interaction conventions for ART selector and compact modals
- `src/ui/icons/kumiko-icons.ts` — reusing canonical Kumiko icons

### Files / Components Likely to Be Added or Modified
- **Persistence**:
  - Add `src/persistence/schema/registry.ts` (`projects`, `featureKeySequences`, `features`, `featureEstimateRevisions`)
  - Modify `src/persistence/schema/index.ts` (export `registry`)
  - Add `src/persistence/migrations/0008_project_feature_registry.sql` + update `meta/_journal.json` & add `meta/0008_snapshot.json`
  - Modify `src/persistence/version.ts` (`APP_VERSION = '0.8.0'`)
- **Domain**:
  - Add `src/domain/registry/feature-palette.ts` (canonical 16-colour Feature pastel palette + Project hex presets)
  - Add `src/domain/registry/schemas.ts` (Zod schemas for Projects, Features, Estimate Revisions, and query params)
  - Add `src/domain/registry/read-models.ts` (TypeScript read-model contracts & derived helpers)
- **Application**:
  - Add `src/application/registry/registry-service.ts` (transactional Project, Feature, key sequence, and Estimate Revision operations)
  - Modify `src/application/organization/organization-service.ts` (explicit `$count(projects)` / `$count(features)` delete guards on `deleteTrain` and `deleteTeam`)
  - Modify `src/application/organization/cadence-service.ts` (explicit `$count(features)` delete guard on `deletePi`)
- **API Routes**:
  - Add `src/app/api/registry/route.ts` (`GET`)
  - Add `src/app/api/registry/projects/route.ts` (`POST`)
  - Add `src/app/api/registry/projects/[id]/route.ts` (`PATCH`, `DELETE`)
  - Add `src/app/api/registry/features/route.ts` (`POST`)
  - Add `src/app/api/registry/features/[id]/route.ts` (`GET`, `PATCH`, `DELETE`)
  - Add `src/app/api/registry/features/[id]/estimates/route.ts` (`POST`)
  - Add `src/app/api/registry/projects/[id]/move-features/route.ts` (`POST` — v3.2 §1.3)
  - Add `src/app/api/registry/features/[id]/estimates/[revisionId]/route.ts` (`PATCH` — v3.2 §1.1)
- **Shell & Registry UI**:
  - Modify `src/ui/icons/kumiko-icons.ts` (add `projects` icon from `icons/svg/projects.svg` — v3.2 §2.1)
  - Modify `src/ui/shell/FloatingHeader.tsx` (add page-specific context pill slot for the `/projects` ART switcher — v3.2 §2.1)
  - Add shared Toast & Error box components (e.g. `src/ui/shell/Toast.tsx` or `src/ui/registry/RegistryToast.tsx` + `RegistryErrorBox` — v3.2 §5.1–5.2)
  - Modify `src/ui/shell/nav-config.ts` (add **Projects & features** → `/projects` as 4th item under **PI** group with icon `'projects'` + `getDestinationByHref(href)` lookup helper)
  - Modify `src/app/{page,program-board,pi-brief,backlog,sprint-planning,iteration,dashboard}/page.tsx` (switch from positional `destinations[N]` to `getDestinationByHref(...)`)
  - Add `src/app/projects/page.tsx` (metadata title `Projects & features · Azusa`, `<h1>Projects & features</h1>`)
  - Add `src/ui/registry/RegistryWorkspace.tsx` (title row with single `+ New ⌄` menu, header ART switcher integration, toast)
  - Add `src/ui/registry/ProjectsPanel.tsx` (`300px` left Projects card, sole Project filter, `⋯` menus, first-run state)
  - Add `src/ui/registry/FeaturesPanel.tsx` (Features card header with description & derived Teams, search + Team/PI pills, sortable table, full-row click, `1180px`/`900px` narrow layouts)
  - Add `src/ui/registry/ProjectModal.tsx` (`460px` dialog, 16 swatch tones + Custom colour…, error box)
  - Add `src/ui/registry/FeatureModal.tsx` (`540px` dialog, `Next: F-<n>` placeholder, collapsed estimate, 16 pastels)
  - Add `src/ui/registry/FeatureDetailModal.tsx` (`960px` work-item-skeleton modal with reusable header/meta-strip/Details parts, instant inline autosave + toast, Estimate History with `CURRENT` chip & pencil edit on latest revision)
  - Add `src/ui/registry/EstimateRevisionModal.tsx` (`460px` Add estimate revision / Edit Revision n dialog with segmented Days/Weeks/SP control)
  - Add `src/ui/registry/DeleteConfirmModal.tsx` (plain delete confirm + Move-all blocked Project delete dialog)
  - Add `src/ui/registry/registry.module.css`
- **Documentation**:
  - Modify `README.md`, `docs/REPO_MAP.md`, `docs/architecture/{overview,domain-model,data-dictionary}.md`, `docs/operations/database-and-recovery.md`, `docs/features/006-project-feature-registry.md` (align legacy estimate labels with `A2`), `docs/feature-roadmap.md`, `CHANGELOG.md`
  - Add `docs/architecture/decisions/0007-project-feature-registry.md`

### Tests Likely to Be Added or Updated
- Add `tests/unit/registry-domain.test.ts`
- Add `tests/integration/registry-service.test.ts`
- Add `tests/integration/registry-api.test.ts`
- Add `tests/integration/registry-migration-backup.test.ts`
- Add `tests/e2e/project-feature-registry.spec.ts`
- Add `tests/visual/project-feature-registry.spec.ts` (Board 4f & 4f.1 `1440px` visual fidelity + `1024px`/`768px` narrow layout checks)
- Update `tests/integration/settings-persistence.test.ts` and `tests/integration/preferences-migration-backup.test.ts` (latest migration tag `0007_preferences` → `0008_project_feature_registry`)
- Update `tests/e2e/foundation-smoke.spec.ts` and `tests/visual/shell-fidelity.spec.ts` (10 nav destinations, `/projects` is implemented rather than a placeholder)
- Update existing tests asserting `APP_VERSION === '0.7.0'`

### Areas Explicitly Out of Scope
- `src/app/preferences/` and `src/ui/preferences/` (zero changes to F021 Preferences or `Open on launch` options, `A5`)
- `src/domain/capacity/engine.ts` and `src/domain/calendar/` (zero changes to capacity or calendar calculations)
- `src/ui/shell/OrganizationContext.tsx` and `src/ui/shell/FloatingHeader.tsx` (global Team/PI/Sprint header context remains unmodified)
- Story, Bug, StorySlice, Task, Checklist, Tag, Dependency, Backlog, PI Board, PI Brief, Plan Version, Commitment, and Dashboard modules (`F007`–`F019`)
- Archive/restore UI for Projects or Features, cross-ART Project transfer, custom Feature hex colours, configurable key formats, and Feature/Epic label settings (`A1`, `A3`, `A4`)
