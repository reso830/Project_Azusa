import { buffers, featureComments, pis, teams } from '@/persistence/schema';
import { and, eq } from 'drizzle-orm';
import { readTeamPiBoard } from '@/application/pi-board/pi-board-service';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { expect, it } from 'vitest';
import {
  getWorkItemDetail,
  listWorkItems,
} from '@/application/work-items/work-item-service';
import { getTeamPiBrief } from '@/application/pi-brief/pi-brief-read-service';
import { seedMockData } from '../../scripts/db/mock-data';

// A Sunday: the week must still start on the preceding Monday.
it('seeds work items in every layout and key state', async () => {
  const client = new PGlite();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
    expect(await seedMockData(db, '2027-01-03')).toEqual({ workItems: 47 });

    expect(await db.$count(buffers)).toBe(3);
    expect(await db.$count(featureComments)).toBe(1);

    const [kestrel] = await db
      .select()
      .from(teams)
      .where(eq(teams.name, 'Kestrel'));
    const [pi] = await db
      .select()
      .from(pis)
      .where(and(eq(pis.trainId, kestrel!.trainId), eq(pis.name, 'PI 1')));
    const board = (view: 'stories' | 'features') =>
      readTeamPiBoard(
        db,
        { teamId: kestrel!.id, piId: pi!.id, view },
        { today: '2027-01-03' },
      );
    const stories = await board('stories');
    expect(stories.planChecks.map((c) => c.kind)).toEqual(
      expect.arrayContaining(['order', 'cross_team']),
    );
    expect(
      stories.externalTrackers
        .map((t) => [t.direction, t.consumingWorkItems.length])
        .sort(),
    ).toEqual([
      ['predecessor', 2],
      ['successor', 1],
    ]);
    const brief = await getTeamPiBrief(
      db,
      { teamId: kestrel!.id, piId: pi!.id },
      { today: '2027-01-03' },
    );
    expect(brief.objectives).toMatchObject({
      committedBvTotal: 31,
      uncommittedBvTotal: 9,
    });
    expect(
      new Set(brief.objectives.items.map((o) => o.features.length)),
    ).toEqual(new Set([0, 1, 2]));
    expect(brief.confidenceVote).toMatchObject({
      current: { voteCount: 8, average: 3.9 },
      historyCount: 1,
    });
    expect(
      brief.confidenceVote.comments.map((comment) => comment.score),
    ).toEqual([3, null]);
    expect(
      brief.risks.items.map((r) => [r.riskKey, r.roamStatus, r.outcome]),
    ).toEqual([
      ['R-01', 'unroamed', null],
      ['R-02', 'owned', null],
      ['R-03', 'mitigated', 'avoided'],
      ['R-04', 'accepted', 'happened'],
      ['R-05', 'resolved', null],
    ]);
    expect(
      new Set(
        brief.risks.items.flatMap((r) => r.links.map((l) => l.targetType)),
      ).size,
    ).toBe(5);
    expect(brief.risks.items.every((r) => r.history.length > 0)).toBe(true);
    expect(
      new Set(
        brief.dependencies.items
          .filter((d) => d.kind === 'external')
          .map((d) => d.direction),
      ),
    ).toEqual(new Set(['in', 'out']));
    expect(
      stories.crossTeamMirrors.some(
        (m) => m.sourceTrainId !== kestrel!.trainId,
      ),
    ).toBe(true);
    expect(
      stories.dependencyLines.filter((l) => l.style === 'same_feature'),
    ).toHaveLength(2);
    expect(
      stories.dependencyLines
        .filter((l) => l.fromNodeType === 'cross_team_mirror')
        .map((l) => l.timingStatus),
    ).toEqual(expect.arrayContaining(['on_time', 'same_sprint', 'late']));
    expect(stories.sprints.every(({ forecastSp }) => forecastSp !== null)).toBe(
      true,
    );
    expect(stories.planChecks.some(({ kind }) => kind === 'load')).toBe(true);
    expect((await board('features')).unscheduledFeatureCount).toBe(1);
    const { items } = await listWorkItems(db, { includeRemoved: true });
    expect(new Set(items.map(({ layout }) => layout))).toEqual(
      new Set(['full_story', 'light_story', 'bug']),
    );
    expect(items.filter(({ isRemoved }) => isRemoved)).toHaveLength(2);
    expect(items.filter(({ isBlocked }) => isBlocked)).toHaveLength(2);
    expect(items.filter(({ state }) => state?.slug === 'closed')).toHaveLength(
      1,
    );

    const detail = (title: string) =>
      getWorkItemDetail(db, items.find((item) => item.title === title)!.id);
    const story = await detail('Preselect the default saved card at checkout');
    expect(
      story.comments.map(({ authorDisplayName }) => authorDisplayName),
    ).toEqual(expect.arrayContaining(['Pat Okafor', 'Lee Tanaka']));
    expect(
      story.pickerOptions.sprints.find(({ id }) => id === story.sprintId),
    ).toMatchObject({ startDate: '2026-12-28', endDate: '2027-01-08' });
    const closed = await detail('List saved cards in the customer profile');
    const unfinished = await detail('Review saved-card expiry edge cases');
    expect(unfinished.sprintId).toBe(closed.sprintId);
    expect(unfinished.state?.slug).not.toBe('closed');
    const wallet = await detail('Show wallet buttons on the payment step');
    expect(wallet.warnings.map(({ code }) => code)).toEqual([
      'featurePiMismatch',
      'targetAfterMilestone',
    ]);
  } finally {
    await client.close();
  }
}, 120_000);
