# Tasks: Team PI Brief (F011)

**Branch**: `011-team-pi-brief` | **Date**: 2026-12-26  
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Data Model**: [data-model.md](./data-model.md) · **Contracts**: [contracts/api.md](./contracts/api.md) · **Research**: [research.md](./research.md) · **Quickstart**: [quickstart.md](./quickstart.md)

## Conventions

- **Status legend**: `[x]` done · `[ ]` pending · `[~]` skipped (with justification)
- **Parallel marker**: `[P]` indicates tasks touching distinct files with no shared edits that can run in parallel within the same phase
- **Phase dependencies**: `01 → 02 → 03 → 04 → 05 → 06 → Release Prep (07) → Feature Verification (08)` (Slice 1 UI/E2E completes right after Slice 1 Backend before Slice 2 starts; every phase is additive and leaves the working tree coherent, passing `npm run typecheck` at every phase boundary)
- **Project commands**: `npm run test:run` · `npm run lint` · `npm run format:check` · `npm run typecheck` · `npm run build` · `npm run test:visual` · `npm run test:e2e` · `npm run db:migrate` · `npm run db:backup` · `npm run db:restore` · `npm run db:seed`

## Phase Summary

| Phase | Focus | Task IDs | User Stories |
|---|---|---|---|
| **01** | Pure Domain Modules: PI Brief Rules, Capacity Raw Math, Dependency Alignment Extensions & Unit Tests | `T001–T005` | `US1, US2, US3, US4, US5` |
| **02** | Persistence Schema, Additive Migration `0015`, Reference & Link Guards & Migration/Backup Tests | `T006–T010` | `US1, US2, US4, US5, US6` |
| **03** | Slice 1 Backend: Dependency Alignment Services, Placement/Cadence/Lifecycle Hooks, HTTP APIs & Integration Tests | `T011–T016` | `US1, US5, US6` |
| **04** | Slice 1 UI: Shared v7.1 Add/Edit/Delete Dependency Dialogs, Board `+ New` Menu & Outgoing Lines/Swap, Work Item & Feature Entry Points & Slice 1 Playwright Visual/E2E Suites | `T017–T020` | `US1, US5` |
| **05** | Slices 2–3 Backend: Live PI Brief Services, Feature Lifecycle Reconciliation, APIs, Glossary, Seed Data & Integration Tests | `T021–T027` | `US2, US3, US4, US5, US6` |
| **06** | Slices 2–3 UI: Live `/pi-brief` Six-Card Page, Feature Detail `Linked → PI objective` & `Risks`, Registry Impact Modals & Slices 2–3 Playwright Visual/E2E Suites | `T028–T035` | `US2, US3, US4, US5, US6` |
| **07** | Release Prep (MANDATORY — Version Sync `0.14.0` & Living Documentation) | `T036–T041` | `US6` |
| **08** | Feature Verification (MANDATORY — Full Quality Gates, Real-Browser Walkthrough & Operator UAT Handoff) | `T042–T048` | `US1, US2, US3, US4, US5, US6` |

---

## Phase 01: Pure Domain Modules: PI Brief Rules, Capacity Raw Math, Dependency Alignment Extensions & Unit Tests

**Purpose**: Establish pure, zero-React/zero-DB domain modules for PI Objectives, Confidence Votes, Risks, shared Team/PI membership scoping (`isWorkItemInTeamPi`), FTE-adjusted Raw Capacity reconciliation (`A5`), and F010→v7.1 external successor timing/Plan Checks/direction-aware auto-placement/inter-Sprint date derivation/bidirectional line routing (`A2`, `A3`, `D-Q1`–`D-Q3`), verified via deterministic unit tests before touching persistence or UI (`SR-001`, `Constitution Principles III & V`).

- [x] **T001** `[P]` `[US2, US4]` Create pure PI Brief domain modules (`src/domain/pi-brief/`)
  - **Target files/components**: `src/domain/pi-brief/objectives.ts`, `src/domain/pi-brief/confidence.ts`, `src/domain/pi-brief/risks.ts`, `src/domain/pi-brief/scoping.ts`, `src/domain/pi-brief/schemas.ts`, `src/domain/pi-brief/read-models.ts`, `src/domain/pi-brief/index.ts`
  - **Expected behavior**:
    - `scoping.ts`: Export two pure Team/PI membership predicates:
      - `isWorkItemRetainedInTeamPi(workItem, teamId, piId)`: `workItem.teamId === teamId && (workItem.piId ?? workItem.featurePiId) === piId` (**ignoring `isRemoved`** — used when deciding whether existing direct `work_item` or dependency `risk_links` survive moves/edits so soft-`Removed` items never lose risk links across unrelated edits or `Restore`).
      - `isWorkItemInTeamPi(workItem, teamId, piId)`: `!workItem.isRemoved && isWorkItemRetainedInTeamPi(workItem, teamId, piId)` (excludes `isRemoved` — reused across `briefContext` checks, `/pi-brief` Dependencies card, Risk Link Candidates, and newly added `risk_links` validation).
    - `objectives.ts`: Pure BV aggregation (`summarizeObjectiveBv(objectives)` returning `{ committedBvTotal, uncommittedBvTotal }`, handling empty arrays as `0/0`) and objective commitment helpers independent of work item commitment/Stretch.
    - `confidence.ts`: Pure `calculateConfidenceTally(counts)` returning `{ voteCount, average }` (`average` rounded to 1 decimal when `voteCount > 0`, `null` when `voteCount === 0` — never `0.0` or `NaN`), validating non-negative integer counts for scores `1..5`.
    - `risks.ts`: Pure `formatRiskKey(n)` (`1 → 'R-01'`, `10 → 'R-10'`, `100 → 'R-100'`), ROAM metadata map (`unroamed` | `resolved` | `owned` | `accepted` | `mitigated` with exact `DESIGN.md` chip colours and context-sensitive Plan field label: `'Resolution'` for `resolved`, `'Rationale'` for `accepted`, `'Mitigation plan'` otherwise), and Outcome validation independent of ROAM (`A4`).
    - `schemas.ts`: Strict Zod schemas matching `contracts/api.md §§1.1–1.4`: `PiBriefQuerySchema`, `CreatePiObjectiveSchema`, `UpdatePiObjectiveSchema`, `DeletePiObjectiveSchema` (`confirmed: true`, `expectedMutationVersion`, `expectedLinkedFeatureIds`), `RecordConfidenceVoteSchema` (rejecting all-zero tallies and negative/non-integer counts), `CreateVoteCommentSchema`, `CreateRiskSchema` (**requiring only nonblank `title`** `A4`, rejecting simultaneous `dueSprintId` + `dueDate`), `UpdateRiskSchema`, `DeleteRiskSchema` (`confirmed: true`, `expectedMutationVersion`), `RiskLinkCandidatesQuerySchema`.
    - `read-models.ts` & `index.ts`: Export all PI Brief response types (`PiBriefView`, `PiBriefObjectiveItem`, `PiBriefConfidenceView`, `PiBriefFeatureItem`, `PiBriefCapacityView` including `isArchived` on Development categories and Sprint `kind: 'development' | 'ip'`, `PiBriefDependencyItem` with distinct `sprintTimingStatus`, `calendarStatus`, `expectedDate`, `landingSprintName`, `statusTooltip` per `D-Q3`, `PiBriefRiskItem`, `FeatureLinkedObjectiveSummary`, `FeatureLinkedRiskSummary`).
  - **Constraints**: Strictly pure TypeScript; zero imports from React, Next.js, `@xyflow/react`, or Drizzle/PGlite (`SR-001`); zero actor fields on vote/comment types (`SR-003`); no F012 lock/step-bar or Export/Present types (`A1`).
  - **Validation/test location**: `tests/unit/pi-brief-domain.test.ts` (`T004`).
  - **Out-of-scope files/components**: Database schema (`Phase 02`) and services (`Phase 05`).

- [x] **T002** `[P]` `[US3]` Implement pure FTE-adjusted Raw Capacity reconciliation helper (`src/domain/capacity/raw.ts`)
  - **Target files/components**: `src/domain/capacity/raw.ts`, `src/domain/capacity/types.ts` *(additive export only)*
  - **Expected behavior**:
    - Export `computePiBriefRawCapacity(view: TeamPiCapacityView): PiBriefRawCapacityView` matching `data-model.md §3.3` and `research.md §1` (`A5`):
      - Aggregates `fteGrossDays`, `holidaysDays`, and `leavesDays` across eligible member-iteration cells (`exclusionReason === null`) scaled by `member.fteFactor` plus `overtimeMinutes`.
      - Emits one row per active overhead category and retains archived categories with positive PI deductions from `view.overheadCategories` (using canonical `piTotalDaysRaw` — never hardcoded).
      - When `piForecastSpRaw !== null && piForecastSpRaw > 0 && plannedSp !== null`: sets `mode = 'planned_utilization'`, `label = 'Capacity utilization'`, derives `Planned development = piDevDaysRaw * (plannedSp / piForecastSpRaw)`, computes `utilizationPct = (totalUsedDays / fteGrossDays) * 100`, and classifies band (`< 85` amber, `85..115` inclusive green, `> 115` red).
      - When `piForecastSpRaw === null || piForecastSpRaw <= 0 || plannedSp === null`: falls back to `mode = 'available_capacity'`, `label = 'Available capacity'`, uses `Available development = piDevDaysRaw`, sets the gauge value to **`availableDevDays / fteGrossDays * 100`** (Available development share of gross FTE days — NOT the sum of all categories!), sets `band = 'none'`, while each table row still shows its days and `%` share of gross FTE days; handles `fteGrossDays === 0` with `null` percentages (zero `NaN`/`Infinity`).
      - Flags `hasOverDeductedWarning` whenever any eligible cell has `hasOverDeductedWarning === true`.
  - **Constraints**: Strictly pure; zero duplication of `engine.ts` formulas; zero regression to existing Capacity Planner types.
  - **Validation/test location**: `tests/unit/capacity-raw-domain.test.ts` (`T004`).
  - **Out-of-scope files/components**: Capacity Planner UI (`src/ui/capacity/`).

- [x] **T003** `[P]` `[US1, US3]` Extend pure dependency timing, Plan Checks, routing, and schemas for external successors, direction-aware auto-placement, inter-Sprint date gaps, and v7.1 dialogs
  - **Target files/components**: `src/domain/dependencies/timing.ts`, `src/domain/dependencies/plan-checks.ts`, `src/domain/dependencies/schemas.ts`, `src/domain/dependencies/index.ts`, `src/ui/pi-board/dependency-routing.ts`
  - **Expected behavior**:
    - `timing.ts`:
      - Extend `evaluateExternalSprintTiming(external, workItem)` to accept `direction: 'predecessor' | 'successor'` (defaulting to `'predecessor'` for backward compatibility during Phase 01):
        - `'predecessor'`: retains F010 incoming behavior (`arrived` clears lateness; same-ART canonical `startDate`; cross-ART canonical landing Sprint vs. consumer Team-offset schedule).
        - `'successor'`: never returns `'arrived'`; evaluates `workItem.sprint` (Team-offset if cross-ART) against `external.landingSprint` (canonical zero-offset bounds): same-ART `P.canonicalStartDate < S.canonicalStartDate` → `on_time`, `=` → `same_sprint`, `>` → `late`; cross-ART `P.scheduledEndDate < S.canonicalStartDate` → `on_time`, `P.scheduledEndDate > S.canonicalEndDate` → `late`, else `same_sprint` (`data-model.md §3.2`).
      - Add `deriveLandingSprintIdAcrossArt(expectedDate, artActiveSprints, artArchivedSprints)` (`D-Q2`):
        1. If `expectedDate` falls inside any archived Sprint of the owning ART → `null`.
        2. If `expectedDate` falls inside an active Sprint of an active PI (`startDate <= expectedDate <= endDate`) → that Sprint's ID.
        3. If `expectedDate` falls in a gap between two consecutive active Sprints of the **same active PI** (`prev.piId === next.piId && prev.endDate < expectedDate && expectedDate < next.startDate`, and not inside any archived Sprint) → preceding Sprint (`prev.id`).
        4. If `expectedDate` is before the first Sprint of a PI, after the last Sprint of a PI, or in a gap between two PIs → `null`.
      - Add `deriveUndatedLandingSprintId(direction, linkedItems)` (`D-Q1`): selects **earliest** active Sprint (`canonicalStartDate ASC, iterationId ASC`) when `direction === 'predecessor'`, and **latest** active Sprint (`canonicalStartDate DESC, iterationId DESC`) when `direction === 'successor'`, across eligible active same-ART linked work items (returning `null` if none).
      - Add `evaluateExternalBriefStatus(external, workItem, today)` (`D-Q3`): returns distinct `sprintTimingStatus` and `calendarStatus`, resolves incoming external primary pill precedence (`Arrived` > `Late · <LandingSprintName>` when `sprintTimingStatus === 'late'` even if `expectedDate` is in the future > `Late · <shortDate>` when calendar-overdue > `Due <shortDate>`/`Upcoming`), builds `statusTooltip` (reporting expected date or `"No expected date"` + landing vs. required Sprint + combined overdue & late-Sprint conflict text when both apply), and returns canonical F010 labels (`On time`, `Same Sprint`, `Late · <Sprint>`, `Not evaluable`) for outgoing external rows (never `Arrived`).
    - `plan-checks.ts`: Extend `evaluateDependencyPlanChecks` to emit `kind: 'cross_team'` warnings for late outgoing external dependencies (`direction === 'successor'`) targeting the local providing work item with plain message `"<WI-N> (<Sprint>) is needed by <Provider> · <Title> in an earlier Sprint (<LandingSprint>)."` while preserving all existing incoming & internal `Order`/`Cross-team` checks.
    - `schemas.ts`: Extend schemas per `contracts/api.md §2`:
      - `briefContext` on `CreateInternalDependencySchema`, `CreateExternalDependencySchema`, and `LinkExternalDependencySchema`
      - Required `expectedFromWorkItemId` & `expectedToWorkItemId` on `UpdateInternalDependencySchema` and `DeleteInternalDependencySchema`
      - Required `confirmed: true` and required `expectedLinkedRiskIds: uuid[]` on BOTH `DeleteInternalDependencySchema` and `DeleteExternalDependencySchema`
      - `DependencyCandidatesQuerySchema` supporting BOTH legacy `direction?: 'needs' | 'needed_by'` AND new `role?: 'predecessor' | 'successor'` (plus optional `workItemId`, `excludeDependencyId`, `teamId`, `piId`) so the shipped F010 dialog stays working through Phase 03 until Phase 04 replaces it
      - `direction` on `ListExternalDependenciesQuerySchema`, `CreateExternalDependencySchema`, `UpdateExternalDependencySchema`; `unlinkWorkItemIds` & `expectedLinkedWorkItemIds` on `UpdateExternalDependencySchema`; `flipDirectionConfirmed` + `expectedMutationVersion` + `expectedLinkedWorkItemIds` on `LinkExternalDependencySchema`.
    - `dependency-routing.ts`: Support bidirectional external endpoints (`fromNodeType: 'work_item' | 'cross_team_mirror' | 'external_dependency'`, `toNodeType: 'work_item' | 'external_dependency'`, preserving backward compatibility with `toWorkItemId` until `T012`/`T018` migrate callers).
  - **Constraints**: Zero React/React Flow/DB imports in `src/domain/dependencies/`; `npm run typecheck` must stay green at the Phase 01 boundary without breaking Phase 03/04 callers.
  - **Validation/test location**: `tests/unit/dependencies-domain.test.ts` & `tests/unit/dependency-routing.test.ts` (`T004`).
  - **Out-of-scope files/components**: Breaking edits to `src/domain/dependencies/read-models.ts` consumed by F010 UI (staged in `T012`/`T017`).

- [x] **T004** `[US1–US5]` Write pure domain unit tests for PI Brief, Raw Capacity, and v7.1 Dependency extensions — *depends on `T001, T002, T003`*
  - **Target files/components**: `tests/unit/pi-brief-domain.test.ts`, `tests/unit/capacity-raw-domain.test.ts`, `tests/unit/dependencies-domain.test.ts`, `tests/unit/dependency-routing.test.ts`
  - **Expected behavior**:
    - `pi-brief-domain.test.ts`: Test committed/uncommitted BV totals (`[10,8,7,6] → 31`, `[5,4] → 9`, empty `0`), confidence vote average (`[0,0,2,5,1] → 8 votes, 3.9`, zero votes → `null`, negative/float/all-zero rejection), `isWorkItemInTeamPi` scoping predicate (active with explicit `piId`, active inheriting `featurePiId` when `piId === null`, soft-Removed excluded, wrong Team/PI excluded), risk key formatting (`R-01`..`R-100`), ROAM plan label mapping, Title-only Raise risk schema (`A4`), mutually exclusive Due validation, and Outcome independence.
    - `capacity-raw-domain.test.ts`: Test exact engine reconciliation fixture (`availableDevDays = 288.0`, `plannedSp = 242`, `forecastSp = 265`, `General work = 37`, `Training = 18.8`, `Leaves = 18`, `Holidays = 9.5` → `fteGrossDays = 371.3`, `rawUsedDays = 346.3`, **`93.3%`**), dynamic active overhead categories, part-time `fteFactor = 0.5` scaling, planned overtime reconciliation, over-deducted cell flag, over-allocation dilution on the exact `371.3`-day fixture (**`115%` planned dev → `331.2 + 83.3 = 414.5 / 371.3 = 111.6%` Raw green**, demonstrating dilution below 115%; **`120%` planned dev → `345.6 + 83.3 = 428.9 / 371.3 = 115.5%` Raw red**), zero/unset forecast `Available capacity` fallback (gauge equals `availableDevDays / fteGrossDays * 100`, `band = 'none'`, table rows show full category breakdown, zero `NaN`/`Infinity`), and Sprints `Committed+Buffer` + `Stretch` breakdown (`committedBaseSp` non-double-counting, `36+8 / 51 ≈ 86%`, `38/53 ≈ 72%`, `85%`/`115%` boundaries, `0` forecast → `—` with `band = 'none'`).
    - `dependencies-domain.test.ts` & `dependency-routing.test.ts` (extended):
      - Outgoing external timing (same-ART `on_time`/`same_sprint`/`late`/`not_evaluable`; cross-ART with nonzero provider Team `sprintOffsetWorkdays = -1` boundary flipping `same_sprint` to `late`; arrival flag ignored when outgoing).
      - `D-Q1` direction-aware undated placement: incoming undated with items in `2706` and `2708` → `2706`; **outgoing undated with items in `2706` and `2708` → `2708` with NO Late warning (`M3`)**; empty/all-unscheduled → `null`.
      - `D-Q2` `deriveLandingSprintIdAcrossArt` covering all 5 cases: (1) weekend between two consecutive active Sprints of the same PI → preceding Sprint, (2) gap between two PIs → `null`, (3) before first Sprint of PI → `null`, (4) after last Sprint of PI → `null`, (5) inside an archived Sprint → `null`.
      - `D-Q3` `evaluateExternalBriefStatus` covering all 4 incoming external cases: (1) upcoming future date + late landing Sprint → red `Late · <LandingSprintName>`, (2) overdue date + on-time landing Sprint → red `Late · <shortDate>`, (3) both overdue date + late landing Sprint → red `Late · <LandingSprintName>` with tooltip explicitly reporting both overdue date and late landing Sprint vs. required Sprint, (4) arrived → green `Arrived`.
      - Outgoing `Cross-team` Plan Check generation and bidirectional `work_item → external_dependency` SVG connector routing.
  - **Constraints**: Pure Vitest suite; verify zero React/React Flow/DB imports in `src/domain/pi-brief/`, `src/domain/capacity/raw.ts`, and `src/domain/dependencies/`.
  - **Validation/test location**: `npx vitest run tests/unit/pi-brief-domain.test.ts tests/unit/capacity-raw-domain.test.ts tests/unit/dependencies-domain.test.ts tests/unit/dependency-routing.test.ts`.
  - **Out-of-scope files/components**: PGlite integration tests (`Phases 02, 03, 05`).

- [x] **T005** Phase Verification — Pure Domain Modules & Unit Tests — *depends on `T001–T004`*
  - **Validation/test location**: `npx vitest run tests/unit/pi-brief-domain.test.ts tests/unit/capacity-raw-domain.test.ts tests/unit/dependencies-domain.test.ts tests/unit/dependency-routing.test.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run `npx vitest run tests/unit/pi-brief-domain.test.ts tests/unit/capacity-raw-domain.test.ts tests/unit/dependencies-domain.test.ts tests/unit/dependency-routing.test.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: All pure PI Brief, Raw Capacity, Dependency timing/placement/Plan Check, and bidirectional routing unit tests pass; `typecheck` and `lint` exit `0`.
- **Deferred verification**: Full repository regression suite reserved for Phase 08.

**Checkpoint**: All F011 pure domain calculations, schemas, and bidirectional dependency rules are verified with zero UI or DB coupling.

---

## Phase 02: Persistence Schema, Additive Migration `0015`, Reference & Link Guards & Migration/Backup Tests

**Purpose**: Extend `external_dependencies` with direction/placement/arrival-history columns, add all 8 canonical PI Brief tables (`pi_objectives`, `pi_objective_features`, strictly anonymous `confidence_votes` & `vote_comments`, `risk_key_counters`, `risks`, `risk_links`, `risk_history_events`) via additive migration `0015_team_pi_brief.sql`, implement shared reference/polymorphic-link guards, and prove clean `0014 → 0015` upgrade and `db:backup`/`db:restore` round-trip integrity on real PGlite (`Constitution Principle IV`).

- [x] **T006** `[US1, US2, US4, US6]` Define Drizzle schemas for F011 PI Brief tables and extend `external_dependencies`
  - **Target files/components**: `src/persistence/schema/pi-brief.ts`, `src/persistence/schema/dependencies.ts`, `src/persistence/schema/index.ts`
  - **Expected behavior**:
    - `dependencies.ts`: Add `direction` (`enum: ['predecessor', 'successor']`, default `'predecessor'`), `landingSprintManual` (`boolean`, default `false`), `lastArrivedAt` (`timestamp with time zone`, nullable), and CHECK constraint `external_dependencies_outgoing_status_valid` (`direction = 'predecessor' OR status = 'upcoming'`).
    - `pi-brief.ts`: Define `piObjectives`, `piObjectiveFeatures`, `confidenceVotes` (**physically omitting `created_by`/`updated_by`/voter columns** `SR-003`, with partial unique index `confidence_votes_current_unique` on `(team_id, pi_id, step) WHERE is_current = true`), `voteComments` (**physically omitting `created_by`/`updated_by`/author columns** `SR-003`), `riskKeyCounters` (with **`ON DELETE CASCADE`** on both `team_id` and `pi_id`), `risks` (with `risks_scope_team_valid`, `risks_due_exclusive`, and partial unique index `risks_team_pi_key_unique`), `riskLinks` (with `risk_links_unique` and target index), and `riskHistoryEvents` matching `data-model.md §§2.2–2.9`.
    - `index.ts`: Export `./pi-brief`.
  - **Constraints**: Preserve all F001–F010 columns (including `work_item_dependencies.name`/`note` and `external_dependencies.note` `A3`).
  - **Validation/test location**: `npm run typecheck` and `tests/integration/pi-brief-migration-backup.test.ts` (`T009`).
  - **Out-of-scope files/components**: Application services (`Phases 03, 05`).

- [x] **T007** `[US6]` Author additive migration `0015_team_pi_brief.sql` and update Drizzle journal/snapshot — *depends on `T006`*
  - **Target files/components**: `src/persistence/migrations/0015_team_pi_brief.sql`, `src/persistence/migrations/meta/_journal.json`, `src/persistence/migrations/meta/0015_snapshot.json`
  - **Expected behavior**:
    - Write additive SQL altering `external_dependencies` (`direction`, `landing_sprint_manual`, `last_arrived_at`), backfilling `landing_sprint_manual = true WHERE landing_sprint_id IS NOT NULL` and leaving **`last_arrived_at = NULL`** for pre-`0015` migrated rows (recorded on post-`0015` arrival transitions rather than approximated from `updated_at`), adding `external_dependencies_outgoing_status_valid`, and creating all 8 PI Brief tables (`risk_key_counters` using `ON DELETE CASCADE` on `team_id`/`pi_id`), constraints, and indexes.
    - Append entry `15` (`0015_team_pi_brief`) to `meta/_journal.json` and generate `meta/0015_snapshot.json`.
  - **Constraints**: Never modify migrations `0000–0014`; zero data loss upgrading from `0014_dependencies_delivery_flow.sql`.
  - **Validation/test location**: `tests/integration/pi-brief-migration-backup.test.ts` (`T009`).
  - **Out-of-scope files/components**: Seed data (`T025`).

- [x] **T008** `[P]` `[US4, US5]` Create shared PI Brief reference guards and polymorphic `risk_links` reconciliation helpers — *depends on `T006`*
  - **Target files/components**: `src/application/pi-brief/brief-guards.ts`
  - **Expected behavior**:
    - Export `guardPiBriefReferences(tx, scope)` returning descriptive `ConflictError` (`409`) messages before deleting a Train, Team, PI, or Sprint referenced by `pi_objectives`, `confidence_votes`, `vote_comments`, `risks` (including `due_sprint_id`), or `risk_links (target_type = 'iteration')` (`risk_key_counters` cascades cleanly on Team/PI delete and is NOT guarded).
    - Export `listRisksLinkedToTargetInTx(tx, targetType, targetId)` returning `{ id, riskKey, title, roamStatus }[]` (used by Feature impact preview and Internal/External Dependency delete confirmations).
    - Export `reconcileRiskLinksForTargetsInTx(tx, targetType, targetIds, actor, summary, scopeFilter?)` deleting matching `risk_links` rows atomically, appending `'links_changed'` entries to `risk_history_events`, AND **incrementing `risks.mutation_version`** on every affected risk while leaving parent risks intact (`data-model.md §3.4`, `D-Q4`).
    - Export shared relevance helper **`reconcileIrrelevantDependencyRiskLinksInTx(tx, internalDepIds, externalDepIds, actor, summary, excludeWorkItemId?)`** (reusing `isWorkItemRetainedInTeamPi` so `isRemoved` is ignored during reconciliation):
      - Keeps an `'internal_dependency'` risk link on risk `(teamId, piId)` iff at least one endpoint still satisfies `isWorkItemRetainedInTeamPi(endpoint, teamId, piId)` (preserving links across soft-`Remove`/`Restore`).
      - Keeps an `'external_dependency'` risk link on risk `(teamId, piId)` iff at least one linked work item (excluding optional `excludeWorkItemId`) still satisfies `isWorkItemRetainedInTeamPi(item, teamId, piId)` (preserving links across soft-`Remove`/`Restore`).
      - Removes irrelevant links atomically, logs `'links_changed'` in `risk_history_events`, and **increments `risks.mutation_version`**.
    - Direct `work_item` link cleanup on moves likewise uses `isWorkItemRetainedInTeamPi` (comparing Team and effective PI only, ignoring `isRemoved`).
    - Export `reconcileObjectiveFeaturesForFeatureInTx(tx, featureId)` deleting invalid `pi_objective_features` rows on Feature PI/Team change while leaving parent objectives intact.
  - **Constraints**: Transactional helper using existing `OrganizationTransaction` (`Tx`); zero raw FK leak.
  - **Validation/test location**: Integration tests in `T015`, `T026`.
  - **Out-of-scope files/components**: HTTP route handlers (`Phases 03, 05`).

- [x] **T009** `[US6]` Add `0014 → 0015` migration & backup/restore tests and update pinned migration assertions — *depends on `T007`*
  - **Target files/components**: `tests/integration/pi-brief-migration-backup.test.ts`, `tests/integration/dependencies-migration-backup.test.ts`, `tests/integration/pi-board-migration-backup.test.ts`, `tests/integration/backlog-migration-backup.test.ts`, `tests/integration/work-item-migration-backup.test.ts`, `tests/integration/registry-migration-backup.test.ts`, `tests/integration/preferences-migration-backup.test.ts`, `tests/integration/settings-persistence.test.ts`
  - **Expected behavior**:
    - `pi-brief-migration-backup.test.ts`: Upgrade a populated pre-`0015` (`0014`) PGlite DB (containing an arrived dated external dependency, an upcoming undated external dependency with non-null `landing_sprint_id`, an unscheduled external dependency with null `landing_sprint_id`, and internal dependencies with custom `name`/`note`) to `0015`; verify exact backfill of `direction = 'predecessor'`, `landing_sprint_manual`, **`last_arrived_at IS NULL`** on pre-`0015` migrated arrived rows, and preservation of legacy names/notes; verify SQL CHECK/UNIQUE/FK constraints (`external_dependencies_outgoing_status_valid` rejecting outgoing + `arrived`, `risks_due_exclusive` rejecting both Sprint and date, `confidence_votes_current_unique` rejecting two active tallies per Team/PI/step, `pi_objectives` BV `1..10`, `risk_key_counters` cascading cleanly on Team/PI delete); assert `confidence_votes` and `vote_comments` columns contain zero actor/author columns (`SR-003`); verify full `db:backup` → `db:restore` round-trip.
    - Update pinned latest-migration tag (`0014 → 0015`) and migration count assertions in the seven existing integration specs.
  - **Constraints**: Isolated temp directories via `tests/support/backup-fixture.ts`.
  - **Validation/test location**: `npx vitest run tests/integration/pi-brief-migration-backup.test.ts tests/integration/dependencies-migration-backup.test.ts tests/integration/pi-board-migration-backup.test.ts tests/integration/backlog-migration-backup.test.ts tests/integration/work-item-migration-backup.test.ts tests/integration/registry-migration-backup.test.ts tests/integration/preferences-migration-backup.test.ts tests/integration/settings-persistence.test.ts`.
  - **Out-of-scope files/components**: UI and E2E tests (`Phases 04, 06`).

- [x] **T010** Phase Verification — Migration `0015`, Constraints & Backup/Restore — *depends on `T006–T009`*
  - **Validation/test location**: Run all eight migration/backup/settings integration suites above, plus `npm run typecheck` and `npm run lint`.

### Phase Verification
- [x] Run the eight migration/backup/settings integration suites above, plus `npm run typecheck` and `npm run lint`.
- **Expected result**: Upgrade `0014 → 0015`, `external_dependencies` backfill, SQL constraints, anonymity schema check, `risk_key_counters` cascade, backup/restore round-trip, and pinned migration tests all pass cleanly.
- **Deferred verification**: Full repository regression suite reserved for Phase 08.

**Checkpoint**: Additive migration `0015_team_pi_brief.sql`, schema integrity, anonymity invariants, and shared reference/reconciliation guards are verified on real PGlite.

---

## Phase 03: Slice 1 Backend — Dependency Alignment Services, Placement/Cadence/Lifecycle Hooks, HTTP APIs & Integration Tests

**Purpose**: Complete Slice 1's backend contract before Slice 1 UI and `/pi-brief`: external successors, direction-aware undated auto-placement (`D-Q1`) and inter-Sprint date derivation (`D-Q2`) across every real write/cadence chokepoint (`updateLockedItem`, `updateIteration`, `updatePi`, `work-item-lifecycle-service.ts`), shared internal/external Edit dependency & atomic risk-link-aware Delete with exact concurrency checks, bidirectional board lines & Plan Checks, updated HTTP routes, and real-PGlite integration/API tests (`FR-001`–`FR-003`).

- [x] **T011** `[US1, US5]` Upgrade external dependency service and create leaf placement-reconciliation module for `direction`, direction-aware undated & dated placement, atomic Swap/unlinks, `briefContext` on link reuse, and required risk-link Delete confirmation — *depends on `T003, T006, T008`*
  - **Target files/components**: `src/application/dependencies/external-placement-reconcile.ts` *(new leaf module)*, `src/application/dependencies/external-dependency-service.ts`
  - **Expected behavior**:
    - In dedicated leaf module **`src/application/dependencies/external-placement-reconcile.ts`** (importing ONLY Drizzle schema + pure domain helpers + `placement-store.ts` so `work-item-store.ts`, `work-item-lifecycle-service.ts`, `cadence-service.ts`, and `external-dependency-service.ts` import it with zero circular dependency):
      - Export `reconcileUndatedExternalLandingSprintsInTx(tx, externalIds, actor, excludeWorkItemId?)` (`A2`, `D-Q1`, `research.md §2`): operates strictly on locked rows where `expected_date IS NULL AND landing_sprint_manual = false`, derives `landing_sprint_id` **direction-aware** (**earliest** active Sprint for `'predecessor'`, **latest** active Sprint for `'successor'`, else `null`) across active same-ART linked work items, updates `landing_sprint_id` + bumps `mutation_version` + invalidates board placements only when changed.
      - Export `reconcileDatedExternalLandingSprintsForArtInTx(tx, trainId, actor)` (`D-Q2`): operates strictly on locked rows in `trainId` where `expected_date IS NOT NULL AND landing_sprint_manual = false`, re-derives `landing_sprint_id` via `deriveLandingSprintIdAcrossArt(expectedDate, artActiveSprints, artArchivedSprints)`, updates + invalidates board placements only when changed.
    - Update `listArtExternalDependencies`: support optional `direction` filter and return `direction`, `landingSprintManual`, `lastArrivedAt`, and `linkedRisks`.
    - Update `createExternalDependency`: support `direction` (default `'predecessor'`), enforce `briefContext` via `isWorkItemInTeamPi` when provided (`400` otherwise), derive `landingSprintId` via `deriveLandingSprintIdAcrossArt` (`D-Q2`, `landingSprintManual = false`) when `expectedDate` is provided, or via `deriveUndatedLandingSprintId` (`D-Q1`, `landingSprintManual = false`) when undated, or honor explicit `landingSprintId` (`landingSprintManual = true`).
    - Update `updateExternalDependency`: enforce `409` if `status: 'arrived'` on outgoing record; handle atomic `direction` Swap (verifying `expectedMutationVersion` AND exact `expectedLinkedWorkItemIds` set equality under lock — identical to `linkExternalDependency` — forcing `status = 'upcoming'`, preserving `lastArrivedAt`, invalidating all board placements, and re-deriving undated automatic placement under the **new** direction `D-Q1`); set `lastArrivedAt = now()` on post-`0015` incoming `arrived` transitions; handle explicit `expectedDate` set (re-derives via `D-Q2`, clears `landingSprintManual = false`) and explicit `expectedDate: null` clear (clears `landingSprintManual = false` + reconciles via `D-Q1`); handle staged `unlinkWorkItemIds` atomically (recording history, cleaning up irrelevant `risk_links` with `risks.mutation_version++`, reconciling undated placement); preserve stored `note` when omitted (`A3`).
    - Update `linkExternalDependency`: accept optional `briefContext` enforcing `isWorkItemInTeamPi(workItem, briefContext.teamId, briefContext.piId)` (`400` otherwise); support atomic `flipDirectionConfirmed: true` requiring `expectedMutationVersion` AND exact `expectedLinkedWorkItemIds` set equality under lock (`409` on drift, identical to `PATCH`); trigger direction-aware `reconcileUndatedExternalLandingSprintsInTx`.
    - Update `unlinkExternalDependency` (trigger direction-aware undated reconciliation & irrelevant `risk_links` cleanup with `mutation_version++`), `moveExternalDependencySprint` (keep locked `OD1` check for both incoming & outgoing trackers; set **`landingSprintManual = true`** `A2`), and `deleteExternalDependency` (require `expectedLinkedRiskIds: uuid[]`, always exact set-compared under lock alongside `expectedMutationVersion` and `expectedLinkedWorkItemIds` — including drift to/from empty! — returning `409` with `{ currentLinkedWorkItems, currentLinkedRisks }` on mismatch, cleaning up `risk_links` + `'links_changed'` + `risks.mutation_version++`).
  - **Constraints**: Zero mutation of linked work items on `arrived` or direction swap; single transaction per call.
  - **Validation/test location**: `tests/integration/dependencies-service.test.ts` (`T015`).
  - **Out-of-scope files/components**: UI dialogs (`Phase 04`).

- [x] **T012** `[US1, US3, US5]` Upgrade internal dependency service, read models, and Team PI Board read service for v7.1 editing, outgoing external lines, `D-Q3` brief statuses, and `isDone` cue — *depends on `T003, T006, T008, T011`*
  - **Target files/components**: `src/domain/dependencies/read-models.ts`, `src/application/dependencies/dependency-service.ts`, `src/application/dependencies/dependency-read-service.ts`
  - **Expected behavior**:
    - `read-models.ts`: Add `direction`, `landingSprintManual`, `lastArrivedAt` on external summaries/details/trackers; add `isDone: boolean` on internal predecessor work item summaries (`A3`); generalize `PiBoardDependencyLine` to `{ id, dependencyId, kind, fromNodeType, fromNodeId, toNodeType, toNodeId, toWorkItemId?, featureId, featureSwatchColor, style, timingStatus }` supporting outgoing `work_item → external_dependency` lines; add `linkedRisks` on delete/edit details.
    - `dependency-service.ts`:
      - `createInternalDependency`: enforce optional `briefContext` via `isWorkItemInTeamPi` (at least one endpoint belongs to `(teamId, piId)`, `400` otherwise).
      - `updateInternalDependency`: acquire `pg_advisory_xact_lock`, lock edge and verify `(edge.fromWorkItemId, edge.toWorkItemId)` matches required `(expectedFromWorkItemId, expectedToWorkItemId)` (`409` on concurrent retarget/swap), accept `fromWorkItemId`, `toWorkItemId`, and `name` (preserving stored `note` when omitted `A3`), validate active endpoints & `from !== to`, exclude current `id` before duplicate/cycle validation, update row in place preserving `id`, reconcile irrelevant `risk_links` (+ `risks.mutation_version++`) if endpoints moved out of a linked risk's Team/PI, record Work Item History on all affected endpoints, and invalidate mirror placements.
      - `deleteInternalDependency`: require `{ confirmed: true, expectedFromWorkItemId, expectedToWorkItemId, expectedLinkedRiskIds }`, verify endpoint equality AND exact `expectedLinkedRiskIds` set equality under lock (including drift to/from empty; `409` with `{ currentFromWorkItemId, currentToWorkItemId, currentLinkedRisks }` on mismatch), clean up `risk_links` + `'links_changed'` + `risks.mutation_version++`, record counterpart Work Item History, delete edge.
      - `searchDependencyCandidates`: support BOTH legacy `direction: 'needs' | 'needed_by'` AND new `role: 'predecessor' | 'successor'` during Phase 03 (so shipped F010 dialog stays working until Phase 04 replaces it), plus open-search mode (`workItemId` optional) and `excludeDependencyId` for v7.1 Add/Edit dialogs, returning Feature key/name/colorToken & Sprint info.
    - `dependency-read-service.ts`:
      - Select `workflowStates.stateType` in `readEndpoints` (`isDone: stateType === 'done'` `A3`).
      - Update `readWorkItemDependenciesInTx`, `readFeatureDependenciesInTx`, and `readTeamPiBoardDependenciesInTx` for outgoing external dependencies (emitting `work_item → external_dependency` lines, badges, `externalTrackers` for both directions under `OD1`, and outgoing `Cross-team` Plan Checks).
      - Export `readTeamPiBriefDependenciesInTx(tx, teamId, piId, today)` deriving `/pi-brief` Dependencies card rows via `isWorkItemInTeamPi` (`In`/`Out`, cross-Team internal + incoming/outgoing external, excluding same-Team internal and `Removed` items), returning distinct `sprintTimingStatus`, `calendarStatus`, `expectedDate`, `landingSprintName`, `targetSprintName` (consuming item's Sprint for incoming external), resolved primary pill (`D-Q3`), `statusTooltip`, and `predecessorIsDone` (`A3`).
  - **Constraints**: Keep existing board/UI callers compiling cleanly at Phase 03 so `typecheck` passes before Phase 04 replaces the dialogs.
  - **Validation/test location**: `tests/integration/dependencies-service.test.ts` (`T015`).
  - **Out-of-scope files/components**: Full UI rewrite (`Phase 04`).

- [x] **T013** `[US1, US5]` Wire post-write placement, effective-PI/hard-delete `risk_links` cleanup, Work Item confirmation schemas, and cadence hooks into Work Item Schemas/Store/Lifecycle, Cadence, and Organization services — *depends on `T008, T011`*
  - **Target files/components**: `src/domain/work-items/schemas.ts`, `src/application/work-items/work-item-store.ts`, `src/application/work-items/work-item-lifecycle-service.ts`, `src/application/organization/cadence-service.ts`, `src/application/organization/organization-service.ts`
  - **Expected behavior**:
    - `src/domain/work-items/schemas.ts`:
      - Extend strict `MoveTeamSchema` (`z.strictObject`) with `expectedAffectedRiskIds: z.array(uuid).optional()`.
      - Add strict optional `DeleteWorkItemSchema` (`z.strictObject({ expectedMutationVersion: z.number().int().nonnegative().optional(), expectedAffectedRiskIds: z.array(uuid).optional() })` — starting at `0` because Work Items initialize `mutation_version = 0`; keep external dependency version rules unchanged at `>= 1`).
    - `work-item-store.ts` (`updateLockedItem`): Imports `reconcileUndatedExternalLandingSprintsInTx` from leaf module `src/application/dependencies/external-placement-reconcile.ts` (zero circular imports). Because `applySprintChangeInTx` (`src/application/backlog/sprint-change.ts`) only returns a patch, capture the item's **effective PI (`piId ?? featurePiId`) before vs. after** the DB `UPDATE work_items` write inside `updateLockedItem`:
      - Whenever `patch.sprintId !== undefined`: query external dependencies linked to `id` and invoke `reconcileUndatedExternalLandingSprintsInTx` (`D-Q1`, covering Backlog moves, Work Item Sprint edits, and Team PI Board drops in one post-write chokepoint).
      - **ONLY when effective PI (`piId ?? featurePiId`) actually differs before vs. after** (never merely because `patch.piId !== undefined`, since `updateWorkItem` always includes `piId` in its patch; also covers reassigning a `piId = null` item to a Feature in another PI via `featureId` change): reconcile direct `work_item` `risk_links` where the updated item no longer satisfies `isWorkItemRetainedInTeamPi` (comparing Team & effective PI only and **ignoring `isRemoved`**, via `reconcileRiskLinksForTargetsInTx`) AND reconcile all touching `internal_dependency` & `external_dependency` `risk_links` via shared `reconcileIrrelevantDependencyRiskLinksInTx` (`D-Q4`: direct non-modal atomic cleanup logging `'links_changed'` + `risks.mutation_version++`, preserving parent risks, surviving links, same-PI Sprint moves, and edits to `Removed` items).
    - `work-item-lifecycle-service.ts`:
      - `removeWorkItem`, `restoreWorkItem`: post-write `reconcileUndatedExternalLandingSprintsInTx` for linked external dependencies; preserve all `risk_links` across soft-Remove & Restore (`FR-011`).
      - `moveWorkItemTeam`: validate via updated `MoveTeamSchema` (`expectedAffectedRiskIds?: uuid[]`), verify `expectedAffectedRiskIds` under lock (`409` with refreshed `currentAffectedRisks` on drift), post-write `reconcileUndatedExternalLandingSprintsInTx`, reconcile direct `work_item` `risk_links` on the old Team via `isWorkItemRetainedInTeamPi` (`reconcileRiskLinksForTargetsInTx`), AND reconcile all touching `internal_dependency` & `external_dependency` `risk_links` via shared `reconcileIrrelevantDependencyRiskLinksInTx` (logging `'links_changed'` + `risks.mutation_version++`).
      - `deleteWorkItem` & `deleteLockedItem` *(used by BOTH `deleteWorkItem` and `undoDuplicateWorkItem`)*: `deleteWorkItem` validates optional body via `DeleteWorkItemSchema` (`expectedMutationVersion >= 0`, `expectedAffectedRiskIds?: uuid[]`) and verifies them under lock (`409` with refreshed `currentAffectedRisks` on drift), while `undoDuplicateWorkItem` stays direct non-modal. Inside `deleteLockedItem`, BEFORE `DELETE FROM work_items` triggers FK cascades on `work_item_dependencies` and `work_item_external_dependencies`:
        1. Reconcile `'internal_dependency'` `risk_links` across all touching `work_item_dependencies` edge IDs.
        2. Reconcile `'external_dependency'` `risk_links` via shared `reconcileIrrelevantDependencyRiskLinksInTx(tx, [], extIds, actor, ..., item.id)` (excluding `item.id`).
        3. Reconcile direct `'work_item'` `risk_links` for `item.id` itself.
        4. Call `reconcileUndatedExternalLandingSprintsInTx(tx, extIds, actor, item.id)`.
        - Each risk-link cleanup removes invalid rows, appends `'links_changed'` history, and bumps `risks.mutation_version`.
    - `cadence-service.ts`:
      - Run `reconcileDatedExternalLandingSprintsForArtInTx(tx, trainId, actor)` (skipping `landing_sprint_manual = true`) post-write after: **`createIteration`**, **`updateIteration`** (archive, reactivate, AND **Sprint start/end date edits**), **`deleteIteration`** (after existing reference guards pass — deleting an unreferenced trailing Sprint can turn a former same-PI inter-Sprint gap into post-PI, unsetting `landing_sprint_id` to `null` per `D-Q2`), and **`updatePi`** (PI archive and reactivate).
      - Run `reconcileUndatedExternalLandingSprintsInTx` post-write after **`updateIteration`** and **`updatePi`** for undated auto-placed external dependencies in the owning ART. Manual overrides (`landing_sprint_manual = true`) stay untouched across all cadence edits.
      - On `deletePi` / `deleteIteration`: call `guardPiBriefReferences`.
    - `organization-service.ts`: On `deleteTrain` / `deleteTeam`, call `guardPiBriefReferences`.
  - **Constraints**: Zero regression to F002/F007/F008/F009/F010; all hooks run inside existing service transactions.
  - **Validation/test location**: `tests/integration/dependencies-service.test.ts`, `tests/integration/pi-brief-service.test.ts`.
  - **Out-of-scope files/components**: Feature registry reconciliation (`T023`).

- [x] **T014** `[US1]` Update dependency HTTP route handlers to match `contracts/api.md §2` — *depends on `T011, T012`*
  - Once T011/T012 and the routes use v7.1 validation, switch `src/domain/dependencies/index.ts` to the v7.1 schema exports, retire the temporary `Legacy*` aliases and `briefSchemas` namespace, and update `tests/unit/dependencies-domain.test.ts` to exercise the public exports. Preserve legacy candidate `direction` until the Phase 04 dialog migration.
  - **Target files/components**: `src/app/api/dependencies/route.ts`, `src/app/api/dependencies/[id]/route.ts`, `src/app/api/dependencies/candidates/route.ts`, `src/app/api/external-dependencies/route.ts`, `src/app/api/external-dependencies/[id]/route.ts`, `src/app/api/external-dependencies/[id]/links/route.ts`
  - **Expected behavior**: Forward new query/body fields (`briefContext` on internal POST, external POST, and external `/links`; `expectedFromWorkItemId`/`expectedToWorkItemId`/`fromWorkItemId`/`toWorkItemId` on internal PATCH; required `confirmed`/`expectedFromWorkItemId`/`expectedToWorkItemId`/`expectedLinkedRiskIds` on internal DELETE; open-search `role` + legacy `direction`/`excludeDependencyId`/`teamId`/`piId` on candidates; `direction`/`unlinkWorkItemIds`/`expectedLinkedWorkItemIds` on external PATCH; `flipDirectionConfirmed`/`expectedMutationVersion`/`expectedLinkedWorkItemIds` on external `/links`; required `expectedLinkedRiskIds` on external DELETE) cleanly with `Cache-Control: no-store` and structured error mapping (`400`/`404`/`409`/`503`).
  - **Constraints**: Thin adapters only; zero domain logic in route files.
  - **Validation/test location**: `tests/integration/dependencies-api.test.ts` (`T015`).
  - **Out-of-scope files/components**: `/api/pi-brief/*` routes (`T024`).

- [x] **T015** `[US1, US5]` Extend real-PGlite dependency service and API integration tests for Slice 1 alignment — *depends on `T011–T014`*
  - **Target files/components**: `tests/integration/dependencies-service.test.ts`, `tests/integration/dependencies-api.test.ts`
  - **Expected behavior**: Add integration tests covering:
    - Outgoing external dependency creation, board line (`work_item → external_dependency`), `Cross-team` Plan Check when late, rejection of `status: 'arrived'` (`409`), cross-ART outgoing boundary with `-1` workday Team offset, and `move-sprint` locked `OD1` check on outgoing trackers.
    - Direction-aware undated auto-placement (`A2`, `D-Q1`): incoming undated with items in `2706` and `2708` → `2706`; **outgoing undated with items in `2706` and `2708` → `2708` with NO Late warning (`M3`)**; Swap incoming↔outgoing re-deriving earliest↔latest; unsetting to `null` when last scheduled item leaves; manual drag (`move-sprint`) setting `landing_sprint_manual = true` immune to subsequent Sprint/link/cadence changes; unrelated title/contact/arrive edits preserving manual override.
    - ALL placement & cadence trigger paths (`M1`): Backlog move, Work Item Sprint edit, Team PI Board drop, Move Team, Remove/Restore, Hard Delete (`deleteWorkItem`), Undo Duplicate (`undoDuplicateWorkItem`), **`createIteration`** ((a) date entered before Sprint exists with `landing_sprint_id = null`, then `createIteration` creates the matching Sprint → tracker lands in it; (b) `createIteration` inserts a Sprint inside a same-PI gap → tracker moves from preceding Sprint into the new Sprint), `updateIteration` (archive, reactivate, AND Sprint start/end date edit reevaluating both dated and undated records), **`deleteIteration`** ((c) deleting an unreferenced trailing Sprint turns a former same-PI gap into post-PI → tracker unsets to `null` per `D-Q2`, while a manually dragged tracker stays untouched), and `updatePi` (archive, reactivate).
    - All 5 `D-Q2` date-derivation cases via service/API: weekend between two consecutive active Sprints of same PI → preceding Sprint, gap between two PIs → `null`, before first Sprint → `null`, after last Sprint → `null`, inside an archived Sprint → `null`; plus clearing `expectedDate: null` re-deriving via `D-Q1`.
    - Direction reversal `predecessor (arrived) → successor → predecessor` (`A2`): deactivating arrival while outgoing, preserving post-`0015` `last_arrived_at`, reinitializing as `upcoming` on return; aligned `expectedMutationVersion` + exact `expectedLinkedWorkItemIds` validation (`409` on drift) on BOTH `PATCH /api/external-dependencies/[id]` AND `POST /api/external-dependencies/[id]/links` (`flipDirectionConfirmed: true`).
    - Internal Edit & Delete concurrency (`PATCH` & `DELETE /api/dependencies/[id]`): endpoint change, Swap, optional Display name (`A3`), legacy `note` preservation, cycle/duplicate rejection excluding self-edge, `409` on stale `expectedFromWorkItemId`/`expectedToWorkItemId`, and `409` on `expectedLinkedRiskIds` drift (including drift to or from an empty set!) on BOTH internal and external `DELETE`.
    - `briefContext` scoping guard (`400` on out-of-context work item) tested on `POST /api/dependencies`, `POST /api/external-dependencies`, AND `POST /api/external-dependencies/[id]/links` (reusing an existing external dependency from `/pi-brief`).
    - Shared dependency risk-link relevance cleanup (`reconcileIrrelevantDependencyRiskLinksInTx`) and `isWorkItemRetainedInTeamPi` tested on:
      1. Work Item effective-PI change (`updateLockedItem` via Sprint/PI change),
      2. **Reassigning a `piId = null` work item to a Feature in another PI (`featureId` change)** → invalid direct `work_item` and dependency `risk_links` are removed (logging `'links_changed'` + bumping `risks.mutation_version`), while a still-relevant dependency risk link survives,
      3. **Editing the title of a `Removed` work item, then `Restore`ing it** → all of its direct and dependency risk links remain intact (verifying `updateLockedItem` does not misfire on unchanged effective PI and ignores `isRemoved` for retained links),
      4. Work Item Team move (`moveWorkItemTeam`), and
      5. BOTH `deleteWorkItem` AND `undoDuplicateWorkItem` (`M2`), verifying irrelevant direct `work_item`, `internal_dependency`, and `external_dependency` links are removed with `'links_changed'` history + `risks.mutation_version++`, **at least one dependency risk link kept relevant by another endpoint/item in that Team/PI survives intact**, and links survive soft-`Remove`/`Restore`.
  - **Constraints**: Real PGlite; preserve all passing F010 regression assertions (updating only approved v7.1 behavioral deltas).
  - **Validation/test location**: `npx vitest run tests/integration/dependencies-service.test.ts tests/integration/dependencies-api.test.ts`.
  - **Out-of-scope files/components**: Browser E2E (`Phase 04`).

- [x] **T016** Phase Verification — Slice 1 Dependency Alignment Backend — *depends on `T011–T015`*
  - **Validation/test location**: `npx vitest run tests/integration/dependencies-service.test.ts tests/integration/dependencies-api.test.ts tests/integration/pi-board-service.test.ts tests/integration/work-item-service.test.ts tests/integration/backlog-service.test.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run the five integration suites above, plus `npm run typecheck` and `npm run lint`.
- **Expected result**: All F010→v7.1 dependency alignment backend services, post-write placement/cadence/lifecycle hooks, API routes, and regression suites pass cleanly.
- **Deferred verification**: Full repository regression suite reserved for Phase 08.

**Checkpoint**: Slice 1 backend (shared dependency alignment, external successors, direction-aware auto-placement, inter-Sprint date gaps, and risk-link cleanup) is complete and verified.

---

## Phase 04: Slice 1 UI — Shared v7.1 Add/Edit/Delete Dependency Dialogs, Board `+ New` Menu & Outgoing Lines/Swap, Work Item & Feature Entry Points & Slice 1 Playwright Visual/E2E Suites

**Purpose**: Complete Slice 1 end-to-end (UI + Playwright visual/E2E verification) immediately after Slice 1 Backend before starting Slice 2, ensuring all four screens (Work Item, Feature, Team PI Board, and upcoming PI Brief) share one verified v7.1 dependency workflow (`Brief §2.2`, `Constitution Principles II & VII`).

- [x] **T017** `[US1]` Replace shared Add/Edit/Delete dependency dialogs with v7.1 520px dialogs and update Work Item & Feature dependency entry points — *depends on `T014`*
  - **Target files/components**: `src/ui/dependencies/AddDependencyDialog.tsx`, `src/ui/dependencies/EditDependencyDialog.tsx` *(replaces `EditExternalDependencyModal.tsx`)*, `src/ui/dependencies/DeleteDependencyDialog.tsx` *(replaces `DeleteExternalDependencyDialog.tsx`)*, `src/ui/dependencies/WorkItemDependenciesSection.tsx`, `src/ui/dependencies/FeatureDependenciesSection.tsx`, `src/ui/dependencies/dependencies.module.css`, `src/ui/work-items/WorkItemPlanning.tsx`, `src/ui/work-items/WorkItemDetailView.tsx`, `src/ui/work-items/WorkItemModal.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v7.1.zip → prototype/PIBoardDialogsExt.dc.html#L20-L24`, `prototype/PIBriefDialogs.dc.html#L24`, `screenshots/01.4-team-pi-board-add-buffer-dependency.png`, `screenshots/01.4.1-add-dependency-external.png`, `screenshots/01.4.2-edit-dependency.png`, `AZUSA_HANDOFF_v7.1.md §13.18`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: Add internal search / selected cards / order-clash advisory / cycle or duplicate blocked; Add external search / picked existing (passing `briefContext` when opened from `/pi-brief`) / inline `+ New outside need` / Swapped (`Successor is`, `Expected on`); Edit internal (endpoint clear/reselect passing `expectedFromWorkItemId`/`expectedToWorkItemId`, Swap, optional Display name `D5`); Edit external incoming (fields, linked item `×` unlinks, Swap with affected-items notice, `Mark arrived` / `Reopen as upcoming`); Edit external outgoing (`Expected on`, no `Mark arrived`); Delete confirm (listing affected work items + risks and submitting exact `expectedFromWorkItemId`/`expectedToWorkItemId`/`expectedLinkedWorkItemIds`/`expectedLinkedRiskIds`); name-click → Edit vs. `WI-N` ID-click → Work Item.
  - **Provenance**: lifted from prototype CSS (adapted to CSS Modules + `MutationDialog` shell and `DESIGN.md` tokens, documenting `D1`, `D4`, `D5`, `D8`).
  - **Done when**: Shared Add/Edit/Delete dependency dialogs operate identically from Work Item, Feature, Board, and Brief entry points; Tier 1 geometry checks pass (`T019`) and Tier 2 screenshots are reviewed against Boards `1.4`, `1.4.1`, `1.4.2`.

- [x] **T018** `[US1]` Update Team PI Board (`+ New` menu, outgoing external lines, clickable lines/trackers in `PiBoardCanvas.tsx`, tracker Swap in `Add dependency?`) — *depends on `T017`*
  - **Target files/components**: `src/ui/pi-board/TeamPiBoardWorkspace.tsx`, `src/ui/pi-board/PiBoardCanvas.tsx`, `src/ui/pi-board/BoardAddDependencyConfirmDialog.tsx`, `src/ui/pi-board/ExternalTrackerCard.tsx`, `src/ui/pi-board/pi-board.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v7.1.zip → screenshots/01g-team-pi-board-new-menu.png`, `AZUSA_HANDOFF_v7.1.md §§13.1.2, 13.1.9–13.1.11, 13.18`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: `+ New` dropdown closed / open (`Work item`, `Buffer`, `Dependency`) / Escape & outside-click close; incoming & outgoing external SVG arrows rendered in `PiBoardCanvas.tsx` with invisible `12px` click hit-target opening `EditDependencyDialog`; outside-Azusa tracker click opening `EditDependencyDialog` (cross-Team mirror click still opening source `WorkItemModal`); 8-anchor drawing from/to outside-Azusa trackers (same-direction draw links directly; opposite-direction draw or Swap in `BoardAddDependencyConfirmDialog` lists affected existing linked items and commits `flipDirectionConfirmed: true` + `expectedMutationVersion` + `expectedLinkedWorkItemIds`; cross-Team mirrors remain predecessor-only with Swap disabled); `Features` view unchanged.
  - **Provenance**: lifted from prototype CSS (integrated with existing F009/F010 `pi-board.module.css`).
  - **Done when**: All F009/F010 board interactions remain intact alongside `+ New`, outgoing external lines, clickable lines, and tracker Swap; Tier 1 geometry checks pass (`T019`) and Tier 2 screenshots are reviewed against Board `1g`.

- [x] **T019** `[US1]` Update Slice 1 Playwright visual and E2E suites — *depends on `T017, T018`*
  - **Target files/components**: `tests/visual/dependencies.spec.ts`, `tests/visual/pi-board.spec.ts`, `tests/visual/work-items.spec.ts`, `tests/e2e/dependencies.spec.ts`, `tests/e2e/pi-board.spec.ts`, `tests/e2e/work-items.spec.ts`
  - **Expected behavior**:
    - Visual specs (`1440px`, `1024px`, `768px`): Update Tier 1 geometry and Tier 2 screenshots for `+ New` menu (Board `1g`) and shared Add/Edit/Delete dependency dialogs (Boards `1.4`, `1.4.1`, `1.4.2`).
    - E2E specs + `@axe-core/playwright`: Verify `+ New` menu, v7.1 shared Add/Edit/Delete dependency dialogs across Work Item/Feature/Board, external successors (outgoing arrows, `Cross-team` Plan Check, no `Mark arrived`), direction-aware undated placement (`D-Q1`: outgoing undated in `2706` & `2708` lands in `2708` with no Late warning), board line & tracker click-to-edit vs. `WI-N` ID navigation, opposite-direction draw & tracker Swap confirmation, manual drag vs. date edits, internal Display name edit, and zero F007/F009/F010 regressions.
  - **Constraints**: Deterministic relative dates; clean teardown; zero flaky timeouts.
  - **Validation/test location**: `npx playwright test tests/visual/dependencies.spec.ts tests/visual/pi-board.spec.ts tests/visual/work-items.spec.ts tests/e2e/dependencies.spec.ts tests/e2e/pi-board.spec.ts tests/e2e/work-items.spec.ts`.
  - **Out-of-scope files/components**: `/pi-brief` UI & E2E (`Phase 06`).

- [x] **T020** Phase Verification — Slice 1 UI & Playwright Visual/E2E Suites — *depends on `T017–T019`*
  - **Validation/test location**: Run all six Slice 1 Playwright visual and E2E specs above, plus `npm run typecheck` and `npm run lint`.

### Phase Verification
- [x] Run `npx playwright test tests/visual/dependencies.spec.ts tests/visual/pi-board.spec.ts tests/visual/work-items.spec.ts tests/e2e/dependencies.spec.ts tests/e2e/pi-board.spec.ts tests/e2e/work-items.spec.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: Slice 1 (F010→v7.1 dependency alignment) is verified end-to-end across backend, UI, visual fidelity, and accessibility with zero regressions to F007/F009/F010.
- **Deferred verification**: Full repository regression suite reserved for Phase 08.

**Checkpoint**: Slice 1 is fully shipped and verified across persistence, backend, UI, visual fidelity, and E2E before Slice 2 begins.

---

## Phase 05: Slices 2–3 Backend — Live PI Brief Services, Feature Lifecycle Reconciliation, APIs, Glossary, Seed Data & Integration Tests

**Purpose**: Implement transactional PI Objectives, Anonymous Confidence Votes/Comments, Team Risks/History/Links (with consistent archived-context write protection on every route), and aggregated `/api/pi-brief` read services consuming canonical Capacity, Planned SP, Feature Roll-Up, and Dependency services; integrate Feature detail page links and lifecycle reconciliation; activate `team-pi-brief` in Glossary; extend canonical `db:seed`; and verify with real-PGlite integration/API tests (`FR-004`–`FR-012`).

- [x] **T021** `[P]` `[US2, US4]` Implement transactional PI Objective, Confidence Vote, and Team Risk write services — *depends on `T001, T006, T008`*
  - **Target files/components**: `src/application/pi-brief/objective-service.ts`, `src/application/pi-brief/confidence-vote-service.ts`, `src/application/pi-brief/risk-service.ts`
  - **Expected behavior**:
    - Enforce active same-ART validation (`train.recordStatus === 'active'`, `team.recordStatus === 'active'`, `pi.recordStatus === 'active'`, `team.trainId === pi.trainId` → `409 CONFLICT`) on EVERY mutation across all three services, re-verifying active ART, Team, and PI under lock on `PATCH` and `DELETE` by ID so stale submissions after archival fail cleanly with `409`.
    - `objective-service.ts`: `createPiObjective`, `updatePiObjective`, `deletePiObjective` enforcing same-Team/PI Feature validation (`0..n` M:N links `A4`), `bvPlanned ∈ [1..10]`, `mutationVersion` optimistic locking, and `confirmed: true` + exact `expectedLinkedFeatureIds` set-equality verification on Delete (`409` with `currentLinkedFeatures` on drift).
    - `confidence-vote-service.ts`: `recordConfidenceVote` (transactionally flips prior current tally to `is_current = false` and inserts new `is_current = true` row under `step = 'draft'` with **zero actor attribution** `SR-003`), `addVoteComment` (validates nonblank text and optional `score ∈ [1..5]`, inserts with `step = 'draft'` and **zero actor attribution** `SR-003`).
    - `risk-service.ts`:
      - `createTeamRisk`: Title-only required (`A4`), monotonic non-reused `R-NN` key via atomic upsert on `risk_key_counters`, validates optional Team member owner, optional PI Sprint / Date mutual exclusion, optional Team/PI-scoped `risk_links` (using `isWorkItemInTeamPi` for work items and dependencies), appends `'created'` history.
      - `updateTeamRisk`: locks row, enforces `scope_type === 'team'` (rejecting ART risk IDs), re-verifies active ART/Team/PI, checks `expectedMutationVersion`, validates changed owner/due, validates **only newly added links** (links not already present on the risk) so a retained soft-`Removed` work item link does not block saving unrelated risk edits (`D-Q4`), atomically updates `risks` + replaces `risk_links`, appends granular `risk_history_events`, increments `mutationVersion`.
      - `deleteTeamRisk`: locks row, enforces `scope_type === 'team'` (rejecting ART risk IDs), re-verifies active ART/Team/PI, verifies `confirmed: true` + `expectedMutationVersion`, deletes risk + cascades links/history without touching linked entities or `risk_key_counters` (`A4`).
      - `listRiskLinkCandidates`: Team/PI-scoped Features, active Work Items satisfying `isWorkItemInTeamPi`, active relevant Internal/External Dependencies touching an item satisfying `isWorkItemInTeamPi`, and active PI Sprints.
  - **Constraints**: Zero `PlanVersion`/`PICommitment` creation; zero actor storage/logging on confidence votes/comments.
  - **Validation/test location**: `tests/integration/pi-brief-service.test.ts` (`T026`).
  - **Out-of-scope files/components**: HTTP route handlers (`T024`).

- [x] **T022** `[P]` `[US2, US3, US4]` Implement aggregated Team PI Brief read service consuming canonical Capacity, Planned SP, Feature Roll-Up, and Dependency services — *depends on `T001, T002, T006, T012`*
  - **Target files/components**: `src/application/pi-brief/pi-brief-read-service.ts`
  - **Expected behavior**:
    - Implement `getTeamPiBrief(db, query, options)` returning `PiBriefView` (`contracts/api.md §1.1`) in a single read-only transaction:
      - Validates Team/PI existence (`404`) and same ART (`409`), sets `readOnly` when ART/Team/PI is archived.
      - Loads PI objectives + Feature links + live BV totals, current confidence tally + `historyCount` + anonymous comments.
      - **Features this PI**: loads active Team/PI Features + active child work items and reuses actual `src/domain/registry/feature-rollup.ts` exports **`deriveFeatureStatus`**, **`computeFeatureProgress`**, and **`deriveFeatureSprintSpan`** against actual active PI `iterations` (`kind: 'development' | 'ip'`, zero hardcoded 5-Sprint assumption).
      - **Capacity**: invokes existing exported **`readTeamPiCapacityInput`** (from `src/application/capacity/capacity-service.ts`, which already invokes `readTeamPiPlannedSp` returning `breakdownByIteration` and `archivedPlannedCategories`) + **`calculateTeamPiCapacity`**:
        - *Development*: includes both active allocation categories AND `archivedPlannedCategories` (`isArchived: true`, `budgetSp: null`) so visible category rows always sum strictly to `Total plannedSp`, matching Capacity Planner; overrides `calculateLoad`'s `plannedSp > 0 ? 'red' : 'none'` band to `'none'` whenever `forecastSp === null || forecastSp === 0`.
        - *Raw*: runs `computePiBriefRawCapacity` (`A5`, including zero-forecast `Available capacity` gauge `availableDevDays / fteGrossDays * 100` with `band = 'none'`).
        - *Sprints*: maps `breakdownByIteration` strictly per `src/domain/pi-board/buffers.ts`: `nonStretchSp = breakdown.committedBaseSp` (already includes `bufferSp` — do NOT add `bufferSp` again!), `bufferSp = breakdown.bufferSp`, `committedSp = breakdown.committedBaseSp - breakdown.bufferSp`, `stretchSp = breakdown.stretchSp`, `plannedSp = breakdown.plannedSp`, and overrides `calculateLoad`'s band to `'none'` whenever a Sprint's `forecastSpDisplay === null || forecastSpDisplay === 0`.
      - **Dependencies**: calls `readTeamPiBriefDependenciesInTx` (returning distinct `sprintTimingStatus` & `calendarStatus` + `statusTooltip` per `D-Q3`, plus `predecessorIsDone` `A3`).
      - **Risks**: reads `scope_type = 'team'` only (strictly excluding ART risks) with resolved link labels (marking soft-`Removed` work item links `isRemovedTarget: true`) and descending history.
  - **Constraints**: Strictly read-only transaction; zero duplicated capacity, roll-up, or dependency math (`Constitution Principle III`).
  - **Validation/test location**: `tests/integration/pi-brief-service.test.ts` (`T026`).
  - **Out-of-scope files/components**: UI components (`Phase 06`).

- [x] **T023** `[US5]` Integrate direct Objectives/Risks onto Feature Detail Page, wire Feature move/Team-change/delete lifecycle reconciliation (including `piId === null` children), and expose affected risk previews on Work Item Delete & Move Team — *depends on `T006, T008`*
  - **Target files/components**: `src/application/registry/registry-service.ts`, `src/domain/registry/schemas.ts`, `src/app/api/registry/features/[id]/route.ts`, `src/app/api/registry/features/[id]/impact/route.ts`, `src/domain/work-items/schemas.ts`, `src/domain/work-items/read-models.ts`, `src/application/work-items/work-item-read-service.ts`, `src/app/api/work-items/[id]/route.ts`, `src/app/api/work-items/[id]/move-team/route.ts`
  - **Expected behavior**:
    - `schemas.ts`: Extend `FeatureImpactQuerySchema` with optional `targetProjectId`, `targetPiId`, `targetTeamId`, and `action?: 'move' | 'delete'` (preserving backward-compatible `projectId`/`piId` query aliases); add optional `DeleteFeatureSchema` accepting `{ expectedImpactPreviewRevision?: string }`.
    - `getFeaturePage`: Populate `linkedObjectives` (all directly linked `pi_objectives` via `pi_objective_features`) and `linkedRisks` (**only directly Feature-linked `risks`** via `risk_links` where `target_type = 'feature'`, excluding child-work-item risks `A4`).
    - `previewFeatureChangeImpact` / `featureSnapshot`: Include `affectedObjectives` and ALL `affectedRisks` (**direct `feature` links AND risk links on inherited-PI `piId === null` child work items and their touching internal/external dependencies**) in preview response and `previewRevision` SHA-256 hash whenever `targetPiId` or `targetTeamId` changes or `action === 'delete'` (keeping them empty on `targetProjectId`-only changes within the same Team/PI).
    - `updateFeatureWithImpact`: Trigger impact snapshot & `expectedImpactPreviewRevision` verification when `owningTeamId` changes (in addition to `changingProject || changingPi`); when `changingPi || changingTeam`, atomically call `reconcileObjectiveFeaturesForFeatureInTx`, `reconcileRiskLinksForTargetsInTx(tx, 'feature', [id], actor, ...)`, AND for every child work item with `piId === null` (inheriting the Feature's PI) reconcile its direct `work_item` `risk_links` AND touching internal/external dependency `risk_links` via shared `reconcileIrrelevantDependencyRiskLinksInTx` (logging `'links_changed'` + `risks.mutation_version++`) while preserving parent Objectives and Risks in their original Team/PI.
    - `deleteFeature` & `DELETE /api/registry/features/[id]`: Require matching `expectedImpactPreviewRevision` (`409` on drift, matching `updateFeatureWithImpact`) whenever deleting the Feature impacts objectives, risks, or child work items; atomically call `reconcileRiskLinksForTargetsInTx(tx, 'feature', [id], actor, ...)` before `DELETE FROM features` (`pi_objective_features` cascades automatically; parent Objectives and Risks remain intact).
    - `work-item-read-service.ts`, `domain/work-items/read-models.ts`, `domain/work-items/schemas.ts`, & Work Item routes (`GET/DELETE /api/work-items/[id]`, `POST /api/work-items/[id]/move-team`): Add live-derived `affectedRiskLinksOnDelete` and `affectedRiskLinksOnTeamMove` (grouping `{ riskId, riskKey, title, roamStatus, linkTypes }` across direct `work_item`, `internal_dependency`, and `external_dependency` links) to `WorkItemDetail`; wire `DELETE /api/work-items/[id]` to parse optional JSON body cleanly via `DeleteWorkItemSchema` (`expectedMutationVersion >= 0`, `expectedAffectedRiskIds?: uuid[]`) and `POST /api/work-items/[id]/move-team` via extended `MoveTeamSchema` (`expectedAffectedRiskIds?: uuid[]`), returning `409` with `currentAffectedRisks` on version or risk-set drift.
  - **Constraints**: Changing `projectId` alone within the same Team & PI MUST leave Objective and Risk links intact.
  - **Validation/test location**: `tests/integration/feature-page-service.test.ts` & `tests/integration/pi-brief-service.test.ts` (`T026`).
  - **Out-of-scope files/components**: Feature, Registry & Work Item UI (`T032`).

- [x] **T024** `[US2, US3, US4]` Add `/api/pi-brief/*` HTTP API routes and activate `team-pi-brief` in Glossary — *depends on `T021, T022`*
  - **Target files/components**: `src/app/api/pi-brief/route.ts`, `src/app/api/pi-brief/objectives/route.ts`, `src/app/api/pi-brief/objectives/[id]/route.ts`, `src/app/api/pi-brief/confidence-votes/route.ts`, `src/app/api/pi-brief/vote-comments/route.ts`, `src/app/api/pi-brief/risks/route.ts`, `src/app/api/pi-brief/risks/[id]/route.ts`, `src/app/api/pi-brief/risk-link-candidates/route.ts`, `src/domain/glossary/destinations.ts`
  - **Expected behavior**:
    - Create all 8 thin Next.js route handlers matching `contracts/api.md §1` (`Cache-Control: no-store`, Zod validation, `tz` forwarding, structured `400`/`404`/`409`/`503` mapping).
    - Mark `team-pi-brief` as `implemented('team-pi-brief', 'Team PI brief')` at `/pi-brief` in `src/domain/glossary/destinations.ts`.
  - **Constraints**: Thin adapters only; zero business logic in route files; zero actor metadata returned by vote/comment routes.
  - **Validation/test location**: `tests/integration/pi-brief-api.test.ts` (`T026`), `tests/unit/glossary-integrity.test.ts`.
  - **Out-of-scope files/components**: Adding F012 glossary terms (`draft-plan`, `final-plan`, `pi-results` belong to F012).

- [x] **T025** `[US6]` Extend canonical seed dataset (`scripts/db/mock-data.ts`) with F011 sample artefacts — *depends on `T011, T021, T022`*
  - **Target files/components**: `scripts/db/mock-data.ts`, `tests/integration/seed-mock-data.test.ts`
  - **Expected behavior**:
    - Extend `scripts/db/mock-data.ts` via canonical F011 services with representative Palawan / PI-2027.1 samples aligned with Handoff §13.4.10 & Brief §13.3:
      - Committed & Uncommitted PI objectives (single-Feature, multi-Feature, and Featureless `No feature · Platform Hygiene`, e.g., `31 BV committed · 9 uncommitted`).
      - Confidence vote tallies (including an earlier historical tally + current `[0, 0, 2, 5, 1] → 8 votes, 3.9` tally) and anonymous comments (with and without score).
      - Team risks across all 5 ROAM states (`Not ROAMed`, `Owned`, `Mitigated`, `Accepted`, `Resolved`), owners, Sprint/Date due targets, links to Features/Stories/Dependencies/Sprints, history entries, and sample outcomes (`Avoided`, `Happened`, and `null`).
      - Both incoming (`predecessor`) and outgoing (`successor`) external dependencies.
    - Update `tests/integration/seed-mock-data.test.ts` to assert seeded F011 artefacts without breaking existing F001–F010 seed assertions.
  - **Constraints**: Preserve single canonical seed dataset (`scripts/db/mock-data.ts`) and keep existing Capacity/Board SP assertions accurate.
  - **Validation/test location**: `npx vitest run tests/integration/seed-mock-data.test.ts`.
  - **Out-of-scope files/components**: Hardcoded UI mock data.

- [x] **T026** `[US2–US6]` Add real-PGlite integration and API test suites for PI Brief and Feature reconciliation — *depends on `T021–T024`*
  - **Target files/components**: `tests/integration/pi-brief-service.test.ts`, `tests/integration/pi-brief-api.test.ts`, `tests/integration/feature-page-service.test.ts`
  - **Expected behavior**:
    - `pi-brief-service.test.ts`: Test PI Objectives CRUD + M:N Feature links + BV totals + Featureless objectives + commitment independence + confirmed Delete drift (`409`); Confidence Vote tally replacement + history retention + comment independence + zero actor fields (`SR-003`); Features card dynamic Sprint count (3-Sprint & 5-Sprint PIs, `kind: 'development' | 'ip'`) + unscheduled Feature; Capacity card exact reconciliation with `readTeamPiCapacityInput` + `calculateTeamPiCapacity` across `Development` (including `archivedPlannedCategories` summing strictly to `Total plannedSp` and zero-forecast `'none'` band override), `Raw` (including FTE, overhead, overtime, and zero-forecast `Available capacity` gauge `availableDevDays / fteGrossDays * 100` with `band = 'none'` `A5`), and `Sprints` (`nonStretchSp = committedBaseSp` without Buffer double-counting, `committedSp = committedBaseSp - bufferSp`, `stretchSp`, zero-forecast `—` with `band = 'none'`); Dependencies card `In`/`Out` filtering via `isWorkItemInTeamPi` + `Removed` exclusion + completed predecessor `predecessorIsDone` (`A3`) + **all 4 `D-Q3` incoming external states** (upcoming date + late Sprint, overdue date + on-time Sprint, both overdue date + late Sprint, arrived); Risks CRUD (Title-only create `A4`, ROAM transitions, owner/due validation, Team/PI link scoping, `D-Q4` Work Item PI-move cleanup + `mutation_version++` vs. same-PI Sprint move retention, `PATCH` risk succeeding with a retained soft-`Removed` work item link, history logging, Outcome independence, confirmed Delete & monotonic non-reused `R-NN` keys, ART risk exclusion and rejection of ART risk IDs on `PATCH`/`DELETE`); **archived ART/Team/PI write rejection (`409`) on create/edit/delete across Objectives, Confidence Votes, Vote Comments, and Risks** (including archival between load and save); `guardPiBriefReferences` on Sprint/Team/PI/ART delete (and clean Team/PI delete cascading `risk_key_counters` when no live brief artefacts remain).
    - `feature-page-service.test.ts` (extended): Test `linkedObjectives` & direct-only `linkedRisks` (verifying child-Story risk is NOT rolled up `A4`), impact preview (`targetProjectId`/`targetPiId`/`targetTeamId`/`action`) + atomic link reconciliation on Feature PI move (including a child work item with `piId = null` and its touching internal + external dependencies: verifying irrelevant links are removed, **a surviving dependency risk link kept relevant by another endpoint/item in that Team/PI remains intact**, links survive soft-`Remove`/`Restore`, and `affectedRisks` includes inherited-PI child risks), Team change, and Delete (verifying `expectedImpactPreviewRevision` enforcement on Delete `409` on drift and `risks.mutation_version++`, preserving parent Objectives/Risks), and link preservation on Project-only change.
    - `pi-brief-api.test.ts`: Test all `/api/pi-brief*` routes (`200`/`201`/`400`/`404`/`409`/`503`, `Cache-Control: no-store`, zero author fields on vote/comment responses, archived-context `409` on every write endpoint), PLUS `GET /api/work-items/[id]` (`affectedRiskLinksOnDelete` & `affectedRiskLinksOnTeamMove`), **`DELETE /api/work-items/[id]` succeeding with `expectedMutationVersion: 0` on a freshly created Work Item and returning `409` if mutated after creation or if `expectedAffectedRiskIds` drifted**, and `POST /api/work-items/[id]/move-team` accepting unchanged, empty (`[]`), and rejecting stale `expectedAffectedRiskIds` (`409 CONFLICT` with refreshed `currentAffectedRisks`).
  - **Constraints**: Real PGlite; deterministic pinned dates.
  - **Validation/test location**: `npx vitest run tests/integration/pi-brief-service.test.ts tests/integration/pi-brief-api.test.ts tests/integration/feature-page-service.test.ts`.
  - **Out-of-scope files/components**: Browser E2E (`Phase 06`).

- [x] **T027** Phase Verification — Slices 2–3 Backend, Reconciliation, Glossary & Seed — *depends on `T021–T026`*
  - **Validation/test location**: `npx vitest run tests/integration/pi-brief-service.test.ts tests/integration/pi-brief-api.test.ts tests/integration/feature-page-service.test.ts tests/integration/seed-mock-data.test.ts tests/unit/glossary-integrity.test.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run the five suites above, plus `npm run typecheck` and `npm run lint`.
- **Expected result**: All PI Brief services/APIs, archived-context guards, Feature reconciliation, Glossary destination integrity, and canonical seed tests pass with zero errors.
- **Deferred verification**: Full repository regression suite reserved for Phase 08.

**Checkpoint**: All F011 Slices 2–3 backend services, read models, HTTP APIs, lifecycle reconciliation hooks, Glossary route activation, and canonical seed data are verified.

---

## Phase 06: Slices 2–3 UI — Live `/pi-brief` Six-Card Page, Feature Detail `Linked → PI objective` & `Risks`, Registry Impact Modals & Slices 2–3 Playwright Visual/E2E Suites

**Purpose**: Deliver the live six-card `/pi-brief` page, Feature detail `Linked → PI objective` & `Risks`, and `/projects` registry impact modals adhering strictly to Azusa Handoff v7.1 (`Visual-fidelity` at `1440px`, collision-free responsive adaptation at `1024px` and `768px`, `D1–D9`), and verify with Playwright visual, E2E, keyboard accessibility, and `@axe-core/playwright` suites (`Constitution Principles II & VII`).

- [x] **T028** `[P]` `[US2]` Build `/pi-brief` page shell, `PI objectives` card & dialogs, and `Confidence vote` card & dialogs — *depends on `T024`*
  - **Target files/components**: `src/app/pi-brief/page.tsx`, `src/ui/pi-brief/PiBriefWorkspace.tsx`, `src/ui/pi-brief/PiObjectivesCard.tsx`, `src/ui/pi-brief/ObjectiveDialog.tsx`, `src/ui/pi-brief/ConfidenceVoteCard.tsx`, `src/ui/pi-brief/RecordVoteDialog.tsx`, `src/ui/pi-brief/AddVoteCommentDialog.tsx`, `src/ui/pi-brief/pi-brief.module.css`
  - **Match**: `docs/handoffs/azusa-handoff-v7.1.zip → prototype/PIBrief.dc.html#L81-L109,#L319-L355`, `prototype/PIBriefDialogs.dc.html#L20-L23`, `screenshots/04-team-pi-brief.png`, `screenshots/04c-team-pi-brief-vote-dialog.png`, `screenshots/04.3-team-pi-brief-dialogs.png`
  - **Breakpoints**: `1440` (2-column, 3-row grid), `1024`, `768` (single-column reflow, zero horizontal page scroll)
  - **States**: Context missing, empty Team/PI, loading skeleton, fetch/mutation error with retry, read-only archived Team/PI; PI Objectives populated/empty (`0 BV`), Featureless (`No feature · Platform Hygiene`), multi-Feature chips, Add/Edit (`520px`) & Delete confirm; Confidence Vote unrecorded (no `0.0`), populated 5-bar chart (`DESIGN.md` palette) + anonymous comments, Record vote stepper live preview, Add comment (`460px`) toggleable score chips; **zero F012 step bar/locks/subtitles and zero Export/Present buttons (`A1`, `D2`, `D3`)**.
  - **Provenance**: lifted from prototype CSS (adapted to CSS Modules + `DESIGN.md` tokens and `MutationDialog`, documenting `D2`, `D3`).
  - **Done when**: Tier 1 geometry checks pass (`T033`) and Tier 2 screenshots are reviewed against Boards `4`, `4c`, `4.3`; the temporary `team-pi-brief` placeholder exemption in `tests/unit/glossary-integrity.test.ts` is removed.

- [x] **T029** `[P]` `[US3]` Build `Features this PI` card and `Capacity` card (`Development`, `Raw`, `Sprints`) — *depends on `T024`*
  - **Target files/components**: `src/ui/pi-brief/FeaturesThisPiCard.tsx`, `src/ui/pi-brief/CapacityBriefCard.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v7.1.zip → prototype/PIBrief.dc.html#L111-L171`, `screenshots/04-team-pi-brief.png`, `screenshots/04d-team-pi-brief-capacity-sprints.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**:
    - `FeaturesThisPiCard`: populated (dynamic N-Sprint cells including IP, never hardcoded to 5), unscheduled Feature (empty span), empty state, row click → `/features/[id]`.
    - `CapacityBriefCard`:
      - *Development*: `0–150%` arc gauge (`band = 'none'` neutral track when `forecastSp === null || forecastSp === 0`, overriding `calculateLoad`'s red band), amber/green/red bands, dynamic category table including `archivedPlannedCategories` rows (`budgetSp: null`, subtle archived cue so rows always sum strictly to `Total plannedSp`), over-budget red.
      - *Raw*: FTE-adjusted gross gauge + dynamic category rows; zero-forecast explicitly labelled **Available capacity** with gauge showing `availableDevDays / fteGrossDays * 100` (`band = 'none'`) while table shows every category's days and `%` share (`A5`/`D7`).
      - *Sprints*: chronological rows, non-hatched `Committed + Buffer` (`nonStretchSp`) + hatched `+ Stretch SP`, accessible tooltip showing Committed, Buffer, Stretch, Total Planned, Forecast, and Load separately, `—` with neutral track (`band = 'none'`) on zero/unset forecast (`A5`/`D7`).
  - **Provenance**: lifted from prototype CSS (SVG arc geometry lifted from `PIBrief.dc.html#L144-L167`, tokenized for live canonical data per `D7`).
  - **Done when**: Tier 1 geometry checks pass (`T033`) and Tier 2 screenshots are reviewed against Boards `4` and `4d`.

- [x] **T030** `[P]` `[US1, US3]` Build `Dependencies` card on `/pi-brief` wired to shared Add/Edit dependency dialogs — *depends on `T017, T024`*
  - **Target files/components**: `src/ui/pi-brief/DependenciesBriefCard.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v7.1.zip → prototype/PIBrief.dc.html#L174-L191`, `screenshots/04-team-pi-brief.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: Populated `In` / `Out` rows with Kumiko arrows, clickable dependency name (underline hover, no pencil → opens `EditDependencyDialog`), clickable `WI-N` ID (opens `WorkItemModal` / `/work-items/[id]`), target Sprint (required Sprint for incoming external rows), distinct `D-Q3` incoming external primary pill precedence (`Arrived` > `Late · <LandingSprintName>` even when date is upcoming > `Late · <shortDate>` > `Due <shortDate>`/`Upcoming`) with accessible tooltip reporting expected date (or `"No expected date"`), landing Sprint vs. required Sprint, and combined overdue + late-Sprint details when both apply, canonical F010 pills for internal/outgoing external rows + subtle `Done` indicator for completed internal predecessors (`A3`, `D4`), `+ Dependency` opening shared `AddDependencyDialog` with `briefContext: { teamId, piId }` enforced on create AND existing-external reuse (default External tab open per Board 4.3), empty state.
  - **Provenance**: lifted from prototype CSS (adapted with canonical F010 labels + `Done` cue + `D-Q3` tooltips per `D4`).
  - **Done when**: Tier 1 geometry checks pass (`T033`) and Tier 2 screenshots are reviewed against Board `4`.

- [x] **T031** `[P]` `[US4]` Build `Risks` card, `Raise a risk` / `Edit risk` dialogs, `Link items` dialog, and confirmed `Delete risk` dialog — *depends on `T024`*
  - **Target files/components**: `src/ui/pi-brief/RisksCard.tsx`, `src/ui/pi-brief/RiskDialog.tsx`, `src/ui/pi-brief/LinkRiskItemsDialog.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v7.1.zip → prototype/PIBrief.dc.html#L192-L204,#L279-L318`, `prototype/PIBriefDialogs.dc.html#L25-L27`, `screenshots/04-team-pi-brief.png`, `screenshots/04b-team-pi-brief-risk-dialog.png`, `screenshots/04.3-team-pi-brief-dialogs.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**: Risks card populated/empty with exact `DESIGN.md` ROAM chip palette (`Resolved`, `Owned`, `Accepted`, `Mitigated`, `Not ROAMed`), owner (`—` when none), pencil-only edit trigger; `Raise a risk` (`600px`, Title-only required `A4`/`D6`); `Edit risk` (`720px`, key/ROAM/raised header, ROAM segmented control switching Plan label, keyboard-accessible Owner combobox filtering by name/initials/role with ↑/↓/Enter/Esc, Due `Sprint | Date` tabs, Linked chips with `×` staged until Save including retained soft-Removed items, independent `Avoided | Happened` toggleable Outcome + note, History list, red **Delete risk** with explicit confirmation `A4`/`D6`); `Link items` (`520px`, search + `All / Features / Stories / Dependencies / Sprints` filters `D9`, multi-select checkboxes, Done/Cancel); bottom-left confirmation toast.
  - **Provenance**: lifted from prototype CSS (adapted to CSS Modules + `MutationDialog`, documenting `D6`, `D9`).
  - **Done when**: Tier 1 geometry checks pass (`T033`) and Tier 2 screenshots are reviewed against Boards `4`, `4b`, `4.3`.

- [x] **T032** `[US5]` Integrate `Linked → PI objective` & `Risks` into Feature Detail Page and extend Feature, `/projects` Registry, and Work Item Delete/Move Team confirmation modals — *depends on `T017, T023, T028, T031`*
  - **Target files/components**: `src/ui/features/FeaturePageWorkspace.tsx`, `src/ui/features/FeatureImpactConfirmModal.tsx`, `src/ui/features/feature-page.module.css`, `src/ui/registry/FeatureDetailModal.tsx`, `src/ui/registry/DeleteConfirmModal.tsx`, `src/ui/registry/FeaturesPanel.tsx`, `src/ui/registry/RegistryWorkspace.tsx`, `src/ui/work-items/DeleteWorkItemDialog.tsx`, `src/ui/work-items/MoveTeamDialog.tsx`
  - **Match**: `docs/handoffs/azusa-handoff-v7.1.zip → prototype/WorkItemFeature.dc.html#L126-L135`, `screenshots/05w-f-work-item-feature.png`
  - **Breakpoints**: `1440`, `1024`, `768`
  - **States**:
    - `FeaturePageWorkspace.tsx`: Right-column `Linked` section showing `PI OBJECTIVE` (all directly linked objectives: commitment pill, text, BV), `DEPENDENCIES` (name-click → `EditDependencyDialog`, ID-click → Work Item), and `RISKS` (direct Feature-linked risks only `A4`: ROAM chip, key, title); clicking a linked PI Objective or Risk calls **`setSelection({ teamId: feature.owningTeamId, piId: feature.piId })`** on `OrganizationContext` before navigating to `/pi-brief`; empty states when none linked.
    - `FeatureImpactConfirmModal.tsx` AND `/projects` registry flows (`FeatureDetailModal.tsx`, `DeleteConfirmModal.tsx`, `FeaturesPanel.tsx`, `RegistryWorkspace.tsx`): call extended `GET /api/registry/features/[id]/impact` (`targetProjectId`, `targetPiId`, `targetTeamId`, `action`), display ALL affected PI Objectives and Risks (direct Feature + inherited-PI `piId === null` child work-item/dependency risks) on PI move, Team change, and Feature delete, and pass `expectedImpactPreviewRevision` on both `PATCH` and `DELETE /api/registry/features/[id]` (Project-only change unaffected).
    - `DeleteWorkItemDialog.tsx` & `MoveTeamDialog.tsx`: display affected Risks (`affectedRiskLinksOnDelete` / `affectedRiskLinksOnTeamMove`: risk key, title, ROAM chip, and note that parent Risks stay intact while invalid links are removed), send `expectedAffectedRiskIds` on confirm, and refresh the preview cleanly on `409 CONFLICT` drift.
  - **Provenance**: lifted from prototype CSS (extending existing `feature-page.module.css`, registry modals, and work-item dialogs).
  - **Done when**: Tier 1 geometry checks pass (`T033`) and Tier 2 screenshots are reviewed against Board `5w-f`.

- [x] **T033** `[P]` `[US2–US6]` Add/update Slices 2–3 Playwright visual regression suites (`1440px`, `1024px`, `768px`) — *depends on `T028–T032`*
  - **Target files/components**: `tests/visual/pi-brief.spec.ts`, `tests/visual/feature-page.spec.ts`
  - **Expected behavior**:
    - `pi-brief.spec.ts`: Tier 1 geometry, card alignment, ROAM & confidence palette contrast, zero horizontal overflow, and Tier 2 frozen-state screenshot capture across `1440px`, `1024px`, and `768px` for `/pi-brief` (all 6 cards, Capacity `Development` / `Raw` / `Sprints`, empty/zero-forecast states, Objective dialog, Record vote dialog, Add comment dialog, Raise/Edit risk dialog, Link items dialog).
    - Update `feature-page.spec.ts` for Feature page `Linked → PI objective` & `Risks` blocks.
  - **Constraints**: Deterministic seeded browser bootstrap; Tier 2 screenshots reviewed against v7.1 Boards `4`, `4b`, `4c`, `4d`, `4.3`, `5w-f` confirming `D1–D9`.
  - **Validation/test location**: `npx playwright test tests/visual/pi-brief.spec.ts tests/visual/feature-page.spec.ts`.
  - **Out-of-scope files/components**: Slice 1 visual specs (verified in `T019`).

- [x] **T034** `[P]` `[US2–US6]` Add Slices 2–3 Playwright E2E & `@axe-core/playwright` suite covering `/pi-brief`, Feature integration, `/projects` impact modals, keyboard operation & edge cases — *depends on `T028–T032`*
  - **Target files/components**: `tests/e2e/pi-brief.spec.ts`
  - **Expected behavior**:
    - End-to-end verification of US2–US5:
      - Navigation to `/pi-brief`, Glossary `team-pi-brief` live link, absence of F012 step bar/locks and Export/Present buttons (`A1`), context switching without draft leakage, empty/error/archived read-only states.
      - PI Objectives CRUD (Committed & Uncommitted, BV `1–10`, multi-Feature & Featureless `No feature · Platform Hygiene`, pencil-only edit, Cancel vs. Save, confirmed Delete preserving Features, reload persistence).
      - Confidence Vote (`[0,0,2,5,1] → 8 votes, 3.9 / 5.0`, zero-vote non-`0.0` empty state, retally preserving comments, anonymous comments with/without score chip, zero author labels).
      - Features this PI (dynamic Sprint cells for != 5 Sprints, unscheduled Feature without fabricated span, click → `/features/[id]`).
      - Capacity (`Development` 91.3% reconciliation + archived planned categories summing to Total, `Raw` FTE-adjusted view + zero-forecast `Available capacity` fallback gauge, `Sprints` non-hatched `Committed+Buffer` + hatched `Stretch` + full breakdown tooltip + `—` neutral track on zero forecast).
      - Dependencies (`In`/`Out`, all 4 `D-Q3` incoming external pill/tooltip states — upcoming date + late Sprint, overdue date + on-time Sprint, both overdue + late Sprint tooltip, arrived — plus subtle `Done` cue on completed internal predecessor `A3`, name-click → Edit dependency, ID-click → Work Item, scoped `+ Dependency` including reusing existing external dependency).
      - Risks (Title-only Raise `A4`, ROAM segmented transitions & Plan label switch, keyboard Owner combobox `"CR"`/`"PO"`, Due `Sprint | Date`, Link items `All/Features/Stories/Dependencies/Sprints` Cancel vs. Done, independent Outcome `Avoided`/`Happened`, History list, confirmed Delete & monotonic non-reused `R-NN` key, ART risk hidden).
      - Feature detail page, `/projects` registry & Work Item confirmation modals (`Linked → PI objective` & direct-only `Risks`, clicking linked Objective/Risk switches `OrganizationContext` before landing on `/pi-brief`, Feature PI move / Team change / Delete impact modals on both `/features/[id]` and `/projects` listing affected Objectives & Risks and reconciling atomically, Project-only change preserving links, AND **`DeleteWorkItemDialog` & `MoveTeamDialog` previewing affected Risks and reconciling them atomically on confirm**).
      - Keyboard navigation (`Tab`, ↑/↓/`Enter`/`Esc`, focus restoration) and `@axe-core/playwright` zero violations at `1440px`, `1024px`, and `768px` (`SR-004`).
  - **Constraints**: Deterministic relative dates; clean teardown; zero flaky timeouts.
  - **Validation/test location**: `npx playwright test tests/e2e/pi-brief.spec.ts`.
  - **Out-of-scope files/components**: Slice 1 E2E specs (verified in `T019`).

- [x] **T035** Phase Verification — Slices 2–3 Visual Fidelity, Accessibility & E2E — *depends on `T033, T034`*
  - **Validation/test location**: `npx playwright test tests/visual/pi-brief.spec.ts tests/visual/feature-page.spec.ts tests/e2e/pi-brief.spec.ts`, `npm run typecheck`, `npm run lint`.

### Phase Verification
- [x] Run `npx playwright test tests/visual/pi-brief.spec.ts tests/visual/feature-page.spec.ts tests/e2e/pi-brief.spec.ts`, `npm run typecheck`, and `npm run lint`.
- **Expected result**: All Slices 2–3 visual geometry checks, Tier 2 screenshot reviews, keyboard & `@axe-core/playwright` zero-violation checks (`1440px`/`1024px`/`768px`), and E2E journeys pass with zero regressions to F006–F010.
- **Deferred verification**: Full repository regression suite reserved for Phase 08.

**Checkpoint**: All F011 UI workflows (Slices 1–3) match v7.1 visual and accessibility targets across declared breakpoints.

---

## Phase 07: Release Prep (MANDATORY)

**Purpose**: Synchronize release metadata (`0.14.0`) and update all affected living documentation per Constitution Principle VI and the Definition of Done.

- [x] **T036** `[US6]` Synchronize application version to `0.14.0`
  - **Target files/components**: `package.json`, `package-lock.json` (root `version`), `src/persistence/version.ts` (and any version-pinning tests asserting `0.13.0`, e.g., About route tests)
  - **Expected behavior**: Bump `APP_VERSION`, `package.json` `version`, and root `package-lock.json` `version` from `0.13.0` to `0.14.0`.
  - **Constraints**: Keep `/api/about` metadata consistent via `APP_VERSION`.

- [x] **T037** `[US6]` Add `CHANGELOG.md` entry for `0.14.0` (F011 Team PI Brief)
  - **Target files/components**: `CHANGELOG.md`
  - **Expected behavior**: Document F011 additions and changes: F010→v7.1 dependency workflow alignment (external successors, direction-aware undated auto-placement `D-Q1` vs. manual Landing Sprint placement, inter-Sprint date derivation `D-Q2`, direction reversal rules, shared Add/Edit/Delete dependency dialogs with optional internal Display name, clickable dependency names/lines/trackers, Team PI Board `+ New` menu), live six-card Team PI Brief at `/pi-brief` (PI Objectives with M:N Feature links & BV totals, strictly anonymous Confidence Vote tallies/history/comments, derived Features this PI with dynamic Sprint spans, reconciled Capacity `Development` with archived planned categories / FTE-adjusted `Raw` with Available-capacity fallback / `Sprints` with Committed+Buffer & hatched Stretch breakdown, cross-Team/external Dependencies with distinct Sprint-timing & calendar urgency `D-Q3` + `Done` cue, Team ROAM Risks with monotonic non-reused keys/links/history/outcomes/confirmed delete), Feature detail page `Linked → PI objective` & direct-only `Risks` + `/projects` registry impact modals with lifecycle reconciliation (`D-Q4`), live `team-pi-brief` Glossary route, and additive migration `0015_team_pi_brief.sql`.

- [x] **T038** `[P]` `[US6]` Update architecture docs, add ADR `0013-team-pi-brief.md`, and register it in `docs-completeness.test.ts`
  - **Target files/components**: `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0013-team-pi-brief.md`, `tests/unit/docs-completeness.test.ts`
  - **Expected behavior**: Document new PI Brief entities (`pi_objectives`, `pi_objective_features`, anonymous `confidence_votes` & `vote_comments`, `risk_key_counters` cascading on Team/PI delete, `risks`, `risk_links`, `risk_history_events`), altered `external_dependencies` (`direction`, `landing_sprint_manual`, post-`0015` `last_arrived_at`), migration `0015`, `APP_VERSION = 0.14.0`, F011/F012 boundary & deferred Export/Present (`A1`), direction-aware undated auto-placement & inter-Sprint date derivation (`A2`, `D-Q1`, `D-Q2`), completed predecessor `Done` cue, internal Display name & distinct incoming external brief statuses (`A3`, `D-Q3`), Title-only risks / confirmed Delete / direct-only Feature risks / PI-change risk-link reconciliation (`A4`, `D-Q4`), FTE-adjusted Raw capacity & Sprints Buffer breakdown (`A5`), shared `isWorkItemInTeamPi` rule, and polymorphic `risk_links` reconciliation; register `0013-team-pi-brief.md` in `tests/unit/docs-completeness.test.ts`.

- [x] **T039** `[P]` `[US6]` Update `docs/REPO_MAP.md`, `README.md`, and `docs/operations/database-and-recovery.md`
  - **Target files/components**: `docs/REPO_MAP.md`, `README.md`, `docs/operations/database-and-recovery.md`
  - **Expected behavior**: Add F011 module entries (`src/domain/pi-brief/`, `src/domain/capacity/raw.ts`, `src/application/pi-brief/`, `src/persistence/schema/pi-brief.ts`, `src/app/pi-brief/`, `src/app/api/pi-brief/`, `src/ui/pi-brief/`, migration `0015`), update implemented feature summary in `README.md`, and update migration notes in `database-and-recovery.md` if applicable.

- [x] **T040** `[US6]` Synchronize `docs/feature-roadmap.md` status text for F011
  - **Target files/components**: `docs/feature-roadmap.md`
  - **Expected behavior**: Reflect F011 as implemented / pending operator UAT (noting Export PDF & Present deferred per `A1`) without altering unrelated roadmap rows.
  - **Constraints**: **Do NOT check the F011 completion checkbox before explicit operator UAT acceptance.**

- [x] **T041** `[US6]` Run Release Prep sanity checks — *depends on `T036–T040`*
  - **Expected behavior**: Verify version consistency (`0.14.0`) across `package.json`, `package-lock.json`, and `src/persistence/version.ts`; inspect updated docs for stale references or duplicated specification content; run `npx vitest run tests/unit/docs-completeness.test.ts tests/unit/glossary-integrity.test.ts`.

### Phase Verification
- [x] Run `npx vitest run tests/unit/docs-completeness.test.ts tests/unit/glossary-integrity.test.ts` and inspect `git diff` across docs and version files.
- **Expected result**: Version `0.14.0` is synchronized everywhere, Glossary and docs completeness tests pass, and the F011 roadmap completion box remains unchecked pending operator UAT.

**Checkpoint**: Release metadata and affected living documentation are synchronized.

---

## Phase 08: Feature Verification (MANDATORY)

**Purpose**: Execute final verification against the completed F011 feature candidate AFTER Release Prep using `scripts/prompts/agent-07-feature-verification.md`.

- [x] **T042** `[US1–US6]` Execute all standard quality gates
  - **Commands**: `npm run test:run`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build`
  - **Expected result**: All 5 commands exit `0` with zero failures.

- [x] **T043** `[US1, US3, US6]` Verify migration `0014 → 0015`, `db:backup`/`db:restore` recovery, direction-aware placement / inter-Sprint date derivation / direction reversal integrity, and F004 capacity golden fixture parity
  - **Expected result**: `tests/integration/pi-brief-migration-backup.test.ts`, `tests/integration/dependencies-service.test.ts`, `tests/integration/pi-brief-service.test.ts`, `tests/unit/capacity-golden.test.ts`, and `tests/unit/capacity-raw-domain.test.ts` pass on real PGlite.

- [x] **T044** `[US1–US5]` Execute full visual regression suite and review Tier 2 screenshots
  - **Commands**: `npm run test:visual`
  - **Expected result**: All visual specs pass; Tier 2 screenshots at `1440px` reviewed against v7.1 Boards `4`, `4b`, `4c`, `4d`, `4.3`, `1g`, `1.4`, `1.4.1`, `1.4.2`, and `5w-f` (confirming documented deviations `D1–D9`).

- [x] **T045** `[US1–US6]` Execute full E2E and accessibility suite
  - **Commands**: `npm run test:e2e`
  - **Expected result**: All E2E specs and `@axe-core/playwright` checks (`1440px`, `1024px`, `768px`) pass with zero violations.

- [x] **T046** `[US1–US6]` Perform real-browser walkthrough of US1–US6 Independent Tests
  - **Expected result**: Verified in real browser against production build: Slice 1 (`+ New` menu, shared Add/Edit/Delete dependency across Work Item/Feature/Board/Brief, external successors, board line clicks, tracker Swap, direction-aware undated auto-placement vs. manual drag vs. date edits & inter-Sprint gaps, internal Display name), Slice 2 (all 6 live `/pi-brief` cards, zero F012 controls & zero Export/Present buttons, PI objectives CRUD, anonymous Confidence Vote tallies/history/comments, dynamic Features Sprint spans, Capacity `Development`/`Raw`/`Sprints` + zero-forecast fallback, `In`/`Out` Dependencies + `D-Q3` pill/tooltip states + `Done` cue, Risks CRUD/ROAM/Owner combobox/Due/Links/Outcome/History/Delete), Slice 3 (`/features/[id]` Linked Objectives & direct-only Risks with `setSelection` navigation + `/features/[id]` & `/projects` move/delete impact reconciliation), `1440px`/`1024px`/`768px` viewports, empty/loading/error states, keyboard operation & focus return, and non-color indicators.

- [x] **T047** `[US6]` Populate `## Verification Record` below with verification date, branch, verified source commit SHA, working-tree status, command results, workflows executed, and any skipped checks, failures, or residual risks.

- [x] **T048** `[US1–US6]` Prepare Operator UAT handoff checklist covering US1–US6 Independent Tests and await explicit operator acceptance before checking the F011 completion box in `docs/feature-roadmap.md`.

**Checkpoint**: All mandatory verification requirements pass and are recorded; feature is ready for Operator UAT.

---

## Verification Record

### Verification Summary

- Status: PASS (Pending Operator UAT)
- Feature: F011 — Team PI Brief (`0.14.0`)
- Branch: `011-team-pi-brief`
- Verified source SHA: `a5547615379bf2f3e23817b3a612077c677ad762`
- Verification date: `2026-12-28`
- Working-tree status: Clean at verification start (only this `Verification Record` update in `specs/011-team-pi-brief/tasks.md` was written after verification completed)

### Quality Gates

| Check | Result | Notes |
|---|---|---|
| Unit/domain tests (`npm run test:run`) | PASS | `74/74` files, `545/545` tests passed (`73/74` files / `542/545` tests inside Windows sandbox + `tests/integration/lock-alias.test.ts` `3/3` passed outside sandbox because Windows sandbox blocks NTFS junction creation). |
| Lint (`npm run lint`) | PASS | `eslint .` exited `0` with zero warnings or errors. |
| Formatting (`npm run format:check`) | PASS | `prettier --check .` exited `0` (`All matched files use Prettier code style!`). |
| Type checking (`npm run typecheck`) | PASS | `tsc --noEmit` exited `0`. |
| Production build (`npm run build`) | PASS | `next build --webpack` exited `0` (36 static pages + all dynamic API/UI routes compiled cleanly). |
| Integration | PASS | All PGlite integration, API, migration/backup, and seed suites passed within `npm run test:run` + `lock-alias.test.ts`. |
| Visual (`npm run test:visual`) | PASS | `43/43` visual tests passed across `1440px`, `1024px`, `768px`; Tier 2 PNGs visually compared against v7.1 Boards `4`, `4b`, `4c`, `4d`, `4.3`, `1g`, `1.4`, `1.4.1`, `1.4.2`, and `5w-f` confirming `D1–D9`. |
| E2E (`npm run test:e2e`) | PASS | `61/62` passed on full sequential run (1 transient pre-existing `@dnd-kit` keyboard drag flake in untouched `tests/e2e/backlog.spec.ts:191`); immediate rerun `npx playwright test tests/e2e/backlog.spec.ts --project=e2e` passed `3/3` (`62/62` passing total, including all F011 & `@axe-core/playwright` specs). |
| Browser walkthrough | PASS | Executed in headless Chromium against production `next start` backed by freshly seeded throwaway DB (`npm run db:seed`, `47` work items + F011 sample artefacts): verified `/` `+ New` menu & shared Add/Edit dependency (`External` + `Swap` → `Successor is`/`Expected on`, tracker click-to-edit), `/pi-brief` (Heron empty state + Kestrel populated 6 cards, `31 BV committed · 9 uncommitted`, `3.9 / 5.0` / `8 votes`, dynamic 4-Sprint Features + unscheduled `F-5`, Capacity `Development` over-budget red / `Raw` `65.0%` zero `NaN` / `Sprints` Forecast velocity-source & Load breakdown tooltips + hatched Stretch, `7` `In`/`Out` Dependencies + `D-Q3` statuses + name-click Edit, all `5` ROAM states + Edit risk + `Link items` 5 filters + Objective CRUD reload/delete round-trip), `/features/[id]` Linked navigation to `/pi-brief`, `/glossary#team-pi-brief` active link, `1440px`/`1024px`/`768px` zero horizontal overflow, and `0` console/page errors. |

### Additional Verification

| Workflow | Result | Evidence / Notes |
|---|---|---|
| Migration (`0014 → 0015`) | PASS | `tests/integration/pi-brief-migration-backup.test.ts` (`1/1`) verified `0014 → 0015` upgrade, `direction='predecessor'`, `landing_sprint_manual` backfill, `last_arrived_at=null`, legacy `name`/`note` preservation, SQL CHECK/UNIQUE/FK constraints, and anonymous vote/comment schemas. |
| Backup and recovery (`db:backup` / `db:restore`) | PASS | `tests/integration/pi-brief-migration-backup.test.ts`, `backup-restore.test.ts` (`5/5`), `backup-locking.test.ts` (`6/6`), `backup-recovery.test.ts` (`4/4`) all passed. |
| Golden fixtures (F004 capacity + Raw parity) | PASS | `tests/unit/capacity-golden.test.ts` (`4/4`), `tests/unit/capacity-raw-domain.test.ts` (`10/10`), and `tests/integration/pi-brief-service.test.ts` (`23/23`) all passed. |
| Dependency placement & reversal (`D-Q1`/`D-Q2`/`A2`) | PASS | `tests/unit/dependencies-domain.test.ts` (`28/28`) and `tests/integration/dependencies-service.test.ts` (`21/21`) all passed. |
| Accessibility (`@axe-core/playwright` 1440/1024/768) | PASS | Zero violations across `tests/e2e/pi-brief.spec.ts`, `tests/e2e/dependencies.spec.ts`, `tests/e2e/foundation-smoke.spec.ts`, `tests/e2e/work-items.spec.ts`, `tests/e2e/backlog.spec.ts`, `tests/e2e/glossary.spec.ts`, and `tests/e2e/team-calendar.spec.ts`. |

### Known Failures and Residual Risks

- **No blocking failures (`0 CRITICAL`, `0 MAJOR`, `0 MINOR`).**
- **Edit risk title**: the title is read-only in the dialog header, as Board `4b` shows. The `PATCH` API accepts a title. Raise this in UAT if inline editing is wanted.
- **Remaining native `title` text**: a few truncated names in the Dependencies card and dependency dialogs still show their full text only on hover. Screen readers receive the full text.
- **Environment note — Windows sandbox Playwright teardown & NTFS junctions**: `tests/integration/lock-alias.test.ts` requires running outside Windows sandbox for NTFS junctions (`3/3` passed); Playwright's `webServer[1]` dev fault server on Windows sandbox can hold stdout open after all specs print `ok`, requiring clean process termination once all test lines complete.

### Re-verification after INFO Fixes

Verified commit `9f235e2e2998a67629e026e9185f75e15bf5f30d` on `2026-12-28`. The results above describe the earlier commit.

- **Hints**: the `Done` cue, blocked-button reasons, and Feature row details now open on keyboard focus as well as hover. Long capacity category names wrap instead of being cut off.
- **Glossary**: `uncommitted-objective`, `forecast-sp`, and `load` now have Glossary help on `/pi-brief`.
- **Backlog drag test**: the test could press `ArrowUp` before `@dnd-kit` accepted arrow keys. A timing probe confirmed that a key sent as the drag starts is ignored and a key sent one tick later works. The test now waits for the row's own position to be announced. The app is unchanged.

| Check | Result |
|---|---|
| Unit and integration (`npm run test:run`) | PASS, `545/545` |
| Lint, formatting, type checking | PASS |
| Visual (`npm run test:visual`) | PASS, `43/43`; brief screenshots reviewed at `1440px` and `768px` |
| E2E and accessibility (`npm run test:e2e`) | PASS, `62/62` in one run |

The production build ran as part of both browser suites. The browser walkthrough was not repeated.

### PR #20 Review Follow-up

Verified commit `3875fdab26cb503b45eee5075f5c15ade8e61a23` on `2026-12-28`. This is the latest verified source; later commits only change this record.

- **Feature links**: objective and risk links stay on the Feature page and explain why when the Team or PI is archived or unavailable.
- **Objective delete**: keyboard focus moves into the confirmation and returns to the edit form on Cancel.
- **Risk due date**: a date outside the PI is kept and blocks Save until it is corrected or cleared.
- **Forms and hints**: the four brief forms also check for blocked or repeated submits, and hints have a fallback position in browsers without CSS anchor support.

| Check | Result |
|---|---|
| CI: lint, typecheck, test, build | PASS |
| CI: Playwright (full E2E and visual suites) | PASS |
| Local affected Playwright tests (reported in the PR) | PASS, `12/12` in a serial rerun. The first parallel run had one connection reset during fixture cleanup. |
| Local PI brief service tests | PASS, `23/23` |
| Local type checking and lint | PASS |

Not checked: the browser walkthrough was not repeated after `a554761`, and the hint fallback was not tested outside Chromium. During UAT, try an archived-PI link, the objective delete confirmation, and an out-of-range risk due date.

### Skipped Checks

- None. Every mandatory quality gate (`T042–T046`) and Tier 2 visual inspection was executed against commit `a5547615379bf2f3e23817b3a612077c677ad762`. `docs/feature-roadmap.md` F011 completion checkbox was unchecked at that time.

### Operator UAT acceptance (2026-12-29)

The operator accepted F011 after the dependency picker, board placement, objective ordering, capacity card and work item layout fixes. All 61 focused integration tests and 19 dependency and brief browser checks passed. The final header alignment check also passed in Chromium with an assigned owner.
