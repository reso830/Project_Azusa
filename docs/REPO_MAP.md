# Repository map

Azusa 0.14.0 includes F001–F011, F020 Settings Consolidation & M0 Alignment, F021 Preferences, and F022 Glossary & Contextual Help. Start here, then read the current feature's task slice. The [roadmap](feature-roadmap.md) tracks ownership and acceptance.

## Entry points and boundaries

| Location                                                                      | Responsibility and starting points                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`src/app/`](../src/app/)                                                     | Next.js routes and HTTP adapters. `layout.tsx` imports fonts and mounts `AppShell`. `globals.css` owns design tokens. `api/health/route.ts` and `api/health/check/route.ts` adapt service results to HTTP. |
| [`src/ui/shell/`](../src/ui/shell/)                                           | Presentation and interaction. Start at `AppShell.tsx`, `FloatingHeader.tsx`, `nav-config.ts`, and `shell.module.css`. `TodayWidget.tsx` supplies browser timezone to the pure calendar model. `page-health.ts` loads initial server health. Card/alert components present service results. |
| [`src/ui/icons/`](../src/ui/icons/)                                           | `kumiko-icons.ts` contains supplied paths; `KumikoIcon.tsx` renders size/color variants.                                                                                                                                                                                                   |
| [`src/domain/`](../src/domain/)                                               | Pure calendar rules (`calendar/iso-week.ts`), actor resolution (`audit/actor.ts`), and Zod contracts (`health/schemas.ts`). Keep React, Next.js, and database access out of domain calculations.                                                                                           |
| [`src/application/`](../src/application/)                                     | Use-case orchestration. `health/health-service.ts` validates records, reads health, writes diagnostics atomically, and preserves cached database/lock errors. Business invariants belong here/domain, not solely in UI controls.                                                           |
| [`src/persistence/`](../src/persistence/)                                     | `client.ts` owns the per-process context/startup; `lock.ts` owns shared canonical path identity and directory access; `backup.ts` owns snapshots, restore, recovery, pruning; `rename-directory.ts` handles bounded Windows rename contention.                                                                                |
| [`src/persistence/schema/`](../src/persistence/schema/)                       | `common.ts` provides audit columns; `app-metadata.ts` is F001's only application table; `index.ts` exports the schema.                                                                                                                                                                     |
| [`src/persistence/migrations/`](../src/persistence/migrations/)               | SQL, Drizzle journal, and generation snapshots belong together. `migrate.ts` runs migrations/seeding under caller-owned locking; it does not make the backup decision.                                                                                                                     |
| [`scripts/db/`](../scripts/db/)                                               | npm CLI adapters for migration, backup, restore, and mock-data seeding; JSON output and nonzero failure exits. `db:seed` only creates new throwaway databases; its data is in `mock-data.ts`.                                                                                                                                                                                                    |
| [`scripts/test/`](../scripts/test/)                                           | Browser bootstrap resets and seeds isolated storage. Playwright owns the Next processes on ports 3100 and 3101. `acquire-playwright-lock.ts` adds test-only stale-lock retry; production acquisition remains fail-fast.                                                                                                 |
| [`tests/unit/`](../tests/unit/)                                               | Rules/contracts, icons, error/lock regressions, and `docs-completeness.test.ts`.                                                                                                                                                                                                           |
| [`tests/integration/`](../tests/integration/)                                 | Real PGlite restart, upgrade, backup, lock-loss, and promotion scenarios. Reuse `tests/support/backup-fixture.ts` where appropriate.                                                                                                                                                       |
| `tests/e2e/`, `tests/visual/`, `tests/support/`                               | Browser acceptance/accessibility, shell fidelity, and shared non-spec helpers. Never import helpers from another `.spec.ts` file.                                                                                                                                                          |
| [`docs/`](../docs/)                                                           | Roadmap, feature briefs, handoff archives, architecture, operations. [Index](../README.md) links the current artifacts.                                                                                                                                                                    |
| [`specs/001-application-foundations/`](../specs/001-application-foundations/) | F001 specification, plan, tasks/verification, contracts, research, quickstart.                                                                                                                                                                                                             |
| `.specify/`, `scripts/prompts/`                                               | Constitution/templates and per-step workflow instructions.                                                                                                                                                                                                                                 |
| [`.github/workflows/`](../.github/workflows/)                                 | `ci.yml` runs on pushes to `main` and every PR commit: lint, format, typecheck, Vitest, build, then Playwright e2e and visual sequentially (shared ports 3100 and 3101).                                                                                                                              |

Request flow: `app adapter → application service → domain validation + persistence → UI/HTTP response`. Client components never open database files. Server startup and `db:migrate` share backup/recovery orchestration through `getDbContext()`; the migration runner assumes its caller owns the lock.

## F002 organization and cadence

| Path | Responsibility |
| --- | --- |
| [`src/app/organization/`](../src/app/organization/) and [`src/ui/organization/`](../src/ui/organization/) | Legacy redirect to Settings and reusable ART, Team, Member, cadence, and Location panels. |
| [`src/app/api/organization/`](../src/app/api/organization/) | `http.ts` handles request validation and errors. Routes cover `trains`, `teams`, `members`, `pis`, and `locations` collections and records, `members/[id]/pending-move`, `pis/[id]/iterations`, `iterations/[id]`, `locations/[id]/holidays`, and `context`. |
| [`src/domain/organization/`](../src/domain/organization/) | Zod schemas, roles, cadence and membership rules, holiday selection, and header context resolution. |
| [`src/application/organization/`](../src/application/organization/) | `organization-service.ts` manages ARTs, Teams, and dated membership. `cadence-service.ts` manages PIs and Iterations. `calendar-reference-service.ts` manages Locations and calendar reference data. |
| [`src/persistence/schema/`](../src/persistence/schema/) and [`src/persistence/migrations/`](../src/persistence/migrations/) | `organization.ts`, `calendar.ts`, `0001_organization_cadence.sql`, the Drizzle journal, and `meta/0001_snapshot.json`. `seed.ts` fills reference data during migration. `version.ts` supplies `APP_VERSION` to migration and restore. |
| [`src/ui/shell/`](../src/ui/shell/) | `OrganizationContext.tsx` loads and reconciles context. `HeaderContextSelector.tsx` renders Team and PI pickers. `TodayWidget.tsx` presents Team cadence. |
| [`specs/002-organization-cadence/`](../specs/002-organization-cadence/) | F002 specification, plan, tasks, and API contract. Tests cover domain rules, real PGlite migrations/services, HTTP routes, and the Organization browser flow. |

## F003 work categories and allocation

| Entry point | Responsibility |
| --- | --- |
| [`src/domain/categories/`](../src/domain/categories/) | Request schemas, integer allocation rules, resolved Team/PI view, and sample catalog. |
| [`category-service.ts`](../src/application/categories/category-service.ts) | Transactional catalog lifecycle, defaults, Team/PI overrides, and drift summaries. |
| [`categories.ts`](../src/persistence/schema/categories.ts) and [migration `0002`](../src/persistence/migrations/0002_work_categories_allocation.sql) | Category and override tables, constraints, indexes, and Drizzle migration metadata. |
| [`src/app/api/categories/`](../src/app/api/categories/) | Local category CRUD, reorder, sample, defaults, and allocation routes. |
| [`CategoriesAndAllocationPanel.tsx`](../src/ui/organization/CategoriesAndAllocationPanel.tsx) | ART catalog and defaults UI for Settings. Edit PI allocations in Capacity Planner. |
| [F003 spec package](../specs/003-work-categories-allocation/) | Spec, plan, tasks, and API contract. Tests cover rules, migration and CLI recovery, services, HTTP, and the browser workflow. |

## F004 capacity engine and planner

| Entry point | Responsibility |
| --- | --- |
| [`src/domain/capacity/`](../src/domain/capacity/) | Pure capacity, velocity, category budget, and load calculations, with strict input schemas and read-model types. |
| [`capacity-service.ts`](../src/application/capacity/capacity-service.ts) | Assembles the engine inputs and transacts Team settings, deductions, and Team/PI velocity changes. |
| [`capacity.ts`](../src/persistence/schema/capacity.ts) and [migration `0003`](../src/persistence/migrations/0003_capacity_engine_planner.sql) | Capacity tables, Team settings and workday constraints, and the corresponding Drizzle journal and snapshot. |
| [`src/app/api/capacity/`](../src/app/api/capacity/) | Capacity read, Team settings, velocity override, and individual and bulk overhead routes. |
| [`page.tsx`](../src/app/capacity/page.tsx) and [`src/ui/capacity/`](../src/ui/capacity/) | Planner entry point and workspace with Team/PI selection, KPIs, allocation, Member table, and calculation breakdown. |
| [F004 spec package](../specs/004-capacity-engine-planner/) | Spec, plan, tasks, and API contract. Capacity tests cover golden calculations, upgrade and CLI restore, persistence, HTTP, and browser behavior. |

## F005 Team Calendar and availability

| Entry point | Responsibility |
| --- | --- |
| [Calendar domain](../src/domain/calendar/) and [capacity engine](../src/domain/capacity/engine.ts) | `schemas.ts` validates calendar inputs, `grid.ts` derives Sprint windows and the Key, and `holiday-overrides.ts` handles library identity. The shared engine calculates post-FTE daily development hours with planned overtime and unscaled Sprint overhead. |
| [Calendar application services](../src/application/calendar/) | `calendar-service.ts` assembles the Sprint read model and owns operational calendar writes. `holiday-management-service.ts` handles annual Location views, company holidays, overrides, suppressions, and refresh. |
| [Calendar API](../src/app/api/calendar/) | Sprint reads and endpoints for absences, overtime, ceremonies, meetings, milestones, holidays, refresh, and suppression restore. |
| [Calendar page](../src/app/calendar/page.tsx), [Holiday Management page](../src/app/calendar/holidays/page.tsx), and [calendar UI](../src/ui/calendar/) | Sprint selection, availability and development-hour grids, Key, event tables, shared Day Entry, and the legacy holiday redirect to Settings. |
| [Calendar schema](../src/persistence/schema/calendar.ts) and [migration `0004`](../src/persistence/migrations/0004_team_calendar_availability.sql) | Calendar tables, holiday override links, legacy absence-hour compatibility, and Drizzle journal/snapshot. |
| [Capacity service](../src/application/capacity/capacity-service.ts) and [breakdown popover](../src/ui/capacity/BreakdownPopover.tsx) | Load the same calendar inputs for `/capacity` and surface informational events, planned overtime, and post-FTE capacity warnings. |
| [F005 spec package](../specs/005-team-calendar-availability/) | Spec, plan, tasks, and contracts. Calendar unit, integration, visual, and end-to-end specs cover the calculation and operational workflows. |

## F006 Project & Feature Registry

| Entry point | Responsibility |
| --- | --- |
| [Registry page](../src/app/projects/) and [registry UI](../src/ui/registry/) | ART-scoped workspace, Project and Feature forms, and Estimate History. |
| [Registry API](../src/app/api/registry/) and [application service](../src/application/registry/) | HTTP adapters and transactional ownership, key, revision, and deletion rules. |
| [Edit latest revision](../src/app/api/registry/features/%5Bid%5D/estimates/%5BrevisionId%5D/route.ts) and [move all Features](../src/app/api/registry/projects/%5Bid%5D/move-features/route.ts) | Update the latest estimate revision and move a Project's Features within one ART. |
| [Estimate revision modal](../src/ui/registry/EstimateRevisionModal.tsx) and [work-item modal layout](../src/ui/registry/WorkItemModalLayout.tsx) | Add and edit revisions, and provide reusable header, metadata, and Details sections. |
| [Registry domain](../src/domain/registry/) | Validation, shared colour palette, and read-model helpers. |
| [Registry schema](../src/persistence/schema/registry.ts) and [migration `0008`](../src/persistence/migrations/0008_project_feature_registry.sql) | Project, Feature, sequence, and revision tables. |
| [Registry visual tests](../tests/visual/project-feature-registry.spec.ts) | Responsive workspace and dialog geometry for Boards 4f and 4f.1. |
| [F006 spec package](../specs/006-project-feature-registry/) | Requirements, plan, API contract, and verification. |

## F020 Settings and M0 alignment

| Entry point | Responsibility |
| --- | --- |
| [Settings routes](../src/app/settings/) and [Settings UI](../src/ui/settings/) | Shared layout and six active sections for Organization, ART, Team, and App settings. |
| [Profile and About](../src/ui/shell/) and [Kumiko icons](../src/ui/icons/) | Settings entry point, live About metadata via `/api/about`, and 47 local icons. |
| [Settings ART picker](../src/ui/settings/SettingsArtPicker.tsx), [Settings detail styles](../src/ui/settings/settings-detail.module.css), and [Work categories styles](../src/ui/organization/work-categories.module.css) | Shared ART selector and v3.1 Settings presentation. |
| [Placeholder screens](../src/ui/shell/PlaceholderScreen.tsx) and [Backup and data](../src/ui/settings/BackupAndDataSection.tsx) | Roadmap placeholders and the Settings home for database status. |
| [Settings API](../src/app/api/settings/) and [Settings services](../src/application/settings/) | Team defaults and database recovery summaries for **Backup and data**. |
| [Migration `0005`](../src/persistence/migrations/0005_settings_m0_alignment.sql) and [backup orchestration](../src/persistence/backup.ts) | Team defaults, PI snapshots, review flags, overtime kind, and daily/pre-migration automatic snapshots. |
| [Migration `0006`](../src/persistence/migrations/0006_sprint_archive.sql) and [cadence service](../src/application/organization/cadence-service.ts) | Additive Sprint archive status, filtered active cadence, and reactivation. |
| [F020 spec package](../specs/020-settings-m0-alignment/) | Current calculation, release, and verification contracts. |

## F021 Preferences

| Entry point | Responsibility |
| --- | --- |
| [Preferences routes](../src/app/preferences/) and [UI](../src/ui/preferences/) | `/preferences` opens Profile. The layout also serves Time and calendar, Start-up, and local operator linking and recovery. |
| [HTTP routes](../src/app/api/preferences/) and [service](../src/application/preferences/preferences-service.ts) | Read or save Preferences, update Member identity, and link or unlink the local operator. |
| [Domain rules](../src/domain/preferences/), [clock model](../src/domain/calendar/iso-week.ts), and [Team context resolution](../src/domain/organization/context.ts) | Validation, avatar contrast, UTC offset and clock formatting, launch fallback, and Team selection precedence. |
| [Preferences provider](../src/ui/shell/PreferencesContext.tsx), [Organization provider](../src/ui/shell/OrganizationContext.tsx), and [startup redirect](../src/ui/shell/StartupRedirect.tsx) | Share the linked Member and saved preferences with the shell, serialize saves, and resolve launch and Team context. |
| [Preferences schema](../src/persistence/schema/preferences.ts), [migration `0007`](../src/persistence/migrations/0007_preferences.sql), and [F021 spec package](../specs/021-preferences/) | One preference row per Member and the `app_metadata.local_operator_member_id` binding, with the API and verification contracts. |

## F022 Glossary & Contextual Help

| Location | Responsibility |
| --- | --- |
| [`src/app/glossary/page.tsx`](../src/app/glossary/page.tsx) and [ProfileMenu](../src/ui/shell/ProfileMenu.tsx) | Route and account menu entry. |
| [`src/domain/glossary/`](../src/domain/glossary/) | Edit terms in `data/glossary-data.json` and routes in `destinations.ts`. `lookup.ts` handles search, facets, and hash resolution. |
| [`scripts/glossary/render-formulas.ts`](../scripts/glossary/render-formulas.ts) | Run `npx tsx scripts/glossary/render-formulas.ts` after changing formula sources or KaTeX. Commit the regenerated `rendered-formulas.json`. |
| [`src/ui/glossary/`](../src/ui/glossary/) | Workspace, article, formula display, and shared `GlossaryTerm` trigger for F007 and later screens. |
| `tests/unit/glossary-*.test.ts` ([integrity](../tests/unit/glossary-integrity.test.ts), [lookup](../tests/unit/glossary-lookup.test.ts)) | Dataset invariants, formula parity, routes, and search semantics. |
| [`tests/visual/glossary.spec.ts`](../tests/visual/glossary.spec.ts) and [`tests/e2e/glossary.spec.ts`](../tests/e2e/glossary.spec.ts) | Responsive geometry, dialog placement, keyboard and touch behavior, history, and accessibility. |

See the [F022 package](../specs/022-glossary-contextual-help/) and [ADR 0008](architecture/decisions/0008-glossary-and-contextual-help.md).

## F007 Work Item Management

| Location | Responsibility |
| --- | --- |
| [Work-item domain](../src/domain/work-items/) | Validation, derived layouts, checklist and Tag rules, workflow mapping, and conversion types. |
| [Work-item application](../src/application/work-items/) | Reads and writes, workflow seeding, templates and Tags, and lifecycle transactions. |
| [Work-item schema](../src/persistence/schema/work-items.ts), [workflow schema](../src/persistence/schema/workflows.ts), and [migration 0009](../src/persistence/migrations/0009_work_item_management.sql) | Work items, audit rows, global key counter, templates, and seeded workflows. |
| [Work-item API](../src/app/api/work-items/) and [Tags API](../src/app/api/tags/) | Lookup, creation draft options, edits, lifecycle commands, and Tag management. |
| [Work-item routes](../src/app/work-items/) and [shared UI](../src/ui/work-items/) | Lookup, two-step creation, shared detail modal and page, and confirmation dialogs. |
| [Projects & features route](../src/app/projects/) and [Settings UI](../src/ui/settings/) | Contextual Work Item entry points, Team checklist templates, and shared Tags. |
| [Domain](../tests/unit/work-items-domain.test.ts), [service](../tests/integration/work-item-service.test.ts), [API](../tests/integration/work-item-api.test.ts), [migration/backup](../tests/integration/work-item-migration-backup.test.ts), [E2E](../tests/e2e/work-items.spec.ts), and [visual](../tests/visual/work-items.spec.ts) | Work-item rules, contracts, persistence, browser interactions, and layout checks. |

See the [F007 package](../specs/007-work-item-management/) and [ADR 0009](architecture/decisions/0009-work-item-management.md).

## F008 Team Backlog

| Location | Responsibility |
| --- | --- |
| [Backlog domain](../src/domain/backlog/) | Pure rank math, section grouping, filters, flags, and move/read-model contracts. |
| [Backlog application](../src/application/backlog/) and [work-item store](../src/application/work-items/work-item-store.ts) | Team-scoped transactional reads and moves, shared Sprint-change rules, rank allocation and rebalancing. |
| [Backlog API](../src/app/api/backlog/) | `GET /api/backlog` and `POST /api/backlog/move`, including validated viewer timezone and versioned anchor placement. |
| [Backlog route](../src/app/backlog/) and [workspace UI](../src/ui/backlog/) | Shell Team/PI context, filters, sections, sortable rows, keyboard and move-menu actions. Reuses the F007 creation/detail modals and F022 Glossary. |
| [Work-item schema](../src/persistence/schema/work-items.ts) and [migration 0011](../src/persistence/migrations/0011_team_backlog_ranking.sql) | Team-scoped `backlog_rank`, deterministic upgrade and unique/read indexes. |
| [Domain](../tests/unit/backlog-domain.test.ts), [service](../tests/integration/backlog-service.test.ts), [API](../tests/integration/backlog-api.test.ts), [migration/backup](../tests/integration/backlog-migration-backup.test.ts), [E2E](../tests/e2e/backlog.spec.ts), and [visual](../tests/visual/backlog.spec.ts) | Rank and grouping rules, concurrency, persistence, scheduling and browser behavior. |

See the [F008 package](../specs/008-team-backlog/) and [ADR 0010](architecture/decisions/0010-team-backlog.md).

## F009 Team PI Board and Allocation

| Area | Start here |
| --- | --- |
| Planning rules | [Board domain](../src/domain/pi-board/) for placement, fence classification, Buffers, and load checks. [Feature roll-up](../src/domain/registry/feature-rollup.ts) for status, progress, and derived spans. |
| Board requests | [API routes](../src/app/api/pi-board/) and [board services](../src/application/pi-board/) for reads, layout writes, and transactional drops using F008 scheduling. |
| Board and planner | [Home route](../src/app/page.tsx), [board components](../src/ui/pi-board/), and [Capacity planner](../src/ui/capacity/) for the canvas, Plan checks, live allocations, and deduction defaults. |
| Feature details | [Feature route](../src/app/features/%5Bid%5D/) and [Feature components](../src/ui/features/) for progress, discussion, history, and move previews. |
| Storage | [Board schema](../src/persistence/schema/pi-board.ts), [migration 0012](../src/persistence/migrations/0012_team_pi_board_allocation.sql), and [migration 0013](../src/persistence/migrations/0013_optional_buffer_holder.sql). |

See the [F009 package](../specs/009-team-pi-board-allocation/) and [ADR 0011](architecture/decisions/0011-team-pi-board-allocation.md).

## F010 Dependencies and Delivery Flow

| Area | Start here |
| --- | --- |
| Dependency rules | [Dependency domain](../src/domain/dependencies/) for graph and cycle checks, timing, classification, and `Order`/`Cross-team` plan checks. Tracker drops and Buffer-lane eligibility live in the [board domain](../src/domain/pi-board/). |
| Requests | [Dependency routes](../src/app/api/dependencies/), [external dependency routes](../src/app/api/external-dependencies/), and [dependency services](../src/application/dependencies/) for transactional writes and read models. |
| Screens | [Dependency components](../src/ui/dependencies/) for Work Item and Feature sections and dialogs. [Board components](../src/ui/pi-board/) for lines, anchors, mirrors, trackers, and Plan checks. |
| Storage | [Dependency schema](../src/persistence/schema/dependencies.ts) and [migration 0014](../src/persistence/migrations/0014_dependencies_delivery_flow.sql). |

See the [F010 package](../specs/010-dependencies-delivery-flow/) and [ADR 0012](architecture/decisions/0012-dependencies-delivery-flow.md).

## F011 Team PI Brief

| Area | Start here |
| --- | --- |
| Brief rules | [Brief domain](../src/domain/pi-brief/) for schemas, objective and vote totals, ROAM labels, risk keys, and the shared Team/PI membership rule. [Raw capacity](../src/domain/capacity/raw.ts) for the member-day breakdown. |
| Requests | [Brief routes](../src/app/api/pi-brief/) and [brief services](../src/application/pi-brief/) for the page read model and writes. `brief-guards.ts` holds deletion guards and link cleanup that other services call. |
| External placement | [Placement reconciliation](../src/application/dependencies/external-placement-reconcile.ts) updates automatic Landing Sprints after dependency, scheduling, and cadence changes. |
| Screens | [Brief route](../src/app/pi-brief/) and [brief components](../src/ui/pi-brief/) for the six cards and their dialogs. [Feature components](../src/ui/features/) show linked objectives and risks. [Shared hints](../src/ui/hint/Hint.tsx) explain blocked buttons and icons on hover and focus. |
| Storage | [Brief schema](../src/persistence/schema/pi-brief.ts) and [migration 0015](../src/persistence/migrations/0015_team_pi_brief.sql). |

See the [F011 package](../specs/011-team-pi-brief/) and [ADR 0013](architecture/decisions/0013-team-pi-brief.md).

## Common modification paths

| Feature ownership                                                              | Focused path                                                                                                                                                      |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F002 organization/cadence; F003 categories                                     | Domain model/validation → application use cases → schema/migrations → owning configuration UI and tests. Read conceptual rules before designing tables.           |
| F004 capacity; F005 calendar                                                   | Start with pure calculations and canonical golden fixtures; add persistence/application adapters and owning routes. Keep calculations authoritative across views. |
| F007 work items; F008 backlog                                   | Domain → service → schema/migration → UI. Preserve Story/Bug differences, rank, ownership, and audit/history.                                                     |
| F009 Team PI board; F010 dependencies; F011 brief; F012 versions/PI commitment | Planning use cases and persistence remain separate from board coordinates; distinguish full planning versions from immutable official commitments.                |
| F013 Sprint Planning/Start; F014 execution; F015 closure                       | Lifecycle tests → commitment/Actuals persistence → screen adapters. Preserve scheduled/effective/action dates and transition history.                             |
| F016 metrics; F017 Team dashboard; F018 ART reporting                          | Test pure metrics against the correct commitment/history sources before charts/exports. Chart-library selection belongs to F016.                                  |
| F019 ART board                                                                 | Extend planning/dependency read models and presentation; preserve owning Team rows and common ART iteration identities.                                           |
| Shell or route badge                                                           | `nav-config.ts` → owning `src/app/*/page.tsx` → shell components/CSS → visual/E2E tests. Replace placeholders only in the owning feature.                         |
| Database lifecycle/recovery                                                    | `client.ts`, `backup.ts`, `lock.ts` → CLI adapters → integration tests → [runbook](operations/database-and-recovery.md).                                          |

For persisted changes, update schema, generate/review explicit migration SQL and metadata, test fresh/existing databases, and update the [data dictionary](architecture/data-dictionary.md). Maintain this map when paths or responsibilities change.

## Verification cost and isolation

The browser bootstrap seeds the F004 fixture ARTs as archived. Specs that use the fixture activate both ARTs and rearchive them in cleanup. Specs that query unfiltered Organization data may see those archived fixture records.

Use focused tests while editing, then the required broader gates when ready. Browser suites run sequentially. Playwright allows 300 seconds for seeding, building and starting the app on port 3100. Only simulated startup failures use the development server on port 3101 (180 seconds, separate `.azusa/test-playwright-faults/` storage). These test-only budgets do not change production lock timing. Keep `.next-playwright` separate from `.next`; never run a default dev server and production build against the same output directory. Vitest defaults are temporary; Playwright uses `.azusa/test-playwright/`. See [architecture](architecture/overview.md) and the [runbook](operations/database-and-recovery.md) for runtime and storage tradeoffs.
