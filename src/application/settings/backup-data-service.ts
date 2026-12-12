import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { listCompletedBackups } from '../../persistence/backup';
import { APP_VERSION } from '../../persistence/version';
import { getFoundationHealth } from '../health/health-service';

type HealthOptions = Parameters<typeof getFoundationHealth>[0];

const cliCommands = {
  backup: 'npm run db:backup',
  verifyRestore: 'npm run db:restore -- --from latest',
};

export async function getBackupAndDataView(options?: HealthOptions) {
  const health = await getFoundationHealth(options);
  const backups = await listCompletedBackups(health.backup.backupDir);
  const error = health.errors[0];
  const automaticCount = backups.filter(
    ({ kind }) => kind === 'automatic',
  ).length;
  return {
    database: {
      status:
        health.status === 'healthy'
          ? ('healthy' as const)
          : ('problem_found' as const),
      location: health.database.dbDir,
      schemaVersion: health.migrations.latestTag,
      lastCheckedAt: health.checkedAt,
      issue: error?.message ?? null,
      nextSteps: error?.recoveryHint ?? null,
    },
    backupDirectory: health.backup.backupDir,
    startupBackupTrigger: health.backup.startupBackupTrigger ?? null,
    backups,
    retention: {
      maxAutomatic: health.backup.retentionLimit,
      automaticCount,
      manualCount: backups.length - automaticCount,
    },
    cliCommands: {
      ...cliCommands,
      activeRestore: `npm run db:restore -- --from <backup-id> --to "${health.database.dbDir}" --force-overwrite-active`,
    },
  };
}

async function readBuildId() {
  const buildIdPath = path.join(
    process.env.AZUSA_NEXT_DIST_DIR || '.next',
    'BUILD_ID',
  );
  try {
    return (await readFile(buildIdPath, 'utf8')).trim() || 'development';
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return 'development';
    throw error;
  }
}

export async function getAboutMetadata(options?: HealthOptions) {
  const [view, buildId] = await Promise.all([
    getBackupAndDataView(options),
    readBuildId(),
  ]);
  const latest = view.backups[0];
  return {
    appVersion: APP_VERSION,
    buildId,
    tagline: 'SAFe planning for Scrum Masters',
    databasePath: view.database.location,
    lastBackup: latest
      ? {
          backupId: latest.backupId,
          kind: latest.kind,
          createdAt: latest.createdAt,
        }
      : null,
  };
}
