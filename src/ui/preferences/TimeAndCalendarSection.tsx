'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatLocalDate,
  getMultiClockTodayModel,
  getTimeZoneOption,
} from '@/domain/calendar/iso-week';
import { resolveTodayCadenceStatus } from '@/domain/organization/cadence';
import { KumikoIcon } from '../icons/KumikoIcon';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { usePreferencesContext } from '../shell/PreferencesContext';
import {
  PreferenceHeading,
  SaveError,
  usePreferenceAutosave,
} from './PreferencesShell';
import { TimeZonePicker } from './TimeZonePicker';
import styles from './preferences.module.css';

export function TimeAndCalendarSection() {
  const { state } = usePreferencesContext();
  const { selected, sprintSchedules } = useOrganizationContext();
  const { homeTimeZone, additionalTimeZones, weekStartsOn } =
    state!.preferences!;
  const zones = state!.supportedTimeZones;
  const { save, status, errors } = usePreferenceAutosave();
  const [now, setNow] = useState(() => new Date());
  const [adding, setAdding] = useState(false);
  const [savingClock, setSavingClock] = useState(false);
  const [pendingWeekStart, setPendingWeekStart] =
    useState<typeof weekStartsOn>();
  const weekSaveRevision = useRef(0);
  const shownWeekStart = pendingWeekStart ?? weekStartsOn;

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const options = useMemo(
    () =>
      [...new Set([...zones, homeTimeZone, ...additionalTimeZones])]
        .map((zone) => getTimeZoneOption(zone, now))
        .sort(
          (a, b) =>
            b.offsetMinutes - a.offsetMinutes ||
            a.value.localeCompare(b.value, 'en'),
        ),
    [zones, homeTimeZone, additionalTimeZones, now],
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
    return options.filter(
      ({ value }) => value === current || !excluded.includes(value),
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
      <PreferenceHeading title="Time and calendar" status={status}>
        Your clocks and how calendars are laid out for you.
      </PreferenceHeading>
      <div className={`${styles.cards} ${styles.timeCards}`}>
        <section aria-labelledby="home-zone-title">
          <h3 id="home-zone-title">Select your time zone</h3>
          <TimeZonePicker
            label="Select your time zone"
            options={zoneOptions(homeTimeZone, additionalTimeZones)}
            value={homeTimeZone}
            disabled={savingClock}
            onChange={(value) => void saveClock({ homeTimeZone: value })}
          />
          <SaveError message={errors.homeTimeZone} />
        </section>
        <section aria-labelledby="additional-clocks-title">
          <h3 id="additional-clocks-title">Additional clocks</h3>
          <div className={styles.clockRows}>
            {[...additionalTimeZones, ...(pendingSlot ? [''] : [])].map(
              (zone, index) => (
                <div className={styles.clockRow} key={index}>
                  <TimeZonePicker
                    label={`Additional clock ${index + 1}`}
                    options={zoneOptions(zone, [
                      homeTimeZone,
                      ...additionalTimeZones,
                    ])}
                    value={zone}
                    disabled={savingClock}
                    onChange={async (value) => {
                      const next = [...additionalTimeZones];
                      next[index] = value;
                      if (
                        (await saveClock({ additionalTimeZones: next })) &&
                        !zone
                      )
                        setAdding(false);
                    }}
                  />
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
          <SaveError message={errors.additionalTimeZones} />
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
              Saved for future calendar layouts and date pickers. ISO calendar
              weeks (CW) always start on Monday.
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
          <SaveError message={errors.weekStartsOn} />
        </section>
      </div>
    </>
  );
}
