import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import * as service from '@/application/preferences/preferences-service';
import {
  deleteMember,
  updateMember,
} from '@/application/organization/organization-service';
import {
  appMetadata,
  locations,
  memberPreferences,
  members,
  memberTeamAssignments,
  teams,
  trains,
} from '@/persistence/schema';

const memberId = crypto.randomUUID();
const otherMemberId = crypto.randomUUID();
const missingId = crypto.randomUUID();
const teamId = crypto.randomUUID();
const otherTeamId = crypto.randomUUID();
const trainId = crypto.randomUUID();
const locationId = crypto.randomUUID();
let client: PGlite;
let db: PgliteDatabase;

beforeAll(async () => {
  client = new PGlite();
  db = drizzle(client);
  await migrate(db, { migrationsFolder: 'src/persistence/migrations' });
  await db.insert(trains).values({ id: trainId, name: 'Payments' });
  await db.insert(teams).values([
    { id: teamId, trainId, name: 'Palawan' },
    { id: otherTeamId, trainId, name: 'Cebu' },
  ]);
  await db.insert(locations).values({
    id: locationId,
    name: 'Philippines',
    code: 'PH',
    countryCode: 'PH',
    timeZone: 'Asia/Manila',
    calendarSource: 'Philippines',
  });
}, 30000);

beforeEach(async () => {
  await db.delete(memberPreferences);
  await db.delete(appMetadata);
  await db.delete(memberTeamAssignments);
  await db.delete(members);
  await db.update(teams).set({ recordStatus: 'active' });
  await db.insert(members).values([
    {
      id: memberId,
      locationId,
      fullName: 'Sam Morales',
      initials: 'SM',
      role: 'SM',
      fteFactor: 0.75,
    },
    {
      id: otherMemberId,
      locationId,
      fullName: 'Alex Santos',
      initials: 'AS',
      role: 'PO',
    },
  ]);
});

afterAll(async () => {
  await client?.close();
});

it('returns active selectable Members in a read-only transaction without linking or initializing preferences', async () => {
  await db
    .update(members)
    .set({ recordStatus: 'archived' })
    .where(eq(members.id, otherMemberId));
  const state = await db.transaction((tx) => service.getPreferencesState(tx), {
    accessMode: 'read only',
  });
  expect(state).toEqual({
    status: 'unlinked',
    archivedMemberName: null,
    activeMember: null,
    teamDetails: null,
    preferences: null,
    selectableMembers: [
      {
        id: memberId,
        fullName: 'Sam Morales',
        nickname: '',
        initials: 'SM',
        avatarColor: '#2F62C8',
        role: 'SM',
        teamName: null,
        trainName: null,
      },
    ],
    supportedTimeZones: expect.arrayContaining(['UTC', 'Asia/Manila']),
  });
  expect(await db.select().from(appMetadata)).toEqual([]);
  expect(await db.select().from(memberPreferences)).toEqual([]);
});

it('guards binding, persists detected defaults once, and recovers from an archived operator', async () => {
  await expect(
    service.setLocalOperator(db, { memberId: missingId }),
  ).rejects.toMatchObject({ status: 404 });
  await db
    .update(members)
    .set({ recordStatus: 'archived' })
    .where(eq(members.id, memberId));
  await expect(
    service.setLocalOperator(db, { memberId }),
  ).rejects.toMatchObject({ status: 409 });
  await db
    .update(members)
    .set({ recordStatus: 'active' })
    .where(eq(members.id, memberId));
  const linked = await service.setLocalOperator(
    db,
    { memberId, detectedTimeZone: 'Asia/Calcutta' },
    { actor: 'test:operator' },
  );
  expect(linked).toMatchObject({
    status: 'active',
    preferences: {
      homeTimeZone: 'Asia/Kolkata',
      additionalTimeZones: [],
      weekStartsOn: 'monday',
      startupScreen: 'capacity',
      resolvedStartupHref: '/capacity',
      defaultTeamStatus: 'none',
    },
  });
  const metadata = await db.select().from(appMetadata);
  const preferences = await db.select().from(memberPreferences);
  expect(metadata).toEqual([
    expect.objectContaining({
      key: 'local_operator_member_id',
      value: { memberId },
      createdBy: 'test:operator',
    }),
  ]);
  expect(
    await service.setLocalOperator(db, {
      memberId,
      detectedTimeZone: 'Asia/Manila',
    }),
  ).toEqual(linked);
  expect(await db.select().from(appMetadata)).toEqual(metadata);
  await expect(
    service.setLocalOperator(db, { memberId: otherMemberId }),
  ).rejects.toMatchObject({ status: 409 });
  await db
    .update(members)
    .set({ recordStatus: 'archived' })
    .where(eq(members.id, memberId));
  expect(await service.getPreferencesState(db)).toMatchObject({
    status: 'archived_or_missing',
    archivedMemberName: 'Sam Morales',
    preferences: null,
  });
  expect(await db.select().from(memberPreferences)).toEqual(preferences);
  expect(
    await service.setLocalOperator(db, {
      memberId: otherMemberId,
      detectedTimeZone: '+05:30',
    }),
  ).toMatchObject({
    activeMember: { id: otherMemberId },
    preferences: { homeTimeZone: 'UTC' },
  });
  await service.unlinkLocalOperator(db, { memberId: otherMemberId });
  await db
    .update(members)
    .set({ recordStatus: 'active' })
    .where(eq(members.id, memberId));
  expect(
    await service.setLocalOperator(db, { memberId, detectedTimeZone: 'UTC' }),
  ).toMatchObject({ preferences: { homeTimeZone: 'Asia/Kolkata' } });
});

it('clears only the confirmed binding and rejects stale unlink, including concurrent binding attempts', async () => {
  const outcomes = await Promise.allSettled([
    service.setLocalOperator(db, { memberId }),
    service.setLocalOperator(db, { memberId: otherMemberId }),
  ]);
  expect(outcomes.filter(({ status }) => status === 'fulfilled')).toHaveLength(
    1,
  );
  expect(outcomes.find(({ status }) => status === 'rejected')).toMatchObject({
    reason: { status: 409 },
  });
  const winner = (await service.getPreferencesState(db)).activeMember!.id;
  const replacement = winner === memberId ? otherMemberId : memberId;
  const storedMember = await db
    .select()
    .from(members)
    .where(eq(members.id, winner));
  const storedPreferences = await db
    .select()
    .from(memberPreferences)
    .where(eq(memberPreferences.memberId, winner));
  const diagnostic = {
    key: 'diagnostic.last_check',
    value: {
      note: 'Keep this row',
      checkCount: 1,
      checkedAt: '2027-01-04T00:00:00Z',
    },
  };
  await db.insert(appMetadata).values(diagnostic);
  const unlinked = await service.unlinkLocalOperator(db, { memberId: winner });
  expect(unlinked.status).toBe('unlinked');
  expect(await service.unlinkLocalOperator(db, { memberId: winner })).toEqual(
    unlinked,
  );
  expect(await db.select().from(appMetadata)).toEqual([
    expect.objectContaining(diagnostic),
  ]);
  expect(await db.select().from(members).where(eq(members.id, winner))).toEqual(
    storedMember,
  );
  expect(
    await db
      .select()
      .from(memberPreferences)
      .where(eq(memberPreferences.memberId, winner)),
  ).toEqual(storedPreferences);
  await service.setLocalOperator(db, { memberId: replacement });
  await expect(
    service.unlinkLocalOperator(db, { memberId: winner }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await service.getPreferencesState(db)).activeMember?.id).toBe(
    replacement,
  );
});

it('updates identity fields only and reads live Team and Location details after a Settings transfer', async () => {
  const today = '2027-01-05';
  const effectiveDate = '2027-01-06';
  await db
    .insert(memberTeamAssignments)
    .values({ memberId, teamId, startDate: '2027-01-04' });
  const original = (
    await db.select().from(members).where(eq(members.id, memberId))
  )[0]!;
  const assignments = await db.select().from(memberTeamAssignments);
  expect(
    await service.setLocalOperator(db, { memberId }, { today }),
  ).toMatchObject({
    teamDetails: {
      role: 'Scrum Master',
      teamId,
      teamName: 'Palawan',
      trainId,
      trainName: 'Payments',
      locationCode: 'PH',
      locationName: 'Philippines',
    },
  });
  await expect(
    service.updateProfile(
      db,
      { memberId: otherMemberId, initials: 'AS' },
      { today },
    ),
  ).rejects.toMatchObject({ status: 409 });
  const changed = await service.updateProfile(
    db,
    {
      memberId,
      fullName: ' Sam M. ',
      nickname: ' Sam ',
      initials: ' smrr ',
      avatarColor: '#abcdef',
    },
    { actor: 'test:profile', today },
  );
  const edits = {
    fullName: 'Sam M.',
    nickname: 'Sam',
    initials: 'SMRR',
    avatarColor: '#ABCDEF',
  };
  expect(changed.activeMember).toEqual({ id: memberId, role: 'SM', ...edits });
  expect(
    await db.select().from(members).where(eq(members.id, memberId)),
  ).toEqual([
    {
      ...original,
      ...edits,
      updatedBy: 'test:profile',
      updatedAt: expect.any(Date),
    },
  ]);
  expect(await db.select().from(memberTeamAssignments)).toEqual(assignments);
  await updateMember(
    db,
    memberId,
    { teamId: otherTeamId, effectiveDate, role: 'PO' },
    { today },
  );
  const pending = await service.getPreferencesState(db, { today });
  expect(pending.teamDetails).toMatchObject({ teamId, teamName: 'Palawan' });
  expect(pending.selectableMembers).toContainEqual({
    id: memberId,
    ...edits,
    role: 'PO',
    teamName: 'Palawan',
    trainName: 'Payments',
  });
  const transferred = await service.getPreferencesState(db, {
    today: effectiveDate,
  });
  expect(transferred.teamDetails).toMatchObject({
    teamId: otherTeamId,
    teamName: 'Cebu',
    role: 'Product Owner',
  });
  expect(transferred.selectableMembers).toContainEqual({
    id: memberId,
    ...edits,
    role: 'PO',
    teamName: 'Cebu',
    trainName: 'Payments',
  });
});

it('reports a hard-deleted linked Member without an archived Member name', async () => {
  await service.setLocalOperator(db, { memberId });
  await deleteMember(db, memberId);
  expect(await service.getPreferencesState(db)).toMatchObject({
    status: 'archived_or_missing',
    archivedMemberName: null,
    activeMember: null,
    teamDetails: null,
    preferences: null,
  });
});

it('validates the merged clock pair in the write transaction and handles stale default Teams', async () => {
  await service.setLocalOperator(db, {
    memberId,
    detectedTimeZone: 'Asia/Manila',
  });
  await expect(
    service.updatePreferences(db, {
      memberId: otherMemberId,
      weekStartsOn: 'sunday',
    }),
  ).rejects.toMatchObject({ status: 409 });
  const stored = await service.updatePreferences(db, {
    memberId,
    additionalTimeZones: ['US/Eastern', 'Asia/Kolkata'],
    startupScreen: 'calendar',
    defaultTeamId: teamId,
  });
  expect(stored.preferences).toMatchObject({
    homeTimeZone: 'Asia/Manila',
    additionalTimeZones: ['America/New_York', 'Asia/Kolkata'],
    defaultTeamId: teamId,
    defaultTrainId: trainId,
    defaultTeamStatus: 'active',
    resolvedStartupHref: '/calendar',
  });
  for (const patch of [
    { homeTimeZone: 'US/Eastern' },
    { additionalTimeZones: ['Asia/Manila'] },
    { additionalTimeZones: ['UTC', 'America/New_York', 'Asia/Kolkata'] },
  ]) {
    await expect(
      service.updatePreferences(db, { memberId, ...patch }),
    ).rejects.toMatchObject({ status: 400 });
  }
  await expect(
    service.updatePreferences(db, { memberId, defaultTeamId: missingId }),
  ).rejects.toMatchObject({ status: 404 });
  expect(await service.getPreferencesState(db)).toEqual(stored);
  const writes = await Promise.allSettled([
    service.updatePreferences(db, { memberId, homeTimeZone: 'Europe/Warsaw' }),
    service.updatePreferences(db, {
      memberId,
      additionalTimeZones: ['Europe/Warsaw'],
    }),
  ]);
  expect(writes.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
  expect(writes.find(({ status }) => status === 'rejected')).toMatchObject({
    reason: { status: 400 },
  });
  await db
    .update(teams)
    .set({ recordStatus: 'archived' })
    .where(eq(teams.id, teamId));
  await expect(
    service.updatePreferences(db, { memberId, defaultTeamId: teamId }),
  ).rejects.toMatchObject({ status: 409 });
  expect(
    await service.updatePreferences(db, { memberId, weekStartsOn: 'sunday' }),
  ).toMatchObject({
    preferences: {
      defaultTeamStatus: 'unavailable',
      defaultTeamId: teamId,
      defaultTrainId: null,
      weekStartsOn: 'sunday',
    },
  });
  await db.update(memberPreferences).set({ startupScreen: 'legacy' });
  expect(await service.getPreferencesState(db)).toMatchObject({
    preferences: { startupScreen: 'legacy', resolvedStartupHref: '/capacity' },
  });
  expect(
    await service.updatePreferences(db, { memberId, defaultTeamId: null }),
  ).toMatchObject({
    preferences: { defaultTeamStatus: 'none', defaultTeamId: null },
  });
});
