# Implementation Plan: Team Backlog (F008)

**Branch**: `008-team-backlog` | **Date**: 2026-12-16 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification `/specs/008-team-backlog/spec.md`, Feature Brief `/docs/features/008-team-backlog.md` (v0.1), and Design Handoff `/docs/handoffs/azusa-handoff-v4.1.zip`

---

## Summary

Activate Azusa's ranked **Team Backlog** (`/backlog`, **Sprint → Team backlog**) as one PO-ranked Team work list grouped into **Ended Sprints** (temporary until F015, shown only while holding ≥ 1 non-Closed item, per `A6`), **Current Sprint**, **Upcoming Sprints** (chronological within the selected PI), and **Backlog** (selected-PI unscheduled + fully unscheduled).

Key architectural pillars:
1. **Additive Persistence & Deterministic Backfill (`0011_team_backlog_ranking.sql`)**: Add Team-scoped gap-spaced `work_items.backlog_rank INTEGER NOT NULL` (`UNIQUE (team_id, backlog_rank)`, step `1024`, no positive `CHECK` so two-phase negative-shift rebalancing executes cleanly under PostgreSQL/PGlite), deterministically backfilled partitioned by `team_id` (`created_at ASC, CAST(substring(work_item_key FROM 4) AS INTEGER) ASC, id ASC`), with composite read index `(team_id, is_removed, backlog_rank)` (`APP_VERSION = '0.11.0'`).
2. **Authoritative Backlog Domain (`src/domain/backlog/`)**: Pure TypeScript/Zod modules for gap-spaced rank placement and bounded `INT4` rebalance math (`ranking.ts`), Ended/Current/Upcoming/Backlog section grouping and filtering (`sections.ts`), viewer-local Aging (`≥ 3d` amber / `≥ 5d` red, excluding `done`-type states) and Missed-target (`today > target_date` before workflow `target_state_id`) derivations (`flags.ts`), and Backlog API/read-model contracts (`schemas.ts`, `read-models.ts`).
3. **Shared Sprint-Change & Transactional Backlog Services (`src/application/backlog/`, `src/application/work-items/`)**: One authoritative `applySprintChangeInTx` operation shared by `/api/backlog/move`, `PATCH /api/work-items/[id]`, and `moveWorkItemTeam` that derives `pi_id` on Sprint assignment, preserves `pi_id` when moving to Backlog (`A1`), blocks creating/moving into ended Sprints (`A6`, `409`), enforces a Team-scoped started-Sprint guard keyed by `(teamId, sprintId)` (`A3`, `409`), blocks `Closed` item Sprint changes (`409`), silently resets `stretch → committed` + clears `stretch_reason` with **one** visible History event (`A2`), and appends rescheduled/new/duplicated/restored/transferred items to the bottom of the target Team rank (`A4`, `A7`). Filter ended Sprints out of all Sprint selectors in `work-item-read-service.ts` (`readPickerOptions`).
4. **Board 5b + v4.1 Team Backlog UI (`src/ui/backlog/`, `src/app/backlog/page.tsx`)**: Activate `/backlog` reusing `OrganizationContext`, F007 `WorkItemModal` (`5w-m`, extended with `onMutated` refresh-on-save callback), F007 `NewWorkItemModal` (`5.1`), F022 `GlossaryTerm` + promoted `team-backlog` destination (published in Phase 04 alongside `/backlog`), an always-visible compact filter bar under the title row (`A5`), `@dnd-kit` drag-and-drop + keyboard/`Move up`/`Move down` reordering (`D8`), v4.1 16px yellow Stretch hexagon badge, temporary Ended Sprint sections (`D7`), and a clean carry-over display contract for F015.

---

## Technical Context

- **Language / Version**: TypeScript 5.x (`strict: true`, `noUncheckedIndexedAccess: true`), Node.js 22.12+ / 24.x
- **Primary Dependencies**: Next.js 16 (App Router), React 19, Drizzle ORM, PGlite, Zod, plus **`@dnd-kit/core`**, **`@dnd-kit/sortable`**, **`@dnd-kit/utilities`** (MIT-licensed, local-only, explicitly designated by Handoff v4.0 §13.17 & v4.1 §2 for lists and Sprint boards; reused by F013/F014)
- **Storage**: Embedded local PGlite (`0011_team_backlog_ranking.sql`, `APP_VERSION = '0.11.0'`)
- **Testing**: Vitest (pure domain tests + real-PGlite service, concurrency, API, migration `0010 → 0011`, and backup/restore tests) + Playwright (E2E acceptance, Board 5b visual fidelity at `1440px`, and `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px`)
- **Target Platform**: Localhost web app (`127.0.0.1`), `NEXT_TELEMETRY_DISABLED=1`, offline-capable
- **Prototype / Design Reference**: `docs/handoffs/azusa-handoff-v4.1.zip` — Board `5b` (`prototype/TeamBacklog.dc.html`, `screenshots/05b-team-backlog.png`), `AZUSA_HANDOFF_v4.0.md` §13.8, `AZUSA_HANDOFF_UPDATE_v4.1.md` §1 (§§1.1–1.6), and `DESIGN.md`.
- **Visual-Fidelity Mode**: **`Visual-fidelity`** (guaranteed at `1440px` baseline width against Board 5b + v4.1 §1.3; `1024px` and `768px` adapt cleanly without horizontal overflow under Constitution Principle VII).
  - **Planned Deviations from Prototype v4.0/v4.1 (Operator Accepted in Spec `A1–A7`)**:
    - **D1 — Type-neutral global keys**: Uses F007's `WI-N` keys instead of prototype `PAY-*` sample keys.
    - **D2 — Always-visible compact filter bar (`A5`)**: Placed directly under the title row (Search, Type, Feature, Owner, State, Blocked, Clear; no collapsible toggle).
    - **D3 — Omitted F013/F014 section-header icons (`A3`)**: Sprint Board (F014) and Sprint Planning (F013) header icon buttons are omitted until those features ship.
    - **D4 — Current Sprint in `⋯` Move menu (`A3`)**: Included pre-Sprint-start for non-Closed items and omitted/rejected once F013 marks that Team's Sprint started.
    - **D5 — Header `ART › Team › PI` context**: Reuses existing `HeaderContextSelector` without creating a separate context mechanism.
    - **D6 — Buffer rows excluded until F013**: Only Stories and Bugs appear in F008.
    - **D7 — Temporary Ended Sprint sections (`A6`)**: Active ended Sprints in the selected PI with ≥ 1 non-Closed item render above Current Sprint with an `ENDED` pill (`#ECE7DF`/`#4E4A44`, WCAG AA+) and never accept incoming moves from other sections (within-section reordering remains enabled; temporary until F015).
    - **D8 — `Move up` / `Move down` in `⋯` menu**: Added to Board 5b's `⋯` menu to provide an accessible non-drag reorder alternative (moving past the adjacent visible row, disabled at visible section ends).

---

## Constitution Check

- [x] **I. Purpose & Scope** — Local-only Team Backlog organization and preliminary scheduling; no formal PI/Sprint Commitments (`F012`/`F013`), Sprint Planning capacity/buffers/tasks (`F013`), Sprint Board/Kanban (`F014`), Sprint Closure/Actuals (`F015`), or PI Board/Dependencies (`F009`/`F010`).
- [x] **II. Spec-Driven / Prototype Fidelity** — `Visual-Fidelity Mode: Visual-fidelity` targeting Board 5b + v4.1 §1.3 at `1440px` with all 8 deviations (`D1–D8`) explicitly documented and operator-accepted.
- [x] **III. Domain & Historical Integrity** — Ranking, Sprint-change, Stretch auto-reset, ended-Sprint guard, Team-scoped started-Sprint guard, Closed-item guard, and viewer-local Aging/Missed-target derivations live in `src/domain/backlog/` and `src/application/` (never UI-only). Creates zero `PlanVersion`, `PICommitment`, `SprintCommitment`, or `Actuals` records. Writes one visible History event per Sprint change.
- [x] **IV. Architecture & Data Safety** — Collision-free gap-spaced integer ranking (`step = 1024`, `UNIQUE (team_id, backlog_rank)`, raw-SQL two-phase rebalance preserving `updated_at` and `mutation_version`, bounded `INT4` overflow handling) in additive migration `0011_team_backlog_ranking.sql`; Zod validation on every route; canonical Team row locking (`teams → work_items` with post-lock Team revalidation on restore/PATCH, two-Team ascending `id` order on transfer) + `mutationVersion`/anchor conflict checks (`409`); authoritative refetch after `409`/`404`; `db:backup`/`db:restore` round-trip planned and required in `T009`/`T031`; `@dnd-kit` is MIT-licensed, maintained, local-only, and approved in Handoff §13.17.
- [x] **V. Deterministic Testing** — Pure domain unit tests, real-PGlite integration tests (migration `0010 → 0011`, backup/restore, concurrent moves/transfers/rebalances, stale version/anchor `409`, ended-Sprint `409`, Team-scoped started-Sprint `409`, Closed Sprint-change `409`, shared Stretch reset across Backlog/PATCH/transfer, bottom-append across all 6 entry points), API contract tests (including `503`), and Playwright visual/E2E/a11y tests with pinned `today` dates.
- [x] **VI. Documentation** — Updates `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/REPO_MAP.md`, `docs/feature-roadmap.md`, `README.md`, `CHANGELOG.md`, and adds ADR `docs/architecture/decisions/0010-team-backlog.md`.
- [x] **VII. UX & Accessibility** — Board 5b warm-light surfaces, Kumiko icons, keyboard-operable drag-and-drop (`@dnd-kit` `KeyboardSensor` + `⋯` `Move up`/`Move down`), accessible tooltips/labels on Stretch hexagon and flags (not colour-only), clear empty vs. filtered-empty states, zero `@axe-core/playwright` violations at `1440px`, `1024px`, and `768px`.

---

## Risk & Verification Profile

1. **Risk Classification**: **High risk**
   - **Rationale**: F008 adds an additive database migration (`0011_team_backlog_ranking.sql`) backfilling every existing `work_items` row, impacts `db:backup`/`db:restore`, introduces Team-scoped concurrent rank mutation and two-Team transfer locking (`UNIQUE (team_id, backlog_rank)`), modifies shared F007 mutation/read paths (`createWorkItem`, `updateWorkItem`, `duplicateWorkItem`, `restoreWorkItem`, `moveWorkItemTeam`, `readPickerOptions`, `WorkItemModal`), and establishes the shared Sprint-change + Stretch auto-reset + ended-Sprint + Team-scoped started-Sprint contract that F009 and F013 inherit.
2. **Affected High-Risk Components & Integration Boundaries**:
   - `work_items` table migration `0011_team_backlog_ranking.sql` and `work_items_team_backlog_rank_unique` constraint.
   - Team-locked raw-SQL rank rebalancing (preserving `updated_at` and `mutation_version` on unrelated Team items) and `INT4` overflow handling across midpoint and bottom-append writes.
   - Shared `applySprintChangeInTx` boundary across `/api/backlog/move`, `PATCH /api/work-items/[id]`, `moveWorkItemTeam`, and `POST /api/work-items`.
   - `readPickerOptions` ended-Sprint filtering in `src/application/work-items/work-item-read-service.ts` and `scripts/db/mock-data.ts` seed date alignment.
3. **Recommended Review Depth**:
   - Independent architecture and implementation reviews focusing on migration determinism, canonical lock ordering (`teams → work_items`, two-Team ascending `id` order), single-event History summary visibility, destination-scoped anchor validation, and F007 backward compatibility.
4. **Required Verification by Implementation Phase**:
   - *Phase 01*: Pure Backlog domain unit tests (`tests/unit/backlog-domain.test.ts`), `typecheck`, `lint`.
   - *Phase 02*: `0010 → 0011` upgrade migration, `db:backup`/`db:restore`, existing F007 migration & service suites, and `seed-mock-data.test.ts`.
   - *Phase 03*: Backlog service/concurrency/API contract suites + F007 service/API regression suites.
   - *Phase 04*: Backlog Playwright visual (`1440px`), E2E, `@axe-core/playwright` (`1440px`/`1024px`/`768px`), and Glossary integrity tests.
5. **Final Verification Requirements**:
   - All repository quality gates (`npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, `npm run test:e2e`) exiting `0`, plus living documentation updated.
6. **Checks Intentionally Unnecessary**:
   - *Capacity/velocity golden fixture recalculation*: F008 does not modify `src/domain/capacity/engine.ts` or compute Sprint load vs. capacity.
   - *Multi-user WebSocket / CRDT sync testing*: Azusa is local-first single-operator; optimistic concurrency via `mutationVersion`/anchor checks (`409 CONFLICT`) + authoritative refetch is the scoped mechanism.

---

## Architecture

```mermaid
flowchart TD
  subgraph Shell["Shell & Navigation (Existing)"]
    Header["FloatingHeader / HeaderContextSelector\nART › Team › PI (OrganizationContext)"]
    Nav["NavigationMenu\nSprint → Team backlog (/backlog)"]
  end

  subgraph UI["Team Backlog UI (src/app/backlog/, src/ui/backlog/)"]
    Page["/backlog Page\nTeamBacklogWorkspace"]
    Filters["BacklogFilterBar\nSearch · Type · Feature · Owner · State · Blocked · Clear"]
    DndCtx["DndContext + SortableContext (@dnd-kit)\nPointerSensor (>=6px) + KeyboardSensor"]
    Section["BacklogSectionCard\nEnded Sprints (temp) | Current Sprint | Upcoming Sprints | Backlog\nCollapsible · Flag Counters · Totals · Empty/Filtered States"]
    Row["BacklogItemRow\nDrag Handle · Category Bar · WI-N · Title · Stretch Hex · Flags · Feature · State · Avatar · SP · ⋯ Menu"]
    SharedF007["Reused F007 Modals\nWorkItemModal (+ onMutated) · NewWorkItemModal"]
    Glossary["F022 GlossaryTerm"]
  end

  subgraph API["HTTP Adapters (src/app/api/)"]
    GetApi["GET /api/backlog\nGrouped sections + viewer-local flags + filterOptions"]
    MoveApi["POST /api/backlog/move\nAtomic rank + Sprint change + anchor check"]
    PatchApi["PATCH /api/work-items/[id] · POST /api/work-items · move-team\nShared Sprint-change + ended-Sprint + bottom-append"]
  end

  subgraph DomainApp["Domain & Application"]
    Dom["src/domain/backlog/\nranking.ts · sections.ts · flags.ts · schemas.ts · read-models.ts"]
    BacklogSvc["src/application/backlog/\nbacklog-service.ts (readTeamBacklog, moveBacklogItem)\nsprint-change.ts (applySprintChangeInTx, resolveOperatorToday, ended/started guards)"]
    WiSvc["src/application/work-items/\nwork-item-service.ts · lifecycle-service.ts · work-item-read-service.ts · work-item-store.ts"]
  end

  subgraph DB["Persistence (0011_team_backlog_ranking.sql)"]
    WiTbl["work_items (+ backlog_rank, UNIQUE(team_id, backlog_rank))"]
    HistTbl["work_item_state_changes · work_item_history_events"]
    OrgTbl["teams · pis · iterations · workflows · features · categories · members"]
  end

  Header --> Page
  Nav --> Page
  Page --> Filters
  Page --> DndCtx
  DndCtx --> Section
  Section --> Row
  Row --> SharedF007
  Page --> SharedF007
  Page --> Glossary
  Page --> GetApi
  DndCtx --> MoveApi
  Row --> MoveApi
  SharedF007 --> PatchApi
  GetApi --> BacklogSvc
  MoveApi --> BacklogSvc
  PatchApi --> WiSvc
  WiSvc --> BacklogSvc
  BacklogSvc --> Dom
  BacklogSvc --> DB
  WiSvc --> DB
```

### Data Flow

1. **Read Team Backlog (`GET /api/backlog`)**:
   - Validates `teamId`, optional `piId`, optional validated `tz`, and filter query params via Zod; resolves authoritative server-derived `today` + `timeZone` via `resolveOperatorToday(tx, tz)` (saved F021 home timezone → validated `tz` → server-local).
   - Loads Team (`trainId`, `sprintOffsetWorkdays`), selected PI (if provided), active iterations for that PI (computing Team-offset scheduled dates via F002 `computeTeamIterationSchedule`), active (`is_removed = false`) Team work items ordered by `backlog_rank ASC`, their latest `work_item_state_changes` timestamps, and workflow state orders (`workflows.target_state_id`).
   - Pure domain layer (`sections.ts`, `flags.ts`) classifies Sprints against resolved `today` into Ended Sprints (`scheduledEndDate < today`, included only when containing ≥ 1 non-Closed item before filters, `acceptsIncomingMoves = false`), Current Sprint (`scheduledStartDate <= today <= scheduledEndDate`), and Upcoming Sprints (`scheduledStartDate > today`); assigns each eligible work item to exactly one section; computes Aging (converting `changed_at`/`created_at` in resolved `timeZone`), Missed-target (Ended & Current Sprints), and Blocked (all sections); computes complete section totals before filtering, then applies active filters non-destructively.
2. **Reorder / Move Item (`POST /api/backlog/move`)**:
   - Inside one DB transaction (`workItemWrite`): locks `teams` (`FOR UPDATE`) before `work_items` (`FOR UPDATE`), validates ownership, `!isRemoved`, `expectedMutationVersion`, destination-section anchor membership (including exact no-PI Backlog rule) + required `expectedAnchorMutationVersion`. Never accepts a client-supplied `today` date; derives `today` via `resolveOperatorToday(tx, tz)`.
   - If `targetSprintId !== item.sprintId`: rejects Closed items (`409`), invokes `applySprintChangeInTx` (Team-scoped started-Sprint guard, ended-Sprint guard, active ART/PI validation, PI derivation or Backlog `pi_id` preservation, Stretch → Committed reset with **one** visible History summary).
   - Computes target `backlog_rank` from `placement` (triggering raw-SQL `rebalanceTeamBacklogRanks` in `work-item-store.ts` preserving `updated_at`/`mutation_version` on unrelated rows if gap `<= 1` or `INT4` overflow), updates the moved item, and commits.
   - On any error (`400`/`404`/`409`/`503`), the UI rolls back optimistic state, shows clear feedback, and on `409 CONFLICT` or `404 NOT_FOUND` refetches authoritative `GET /api/backlog`.
3. **Shared F007 Integration (`A4`, `A6`, `A7`)**:
   - `lockTeamForRanking(tx, teamId)`, `lockTeamsForTransfer(tx, fromTeamId, toTeamId)`, and `lockItemWithTeamLock(tx, workItemId)` (post-lock Team revalidation returning `409` on concurrent transfer) enforce canonical lock order across `createWorkItem`, `duplicateWorkItem`, `restoreWorkItem`, `moveWorkItemTeam`, and `updateWorkItem` (when `sprintId` is in payload).
   - `allocateNextBottomBacklogRank(tx, teamId)` handles `INT4` overflow via `rebalanceTeamBacklogRanks` before returning `maxRank + 1024`.
   - `createWorkItem` enforces `assertSprintNotEndedForAssignment` (`409`) against `resolveOperatorToday`.
   - `updateWorkItem` delegates Sprint changes to `applySprintChangeInTx` (single validation path, preserving explicit-PI validation and `{ sprintId: null, piId: <active PI> }`, single History event, Stretch reset wins on simultaneous `commitmentType: 'stretch'`, bottom-append rank on actual Sprint change).
   - `moveWorkItemTeam` explicitly calls `applySprintChangeInTx` when clearing a Sprint (enforcing Team-scoped started-Sprint guard + Stretch reset while retaining transfer PI clearing and audit).
   - `readPickerOptions` (`work-item-read-service.ts`) filters ended Sprints out of selectable choices against `resolveOperatorToday` while retaining an item's own already-assigned ended Sprint.

---

## Risks & Tradeoffs

| Risk / Tradeoff | Mitigation |
|---|---|
| **Two-phase negative rebalance vs. positive `CHECK` & Drizzle `$onUpdate`** | Omit `CHECK (backlog_rank > 0)` (`UNIQUE (team_id, backlog_rank)` + `NOT NULL` preserves strict order) and execute rebalance via raw SQL (`tx.execute(sql`...`)`) touching only `backlog_rank` so unrelated rows keep exact `updated_at` and `mutation_version`. |
| **Lock-order deadlocks across reorders, modal edits, and Team transfers** | Canonical lock order: always lock `teams` (`FOR UPDATE`) before `work_items` (`FOR UPDATE`). For `moveWorkItemTeam`, lock both `fromTeamId` and `toTeamId` in ascending `id` order before locking `work_items`. |
| **Stale anchors & overlapping moves of different items** | Validate `anchorItemId` belongs to the destination section (`409` if moved) and check `expectedAnchorMutationVersion` (`409` if edited/moved); on `409`, UI refetches authoritative `/api/backlog` instead of restoring a stale pre-drag snapshot. |
| **Seed data (`mock-data.ts`) & 2027 test fixtures vs. ended-Sprint `409`** | In `mock-data.ts`, create Sprint 1's members with an earlier effective date and create Sprint 1's Closed + 1 unfinished item using `createWorkItem(..., { today: <date inside Sprint 1> })` (no service bypass). Pin `today` explicitly in all tests that set/change Sprints. |
| **Shared ART Sprint IDs across Teams** | Key `assertSprintMutableForBacklog` by `(tx, teamId, sprintId)` so one Team starting a Sprint never blocks another Team sharing that iteration. |
| **Accidental drag when clicking title or `⋯` menu** | Bind `@dnd-kit` drag listeners exclusively to the drag handle button with `PointerSensor` `activationConstraint: { distance: 6 }`. |

---

## Validation Approach

1. **Unit & Domain Tests (Vitest)**: `tests/unit/backlog-domain.test.ts` (ranking, midpoint, overflow/rebalance, filtered anchors, Ended/Current/Upcoming/Backlog classification including weekend gap, Team ±1 offset, viewer-local `today` & near-midnight Aging/Missed-target timezone conversion, Blocked flags, combined filters, Zod schemas).
2. **Persistence, Service, Concurrency, Migration & Backup Tests (Vitest + real PGlite)**:
   - `tests/integration/backlog-migration-backup.test.ts`: Genuine pre-`0011` fixture upgrade `0010 → 0011` (verifying numeric key tie-break backfill, preserved `updated_at`/`mutation_version`) + `db:backup`/`db:restore` round-trip.
   - `tests/integration/backlog-service.test.ts`: All Backlog read/move/rebalance/concurrency/transfer/PATCH/ended-Sprint/Team-scoped-started-Sprint/Closed-item/single-History-event/Stretch-precedence invariants.
   - Updated pinned migration/seed tests: `work-item-migration-backup.test.ts`, `preferences-migration-backup.test.ts`, `registry-migration-backup.test.ts`, `settings-persistence.test.ts`, `seed-mock-data.test.ts`.
3. **API Contract Tests (Vitest)**: `tests/integration/backlog-api.test.ts` (`GET /api/backlog`, `POST /api/backlog/move`, `POST /api/work-items`, `PATCH /api/work-items/[id]`, `move-team` covering `200`, `400`, `404`, `409`, `503 DB_UNAVAILABLE`, `Cache-Control: no-store`).
4. **Glossary Integrity Tests (Vitest)**: `tests/unit/glossary-integrity.test.ts` updated in Phase 04 when `/backlog` ships.
5. **Browser E2E, Visual Fidelity & Accessibility Tests (Playwright)**: `tests/visual/backlog.spec.ts` (`1440px` Board 5b + v4.1 + `D1–D8`, `1024px`/`768px` no-overflow) and `tests/e2e/backlog.spec.ts` (navigation, Ended Sprint lifecycle, drag & keyboard/`Move up`/`Move down`, Stretch reset, Backlog `pi_id`, Closed rules, `409` refetch, filter bar, modal `onMutated` refresh, ended-Sprint selector exclusion, Glossary link, `@axe-core/playwright` at `1440px`/`1024px`/`768px`).
6. **Required Quality Gates**: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, `npm run test:e2e`.

---

## Affected Areas

### Files / Components Likely to Be Inspected (Inspect Only)
- `src/persistence/schema/organization.ts`, `workflows.ts`, `registry.ts`, `categories.ts`, `common.ts`
- `src/domain/organization/cadence.ts` (`computeTeamIterationSchedule`)
- `src/ui/shell/OrganizationContext.tsx` & `src/ui/shell/HeaderContextSelector.tsx`
- `src/ui/registry/WorkItemPickers.tsx`
- `src/ui/glossary/GlossaryTerm.tsx`
- `src/ui/icons/kumiko-icons.ts`
- `src/app/api/work-items/http.ts` & `src/application/organization/errors.ts`

### Files / Components Likely to Be Added or Modified
- **Dependencies**: `package.json`, `package-lock.json` (`@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`)
- **Persistence**:
  - Modify `src/persistence/schema/work-items.ts` (`backlogRank`, `work_items_team_backlog_rank_unique`, `work_items_team_active_rank_idx`)
  - Add `src/persistence/migrations/0011_team_backlog_ranking.sql`, update `meta/_journal.json`, add `meta/0011_snapshot.json`
  - Modify `src/persistence/version.ts` (`APP_VERSION = '0.11.0'`)
  - Modify `scripts/db/mock-data.ts` (seed Sprint 1 members/items with Sprint-1 date + 1 unfinished item in Sprint 1)
- **Domain**:
  - Add `src/domain/backlog/` (`ranking.ts`, `flags.ts`, `sections.ts`, `schemas.ts`, `read-models.ts`, `index.ts`)
  - Modify `src/domain/glossary/destinations.ts` (add `'team-backlog': '/backlog'` to `IMPLEMENTED_DESTINATION_ROUTES` and promote in `GLOSSARY_DESTINATIONS` in Phase 04)
- **Application Services**:
  - Add `src/application/backlog/sprint-change.ts` (`resolveOperatorToday`, `applySprintChangeInTx`, `assertSprintMutableForBacklog`, `assertSprintNotEndedForAssignment`)
  - Add `src/application/backlog/backlog-service.ts` (`readTeamBacklog`, `moveBacklogItem`)
  - Modify `src/application/work-items/work-item-store.ts` (`lockTeamForRanking`, `lockTeamsForTransfer`, `lockItemWithTeamLock`, `rebalanceTeamBacklogRanks`, `allocateNextBottomBacklogRank`)
  - Modify `src/application/work-items/work-item-service.ts` (`createWorkItem` ended-Sprint check + bottom-append rank; `updateWorkItem` Team lock + unified `applySprintChangeInTx` + bottom-append rank + single History event)
  - Modify `src/application/work-items/work-item-lifecycle-service.ts` (`duplicateWorkItem`, `restoreWorkItem`, `moveWorkItemTeam` two-Team lock + started-Sprint guard + Stretch reset + bottom-append rank)
  - Modify `src/application/work-items/work-item-read-service.ts` (`readPickerOptions` filters ended Sprints out of selectable choices while preserving an item's own ended Sprint)
- **API Routes**:
  - Add `src/app/api/backlog/route.ts` (`GET`)
  - Add `src/app/api/backlog/move/route.ts` (`POST`)
- **Pages & UI**:
  - Modify `src/app/backlog/page.tsx`
  - Modify `src/ui/work-items/WorkItemModal.tsx`, `src/ui/work-items/WorkItemPageClient.tsx`, `src/ui/work-items/WorkItemDetailView.tsx`, and `src/ui/work-items/NewWorkItemModal.tsx` (add optional `onMutated?: () => void` callback on `WorkItemModal`/`WorkItemRecord` for refresh-on-save, and forward the resolved viewer timezone `X-Azusa-Time-Zone` / `tz` on F007 draft-options, detail, create, and PATCH browser calls so F007 pickers and writes stay aligned with `/backlog` around midnight when no home timezone is saved)
  - Add `src/ui/backlog/` (`TeamBacklogWorkspace.tsx`, `BacklogFilterBar.tsx`, `BacklogSectionCard.tsx`, `BacklogItemRow.tsx`, `BacklogMoveMenu.tsx`, `backlog.module.css`)
- **Documentation**:
  - Add `docs/architecture/decisions/0010-team-backlog.md`
  - Modify `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/REPO_MAP.md`, `docs/feature-roadmap.md`, `README.md`, `docs/operations/database-and-recovery.md`, `CHANGELOG.md`

### Tests Likely to Be Added or Updated
- Add `tests/unit/backlog-domain.test.ts`
- Add `tests/integration/backlog-service.test.ts`
- Add `tests/integration/backlog-api.test.ts`
- Add `tests/integration/backlog-migration-backup.test.ts`
- Add `tests/e2e/backlog.spec.ts`
- Add `tests/visual/backlog.spec.ts`
- Update `tests/unit/glossary-integrity.test.ts` (Phase 04)
- Update `tests/integration/work-item-migration-backup.test.ts`, `tests/integration/preferences-migration-backup.test.ts`, `tests/integration/registry-migration-backup.test.ts`, `tests/integration/settings-persistence.test.ts`, `tests/integration/seed-mock-data.test.ts`, `tests/integration/work-item-api.test.ts`, and `tests/support/work-items-browser-fixture.ts` (Phase 02 / Phase 03)

### Areas Explicitly Out of Scope
- `src/app/work-items/` and `src/ui/work-items/WorkItemsLookupWorkspace.tsx` (F007 lookup route remains intact)
- `src/ui/shell/nav-config.ts` and `src/ui/shell/FloatingHeader.tsx` (primary nav and header context selector unchanged)
- `src/domain/capacity/engine.ts` and `src/domain/calendar/grid.ts` (no capacity/load gauges or calendar edits)
- `src/app/sprint-planning/`, `src/app/iteration/`, `src/app/settings/` (F013/F014 deferred)
- PI Board (`F009`), Dependencies (`F010`), Plan Versions & Commitments (`F012`–`F013`), Sprint Closure & Actuals (`F015`), Dashboards (`F016`–`F018`)
