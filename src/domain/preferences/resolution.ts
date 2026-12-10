import { resolveSupportedTimeZone } from '../calendar/iso-week';
import type { MemberRole } from '../organization/roles';

export function resolveStartupHref(startupScreen?: string | null) {
  return startupScreen === 'calendar' ? '/calendar' : '/capacity';
}

function relativeLuminance(color: string) {
  const linearChannel = (index: number) => {
    const channel = Number.parseInt(color.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * linearChannel(1) +
    0.7152 * linearChannel(3) +
    0.0722 * linearChannel(5)
  );
}

const darkInk = '#1A1B22';
const darkInkLuminance = relativeLuminance(darkInk);

export function resolveAvatarInk(hexColor: string) {
  const background = relativeLuminance(hexColor);
  const whiteContrast = 1.05 / (background + 0.05);
  if (whiteContrast >= 4.5) return '#FFFFFF';
  if ((background + 0.05) / (darkInkLuminance + 0.05) >= 4.5) return darkInk;
  return '#000000';
}

const roleLabels: Record<MemberRole, string> = {
  SM: 'Scrum Master',
  PO: 'Product Owner',
  RTE: 'Release Train Engineer',
  Admin: 'Admin',
  'Team member': 'Team member',
};

export function formatMemberRoleLabel(role: MemberRole): string {
  return roleLabels[role];
}

export function formatProfileMenuSubtitle(
  role: MemberRole,
  teamName?: string | null,
): string {
  const roleLabel = formatMemberRoleLabel(role);
  return teamName ? `${roleLabel} · ${teamName}` : roleLabel;
}

export function normalizeDetectedTimeZone(tz?: string | null): string {
  return resolveSupportedTimeZone(tz) ?? 'UTC';
}
