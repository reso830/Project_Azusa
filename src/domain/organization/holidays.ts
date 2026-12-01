import { makeLibrarySourceKey } from '../calendar/holiday-overrides';

export function getHolidaySeedYears(referenceYear: number): number[] {
  return [
    ...new Set([
      referenceYear - 1,
      referenceYear,
      referenceYear + 1,
      referenceYear + 2,
      2026,
      2027,
      2028,
    ]),
  ].sort((a, b) => a - b);
}

export function isEstimatedHolidayRule(rule?: string): boolean {
  return /\b(?:hijri|islamic|muharram|safar|rabi|jumada|rajab|shaban|ramadan|shawwal|dhu al-qadah|dhu al-hijjah)\b/i.test(
    rule ?? '',
  );
}

type HolidayReference = {
  locationId: string;
  date: string;
  source: 'library' | 'company' | 'manual';
  name?: string;
  overridesLibraryKey?: string | null;
};

export type HolidaySuppressionKeys = ReadonlyMap<string, ReadonlySet<string>>;

export function resolveEffectiveLocationHolidays<T extends HolidayReference>(
  rows: readonly T[],
  suppressedKeys?: HolidaySuppressionKeys,
): T[] {
  const key = (row: T) => JSON.stringify([row.locationId, row.date]);
  const overrides = new Set(
    rows.filter((row) => row.source !== 'library').map(key),
  );
  const identity = (locationId: string, sourceKey: string) =>
    JSON.stringify([locationId, sourceKey]);
  const movedOverrides = new Set(
    rows.flatMap((row) =>
      row.source === 'manual' && row.overridesLibraryKey != null
        ? [identity(row.locationId, row.overridesLibraryKey)]
        : [],
    ),
  );
  return rows.filter((row) => {
    if (row.source !== 'library') return true;
    if (overrides.has(key(row))) return false;
    if (row.name === undefined) return true;
    const sourceKey = makeLibrarySourceKey(row.date, row.name);
    return (
      !movedOverrides.has(identity(row.locationId, sourceKey)) &&
      !suppressedKeys?.get(row.locationId)?.has(sourceKey)
    );
  });
}
