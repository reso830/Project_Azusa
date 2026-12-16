import { access } from 'node:fs/promises';
import path from 'node:path';
import { closeDbContext, getDbContext } from '../../src/persistence/client';
import { seedMockData } from './mock-data';

async function main() {
  try {
    const { AZUSA_DB_DIR: dbDir, AZUSA_BACKUP_DIR: backupDir } = process.env;
    // Both are required: mock snapshots must not rotate out real backups.
    if (!dbDir || !backupDir)
      throw new Error(
        'Set AZUSA_DB_DIR and AZUSA_BACKUP_DIR to a throwaway location first.',
      );
    const exists = await access(path.join(dbDir, 'PG_VERSION')).then(
      () => true,
      () => false,
    );
    if (exists)
      throw new Error(
        `A database already exists at ${path.resolve(dbDir)}. Use a new directory, or delete this one if it only holds mock data.`,
      );
    const ctx = await getDbContext({ dbDir, backupDir });
    const { workItems } = await seedMockData(ctx.db);
    console.log(JSON.stringify({ ok: true, dbDir: ctx.dbDir, workItems }));
  } catch (error) {
    console.error(
      JSON.stringify({
        ok: false,
        message: error instanceof Error ? error.message : String(error),
      }),
    );
    process.exitCode = 1;
  } finally {
    await closeDbContext();
  }
}
void main();
