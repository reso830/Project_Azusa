# Azusa

Azusa is a personal, local-first learning project for Team- and ART-level Agile/SAFe planning, execution, and reporting. Version **0.8.0** runs locally with Next.js 16, React 19, strict TypeScript, embedded PGlite/PostgreSQL with Drizzle, and bundled fonts. No cloud services, credentials, paid APIs, or external runtime fonts are required.

Open **Settings** from the profile menu to manage **ARTs and teams**, **Iterations**, **Locations and holidays**, **Work categories**, **Planning and capacity**, and **Backup and data**. The shell uses the 48-icon Kumiko set. **About** shows the live app version and build, database path, and latest backup. Bookmarks to `/organization` and `/calendar/holidays` redirect to their Settings sections.

Open **Preferences** from the profile menu or at `/preferences`. Choose an active Member to link as the local operator. **Profile** edits display name, short name, initials, and avatar colour. **Time and calendar** lets you search for the home time zone and up to two extra clocks, and save a Monday/Sunday week start for future calendar layouts. **Start-up** chooses Capacity Planner or Team Calendar on launch and an optional default Team. Edits autosave. **Not you? Unlink** lets you choose another Member while keeping the first Member’s saved preferences.

Implemented features include F001–F006, F020, and F021. Open **PI → Projects & features** at `/projects` to manage ART-scoped Projects and Features, filter by Project, Team, or PI, and record High-Level Estimate revisions. The registry’s header ART picker leaves the global Team, PI, and Sprint selection in place.

Open **Capacity Planner** at `/capacity` to inspect Sprint development capacity and forecast SP, edit or reset PI allocations, override PI velocity, and apply overhead deductions. Team workday, velocity seed, deduction mode, and defaults are under **Settings → Planning and capacity**.

Open **Team calendar** at `/calendar` and choose a Team, PI, and Sprint. The shared **Day Entry** dialog records leave and planned or actual overtime. The calendar also shows ceremonies, meetings, and milestones. Switch between **Days off** and **Dev hours** to inspect availability and capacity. The Holidays card opens **Settings → Locations and holidays**.

Migration and startup seed six default Locations and standard Absence Types, then fill missing years of public and bank holidays from the bundled `date-holidays` data. The process runs locally, keeps existing reference edits and overrides, and creates no sample ARTs, Teams, or Members.

In **Settings → Work categories**, manage the ART catalog and its defaults. Team defaults seed new PI allocations. Edit existing PI allocations on Capacity Planner.

## Install and run

Use Node.js **22.12+ within 22.x, 24.x, or 26+**, and npm **10+**. The exact Node engine range in `package.json` is `^22.12.0 || ^24.0.0 || >=26.0.0`. Run from the repository root:

```powershell
npm install
npx playwright install chromium
npm run db:migrate
npm run dev
```

Open [Azusa locally](http://127.0.0.1:3000). Both `dev` and production `start` bind to `127.0.0.1`. No separate database service is needed. Stop the server with Ctrl+C before a production build or a CLI command requiring the active database lock.

## Configuration

No environment file is required. Set optional variables in the launching shell; relative paths resolve from the working directory, normally the repository root.

| Variable                  | Default               | Purpose                                                           |
| ------------------------- | --------------------- | ----------------------------------------------------------------- |
| `AZUSA_DB_DIR`            | `.azusa/data/db`      | Active PGlite directory                                           |
| `AZUSA_BACKUP_DIR`        | `.azusa/data/backups` | Automatic and manual snapshots; keep disjoint from the database   |
| `AZUSA_ACTOR_ID`          | `local:sm`            | Internal audit actor, not authentication or an HTTP request field |
| `AZUSA_NEXT_DIST_DIR`     | `.next`               | Next.js output; browser tests use `.next-playwright`              |
| `NEXT_TELEMETRY_DISABLED` | `1`                   | Disable Next.js telemetry; also configured by the project         |

For an isolated development experiment, set both database and backup paths:

```powershell
$env:AZUSA_DB_DIR = '.azusa/sandbox/db'
$env:AZUSA_BACKUP_DIR = '.azusa/sandbox/backups'
npm run dev
```

## Database commands

Stop the server before `npm run db:migrate` or `npm run db:backup`. **Settings → Backup and data** shows database health, verified snapshots, and CLI commands. A verified cluster gets a `-auto` snapshot on its first startup each server-local day and before pending migrations, even when a same-day snapshot exists. Successful startup retains ten automatic snapshots. Manual backups and replaced active directories require separate operator cleanup.

```powershell
# Stop the server first (Ctrl+C).
npm run db:backup

# New sibling target; also safe while the server runs.
npm run db:restore -- --from latest

# Explicit sibling target must be absent or empty.
npm run db:restore -- --from latest --to .azusa/data/verify-restore

# Server stopped: replace <backup-id> with the selected, verified recovery snapshot ID.
npm run db:restore -- --from <backup-id> --to .azusa/data/db --force-overwrite-active
```

For active recovery, select a known-good backup ID deliberately: the newest automatic snapshot may contain the problem state you are replacing. The final command preserves the predecessor as `db-replaced-<timestamp>-<uuid>`. If using `AZUSA_DB_DIR`, substitute that configured active path for `.azusa/data/db`. Sibling restore locks its target and leaves the active cluster untouched. Read the [recovery runbook](docs/operations/database-and-recovery.md) before active replacement or manual cleanup.

## Quality gates

Run from the repository root, sequentially. Stop the default development server before `build`; development and production builds must not share a live output directory.

```powershell
npm run lint
npm run format:check
npm run typecheck
npm run test:run
npm run build
npm run test:visual
npm run test:e2e
```

Vitest uses temporary database/backup defaults and reusable fixtures. Playwright starts its own server on `127.0.0.1:3100`, uses `.next-playwright` and `.azusa/test-playwright/`, and resets only that test storage. It does not reuse the development server. Run browser suites sequentially; bootstrap tolerates a previous force-killed test server's stale lock for up to 15 seconds. Visual tests check shell fidelity; E2E tests cover keyboard interaction, local time, persistence, errors, sibling restore, external-request isolation, and Axe accessibility. Documentation tests check files, README links, release metadata, and roadmap coverage without opening a database.

For a production-mode local run, use `npm run build` followed by `npm run start` with the development server stopped.

## Documentation

Start with the repository map to find relevant modules before making changes.

| Document                                                                                 | Responsibility                                                        |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [Repository map](docs/REPO_MAP.md)                                                       | Entry points, boundaries, focused change paths                        |
| [Changelog](CHANGELOG.md)                                                                | Application history, separate from PI Plan Versions                   |
| [Architecture overview](docs/architecture/overview.md)                                   | Runtime, startup state machine, data flow                             |
| [Conceptual domain model](docs/architecture/domain-model.md)                             | Data Model v0.6 blueprint; future business capabilities               |
| [Physical data dictionary](docs/architecture/data-dictionary.md)                         | Implemented fields and constraints including the registry             |
| [ADR 0001](docs/architecture/decisions/0001-local-first-nextjs-pglite-foundation.md)     | Foundation decision, alternatives, consequences                       |
| [ADR 0002](docs/architecture/decisions/0002-organization-cadence-and-holiday-seeding.md) | Cadence, membership history, and holiday seeding                      |
| [ADR 0003](docs/architecture/decisions/0003-work-categories-and-allocation.md)           | Category ownership, lifecycle, and allocation rules                   |
| [ADR 0004](docs/architecture/decisions/0004-capacity-engine-and-planner.md)              | Capacity math, deduction storage, velocity, and planner decisions     |
| [ADR 0005](docs/architecture/decisions/0005-team-calendar-and-availability.md)           | Team Calendar, post-FTE capacity, and holiday operations              |
| [ADR 0006](docs/architecture/decisions/0006-local-operator-preferences.md)               | Local operator binding and per-Member preferences                     |
| [ADR 0007](docs/architecture/decisions/0007-project-feature-registry.md)                 | Registry keys, Estimate History, deletion, palette, and ART selection |
| [Database and recovery](docs/operations/database-and-recovery.md)                        | Initialization, migration, backup, restore, cleanup                   |
| [Feature roadmap](docs/feature-roadmap.md)                                               | M0–M4 roadmap and acceptance checklist for all 21 features            |
| [F001 feature brief](docs/features/001-application-foundations.md)                       | Foundation scope and acceptance criteria                              |
| [F002 feature brief](docs/features/002-organization-cadence.md)                          | Organization and PI cadence scope and acceptance criteria             |
| [F003 feature brief](docs/features/003-work-categories-allocation.md)                    | Work categories and allocation scope and acceptance criteria          |
| [F004 feature brief](docs/features/004-capacity-engine-planner.md)                       | Capacity engine and planner scope and acceptance criteria             |
| [F005 feature brief](docs/features/005-team-calendar-availability.md)                    | Team calendar and availability scope and acceptance criteria          |
| [F006 feature brief](docs/features/006-project-feature-registry.md)                      | Project and Feature registry scope and acceptance criteria            |
| [F020 feature brief](docs/features/020-settings-m0-alignment.md)                         | Settings consolidation and M0 alignment scope and acceptance criteria |
| [F021 feature brief](docs/features/021-preferences.md)                                   | Preferences scope and acceptance criteria                             |
| [Design handoff v4.0](docs/handoffs/azusa-handoff-v4.0.zip)                              | Updated prototype, design notes, and assets                           |
| [Design handoff v3.2](docs/handoffs/azusa-handoff-v3.2.zip)                              | Project & Feature Registry boards and amendments                      |
| [Design handoff v3.1](docs/handoffs/azusa-handoff-v3.1.zip)                              | Settings, Calendar, and Preferences prototypes and design decisions   |
| [Design handoff v3](docs/handoffs/azusa-handoff-v3.zip)                                  | Earlier F020 Settings, Calendar, and Capacity design reference        |
| [Design handoff v2](docs/handoffs/azusa-handoff-v2.zip)                                  | Earlier prototype, icons, Data Model v0.6, cross-feature decisions    |
| [Design handoff v1](docs/handoffs/azusa-handoff-v1.zip)                                  | Historical reference, superseded by v2 where they differ              |
| [F001 specification](specs/001-application-foundations/spec.md)                          | Functionality and operator clarifications                             |
| [Implementation plan](specs/001-application-foundations/plan.md)                         | Technical design                                                      |
| [Tasks and verification](specs/001-application-foundations/tasks.md)                     | Phase scope and recorded checks                                       |
| [Quickstart](specs/001-application-foundations/quickstart.md)                            | Setup and acceptance walkthrough                                      |
| [API contract](specs/001-application-foundations/contracts/api.md)                       | Health, diagnostic, CLI contracts                                     |
| [F002 specification](specs/002-organization-cadence/spec.md)                             | Organization and cadence requirements                                 |
| [F002 implementation plan](specs/002-organization-cadence/plan.md)                       | Design and implementation approach                                    |
| [F002 tasks and verification](specs/002-organization-cadence/tasks.md)                   | Phase work, verification, and operator acceptance                     |
| [F002 API contract](specs/002-organization-cadence/contracts/api.md)                     | Organization and calendar endpoints                                   |
| [Project constitution](.specify/memory/constitution.md)                                  | Governing principles and acceptance rules                             |

## Development workflow

Work follows **Milestone → Feature** and **Feature Brief → Specification → Implementation Plan → Tasks → Implementation → Verification/UAT**. [Spec Kit templates](.specify/templates/) and [agent prompts](scripts/prompts/) support the workflow. The operator retains final authority over scope, requirements, design, and acceptance.

| Role                   | Responsibility                                    |
| ---------------------- | ------------------------------------------------- |
| ChatGPT                | Feature Brief preparation                         |
| Agy                    | Specification, plan, task decomposition           |
| Claude                 | Architecture, design guidance, conformance review |
| Codex                  | Developer review and implementation               |
| Claude Code + operator | UAT and acceptance                                |
