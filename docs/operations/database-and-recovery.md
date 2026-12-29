# Database and recovery runbook

F011 / 0.14.0. Run commands from the repository root. Defaults are active `.azusa/data/db` and backups `.azusa/data/backups`. Substitute configured `AZUSA_DB_DIR` / `AZUSA_BACKUP_DIR` paths consistently. Keep database, backups, and sibling restore targets disjoint. [Architecture](../architecture/overview.md) explains startup. The [dictionary](../architecture/data-dictionary.md) describes files and fields.

## Initialize and migrate

1. Install the supported runtime/dependencies from [README](../../README.md).
2. Stop Azusa (Ctrl+C in its server terminal) and any other command using the active cluster.
3. Run `npm run db:migrate`. A fresh cluster is created, explicit migrations applied, `foundation.init` inserted, and `.azusa-last-healthy.json` written. The command returns JSON `{ "ok": true, "dbDir": "..." }`; failures use stderr and exit 1.
4. Run `npm run dev`, open `http://127.0.0.1:3000`, and open **Settings → Backup and data**. That page shows database health, snapshot history, and the CLI commands for recovery. Database initialization also occurs on the first database-backed request if not run explicitly.

`0001_organization_cadence.sql` adds the organization and calendar tables. `0002_work_categories_allocation.sql` adds ART categories and Team/PI allocation overrides. `0003_capacity_engine_planner.sql` adds Team capacity settings, `overhead_deductions`, and `team_pi_velocity_overrides`. It defaults the deduction mode to `fixed_days`, leaves seed velocity unset, and snaps legacy workdays to half-hour increments within 1.0–24.0 hours, rounding ties up.

`0004_team_calendar_availability.sql` adds holiday override links, suppressions, planned overtime, ceremonies, meetings, attendees, and milestones. It preserves `absences.extra_hours` and its legacy values. Backups and restores include operational calendar records along with organization, allocation, and capacity data.

`0005_settings_m0_alignment.sql` adds Team defaults and capacity review flags, backfills explicit PI allocations, changes `fixed_days` to `fixed_hours` without rescaling stored hours, and preserves existing overtime as `planned`. Live capacity can recalculate on upgrade. Review flagged Team/PI pairs in Capacity Planner.

`0006_sprint_archive.sql` adds Sprint archival status with an `active` default for existing records. Archived Sprints retain their dates and related records.

`0007_preferences.sql` adds `member_preferences`. Upgraded clusters retain Member identity and organization data. The first Preferences visit prompts the operator to choose a Member and records that choice in `app_metadata.local_operator_member_id`.

`0008_project_feature_registry.sql` adds the four Project & Feature Registry tables and preserves existing data. Backups and restores include Projects, Features, the per-ART Feature key counters, and every High-Level Estimate revision.

`0009_work_item_management.sql` adds Work Item Management to a cluster at `0008`. It preserves existing data, seeds the shared State library and both workflows per ART, and assigns workflows to existing development categories. Physical snapshots include Stories, Bugs, checklists and templates, Tags, discussion, transitions, Team changes, and the global Work Item Key counter. Restoring an older snapshot resumes key allocation from that snapshot's counter.

`0010_allow_unassigned_sprint_work_items.sql` lets Stories and Bugs be scheduled before an Owner is assigned. The migration updates the scheduling constraint and preserves existing rows.

`0011_team_backlog_ranking.sql` adds Team-scoped `work_items.backlog_rank`, backfills existing items deterministically, and creates unique Team/rank and active-read indexes. Existing identities, scheduling, estimates, History, and audit/version fields are retained. The usual verified-cluster pre-migration snapshot protects the upgrade. Physical backups and restores include persisted ranks. Restoring a pre-0011 snapshot and then migrating initializes the order using that snapshot's creation dates and work-item keys.

[Migration 0012](../../src/persistence/migrations/0012_team_pi_board_allocation.sql) upgrades an 0011 cluster by adding six empty tables. Physical backups taken after migration include board instances, placements, lane heights, Buffers, Feature comments, and history. After restoring to a sibling directory, check the latest migration tag and reopen a populated Team and PI to verify saved layouts and Buffer totals. Upgrading a pre-0012 backup cannot recover board data created after that backup.

[Migration 0013](../../src/persistence/migrations/0013_optional_buffer_holder.sql) allows unassigned Buffers. Existing holders remain assigned and the Member foreign key still restricts deletion. Migrate restored 0012 backups before creating unassigned Buffers.

[Migration 0014](../../src/persistence/migrations/0014_dependencies_delivery_flow.sql) upgrades an 0013 cluster by adding three empty dependency tables and widening the board placement subject check. Existing work items and placements are unchanged. Physical backups taken after migration include internal links, external dependencies, their links, and tracker and mirror placements. After restoring to a sibling directory, check the latest migration tag and open a Team PI board with dependencies to confirm lines and trackers. External dependencies block deletion of their ART or Landing Sprint until they are deleted or moved.

[Migration 0015](../../src/persistence/migrations/0015_team_pi_brief.sql) upgrades an 0014 cluster by adding eight empty PI brief tables and three columns on `external_dependencies`. Existing external dependencies become incoming, and any Landing Sprint already set is marked manual so it stays in place. Past arrival times are not backfilled. Physical backups taken after migration include objectives, votes, comments, and risks. After restoring to a sibling directory, check the latest migration tag and open `/pi-brief` for a populated Team and PI. ARTs, Teams, and PIs with brief records cannot be deleted, and neither can Sprints that a risk uses.

After SQL migration, `runMigrations()` seeds default Locations and Absence Types and fills missing holiday years. For the F005 palette, it updates only colours that still match the previous seeded values. Category catalogs start empty. Fresh clusters record `APP_VERSION` in `foundation.init`. Upgrades retain the original row and its `0000_foundation_init` label. Successful migration and restore stamp the running version (`0.14.0`) in `.azusa-last-healthy.json`.

For schema work, edit `src/persistence/schema/`, run `npx drizzle-kit generate --name <description>`, review the generated SQL plus journal/snapshot, and test fresh/upgrade paths before applying to valued data. Commit generation metadata with SQL; do not hand-edit migration timestamps or discard the baseline snapshot. The low-level runner does not arrange ownership or backups: use `db:migrate` for operational migration.

## Ownership and startup backups

Configured database paths are canonicalized through the nearest existing ancestor before deriving lock and owner paths, so directory symlinks/junctions share ownership with their real target even before a new database is created. The active sentinel is `<parent(dir)>/<basename(dir)>.azusa-lock` for that canonical directory; `proper-lockfile` creates its empty `.lock/` directory. Its stale threshold is **10 seconds**, heartbeat **2 seconds**, and every holder waits **2100 ms (> 2000 ms)** after acquisition before touching database contents. Ownership diagnostics in `<dir>.azusa-owner.json` are optional and can be stale. Never put metadata inside `.lock/`, or remove a live process's lock to bypass contention.

`db:migrate`, `db:backup`, and active overwrite need exclusive active ownership. Contention exits 1 with **“Database is currently locked. Stop the running Azusa server before running this command.”** Stop the holder first. Following a crash, allow the stale interval to expire; an immediate production command may still refuse. Browser-test bootstrap alone retries this contention for up to 15 seconds.

At startup, while holding ownership:

1. Recover an interrupted journaled promotion and reject invalid cluster/version state.
2. With no `PG_VERSION`, report `skipped_cold_start`; there is no cluster to snapshot.
3. With an existing cluster and an absent or invalid healthy marker, report `skipped_unverified`. This takes precedence over pending migrations and skips snapshot creation and pruning. Preserve the folder while diagnosing the unverified state.
4. With a verified cluster, create an automatic snapshot before any pending migrations, including when one already exists that day. With no pending migrations, snapshot on the first startup of the server-local day and report `skipped_daily_exists` on subsequent starts. The snapshot is copied, hashed, verified, and published before PGlite opens. Failure halts startup at the `backup` stage.
5. Rewrite the healthy marker after successful migration and seeding. Keep the ten newest completed automatic snapshots by manifest `createdAt` and preserve every manual backup. The unverified path skips pruning. Failed migrations leave earlier recovery points in place.

New automatic snapshots use local `backup-YYYYMMDD-HHMM-auto` names, with a collision suffix when needed. Legacy `-startup` snapshots use manifest `createdAt` converted to the server's local date. For example, a snapshot at `16:30Z` on December 4 counts as December 5 on a UTC+8 server.

`/api/health` exposes the current decision as `backup.startupBackupTrigger`. **Settings → Backup and data** explains that decision separately from its snapshot list. The replace-active command on that page uses the configured database path.

Snapshot creation ignores incomplete entries in summaries and removes `.tmp-*` entries older than one hour when making another snapshot. Windows snapshot/restore directory renames retry transient sharing/permission errors up to five attempts (1.5 seconds total delay), retaining lock checks. Persistent errors still fail.

## Manual backup

Stop the server, then run:

```powershell
npm run db:backup
```

Save the returned `backupId`/`backupPath`, `filesCopied`, and `createdAt`. This makes a `-manual` snapshot under the configured backup root, hashes both source/copy, and does not open PGlite or mutate source files. Manual snapshots are not pruned by startup retention. For an important recovery point, copy the completed snapshot directory with its manifest to separate storage under your own retention policy.

## Verify by sibling restore

This can run while Azusa holds the active lock because the target has its own sentinel. Choose an absent or empty target outside the active directory, backup root, and source snapshot:

```powershell
npm run db:restore -- --from latest
npm run db:restore -- --from latest --to .azusa/data/verify-restore
```

These are alternative commands; do not repeat the second against an already populated target. `--from` accepts `latest`, a backup ID, or snapshot directory path. `latest` selects the newest completed entry by manifest time; choose an explicit known backup ID when needed. Without `--to`, the target is `.azusa/data/restored-<timestamp>` beside the configured active cluster.

Restore verifies source version/manifest/SHA-256 list, copies into `.restore-tmp-<uuid>`, verifies staging, then opens staging to validate `foundation.init`, all metadata payloads, UUIDv4 IDs, and audit fields. It returns `ok`, `backupId`, `restoredTo`, `recordCount`, and `foundationRecordId`. Inspect those values and the intended records before promotion. The source backup and running active cluster stay unchanged. A sibling restore does not switch the running server to the restored directory.

To verify Preferences, pick a snapshot taken after linking a Member and saving choices. Run `npm run db:restore -- --from <backup-id> --to .azusa/data/verify-f021` with a fresh sibling target. In a separate shell, start Azusa with `AZUSA_DB_DIR` set to the returned `restoredTo` path and `AZUSA_BACKUP_DIR` set to a separate verification backup directory. Use a free port if the active instance is running. Check `/api/health`, then check `/api/preferences` for the expected `activeMember.id` and saved preferences. Stop the verification instance when finished.

## Recoverable active replacement

1. Select and, preferably, test a known backup by sibling restore.
2. Stop the server and other active-database commands. Confirm the configured active/backup paths and identify the backup ID to use.
3. For default paths, replace `<backup-id>` with the selected, verified recovery snapshot ID and run:

```powershell
npm run db:restore -- --from <backup-id> --to .azusa/data/db --force-overwrite-active
```

4. Capture `replacedDbPreserved` from the result. The old active cluster remains intact at `db-replaced-<timestamp>-<uuid>` beside the active directory.
5. Restart Azusa and verify health, migrations, and expected diagnostic/business records as applicable. Keep the preserved predecessor until recovery is accepted.

Choose the recovery ID deliberately rather than using `latest` for active replacement. The newest automatic snapshot may contain the same problem state as the active database you are replacing.

Active replacement without `--force-overwrite-active` is refused. Source/backup overlaps and ancestor/descendant overlaps with the active cluster are refused; nonempty sibling targets are refused. Paths are canonicalized for comparison (case-insensitive on Windows) while preserving actual path casing.

Promotion writes parent `.azusa-promote-journal.json`, moves old active to its preserved path, moves verified staging into active, validates again, then removes the journal. Handled failure/lock loss rolls back the predecessor and cleans staging. If interrupted, the next startup validates journal paths and clusters: a healthy promoted cluster is kept with predecessor preserved; an invalid/missing active cluster is replaced from a valid preserved predecessor. Failed recovery remains an error instead of creating a fresh database. Preserve journal/cluster directories for investigation if recovery cannot finish.

## Retention, disk usage, and cleanup

During F001 verification the baseline PGlite cluster was measured at roughly **40 MB per snapshot**, so ten automatic snapshots occupy around **400 MB** before data growth. This is disk storage, not a measured startup RAM requirement. Manual backups, active data, sibling restores, and preserved predecessors add storage separately. Failed starts may temporarily leave more than ten snapshots because pruning is deferred.

After recovery is accepted, stop relevant processes, inspect exact absolute paths, confirm they are not active/source/backup paths needed for recovery, and manually remove only the chosen obsolete sibling restore or `db-replaced-*` directory. Preserve another known recovery point first when data matters. Manual backup deletion is also an operator decision; keep each retained snapshot's cluster and manifest together. Do not clean a pending promotion's journal or referenced directories blindly. Abandoned unreferenced restore staging after a force-kill may need manual inspection/cleanup; it has no general automatic retention policy.

## Troubleshooting the error banner

| Stage/symptom                                     | Action                                                                                                                                                                                                           |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `init`: lock held                                 | Stop the actual holder and retry; allow a crashed holder's stale interval. Owner JSON is only a hint.                                                                                                            |
| `init`: lock lost / client closed                 | Stop processes, verify exclusive access and filesystem permissions, restart. Cached lock-loss errors intentionally take precedence over secondary query errors.                                                  |
| `init`: invalid version/corrupt cluster           | Preserve the cluster; verify a known backup by sibling restore before active recovery. Never silently reinitialize valued data.                                                                                  |
| `backup`: copy/hash/rename/prune/recovery failure | Check free disk, permissions, directory overlaps, source/manifest integrity, and journal state. Persistent Windows sharing failures require stopping the holder; bounded retries do not bypass it.               |
| `migration`                                       | Preserve data/backups, inspect the failing SQL/journal/snapshot and test an upgrade on an isolated copy. Correct migration failure before retrying; do not prune recovery points manually to make startup green. |
| `query`: malformed metadata/read failure          | Inspect the reported database/migration metadata and payloads; preserve evidence and recover known valid data if needed.                                                                                         |

Use `GET /api/health` for structured status/errors and `POST /api/health/check` for a deliberate diagnostic write. Healthy health reads return 200; health failures return 503; valid diagnostic writes return 201. Restart after correcting a cached startup failure. Test fault injection belongs only to the isolated non-production harness and is not a recovery mechanism.
