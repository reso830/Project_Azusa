import { buildMiniCalendarMonth } from '@/domain/preferences/resolution';
import styles from './preferences.module.css';

export function MiniCalendarPreview({
  today,
  weekStartsOn,
}: {
  today: string;
  weekStartsOn: 'monday' | 'sunday';
}) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const { weekdays, weeks } = buildMiniCalendarMonth(
    year,
    month,
    weekStartsOn,
    today,
  );
  const name = new Intl.DateTimeFormat('en', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1)));

  return (
    <table className={styles.mini} aria-label="Mini-calendar preview">
      <caption>{name}</caption>
      <thead>
        <tr>
          <th scope="col">CW</th>
          {weekdays.map((day) => (
            <th key={day} scope="col">
              {day}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <tr key={`${week.isoYear}-${week.isoWeek}`}>
            <th scope="row">{week.cwLabel}</th>
            {week.days.map((day) => (
              <td
                key={day.date}
                aria-current={day.isToday ? 'date' : undefined}
                data-outside={!day.isInMonth || undefined}
              >
                {day.dayOfMonth}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
