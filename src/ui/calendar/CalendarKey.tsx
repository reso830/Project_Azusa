import { buildDynamicCalendarKey } from '../../domain/calendar/grid';
import {
  absenceAppearance,
  cancelledColor,
  markerInk,
  overtimeColor,
  type CalendarView,
} from './CalendarGrid';
import styles from './calendar.module.css';

export function CalendarKey({
  absenceTypes,
}: {
  absenceTypes: CalendarView['absenceTypes'];
}) {
  const names = {
    public_holiday: 'Public holiday',
    company_holiday: 'Company holiday',
    ceremony: 'Scrum event',
  };
  return (
    <aside className={styles.key} aria-label="Key">
      <h2>Key</h2>
      <ul>
        {buildDynamicCalendarKey(absenceTypes).map((entry) => {
          if (entry.kind === 'absence') {
            const planned = absenceAppearance(entry.color, true);
            return (
              <li key={entry.id}>
                <span className={styles.keySwatches} aria-hidden="true">
                  <span
                    className={styles.swatch}
                    style={{ background: planned.fill, color: planned.ink }}
                    title={`Planned ${entry.name}`}
                  >
                    {entry.code}
                  </span>
                  <span
                    className={styles.swatch}
                    style={{
                      background: entry.color,
                      color: markerInk(entry.color),
                    }}
                    title={`Unplanned ${entry.name}`}
                  >
                    {entry.code}
                  </span>
                </span>
                {entry.name}
              </li>
            );
          }
          const color =
            'color' in entry
              ? entry.color
              : entry.kind === 'overtime'
                ? overtimeColor
                : entry.kind === 'cancelled'
                  ? cancelledColor
                  : entry.kind === 'company_holiday'
                    ? '#FCEFE2'
                    : '#ECECEE';
          return (
            <li key={entry.kind}>
              <span
                className={styles.swatch}
                aria-hidden="true"
                style={{ background: color, color: markerInk(color) }}
              >
                {entry.kind === 'overtime'
                  ? '+'
                  : entry.kind === 'cancelled'
                    ? '×'
                    : ''}
              </span>
              {entry.kind in names
                ? names[entry.kind as keyof typeof names]
                : entry.name}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
