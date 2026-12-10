import { and, asc, eq, sql } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { resolveActor } from '@/domain/audit/actor';
import {
  canonicalizeTimeZone,
  getServerTodayIsoDate,
  getSupportedTimeZones,
} from '@/domain/calendar/iso-week';
import {
  formatMemberRoleLabel,
  normalizeDetectedTimeZone,
  resolveStartupHref,
} from '@/domain/preferences/resolution';
import {
  SetLocalOperatorSchema,
  UnlinkLocalOperatorSchema,
  UpdatePreferencesSchema,
  UpdateProfileSchema,
} from '@/domain/preferences/schemas';
import {
  appMetadata,
  locations,
  memberPreferences,
  members,
  memberTeamAssignments,
  teams,
  trains,
} from '@/persistence/schema';
import {
  ConflictError,
  type OrganizationOptions,
  requireActive,
  requireRecord,
  validate,
  ValidationError,
  writeOrganization,
} from '../organization/errors';
import { assignmentAt } from '../organization/organization-service';

const operatorKey = 'local_operator_member_id';

async function readBinding(db: PgliteDatabase) {
  const memberId = sql<string | null>`${appMetadata.value}->>'memberId'`;
  const [binding] = await db
    .select({
      memberId,
      recordStatus: members.recordStatus,
      memberName: members.fullName,
    })
    .from(appMetadata)
    .leftJoin(members, eq(members.id, memberId))
    .where(eq(appMetadata.key, operatorKey));
  return binding;
}

async function requireLinkedMember(db: PgliteDatabase, memberId: string) {
  const binding = await readBinding(db);
  if (binding?.recordStatus !== 'active' || binding.memberId !== memberId) {
    throw new ConflictError(
      'The linked Member has changed. Open Preferences again before saving.',
    );
  }
}

function findTeam(db: PgliteDatabase, teamId: string) {
  return db
    .select({
      trainId: teams.trainId,
      recordStatus: teams.recordStatus,
      trainStatus: trains.recordStatus,
    })
    .from(teams)
    .innerJoin(trains, eq(trains.id, teams.trainId))
    .where(eq(teams.id, teamId));
}

async function readMemberPreferences(db: PgliteDatabase, memberId: string) {
  const [row] = await db
    .select({
      homeTimeZone: memberPreferences.homeTimeZone,
      additionalTimeZones: memberPreferences.additionalTimeZones,
      weekStartsOn: memberPreferences.weekStartsOn,
      startupScreen: memberPreferences.startupScreen,
      defaultTeamId: memberPreferences.defaultTeamId,
    })
    .from(memberPreferences)
    .where(eq(memberPreferences.memberId, memberId));
  return row;
}

async function readPreferencesState(
  db: PgliteDatabase,
  today = getServerTodayIsoDate(),
) {
  const binding = await readBinding(db);
  const people = await db
    .select({
      member: {
        id: members.id,
        fullName: members.fullName,
        nickname: members.nickname,
        initials: members.initials,
        avatarColor: members.avatarColor,
        role: members.role,
      },
      locationCode: locations.code,
      locationName: locations.name,
      team: { id: teams.id, name: teams.name },
      train: { id: trains.id, name: trains.name },
    })
    .from(members)
    .innerJoin(locations, eq(locations.id, members.locationId))
    .leftJoin(
      memberTeamAssignments,
      and(eq(memberTeamAssignments.memberId, members.id), assignmentAt(today)),
    )
    .leftJoin(
      teams,
      and(
        eq(teams.id, memberTeamAssignments.teamId),
        eq(teams.recordStatus, 'active'),
      ),
    )
    .leftJoin(
      trains,
      and(eq(trains.id, teams.trainId), eq(trains.recordStatus, 'active')),
    )
    .where(eq(members.recordStatus, 'active'))
    .orderBy(asc(members.fullName), asc(members.id));

  const active = people.find(({ member }) => member.id === binding?.memberId);
  const status = active
    ? 'active'
    : binding
      ? 'archived_or_missing'
      : 'unlinked';
  const row = active
    ? await readMemberPreferences(db, active.member.id)
    : undefined;
  const [defaultTeam] = row?.defaultTeamId
    ? await findTeam(db, row.defaultTeamId)
    : [];
  const defaultTrainId =
    defaultTeam?.recordStatus === 'active' &&
    defaultTeam.trainStatus === 'active'
      ? defaultTeam.trainId
      : null;
  const defaultTeamStatus = defaultTrainId
    ? 'active'
    : row?.defaultTeamId
      ? 'unavailable'
      : 'none';

  return {
    status,
    archivedMemberName:
      status === 'archived_or_missing' ? (binding?.memberName ?? null) : null,
    activeMember: active?.member ?? null,
    teamDetails: active
      ? {
          role: formatMemberRoleLabel(active.member.role),
          teamId: active.train ? (active.team?.id ?? null) : null,
          teamName: active.train ? (active.team?.name ?? null) : null,
          trainId: active.train?.id ?? null,
          trainName: active.train?.name ?? null,
          locationCode: active.locationCode,
          locationName: active.locationName,
        }
      : null,
    preferences: row
      ? {
          ...row,
          resolvedStartupHref: resolveStartupHref(row.startupScreen),
          defaultTrainId,
          defaultTeamStatus,
        }
      : null,
    selectableMembers: people.map(({ member, team, train }) => ({
      ...member,
      teamName: train ? (team?.name ?? null) : null,
      trainName: train?.name ?? null,
    })),
    supportedTimeZones: [...getSupportedTimeZones()],
  };
}

export type PreferencesStateResponse = Awaited<
  ReturnType<typeof readPreferencesState>
>;

export async function getPreferencesState(
  db: PgliteDatabase,
  options: OrganizationOptions = {},
) {
  return db.transaction((tx) => readPreferencesState(tx, options.today), {
    accessMode: 'read only',
  });
}

export async function setLocalOperator(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const { memberId, detectedTimeZone } = validate(
    SetLocalOperatorSchema,
    input,
  );
  const actor = resolveActor(options.actor);
  return writeOrganization(db, async (tx) => {
    const binding = await readBinding(tx);
    if (binding?.recordStatus === 'active') {
      if (binding.memberId !== memberId) {
        throw new ConflictError(
          'Unlink the active Member before selecting another one.',
        );
      }
    } else {
      const member = requireRecord(
        await tx
          .select({ recordStatus: members.recordStatus })
          .from(members)
          .where(eq(members.id, memberId)),
        'Member',
      );
      requireActive(member, 'Member');
      const value = { memberId };
      await tx
        .insert(appMetadata)
        .values({ key: operatorKey, value, createdBy: actor, updatedBy: actor })
        .onConflictDoUpdate({
          target: appMetadata.key,
          set: { value, updatedBy: actor },
        });
    }
    await tx
      .insert(memberPreferences)
      .values({
        memberId,
        homeTimeZone: normalizeDetectedTimeZone(detectedTimeZone),
        createdBy: actor,
        updatedBy: actor,
      })
      .onConflictDoNothing({ target: memberPreferences.memberId });
    return readPreferencesState(tx, options.today);
  });
}

export async function unlinkLocalOperator(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const { memberId } = validate(UnlinkLocalOperatorSchema, input);
  return writeOrganization(db, async (tx) => {
    const binding = await readBinding(tx);
    if (binding) {
      if (binding.memberId !== memberId) {
        throw new ConflictError(
          'The linked Member has changed. Open Preferences again before unlinking.',
        );
      }
      await tx.delete(appMetadata).where(eq(appMetadata.key, operatorKey));
    }
    return readPreferencesState(tx, options.today);
  });
}

export async function updateProfile(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const { memberId, ...patch } = validate(UpdateProfileSchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(db, async (tx) => {
    await requireLinkedMember(tx, memberId);
    await tx
      .update(members)
      .set({ ...patch, updatedBy: actor })
      .where(eq(members.id, memberId));
    return readPreferencesState(tx, options.today);
  });
}

export async function updatePreferences(
  db: PgliteDatabase,
  input: unknown,
  options: OrganizationOptions = {},
) {
  const { memberId, ...patch } = validate(UpdatePreferencesSchema, input);
  const actor = resolveActor(options.actor);
  return writeOrganization(db, async (tx) => {
    await requireLinkedMember(tx, memberId);
    const stored = await readMemberPreferences(tx, memberId);
    const homeTimeZone = patch.homeTimeZone ?? stored?.homeTimeZone ?? 'UTC';
    const additionalTimeZones =
      patch.additionalTimeZones ?? stored?.additionalTimeZones ?? [];
    const clocks = [homeTimeZone, ...additionalTimeZones].map(
      (zone) => canonicalizeTimeZone(zone) ?? zone,
    );
    if (
      additionalTimeZones.length > 2 ||
      new Set(clocks).size !== clocks.length
    ) {
      const message =
        'Choose up to two additional clocks, each with a different time zone from the other clocks.';
      throw new ValidationError(message, [
        { path: ['additionalTimeZones'], message },
      ]);
    }
    if (patch.defaultTeamId) {
      const team = requireRecord(
        await findTeam(tx, patch.defaultTeamId),
        'Team',
      );
      requireActive(team, 'Team');
      requireActive({ recordStatus: team.trainStatus }, 'ART');
    }
    await tx
      .insert(memberPreferences)
      .values({
        ...patch,
        memberId,
        homeTimeZone,
        additionalTimeZones,
        createdBy: actor,
        updatedBy: actor,
      })
      .onConflictDoUpdate({
        target: memberPreferences.memberId,
        set: { ...patch, updatedBy: actor },
      });
    return readPreferencesState(tx, options.today);
  });
}
