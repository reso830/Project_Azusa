import { randomUUID } from 'node:crypto';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { applySampleCatalog } from '@/application/categories/category-service';
import { createLocation } from '@/application/organization/calendar-reference-service';
import {
  createIteration,
  createPi,
} from '@/application/organization/cadence-service';
import {
  createMember,
  createTeam,
  createTrain,
} from '@/application/organization/organization-service';
import {
  createFeature,
  createProject,
} from '@/application/registry/registry-service';
import { updateTeamDefaults } from '@/application/settings/team-defaults-service';
import { createWorkItem } from '@/application/work-items/work-item-service';

export const briefClock = { today: '2027-01-04' };

function day(offset: number) {
  const date = new Date('2027-01-04T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

/** An ART of its own: two Teams, a PI from 2027-01-04 and the PI after it. */
export async function createBriefFixture(
  db: PgliteDatabase,
  { sprintCount = 3, velocity = 1 as number | null, fteFactor = 1 } = {},
) {
  const suffix = randomUUID().slice(0, 6);
  const train = await createTrain(db, { name: 'ART ' + suffix });
  const team = await createTeam(db, { trainId: train.id, name: 'Palawan' });
  const otherTeam = await createTeam(db, { trainId: train.id, name: 'Bohol' });
  if (velocity !== null)
    await updateTeamDefaults(db, {
      teamId: team.id,
      seedNormalizedVelocity: velocity,
    });
  const location = await createLocation(db, {
    code: suffix.toUpperCase(),
    name: 'Location ' + suffix,
    countryCode: 'PH',
    timeZone: 'Asia/Manila',
    calendarSource: 'manual',
  });
  const member = (teamId: string, fullName: string, initials: string) =>
    createMember(
      db,
      {
        teamId,
        locationId: location.id,
        fullName,
        initials,
        role: 'Team member',
        fteFactor,
      },
      briefClock,
    );
  const owner = await member(team.id, 'Ben Cruz', 'BC');
  const outsider = await member(otherTeam.id, 'Kim Novak', 'KN');
  const { categories } = await applySampleCatalog(db, { trainId: train.id });
  const length = sprintCount * 14;
  const pi = await createPi(db, {
    trainId: train.id,
    name: 'PI-2027.1',
    startDate: day(0),
    endDate: day(length - 3),
  });
  const nextPi = await createPi(db, {
    trainId: train.id,
    name: 'PI-2027.2',
    startDate: day(length),
    endDate: day(length + 25),
  });
  const sprint = (piId: string, name: string, start: number, kind: string) =>
    createIteration(db, piId, {
      name,
      kind,
      startDate: day(start),
      endDate: day(start + 11),
    });
  const sprints: Awaited<ReturnType<typeof sprint>>[] = [];
  for (let i = 0; i < sprintCount; i++)
    sprints.push(
      await sprint(
        pi.id,
        'Sprint ' + (i + 1),
        i * 14,
        i === sprintCount - 1 ? 'ip' : 'development',
      ),
    );
  const nextSprint = await sprint(nextPi.id, 'Next 1', length, 'development');
  const project = await createProject(db, {
    trainId: train.id,
    name: 'Checkout',
    color: '#4A7FD4',
  });
  const feature = (name: string, owningTeamId = team.id, piId = pi.id) =>
    createFeature(db, {
      projectId: project.id,
      owningTeamId,
      piId,
      name,
      colorToken: 'sky',
    });
  const category = (name: string) =>
    categories.find((row) => row.name === name)!.id;
  const work = (title: string, fields: object = {}, teamId = team.id) =>
    createWorkItem(
      db,
      {
        projectId: project.id,
        teamId,
        categoryId: category('Feature development'),
        title,
        ...fields,
      },
      briefClock,
    );
  return {
    train,
    team,
    otherTeam,
    owner,
    outsider,
    pi,
    nextPi,
    sprints: sprints as [
      (typeof sprints)[number],
      (typeof sprints)[number],
      ...typeof sprints,
    ],
    nextSprint,
    project,
    feature,
    category,
    work,
    scope: { teamId: team.id, piId: pi.id },
  };
}
export type BriefFixture = Awaited<ReturnType<typeof createBriefFixture>>;
