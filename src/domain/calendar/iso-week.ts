const aliases: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'US/Central': 'America/Chicago',
  'US/Eastern': 'America/New_York',
  'Etc/UTC': 'UTC',
  'Etc/GMT': 'UTC',
  GMT: 'UTC',
};
const labels: Record<string, string> = {
  'Asia/Manila': 'PHT',
  'Asia/Kolkata': 'IST',
  'Asia/Tokyo': 'JST',
  'Asia/Singapore': 'SGT',
  UTC: 'UTC',
};

export function canonicalizeTimeZone(tz?: string | null): string | undefined {
  if (!tz?.trim()) return undefined;
  try {
    const resolved = new Intl.DateTimeFormat('en-US', {
      timeZone: tz.trim(),
    }).resolvedOptions().timeZone;
    return aliases[resolved] ?? resolved;
  } catch {
    return undefined;
  }
}

export function normalizeTimeZone(tz?: string | null): string {
  return canonicalizeTimeZone(tz) ?? 'UTC';
}

const fallbackTimeZones = [
  'America/Chicago',
  'America/New_York',
  'Asia/Kolkata',
  'Asia/Manila',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/Warsaw',
];
let supportedTimeZones: readonly string[] | undefined;

export function getSupportedTimeZones(): readonly string[] {
  if (!supportedTimeZones) {
    const candidates =
      Intl.supportedValuesOf?.('timeZone') ?? fallbackTimeZones;
    const zones = candidates
      .map(canonicalizeTimeZone)
      .filter((zone) => zone !== undefined)
      .filter((zone) => !/^(?:[+-]|Etc\/GMT[+-])/.test(zone));
    supportedTimeZones = Object.freeze([...new Set([...zones, 'UTC'])].sort());
  }
  return supportedTimeZones;
}

export function resolveSupportedTimeZone(
  value?: string | null,
): string | undefined {
  const zone = canonicalizeTimeZone(value);
  return zone !== undefined && getSupportedTimeZones().includes(zone)
    ? zone
    : undefined;
}

export function isSupportedTimeZone(value?: string | null): boolean {
  return resolveSupportedTimeZone(value) !== undefined;
}

function parts(
  date: Date,
  zone: string,
  options: Intl.DateTimeFormatOptions,
  locale = 'en-US',
) {
  return Object.fromEntries(
    new Intl.DateTimeFormat(locale, { timeZone: zone, ...options })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
}
export function formatLocalDate(date: Date, timeZone?: string): string {
  const p = parts(date, normalizeTimeZone(timeZone), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return `${p.year}/${p.month}/${p.day}`;
}
export function computeIsoCalendarWeek(
  year: number,
  month: number,
  day: number,
) {
  const d = new Date(Date.UTC(year, month - 1, day));
  const isoWeekday = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - isoWeekday);
  const isoYear = d.getUTCFullYear();
  const isoWeek = Math.ceil(
    ((d.getTime() - Date.UTC(isoYear, 0, 1)) / 86400000 + 1) / 7,
  );
  return {
    isoYear,
    isoWeek,
    isoWeekday,
    formatted: `CW${String(isoWeek).padStart(2, '0')}.${isoWeekday}`,
  };
}
export function resolveTimeZoneAbbreviation(
  date: Date,
  timeZone?: string,
): string {
  const zone = normalizeTimeZone(timeZone);
  return (
    Object.entries(labels).find(
      ([key]) => key.toLowerCase() === zone.toLowerCase(),
    )?.[1] ??
    (parts(date, zone, { timeZoneName: 'shortOffset' }).timeZoneName ?? 'GMT')
      .replace('GMT', 'UTC')
      .replace(/^UTC[+-]0(?::00)?$/, 'UTC')
  );
}
export function formatViewerClock(date: Date, timeZone?: string) {
  const zone = normalizeTimeZone(timeZone);
  const p = parts(date, zone, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return {
    time: `${p.hour}${p.minute}h`,
    zone: resolveTimeZoneAbbreviation(date, zone),
  };
}
export function getTodayWidgetModel(
  date: Date,
  timeZone?: string,
  cadenceOverride = 'No active PI · No active Sprint',
) {
  const dateText = formatLocalDate(date, timeZone);
  const [y, m, d] = dateText.split('/').map(Number);
  const cwText = computeIsoCalendarWeek(y!, m!, d!).formatted;
  const clock = formatViewerClock(date, timeZone);
  return {
    dateText,
    cwText,
    piSprintText: cadenceOverride,
    clockTime: clock.time,
    clockZone: clock.zone,
  };
}

function namedTimeZoneAbbreviation(
  date: Date,
  zone: string,
): string | undefined {
  if (labels[zone]) return labels[zone];
  const locale = zone.startsWith('Europe/') ? 'en-GB' : 'en-US';
  const shortName = parts(
    date,
    zone,
    { timeZoneName: 'short' },
    locale,
  ).timeZoneName;
  return shortName && !/^(GMT|UTC)(?:[+−-]|$)/.test(shortName)
    ? shortName
    : undefined;
}

export function getTimeZoneOption(timeZone: string, now: Date) {
  const zone = normalizeTimeZone(timeZone);
  const longOffset =
    parts(now, zone, {
      timeZoneName: 'longOffset',
    }).timeZoneName ?? 'GMT';
  const signedOffset = longOffset.slice(3) || '+00:00';
  const [hours, minutes] = signedOffset.slice(1).split(':').map(Number);
  const offsetMinutes =
    (signedOffset.startsWith('-') ? -1 : 1) *
    ((hours ?? 0) * 60 + (minutes ?? 0));
  const offset = `UTC${signedOffset.replace('-', '−')}`;
  const place = timeZone.replaceAll('_', ' ').replaceAll('/', ' · ');
  const label = `${offset} · ${place}`;
  return { value: timeZone, label, offsetMinutes };
}

export function getMultiClockTodayModel(
  date: Date,
  homeTimeZone: string,
  additionalTimeZones: readonly string[],
  cadenceOverride?: string,
) {
  const { dateText, cwText, piSprintText, clockTime, clockZone } =
    getTodayWidgetModel(date, homeTimeZone, cadenceOverride);
  return {
    dateText,
    cwText,
    piSprintText,
    primaryClock: {
      time: clockTime,
      zone:
        namedTimeZoneAbbreviation(date, normalizeTimeZone(homeTimeZone)) ??
        clockZone,
    },
    additionalClocks: additionalTimeZones.slice(0, 2).map((timeZone) => {
      const clock = formatViewerClock(date, timeZone);
      return {
        time: clock.time,
        zone:
          namedTimeZoneAbbreviation(date, normalizeTimeZone(timeZone)) ??
          clock.zone,
      };
    }),
  };
}

export function getServerTodayIsoDate(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
