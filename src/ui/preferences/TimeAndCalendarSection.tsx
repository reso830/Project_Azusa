'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatLocalDate,
  formatTimeZoneOption,
  getMultiClockTodayModel,
} from '@/domain/calendar/iso-week';
import { resolveTodayCadenceStatus } from '@/domain/organization/cadence';
import { KumikoIcon } from '../icons/KumikoIcon';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { usePreferencesContext } from '../shell/PreferencesContext';
import { MiniCalendarPreview } from './MiniCalendarPreview';
import { SaveFeedback, usePreferenceAutosave } from './PreferencesShell';
import { PreferencesSelect } from './PreferencesSelect';
import styles from './preferences.module.css';

export function TimeAndCalendarSection() {
  const { state } = usePreferencesContext();
  const { selected, sprintSchedules } = useOrganizationContext();
  const { homeTimeZone, additionalTimeZones, weekStartsOn } =
    state!.preferences!;
  const zones = state!.supportedTimeZones;
  const { save, status, error } = usePreferenceAutosave();
  const [now, setNow] = useState(() => new Date());
  const [adding, setAdding] = useState(false);
  const [savingClock, setSavingClock] = useState(false);
  const [pendingWeekStart, setPendingWeekStart] =
    useState<typeof weekStartsOn>();
  const weekSaveRevision = useRef(0);
  const shownWeekStart = pendingWeekStart ?? weekStartsOn;
  const focusNewClock = useCallback((input: HTMLSelectElement | null) => {
    input?.focus();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const options = useMemo(
    () => zones.map((zone) => [zone, formatTimeZoneOption(zone, now)] as const),
    [zones, now],
  );
  const today = formatLocalDate(now, homeTimeZone).replaceAll('/', '-');
  const cadence = resolveTodayCadenceStatus(
    today,
    selected.pi,
    sprintSchedules,
  );
  const model = getMultiClockTodayModel(
    now,
    homeTimeZone,
    additionalTimeZones,
    cadence.label,
  );
  const pendingSlot = adding && additionalTimeZones.length < 2;
  const full = additionalTimeZones.length + Number(pendingSlot) >= 2;

  function zoneOptions(current: string, excluded: string[]) {
    const offered = options.filter(
      ([zone]) => zone === current || !excluded.includes(zone),
    );
    return (
      <>
        {!current && (
          <option value="" disabled>
            Select a time zone
          </option>
        )}
        {current && !zones.includes(current) && (
          <option value={current}>{formatTimeZoneOption(current, now)}</option>
        )}
        {offered.map(([zone, label]) => (
          <option value={zone} key={zone}>
            {label}
          </option>
        ))}
      </>
    );
  }

  async function saveClock(
    patch: { homeTimeZone: string } | { additionalTimeZones: string[] },
  ) {
    setSavingClock(true);
    const saved = await save(patch);
    setSavingClock(false);
    return saved;
  }

  return (
    <>
      <header className={styles.heading}>
        <h2>Time and calendar</h2>
        <p>Your clocks and how calendars are laid out for you.</p>
      </header>
      <div className={styles.cards}>
        <section aria-labelledby="home-zone-title">
          <h3 id="home-zone-title">Select your time zone</h3>
          <PreferencesSelect
            className={styles.wide}
            aria-labelledby="home-zone-title"
            value={homeTimeZone}
            disabled={savingClock}
            onChange={(event) =>
              void saveClock({ homeTimeZone: event.target.value })
            }
          >
            {zoneOptions(homeTimeZone, additionalTimeZones)}
          </PreferencesSelect>
        </section>
        <section aria-labelledby="additional-clocks-title">
          <h3 id="additional-clocks-title">Additional clocks</h3>
          <div className={styles.clockRows}>
            {[...additionalTimeZones, ...(pendingSlot ? [''] : [])].map(
              (zone, index) => (
                <div className={styles.clockRow} key={index}>
                  <PreferencesSelect
                    ref={zone ? undefined : focusNewClock}
                    aria-label={`Additional clock ${index + 1}`}
                    value={zone}
                    disabled={savingClock}
                    className={styles.wide}
                    onChange={async (event) => {
                      const next = [...additionalTimeZones];
                      next[index] = event.target.value;
                      if (
                        (await saveClock({ additionalTimeZones: next })) &&
                        !zone
                      )
                        setAdding(false);
                    }}
                  >
                    {zoneOptions(zone, [homeTimeZone, ...additionalTimeZones])}
                  </PreferencesSelect>
                  <button
                    type="button"
                    className={styles.remove}
                    title="Remove"
                    aria-label={`Remove additional clock ${index + 1}`}
                    disabled={savingClock}
                    onClick={() => {
                      if (!zone) setAdding(false);
                      else
                        void saveClock({
                          additionalTimeZones: additionalTimeZones.filter(
                            (_, position) => position !== index,
                          ),
                        });
                    }}
                  >
                    <KumikoIcon name="close" size={14} />
                  </button>
                </div>
              ),
            )}
          </div>
          <button
            type="button"
            className={styles.addClock}
            disabled={full || adding || savingClock}
            title={full ? 'Up to 2 more clocks' : undefined}
            onClick={() => setAdding(true)}
          >
            <KumikoIcon name="add" size={12} /> Add clock
          </button>
          <p className={styles.info}>
            <KumikoIcon name="info" size={16} /> Up to 2 more clocks. They show
            next to yours in the today widget, with yours in orange.
          </p>
          <div
            className={styles.todayPreview}
            role="region"
            aria-label="Today widget preview"
          >
            <p>
              {model.dateText} · {model.cwText} | {model.piSprintText}
            </p>
            <div className={styles.previewClocks}>
              <span className={styles.primaryClock}>
                <time>{model.primaryClock.time}</time>{' '}
                <small>{model.primaryClock.zone}</small>
              </span>
              {model.additionalClocks.map(({ time, zone }, index) => (
                <span key={additionalTimeZones[index]}>
                  <time>{time}</time> <small>{zone}</small>
                </span>
              ))}
            </div>
          </div>
        </section>
        <section aria-labelledby="week-starts-on-title">
          <div className={styles.subheading}>
            <h3 id="week-starts-on-title">Week starts on</h3>
            <p>
              Used by calendars and date pickers. Calendar weeks (CW) always
              follow ISO and start on Monday.
            </p>
          </div>
          <div
            className={styles.segmented}
            role="radiogroup"
            aria-labelledby="week-starts-on-title"
          >
            {(['monday', 'sunday'] as const).map((day) => (
              <label key={day}>
                <input
                  type="radio"
                  name="week-starts-on"
                  checked={shownWeekStart === day}
                  onChange={async () => {
                    const revision = ++weekSaveRevision.current;
                    setPendingWeekStart(day);
                    await save({ weekStartsOn: day });
                    if (weekSaveRevision.current === revision)
                      setPendingWeekStart(undefined);
                  }}
                />
                {day === 'monday' ? 'Monday' : 'Sunday'}
              </label>
            ))}
          </div>
          <MiniCalendarPreview today={today} weekStartsOn={shownWeekStart} />
        </section>
      </div>
      <SaveFeedback status={status} error={error} />
    </>
  );
}
