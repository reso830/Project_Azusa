import { migrate } from 'drizzle-orm/pglite/migrator';
import { eq, sql } from 'drizzle-orm';
import { readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import {
  appMetadata,
  iterations,
  meetings,
  pis,
  sprintCeremonies,
  teamPiCapacityReviews,
  teams,
} from './schema';
import { computeTeamIterationSchedule } from '../domain/organization/cadence';
import { AppMetadataEntrySchema } from '../domain/health/schemas';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { resolveActor } from '../domain/audit/actor';
import { seedReferenceData } from './seed';
import { APP_VERSION } from './version';
export async function readLatestMigrationTag(
  folder = path.resolve('src/persistence/migrations'),
): Promise<string | undefined> {
  const journal: { entries: { tag: string }[] } = JSON.parse(
    await readFile(path.join(folder, 'meta', '_journal.json'), 'utf8'),
  );
  return journal.entries.at(-1)?.tag;
}

const reviewSeedKey = 'f020.capacity_review_seed';

async function seedCapacityReviews(db: PgliteDatabase, actor: string) {
  await db.transaction(async (tx) => {
    const [checkpoint] = await tx
      .select({ key: appMetadata.key })
      .from(appMetadata)
      .where(eq(appMetadata.key, reviewSeedKey));
    if (checkpoint) return;

    const ceremonyPairs = await tx
      .selectDistinct({
        teamId: sprintCeremonies.teamId,
        piId: iterations.piId,
      })
      .from(sprintCeremonies)
      .innerJoin(iterations, eq(sprintCeremonies.iterationId, iterations.id));
    const meetingDays = await tx
      .selectDistinct({
        teamId: meetings.teamId,
        date: meetings.date,
      })
      .from(meetings);
    const pairs = new Map(
      ceremonyPairs.map((pair) => [
        JSON.stringify([pair.teamId, pair.piId]),
        pair,
      ]),
    );
    if (meetingDays.length > 0) {
      const schedules = await tx
        .select({
          iteration: {
            id: iterations.id,
            piId: iterations.piId,
            name: iterations.name,
            kind: iterations.kind,
            startDate: iterations.startDate,
            endDate: iterations.endDate,
          },
          teamId: teams.id,
          offset: teams.sprintOffsetWorkdays,
        })
        .from(iterations)
        .innerJoin(pis, eq(iterations.piId, pis.id))
        .innerJoin(teams, eq(pis.trainId, teams.trainId));
      const datesByTeam = new Map<string, string[]>();
      for (const { teamId, date } of meetingDays) {
        const dates = datesByTeam.get(teamId) ?? [];
        dates.push(date);
        datesByTeam.set(teamId, dates);
      }
      for (const { iteration, teamId, offset } of schedules) {
        const dates = datesByTeam.get(teamId);
        if (!dates) continue;
        const schedule = computeTeamIterationSchedule(
          iteration,
          teamId,
          offset,
        );
        if (
          dates.some(
            (date) =>
              schedule.scheduledStartDate <= date &&
              date <= schedule.scheduledEndDate,
          )
        ) {
          const { piId } = iteration;
          pairs.set(JSON.stringify([teamId, piId]), { teamId, piId });
        }
      }
    }

    let seededCount = 0;
    if (pairs.size > 0) {
      const rows = await tx
        .insert(teamPiCapacityReviews)
        .values(
          [...pairs.values()].map((pair) => ({
            ...pair,
            reviewKind: 'post_fte_general_work' as const,
            createdBy: actor,
            updatedBy: actor,
          })),
        )
        .onConflictDoNothing()
        .returning({ id: teamPiCapacityReviews.id });
      seededCount = rows.length;
    }
    const entry = AppMetadataEntrySchema.parse({
      key: reviewSeedKey,
      value: { seededAt: new Date().toISOString(), seededCount },
    });
    await tx
      .insert(appMetadata)
      .values({ ...entry, createdBy: actor, updatedBy: actor });
  });
}

export async function runMigrations({
  db,
  dbDir,
  migrationsFolder = path.resolve('src/persistence/migrations'),
  actor,
  today,
}: {
  db: PgliteDatabase;
  dbDir: string;
  migrationsFolder?: string;
  actor?: string;
  today?: string;
}) {
  const marker = path.join(dbDir, '.azusa-last-healthy.json');
  await rm(marker, { force: true });
  await migrate(db, { migrationsFolder });
  const now = new Date().toISOString();
  const entry = AppMetadataEntrySchema.parse({
    key: 'foundation.init',
    value: {
      schemaVersion: '0000_foundation_init',
      appVersion: APP_VERSION,
      initializedAt: now,
    },
  });
  const existing = await db
    .select()
    .from(appMetadata)
    .where(eq(appMetadata.key, entry.key));
  if (!existing.length)
    await db.insert(appMetadata).values({
      ...entry,
      createdBy: resolveActor(actor),
      updatedBy: resolveActor(actor),
    });
  // A caller can supply a migration folder containing only the F001 baseline.
  const { rows } = await db.execute<{
    hasLocations: boolean;
    hasCapacityReviews: boolean;
  }>(sql`
    select to_regclass('public.locations') is not null as "hasLocations",
           to_regclass('public.team_pi_capacity_reviews') is not null as "hasCapacityReviews"
  `);
  if (rows[0]?.hasLocations) await seedReferenceData(db, { actor, today });
  if (rows[0]?.hasCapacityReviews)
    await seedCapacityReviews(db, resolveActor(actor));
  await writeFile(
    marker,
    JSON.stringify({
      verifiedAt: new Date().toISOString(),
      latestMigrationTag: await readLatestMigrationTag(migrationsFolder),
      appVersion: APP_VERSION,
    }),
  );
}
