# Azusa

Azusa is a personal, local-first learning project for Team- and ART-level Agile/SAFe planning, execution, and reporting. Version **0.14.0** uses Next.js 16, React 19, TypeScript, and embedded PGlite/PostgreSQL. It runs with bundled fonts and requires no cloud services or credentials.

Use **Capacity Planner** and **Team calendar** for capacity and availability, and **PI → Projects & features** for the Project and Feature registry. The profile menu opens **Preferences**, **Settings**, **Glossary**, and **About**. The [feature roadmap](docs/feature-roadmap.md) tracks implementation and operator acceptance.

In **Projects & features**, use **+ Work item** to create a Story or Bug and **View work items** to open the selected Project's list. Open `/work-items` to find items by key or title and filter by Team, Project, Type, or State. Rows open the detail modal, and `/work-items/[id]` opens the shareable full-page view. Use **Settings → Work item templates** to manage Team checklist defaults and **Settings → Tags** to manage shared Tags.

Open **PI → Team PI board** (`/`) to arrange Stories and Bugs by Project and Sprint. Drag across a Sprint boundary to preview a move or designate Stretch. Use **+ New** to add a work item, Buffer, or dependency, review load in **Plan checks**, or switch to **Features** to see each Feature's scheduled span. **Capacity planner** (`/capacity`) compares live planned points with category budgets and Sprint forecasts. From **Projects & features**, choose **Open as page** to review progress, discussion, estimates, and history at `/features/[id]`. See the [F009 feature brief](docs/features/009-team-pi-board-allocation.md).

Open a work item's **Dependencies** section to link predecessors, successors, or external deliverables, and choose **Lines** on the Team PI board to see delivery flow. Draw a link from a card's anchor, track outside deliverables in the **External dependencies** lane, and review `Order` and `Cross-team` issues in **Plan checks**. Feature pages list child dependencies under **Linked → Dependencies**. See the [F010 feature brief](docs/features/010-dependencies-delivery-flow.md).

Open **PI → Team PI brief** (`/pi-brief`) to review the selected Team's PI plan on one page. Record PI objectives, anonymous confidence votes, and ROAM risks there. The Features, capacity, and dependency cards update from the live plan. Feature pages list related objectives and risks under **Linked**. See the [F011 feature brief](docs/features/011-team-pi-brief.md).

Open **Sprint → Team backlog** (`/backlog`) to prioritize and schedule Stories and Bugs for the selected Team and PI. Select a linked Feature to open its details. Use the Work items lookup for search and filters. Drag rows using their handles, use keyboard reordering, or select destinations and Move up / Move down from the row menu. Click a title to edit the item or use **+ Work item** to create an unscheduled item for the selected Team. Ended Sprint sections appear while they contain unfinished work and permit moves out of the Sprint. See the [F008 feature brief](docs/features/008-team-backlog.md).

Open **Profile → Glossary** (`/glossary`) to search 311 terms and 23 aliases by name, abbreviation, older name, or definition. Filter by topic, source, or status. **Copy link to this term** shares a specific entry, such as `/glossary#normalized-velocity`. The 13 formulas use locally bundled KaTeX (`katex`) styles and fonts and work offline.

In **Projects & features** and **Capacity Planner**, hover over, focus, or tap a dotted label for a definition. Press **Tab** to reach **Open in Glossary** or **Escape** to dismiss the card. Destinations marked **Future** are unavailable.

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

For an isolated development experiment, set both database and backup paths. `npm run db:seed` is optional: it creates the database there and fills it with mock data, including work items. It refuses to run when either path is unset or a database already exists, so delete the sandbox directory to start again.

```powershell
$env:AZUSA_DB_DIR = '.azusa/sandbox/db'
$env:AZUSA_BACKUP_DIR = '.azusa/sandbox/backups'
npm run db:seed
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

Vitest uses temporary database/backup defaults and reusable fixtures. Playwright builds the app in `.next-playwright` and starts it on `127.0.0.1:3100` with freshly seeded `.azusa/test-playwright/` storage. Two startup-failure scenarios use a separate development server on `127.0.0.1:3101` with `.next-playwright-faults` output and `.azusa/test-playwright-faults/` storage. Both ports must be free. Run browser suites sequentially; bootstrap tolerates a previous force-killed test server's stale lock for up to 15 seconds. Visual tests check shell fidelity; E2E tests cover keyboard interaction, local time, persistence, errors, sibling restore, external-request isolation, and Axe accessibility. Documentation tests check files, README links, release metadata, and roadmap coverage without opening a database.

For a production-mode local run, use `npm run build` followed by `npm run start` with the development server stopped.

## Documentation

- [Repository map](docs/REPO_MAP.md) for code entry points and common change paths.
- [Feature roadmap](docs/feature-roadmap.md), [feature briefs](docs/features/), and [specifications](specs/) for scope, implementation plans, and verification records.
- [Architecture overview](docs/architecture/overview.md), [domain model](docs/architecture/domain-model.md), [data dictionary](docs/architecture/data-dictionary.md), and [architecture decisions](docs/architecture/decisions/).
- [Design handoffs](docs/handoffs/) for prototypes, design notes, and assets.
- [Database and recovery runbook](docs/operations/database-and-recovery.md) and [changelog](CHANGELOG.md).

## Development workflow

Follow the [feature development workflow](docs/feature-roadmap.md#sdd-workflow) and the [project constitution](.specify/memory/constitution.md). Use the [Spec Kit templates](.specify/templates/) and [agent prompts](scripts/prompts/) for each step.

## License

Azusa is available under the [PolyForm Noncommercial License 1.0.0](LICENSE).
