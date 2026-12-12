# Pre-Implementation Plan Review Checklist: Project & Feature Registry (F006)

**Gate result**: PASS

This record covers the original v3.1 plan. For the amended rules, see the [v3.2 specification](../spec.md).
**Review date**: 2026-12-11 (final re-review)

Check numbers follow current worksheet order from 01 to 27. The initial review used 26 checks.
**Feature**: `006-project-feature-registry` | **Date**: 2026-12-11  
*Scope: Pre-implementation review gate verified against `spec.md`, `plan.md`, `data-model.md`, `contracts/api.md`, and `research.md` before any code is written.*

---

## 1. Spec & Scope Alignment

- [x] Every user decision from `spec.md` Clarifications (`A1`–`A5`) is faithfully encoded in `plan.md`, `data-model.md`, and `contracts/api.md`.
- [x] Canonical estimate terminology (**High-Level Estimate**, **Estimate History**, **Revision 1 / 2 / …**, **Current High-Level Estimate**) is used consistently across all planning artifacts, with zero legacy abbreviated estimate labels.
- [x] All 16 Feature pastel colour tokens (8 original Handoff §14.2 pastels unchanged + 8 new entries) are explicitly specified and stored as semantic tokens resolved from one shared palette module (`src/domain/registry/feature-palette.ts`).
- [x] Projects use preset hex swatches + optional custom hex picker, stored as validated 6-digit hex.
- [x] `/projects` is placed under the **PI** navigation group labeled `"Projects & features"` (4th item in `destinations`, with placeholder pages refactored to lookup by `href`) with a page-level ART selector initialized after `OrganizationContext.loading === false` from `selected.train?.id` that never mutates global Team/PI/Sprint context.
- [x] F021 Preferences (`Open on launch`) is explicitly excluded from F006 scope.
- [x] All out-of-scope M1–M4 capabilities (`F007`–`F019`: Stories, Bugs, rank/priority, PI Board, Dependencies, PI Brief, Plan Versions, Commitments, Actuals, SP roll-ups, Dashboards, archive/restore UI) are explicitly listed as Non-Goals and Out of Scope.

## 2. Architecture & Domain Integrity (Constitution Principles I, III, IV)

- [x] Zero new npm dependencies introduced; runs fully locally on Next.js 16 + Drizzle ORM + PGlite + Zod.
- [x] Clear separation of concerns: `src/domain/registry/` (pure schemas, palette, read models) → `src/application/registry/registry-service.ts` (transactional invariants) → `src/persistence/schema/registry.ts` (Drizzle tables) → `src/app/api/registry/` (HTTP adapters) → `src/ui/registry/` (React UI).
- [x] Constitution Principle III respected: zero `PlanVersion`, `PICommitment`, `SprintCommitment`, or `Actuals` tables touched; High-Level Estimate kept strictly distinct from future Planned/Committed/Actual SP with no automatic `days`/`weeks` → `SP` conversion.
- [x] Same-ART ownership invariant (`project.train_id === owning_team.train_id === pi.train_id`, and matching persisted `feature.train_id` on edit) is enforced in the domain/application layer on both creation and edit, not solely in UI selectors.
- [x] Project participating Teams and Feature Current High-Level Estimate are derived at read time (no redundant mutable columns).
- [x] `projects.train_id` is immutable on edit in F006 so editing a Project cannot silently invalidate child Features.

## 3. Data Model & Migration Safety (Constitution Principle IV)

- [x] Additive migration `0008_project_feature_registry.sql` (with Drizzle journal and snapshot) creates `projects`, `feature_key_sequences`, `features`, and `feature_estimate_revisions` without modifying existing M0/F020/F021 tables.
- [x] `features.id` is an immutable UUIDv4 primary key; editing `feature_key` never alters `id` or invalidates relationships.
- [x] Case-insensitive per-ART uniqueness is enforced at the DB layer via `UNIQUE (train_id, lower(trim(feature_key)))` and `UNIQUE (train_id, lower(trim(name)))`.
- [x] Monotonic non-reused automatic Feature keys (`F-1`, `F-2`, …) are guaranteed via `feature_key_sequences` updated atomically inside the Feature-creation transaction, including collision-skipping when a manual key claims a future sequence number.
- [x] `feature_estimate_revisions` uses exact `numeric(10, 2)` (`> 0`) everywhere, float-safe decimal validation, unit check (`'days' | 'weeks' | 'sp'`), unique `(feature_id, revision_number)`, and `ON DELETE CASCADE` solely for unreferenced Feature deletion while remaining strictly append-only during a Feature's lifetime.
- [x] Parent work FKs (`trains` on `projects`/`features`, `projects`, `teams`, `pis`) use `ON DELETE RESTRICT`; `feature_key_sequences.train_id` uses `ON DELETE CASCADE` (allowing empty ART cleanup after auto-key issuance); backup/restore round-trip and `0007 → 0008` upgrade migration are planned.

## 4. API Contracts & Edge Cases

- [x] All routes reuse `src/app/api/organization/http.ts` (`Cache-Control: no-store`, strict Zod validation, server-resolved audit actor, standard error envelope), `requireActive` (`409 CONFLICT` for archived ART/Team/PI), and `writeOrganization` (mapping SQLSTATE `23505`/`23503`/`23001`).
- [x] No `PATCH` or `DELETE` endpoint exists for individual estimate revisions.
- [x] `PATCH /api/registry/features/[id]` validates `projectId`, `owningTeamId`, and `piId` against the Feature's persisted `train_id` (blocking cross-ART moves even if all three change together).
- [x] `DELETE /api/registry/projects/[id]` returns `409 CONFLICT` when child Features exist; `DELETE /api/registry/features/[id]` cascades revisions and preserves `feature_key_sequences`; upstream `deleteTrain`/`deleteTeam`/`deletePi` include explicit Project/Feature guards with accurate `409` messages.
- [x] Browsing archived ARTs on `/projects` is explicitly out of scope (`409 CONFLICT`); existing Features in an active ART referencing an archived Team or PI remain readable with an `(Archived)` indicator and allow editing unrelated fields, while rejecting creation or reassignment to an archived Team/PI (`409 CONFLICT`).

## 5. Testing, UX & Documentation Plan (Constitution Principles II, V, VI, VII)

- [x] `Visual-Fidelity Mode: Functional-only` declared (no F006 prototype exists), adhering to the Azusa v3 design system and 16-colour pastel palette.
- [x] Test strategy covers pure domain unit tests (including float-safe decimal cent values, scale rejection, and upper bounds), real-PGlite service & API contract tests with deterministic fixtures (Brief §8), `0007 → 0008` upgrade + `db:backup`/`db:restore` tests, `npm run test:visual`, and Playwright E2E + `@axe-core/playwright` at `1440px`, `1024px`, and `768px`.
- [x] Living documentation impact explicitly scoped (`README.md`, `docs/REPO_MAP.md`, `docs/architecture/{overview,domain-model,data-dictionary}.md`, `docs/architecture/decisions/0007-project-feature-registry.md`, `docs/operations/database-and-recovery.md`, `docs/feature-roadmap.md`, `CHANGELOG.md`).

## Final re-review

- Verified check 02. The brief now uses **High-Level Estimate**, **Estimate History**, and numbered revisions in the examples and specification boundaries. The old abbreviations appear in T018 only as quoted text identifying the cleanup already applied to the brief. [Feature brief](../../../docs/features/006-project-feature-registry.md#33-feature-high-level-estimate--estimate-history) · [Release Prep](../tasks.md#phase-05-release-prep-mandatory)
- Verified check 26. The US5 Independent Test now deletes the replacement and any remaining Features before deleting the Project, consistent with the quickstart. T025 already points to that test. The Independent Test also includes the visual suite required by the plan and T020. [US5 Independent Test](../spec.md#user-story-5--safe-permanent-deletion-integrity-migration--living-docs-priority-p2) · [Quickstart](../quickstart.md#2-manual-smoke-walkthrough)

No new findings. All 27 checks are verified.

## Prior re-review

- Verified that Feature detail and both DELETE endpoints return `409` under an archived ART, with matching service and contract tests. Verified the exact decimal-string check and boundary cases, and the test-only dependent table for a blocked Feature delete with preservation assertions. [API contract](../contracts/api.md) · [T002–T003](../tasks.md#phase-01-pure-domain-rules-16-colour-feature-pastel-palette-zod-schemas--unit-tests) · [T006–T009](../tasks.md#phase-03-registry-application-service-local-http-api-routes--persistencecontract-tests)
- Verified that FR-009 and the plan's Constitution Check now name both cascade exceptions. The quickstart now provisions a Sprint, switches back to ART A, and removes the remaining Features before deleting the Project. [Spec requirements](../spec.md#functional-requirements) · [Plan Constitution Check](../plan.md#constitution-check) · [Quickstart](../quickstart.md#2-manual-smoke-walkthrough)
- **MINOR (02)** — T018 now assigns the brief cleanup and T019 includes it in documentation verification. The brief still presents the superseded labels as examples and references them again in its specification boundaries. Update those passages so the checked-in planning artifacts satisfy the worksheet's terminology criterion. [Feature brief](../../../docs/features/006-project-feature-registry.md#33-feature-effort-estimate-history) · [Release Prep](../tasks.md#phase-05-release-prep-mandatory)
- **MINOR (26)** — The quickstart now has a workable deletion order, but the US5 Independent Test still creates a replacement Feature and jumps to deleting the Project as though it were empty. T025 follows that Independent Test. Explicitly delete the replacement and any remaining Features before the last delete, or create the replacement under a different Project in the same ART. [US5 Independent Test](../spec.md#user-story-5--safe-permanent-deletion-integrity-migration--living-docs-priority-p2) · [T025](../tasks.md#phase-06-browser-smoke-test-mandatory)

No new findings in this pass.

## Previous re-review findings

### Prior findings

- Verified the persisted-ART guard and all-three-ID PATCH test, the settled header-context initializer and cold-visit test, and the shell navigation and CI visual-suite updates. [T006–T009](../tasks.md#phase-03-registry-application-service-local-http-api-routes--persistencecontract-tests) · [T010–T015](../tasks.md#phase-04-navigation-entry-projects-workspace-modals-estimate-history--e2ea11y-suite)
- Verified the planned recovery runbook update, disposable smoke paths and ART/Team/PI setup, exact `numeric(10, 2)` storage, shared SQLSTATE mapping, and the empty-ART sequence cascade with planned tests. The issues below remain open for these areas.

### Remaining and new findings

- **MAJOR (01, 20, 23)** — Archived-ART behavior remains incomplete. The spec and plan reject every registry write below an archived ART, but T006 and both DELETE contracts omit that guard. State the parent-ART rule for both deletes and whether Feature detail by ID remains readable. Test these cases separately from a Feature in an active ART whose Team or PI is archived. [Spec A5](../spec.md#clarifications) · [API contract](../contracts/api.md) · [T006](../tasks.md#phase-03-registry-application-service-local-http-api-routes--persistencecontract-tests)
- **MAJOR (18, 26)** — Exact estimate storage and the prior cent-value regressions are covered. Research and T002 still allow an epsilon check that accepts `1.000000000001` as a two-decimal estimate. Use the decimal-string method or another exact check and add a near-cent value with excess precision to both estimate-input tests. [Research §3](../research.md#3-high-level-estimate-storage--precision-a2) · [T002–T003](../tasks.md#phase-01-pure-domain-rules-16-colour-feature-pastel-palette-zod-schemas--unit-tests)
- **MAJOR (26)** — The shared conflict mapping covers `23001`, but T008 explicitly defers the promised blocked Feature delete test to F007. Use a test-only dependent table to exercise the existing `409` contract and verify the Feature, Estimate History, and key counter are preserved. [T008](../tasks.md#phase-03-registry-application-service-local-http-api-routes--persistencecontract-tests) · [Feature DELETE contract](../contracts/api.md#8-delete-apiregistryfeaturesid)
- **MINOR (02, 27)** — The brief still uses superseded estimate labels, and Release Prep scopes the runbook update without assigning the brief cleanup. Add the brief to the terminology update and docs verification. [Brief §3.3](../../../docs/features/006-project-feature-registry.md#33-feature-effort-estimate-history) · [Release Prep](../tasks.md#phase-05-release-prep-mandatory)
- **MINOR (19, new)** — FR-009 and the plan's Constitution Check still name only the estimate-history cascade. Add the sequence FK exception to both so the requirements agree with the physical schema and the T005 test for deleting an otherwise empty ART. [Spec data considerations and requirements](../spec.md#functional-requirements) · [Plan Constitution Check](../plan.md#constitution-check) · [Sequence schema](../data-model.md#2-feature_key_sequences)
- **MINOR (26, new)** — The quickstart now has disposable paths and fixture setup, but it switches to the ART with only one Team and PI before asking for multi-Team, multi-PI creation. It also checks Sprint isolation without creating a Sprint and asks to delete the Project after leaving Features in it. Add a Sprint fixture, switch back to the first ART after the isolation check, and remove all remaining Features before the final Project delete. Align the US5 Independent Test and T025 with that cleanup order. [Quickstart](../quickstart.md#2-manual-smoke-walkthrough) · [US5 Independent Test](../spec.md#user-story-5--safe-permanent-deletion-integrity-migration--living-docs-priority-p2)

## Initial review findings

- **MAJOR (01, 11)** — Feature PATCH can transfer a Feature to a different ART if all three association IDs change together. The API only compares the new Project, Team, and PI to each other, and T006 does not explicitly compare the destination to the persisted Feature ART. Scope the update contract to the original ART and test an all-at-once transfer rejection. [Spec Non-Goals](../spec.md#non-goals-out-of-scope) · [API §7](../contracts/api.md#7-patch-apiregistryfeaturesid) · [T006](../tasks.md#phase-03-registry-application-service-local-http-api-routes--persistencecontract-tests)
- **MAJOR (01, 19)** — The archived-ART lifecycle is incomplete. A5 preserves readability of existing associations, but `/projects` lists only active ARTs and the registry API rejects archived ART reads. Record-ID reads and mutations have no consistent archived-parent policy. Also, the retained `feature_key_sequences` row prevents Settings from deleting an otherwise empty ART once it has issued an automatic key. Define how existing records remain discoverable, which writes are allowed under an archived ART, and what happens to the counter when deleting an empty ART. Test these transitions and give Settings an actionable conflict message if deletion is blocked. [Spec A5](../spec.md#clarifications) · [Registry API](../contracts/api.md#1-get-apiregistry) · [Sequence table](../data-model.md#2-feature_key_sequences) · [Settings delete service](../../../src/application/organization/organization-service.ts#L139)
- **MAJOR (05, 25)** — The planned ART default reads `OrganizationContext.selectedTeam` on mount. The provider exposes `selected.team` and `selected.train` and initially loads the organization tree and Preferences asynchronously. An early fallback can select the wrong ART for the whole visit. Initialize from settled header context, keep later local choices independent, and exercise a cold direct visit with the active header Team in a different ART from the fallback. [T011](../tasks.md#phase-04-navigation-entry-projects-workspace-modals-estimate-history--e2ea11y-suite) · [Context provider](../../../src/ui/shell/OrganizationContext.tsx#L219)
- **MAJOR (18, 25)** — The spec still permits `double precision` while the physical model and T004 require exact `numeric(10, 2)`. Research also suggests a multiply-by-100 equality check that rejects valid values such as `0.29` and `1.13` in JavaScript. Make the exact type authoritative, specify decimal-safe validation for both estimate inputs, and add valid cent values, scale rejection, and upper-bound cases. [Spec physical schema](../spec.md#2-physical-schema-0008_project_feature_registrysql) · [Research §3](../research.md#3-high-level-estimate-storage--precision-a2)
- **MAJOR (22, 25)** — The Feature delete task names only `23503`, but the installed PGlite returned `23001` for a blocked `ON DELETE RESTRICT` delete. Cover both through the existing conflict mapping and test a restricted Feature delete using a test-only dependent table. Verify `409 CONFLICT` and preservation of the Feature, estimate history, and key counter. [Plan safe deletion](../plan.md#data-flow) · [Existing conflict mapping](../../../src/application/organization/errors.ts#L71)
- **MAJOR (25)** — Adding `/projects` fails two existing shell visual assertions. One requires nine menu links and the all-destinations test expects every route except Capacity Planner and Team Calendar to be a placeholder. Give T010 ownership of both updates and include `npm run test:visual` in the verification gates because CI runs it. [Menu count](../../../tests/visual/shell-fidelity.spec.ts#L393) · [Route assertions](../../../tests/visual/shell-fidelity.spec.ts#L664) · [CI visual gate](../../../.github/workflows/ci.yml#L50)
- **MINOR (02, 26)** — The draft brief still uses the superseded estimate labels and T017–T019 leave the brief outside the terminology cleanup. The database runbook also hardcodes `0.7.0` and ends its migration list at `0007`. Assign both documentation updates in Release Prep so A2 and the `0008` recovery instructions remain consistent. [F006 brief](../../../docs/features/006-project-feature-registry.md#33-feature-effort-estimate-history) · [Recovery runbook](../../../docs/operations/database-and-recovery.md#L20) · [Release Prep](../tasks.md#phase-05-release-prep-mandatory)
- **MINOR (25)** — The quickstart assumes two active ARTs, multiple Teams and PIs in one ART, and an unused key sequence, then asks the reviewer to delete records. The commands default to the active local database and provide no fixture setup. Identify a disposable database and backup directory and document the seed/setup or the fixture reuse needed to replay the smoke walkthrough. [Quickstart](../quickstart.md#1-local-development--migration) · [Database defaults](../../../README.md#configuration)
