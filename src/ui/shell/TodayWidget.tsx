'use client';
import { useEffect, useState } from 'react';
import {
  getMultiClockTodayModel,
  getTodayWidgetModel,
} from '../../domain/calendar/iso-week';
import {
  computeTeamIterationSchedule,
  resolveTodayCadenceStatus,
} from '../../domain/organization/cadence';
import { useOrganizationContext } from './OrganizationContext';
import { usePreferencesContext } from './PreferencesContext';
import styles from './shell.module.css';

function localClock(
  now: Date,
  zone?: string,
): ReturnType<typeof getMultiClockTodayModel> {
  const { dateText, cwText, piSprintText, clockTime, clockZone } =
    getTodayWidgetModel(now, zone);
  return {
    dateText,
    cwText,
    piSprintText,
    primaryClock: { time: clockTime, zone: clockZone },
    additionalClocks: [],
  };
}

export function TodayWidget({
  hiddenForSearchOverlap,
}: {
  hiddenForSearchOverlap: boolean;
}) {
  const [model, setModel] =
    useState<ReturnType<typeof getMultiClockTodayModel>>();
  const { state } = usePreferencesContext();
  const preferences = state?.preferences;
  const {
    selected: { team, pi },
  } = useOrganizationContext();
  useEffect(() => {
    let zone: string | undefined;
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {}
    const schedules =
      team && pi
        ? pi.iterations.map((iteration) =>
            computeTeamIterationSchedule(
              { ...iteration, piId: pi.id },
              team.id,
              team.sprintOffsetWorkdays,
            ),
          )
        : [];
    const update = () => {
      const now = new Date();
      const clock = preferences
        ? getMultiClockTodayModel(
            now,
            preferences.homeTimeZone,
            preferences.additionalTimeZones,
          )
        : localClock(now, zone);
      const cadence = resolveTodayCadenceStatus(
        clock.dateText.replaceAll('/', '-'),
        pi,
        schedules,
      );
      setModel({ ...clock, piSprintText: cadence.label });
    };
    update();
    const timer = setInterval(update, 15000);
    return () => clearInterval(timer);
  }, [pi, team, preferences]);
  return (
    <div
      data-testid="today-widget"
      role="timer"
      aria-label="Current date, calendar week, PI and sprint status, and local time"
      className={`${styles.today} ${team ? styles.todayWithTeam : ''} ${model?.additionalClocks.length ? styles.todayWithAdditionalClocks : ''} ${hiddenForSearchOverlap ? styles.hideToday : ''}`}
    >
      <span className={styles.todayDate}>
        {model ? (
          <>
            <span className={styles.todayCalendar}>
              <span>{model.dateText}</span>
              <span aria-hidden="true">·</span>
              <span>{model.cwText}</span>
              <span aria-hidden="true">|</span>
            </span>
            <span>{model.piSprintText}</span>
          </>
        ) : (
          <span aria-hidden="true">&nbsp;</span>
        )}
      </span>
      <span className={styles.clockLine}>
        <span className={styles.clockEntry}>
          <time className={styles.clock}>
            {model?.primaryClock.time ?? '\u00a0'}
          </time>
          <span className={styles.zone}>{model?.primaryClock.zone}</span>
        </span>
        {model?.additionalClocks.map((clock, index) => (
          <span
            className={styles.clockEntry}
            key={preferences?.additionalTimeZones[index] ?? index}
          >
            <time className={`${styles.clock} ${styles.secondaryClock}`}>
              {clock.time}
            </time>
            <span className={styles.zone}>{clock.zone}</span>
          </span>
        ))}
      </span>
    </div>
  );
}
