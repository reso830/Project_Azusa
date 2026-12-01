import Link from 'next/link';
import { getServerTodayIsoDate } from '@/domain/calendar/iso-week';
import styles from '@/ui/calendar/calendar.module.css';
import { ErrorAlertBanner } from '@/ui/shell/ErrorAlertBanner';
import { getPageHealth } from '@/ui/shell/page-health';
import { HolidayManagementContext } from './HolidayManagementContext';

export const metadata = { title: 'Locations and holidays · Azusa' };
export const dynamic = 'force-dynamic';

export default async function HolidaysPage() {
  const health = await getPageHealth();
  return health.status === 'error' ? (
    <ErrorAlertBanner health={health} />
  ) : (
    <>
      <Link className={styles.holidayBack} href="/calendar">
        ← Back to Team calendar
      </Link>
      <HolidayManagementContext today={getServerTodayIsoDate()} />
    </>
  );
}
