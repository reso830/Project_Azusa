import { z } from 'zod';
import { resolveSupportedTimeZone } from '../calendar/iso-week';
import { CreateMemberSchema, IdPathSchema } from '../organization/schemas';

export const AVATAR_SWATCHES = [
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
] as const;
export const WEEK_STARTS_ON = ['monday', 'sunday'] as const;
export const SUPPORTED_STARTUP_SCREENS = ['capacity', 'calendar'] as const;

export const SetLocalOperatorSchema = z.strictObject({
  memberId: IdPathSchema.shape.id,
  detectedTimeZone: z.string().optional(),
});

export const UnlinkLocalOperatorSchema = z.strictObject({
  memberId: IdPathSchema.shape.id,
});

const member = CreateMemberSchema.shape;

function hasEdits(input: Record<string, unknown>) {
  return Object.entries(input).some(
    ([key, value]) => key !== 'memberId' && value !== undefined,
  );
}

export const UpdateProfileSchema = z
  .strictObject({
    memberId: IdPathSchema.shape.id,
    fullName: member.fullName.optional(),
    nickname: member.nickname.unwrap().optional(),
    initials: member.initials
      .transform((value) => value.toUpperCase())
      .pipe(member.initials)
      .optional(),
    avatarColor: member.avatarColor
      .unwrap()
      .transform((value) => value.toUpperCase())
      .optional(),
  })
  .refine(hasEdits, 'Provide at least one Profile field');

const supportedTimeZone = z.string().transform((value, context) => {
  const zone = resolveSupportedTimeZone(value);
  if (zone !== undefined) return zone;
  context.addIssue({
    code: 'custom',
    message: 'Choose a supported IANA time zone',
  });
  return z.NEVER;
});

export const UpdatePreferencesSchema = z
  .strictObject({
    memberId: IdPathSchema.shape.id,
    homeTimeZone: supportedTimeZone.optional(),
    additionalTimeZones: z
      .array(supportedTimeZone)
      .max(2, 'Choose up to two additional clocks')
      .optional(),
    weekStartsOn: z.enum(WEEK_STARTS_ON).optional(),
    startupScreen: z.enum(SUPPORTED_STARTUP_SCREENS).optional(),
    defaultTeamId: IdPathSchema.shape.id.nullable().optional(),
  })
  .refine(hasEdits, 'Provide at least one Preferences field')
  .refine(
    ({ homeTimeZone, additionalTimeZones = [] }) =>
      new Set(additionalTimeZones).size === additionalTimeZones.length &&
      !additionalTimeZones.some((zone) => zone === homeTimeZone),
    {
      path: ['additionalTimeZones'],
      message: 'Choose a different time zone for each clock',
    },
  );
