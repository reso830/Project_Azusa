import { expect, it } from 'vitest';
import * as calendar from '../../src/domain/calendar/iso-week';
import { reconcileActiveContext } from '../../src/domain/organization/context';
import {
  buildMiniCalendarMonth,
  formatMemberRoleLabel,
  formatProfileMenuSubtitle,
  normalizeDetectedTimeZone,
  resolveAvatarInk,
  resolveStartupHref,
} from '../../src/domain/preferences/resolution';
import {
  AVATAR_SWATCHES,
  SetLocalOperatorSchema,
  UnlinkLocalOperatorSchema,
  UpdatePreferencesSchema,
  UpdateProfileSchema,
} from '../../src/domain/preferences/schemas';

const memberId = '61daaf34-dacf-413c-8691-0797a3ce40ab';
const teamId = '67b4f8f1-3af4-4d69-b1e3-0bc170ff0ef6';
const winter = new Date('2027-01-03T18:30:00Z');
const summer = new Date('2027-07-01T12:00:00Z');

it('validates strictly scoped operator selection and unlink requests', () => {
  expect(SetLocalOperatorSchema.parse({ memberId })).toEqual({ memberId });
  expect(
    SetLocalOperatorSchema.parse({ memberId, detectedTimeZone: 'not a zone' }),
  ).toEqual({ memberId, detectedTimeZone: 'not a zone' });
  expect(SetLocalOperatorSchema.safeParse({ memberId: 'bad' }).success).toBe(
    false,
  );
  expect(UnlinkLocalOperatorSchema.parse({ memberId })).toEqual({ memberId });
  expect(UnlinkLocalOperatorSchema.safeParse({}).success).toBe(false);
  expect(
    UnlinkLocalOperatorSchema.safeParse({ memberId, detectedTimeZone: 'UTC' })
      .success,
  ).toBe(false);
});

it('normalizes profile fields and rejects invalid or organizational fields', () => {
  expect(
    UpdateProfileSchema.parse({
      memberId,
      fullName: ' Sam Morales ',
      nickname: '  ',
      initials: ' sm ',
      avatarColor: '#a39c93',
    }),
  ).toEqual({
    memberId,
    fullName: 'Sam Morales',
    nickname: '',
    initials: 'SM',
    avatarColor: '#A39C93',
  });
  expect(
    UpdateProfileSchema.parse({ memberId, initials: 'abcd' }).initials,
  ).toBe('ABCD');
  expect(UpdateProfileSchema.safeParse({ initials: 'SM' }).success).toBe(false);
  for (const patch of [
    {},
    { fullName: ' ' },
    { initials: '' },
    { initials: 'ABCDE' },
    { initials: 'ßßß' },
    { avatarColor: '#abc' },
    { nickname: 'Sam', role: 'SM' },
    { nickname: 'Sam', fteFactor: 1 },
    { nickname: 'Sam', locationId: memberId },
  ]) {
    expect(UpdateProfileSchema.safeParse({ memberId, ...patch }).success).toBe(
      false,
    );
  }
});

it('canonicalizes and validates personal preference patches', () => {
  expect(
    UpdatePreferencesSchema.parse({
      memberId,
      homeTimeZone: 'GMT',
      additionalTimeZones: ['Asia/Calcutta', 'US/Eastern'],
      weekStartsOn: 'sunday',
      startupScreen: 'calendar',
      defaultTeamId: teamId,
    }),
  ).toEqual({
    memberId,
    homeTimeZone: 'UTC',
    additionalTimeZones: ['Asia/Kolkata', 'America/New_York'],
    weekStartsOn: 'sunday',
    startupScreen: 'calendar',
    defaultTeamId: teamId,
  });
  expect(
    UpdatePreferencesSchema.parse({ memberId, defaultTeamId: null })
      .defaultTeamId,
  ).toBeNull();
  expect(
    UpdatePreferencesSchema.safeParse({ startupScreen: 'capacity' }).success,
  ).toBe(false);
  for (const patch of [
    {},
    { homeTimeZone: 'Bad/Zone' },
    { homeTimeZone: '+05:30' },
    { additionalTimeZones: ['Etc/GMT+5'] },
    { additionalTimeZones: ['UTC', 'Asia/Tokyo', 'Asia/Manila'] },
    { additionalTimeZones: ['US/Eastern', 'America/New_York'] },
    { homeTimeZone: 'UTC', additionalTimeZones: ['GMT'] },
    { weekStartsOn: 'saturday' },
    { startupScreen: 'iteration' },
    { defaultTeamId: 'bad' },
    { defaultTeamId: null, defaultTrainId: teamId },
  ]) {
    expect(
      UpdatePreferencesSchema.safeParse({ memberId, ...patch }).success,
    ).toBe(false);
  }
});

it('shares canonical zone IDs between Preferences validation and its option catalog', () => {
  const zones = calendar.getSupportedTimeZones();
  expect(zones).toEqual([...new Set(zones)].sort());
  expect(zones).toEqual(
    expect.arrayContaining(['UTC', 'Asia/Kolkata', 'America/New_York']),
  );
  for (const [input, expected] of [
    ['US/Eastern', 'America/New_York'],
    ['Asia/Calcutta', 'Asia/Kolkata'],
    ['Etc/UTC', 'UTC'],
    ['GMT', 'UTC'],
  ] as const) {
    expect(calendar.canonicalizeTimeZone(input)).toBe(expected);
    expect(calendar.isSupportedTimeZone(input)).toBe(true);
    expect(normalizeDetectedTimeZone(input)).toBe(expected);
  }
  expect(zones.map(calendar.canonicalizeTimeZone)).toEqual(zones);
  for (const value of ['+05:30', 'Etc/GMT+5', 'Bad/Zone', '']) {
    expect(zones).not.toContain(value);
    expect(calendar.isSupportedTimeZone(value)).toBe(false);
    expect(normalizeDetectedTimeZone(value)).toBe('UTC');
  }
  expect(normalizeDetectedTimeZone()).toBe('UTC');
});

it('formats signed offsets and uses DST-aware abbreviations where available', () => {
  expect(calendar.formatTimeZoneOption('Asia/Manila', winter)).toBe(
    'Asia/Manila · PHT · UTC+08:00',
  );
  expect(calendar.formatTimeZoneOption('Asia/Kolkata', winter)).toBe(
    'Asia/Kolkata · IST · UTC+05:30',
  );
  expect(calendar.formatTimeZoneOption('America/Chicago', winter)).toBe(
    'America/Chicago · CST · UTC−06:00',
  );
  expect(calendar.formatTimeZoneOption('America/Chicago', summer)).toBe(
    'America/Chicago · CDT · UTC−05:00',
  );
  expect(calendar.formatTimeZoneOption('Europe/Warsaw', winter)).toBe(
    'Europe/Warsaw · CET · UTC+01:00',
  );
  expect(calendar.formatTimeZoneOption('Europe/Warsaw', summer)).toBe(
    'Europe/Warsaw · CEST · UTC+02:00',
  );
  expect(calendar.formatTimeZoneOption('Europe/Berlin', winter)).toBe(
    'Europe/Berlin · CET · UTC+01:00',
  );
  expect(calendar.formatTimeZoneOption('Europe/Paris', summer)).toBe(
    'Europe/Paris · CEST · UTC+02:00',
  );
  expect(calendar.formatTimeZoneOption('Asia/Kathmandu', winter)).toBe(
    `${calendar.canonicalizeTimeZone('Asia/Kathmandu')} · UTC+05:45`,
  );
  expect(
    calendar.getTodayWidgetModel(winter, 'America/Chicago').clockZone,
  ).toBe('UTC-6');
});

it('formats up to two additional clocks while the home zone determines date and ISO week', () => {
  const zones = ['America/Chicago', 'Europe/Warsaw', 'Asia/Tokyo'];
  const additional = [
    { time: '1230h', zone: 'CST' },
    { time: '1930h', zone: 'CET' },
  ];
  for (const count of [0, 1, 2, 3]) {
    expect(
      calendar.getMultiClockTodayModel(
        winter,
        'Asia/Manila',
        zones.slice(0, count),
        'PI · Sprint',
      ),
    ).toEqual({
      dateText: '2027/01/04',
      cwText: 'CW01.1',
      piSprintText: 'PI · Sprint',
      primaryClock: { time: '0230h', zone: 'PHT' },
      additionalClocks: additional.slice(0, count),
    });
  }
  expect(
    calendar.getMultiClockTodayModel(winter, 'America/Chicago', []).cwText,
  ).toBe('CW53.7');
});

it('aligns mini-calendar columns while taking each row’s ISO week from its Monday', () => {
  const monday = buildMiniCalendarMonth(2027, 1, 'monday', '2027-01-03');
  const sunday = buildMiniCalendarMonth(2027, 1, 'sunday', '2027-01-03');
  expect(monday.weekdays).toEqual([
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat',
    'Sun',
  ]);
  expect(sunday.weekdays).toEqual([
    'Sun',
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat',
  ]);
  expect(monday.weeks[0]).toMatchObject({
    isoYear: 2026,
    isoWeek: 53,
    cwLabel: 'CW53',
  });
  expect(sunday.weeks[0]).toMatchObject({
    isoYear: 2026,
    isoWeek: 53,
    cwLabel: 'CW53',
  });
  expect(sunday.weeks[1]).toMatchObject({
    isoYear: 2027,
    isoWeek: 1,
    cwLabel: 'CW01',
  });
  expect(sunday.weeks[1]?.days[0]).toMatchObject({
    date: '2027-01-03',
    isToday: true,
    isInMonth: true,
  });
  expect(monday.weeks[0]?.days[0]).toMatchObject({
    date: '2026-12-28',
    isInMonth: false,
  });
  expect(
    [...monday.weeks, ...sunday.weeks].every(({ days }) => days.length === 7),
  ).toBe(true);
});

function measuredLuminance(hex: string): number {
  const rgb = Number.parseInt(hex.slice(1), 16);
  const channels = [rgb >> 16, (rgb >> 8) & 255, rgb & 255];
  const weights = [0.2126, 0.7152, 0.0722];
  return channels.reduce((luminance, byte, index) => {
    const channel = byte / 255;
    const linear =
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    return luminance + linear * weights[index]!;
  }, 0);
}

it('keeps every prototype swatch and custom avatar sample at or above 4.5:1 contrast', () => {
  expect(AVATAR_SWATCHES).toEqual([
    '#1A1B22',
    '#2E8B57',
    '#C93A3A',
    '#E8890C',
    '#7A4CC2',
    '#2F62C8',
    '#11806F',
    '#B8407E',
    '#A39C93',
    '#00B0F0',
  ]);
  for (const color of [...AVATAR_SWATCHES, '#FFFFFF', '#000000', '#787878']) {
    const ink = resolveAvatarInk(color);
    const luminances = [measuredLuminance(color), measuredLuminance(ink)];
    expect(
      (Math.max(...luminances) + 0.05) / (Math.min(...luminances) + 0.05),
      `${ink} initials on ${color}`,
    ).toBeGreaterThanOrEqual(4.5);
  }
  expect(resolveAvatarInk('#787878')).toBe('#000000');
});

it('resolves supported launch destinations and formats Member role labels', () => {
  expect(
    ['capacity', 'calendar', 'iteration', undefined].map(resolveStartupHref),
  ).toEqual(['/capacity', '/calendar', '/capacity', '/capacity']);
  expect(
    (['SM', 'PO', 'RTE', 'Admin', 'Team member'] as const).map(
      formatMemberRoleLabel,
    ),
  ).toEqual([
    'Scrum Master',
    'Product Owner',
    'Release Train Engineer',
    'Admin',
    'Team member',
  ]);
  expect(formatProfileMenuSubtitle('SM', 'Palawan')).toBe(
    'Scrum Master · Palawan',
  );
  expect(formatProfileMenuSubtitle('SM', null)).toBe('Scrum Master');
});

it('ranks explicit, preferred, and automatic Teams and skips archived choices', () => {
  const tree = [
    {
      id: 'first-art',
      name: 'First ART',
      teams: [{ id: 'first', name: 'First' }],
      pis: [],
    },
    {
      id: 'other-art',
      name: 'Other ART',
      teams: [
        { id: 'other', name: 'Other' },
        { id: 'archived', name: 'Archived', recordStatus: 'archived' as const },
      ],
      pis: [],
    },
    {
      id: 'archived-art',
      name: 'Archived ART',
      recordStatus: 'archived' as const,
      teams: [{ id: 'orphan', name: 'Orphan' }],
      pis: [],
    },
  ];
  const today = '2027-01-01';
  expect(
    reconcileActiveContext(
      tree,
      { teamId: 'first', explicit: true },
      today,
      'other',
    ).team?.id,
  ).toBe('first');
  for (const stored of [
    { teamId: 'first' },
    { teamId: 'first', explicit: false },
    { teamId: 'archived', explicit: true },
  ]) {
    expect(reconcileActiveContext(tree, stored, today, 'other').train?.id).toBe(
      'other-art',
    );
  }
  expect(
    reconcileActiveContext(tree, { teamId: 'other' }, today, 'archived').team
      ?.id,
  ).toBe('other');
  expect(reconcileActiveContext(tree, null, today, 'orphan').team?.id).toBe(
    'first',
  );
  expect(
    reconcileActiveContext(tree, { trainId: 'other-art' }, today, 'missing')
      .team?.id,
  ).toBe('other');
});
