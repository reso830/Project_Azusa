import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { applySampleCatalog } from '@/application/categories/category-service';
import { createTrain } from '@/application/organization/organization-service';
import { requireRecord } from '@/application/organization/errors';
import { createFeature } from '@/application/registry/registry-service';
import {
  locations,
  members,
  memberTeamAssignments,
  milestones,
  projects,
  pis,
  iterations,
  teams,
} from '@/persistence/schema';

export const workItemToday = { today: '2027-01-20' };

export async function workItemFixture() {
  const client = new PGlite();
  const db = drizzle(client);
  try {
    await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
    const art = await createTrain(db, { name: 'Payments' });
    const otherArt = await createTrain(db, { name: 'Retail' });
    const [team, nextTeam, externalTeam] = await db
      .insert(teams)
      .values([
        { trainId: art.id, name: 'Core' },
        { trainId: art.id, name: 'Adjacent' },
        { trainId: otherArt.id, name: 'Retail' },
      ])
      .returning();
    if (!team || !nextTeam || !externalTeam)
      throw new Error('Expected fixture Teams.');
    const [project, nextProject, externalProject] = await db
      .insert(projects)
      .values([
        { trainId: art.id, name: 'Cards', color: '#123456' },
        { trainId: art.id, name: 'Accounts', color: '#123456' },
        { trainId: otherArt.id, name: 'Tills', color: '#123456' },
      ])
      .returning();
    if (!project || !nextProject || !externalProject)
      throw new Error('Expected fixture Projects.');
    const [pi, nextPi] = await db
      .insert(pis)
      .values([
        {
          trainId: art.id,
          name: '27.1',
          startDate: '2027-01-18',
          endDate: '2027-02-12',
        },
        {
          trainId: art.id,
          name: '27.2',
          startDate: '2027-02-15',
          endDate: '2027-03-12',
        },
      ])
      .returning();
    if (!pi || !nextPi) throw new Error('Expected fixture PIs.');
    const sprint = requireRecord(
      await db
        .insert(iterations)
        .values({
          piId: pi.id,
          name: 'Sprint 1',
          startDate: '2027-01-18',
          endDate: '2027-01-29',
        })
        .returning(),
      'Sprint',
    );
    const location = requireRecord(
      await db
        .insert(locations)
        .values({
          name: 'Test location',
          code: 'PH',
          countryCode: 'PH',
          timeZone: 'Asia/Manila',
          calendarSource: 'manual',
        })
        .returning(),
      'Location',
    );
    const owner = requireRecord(
      await db
        .insert(members)
        .values({
          fullName: 'Avery Chen',
          initials: 'AC',
          role: 'SM',
          locationId: location.id,
        })
        .returning(),
      'Member',
    );
    await db
      .insert(memberTeamAssignments)
      .values({ memberId: owner.id, teamId: team.id, startDate: '2020-01-01' });
    const milestone = requireRecord(
      await db
        .insert(milestones)
        .values({
          teamId: team.id,
          name: 'Preview',
          date: '2027-01-22',
        })
        .returning(),
      'Milestone',
    );
    const feature = (
      await createFeature(db, {
        projectId: project.id,
        owningTeamId: team.id,
        piId: pi.id,
        name: 'Checkout',
        colorToken: 'sky',
      })
    ).id;
    const samples = await applySampleCatalog(
      db,
      { trainId: art.id },
      workItemToday,
    );
    const external = await applySampleCatalog(
      db,
      { trainId: otherArt.id },
      workItemToday,
    );
    const byRole = (
      catalog: typeof samples,
      semanticRole: 'feature' | 'standard' | 'maintenance_bugs' | null,
    ) =>
      requireRecord(
        catalog.categories.filter(
          (category) => category.semanticRole === semanticRole,
        ),
        'Category',
      ).id;
    const full = byRole(samples, 'feature');
    const light = byRole(samples, 'standard');
    const bug = byRole(samples, 'maintenance_bugs');
    return {
      db,
      client,
      art: art.id,
      otherArt: otherArt.id,
      team: team.id,
      nextTeam: nextTeam.id,
      externalTeam: externalTeam.id,
      project: project.id,
      nextProject: nextProject.id,
      externalProject: externalProject.id,
      pi: pi.id,
      nextPi: nextPi.id,
      sprint: sprint.id,
      owner: owner.id,
      milestone: milestone.id,
      feature,
      full,
      light,
      bug,
      overhead: byRole(samples, null),
      externalFull: byRole(external, 'feature'),
      externalLight: byRole(external, 'standard'),
      externalBug: byRole(external, 'maintenance_bugs'),
      storyInput: {
        projectId: project.id,
        teamId: team.id,
        categoryId: full,
        title: 'Checkout story',
      },
    };
  } catch (error) {
    await client.close();
    throw error;
  }
}
