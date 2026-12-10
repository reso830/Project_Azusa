'use client';

import { useState } from 'react';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { usePreferencesContext } from '../shell/PreferencesContext';
import {
  PreferenceHeading,
  SaveError,
  usePreferenceAutosave,
} from './PreferencesShell';
import { PreferencesSelect } from './PreferencesSelect';
import styles from './preferences.module.css';

export function StartUpSection() {
  const { state } = usePreferencesContext();
  const { trains, loading, unavailable, refresh } = useOrganizationContext();
  const {
    resolvedStartupHref,
    defaultTeamId,
    defaultTeamStatus,
    defaultTrainId,
  } = state!.preferences!;
  const { save, status, errors } = usePreferenceAutosave();
  const [emptyArt, setEmptyArt] = useState('');
  const [savingTeam, setSavingTeam] = useState(false);
  const activeTrains = trains.filter(
    (train) => train.recordStatus === 'active',
  );
  const art = activeTrains.find(
    (train) => train.id === (emptyArt || defaultTrainId),
  );
  const teams =
    art?.teams.filter((team) => team.recordStatus === 'active') ?? [];
  const teamId = teams.some((team) => team.id === defaultTeamId)
    ? defaultTeamId!
    : '';

  async function saveTeam(id: string | null) {
    setSavingTeam(true);
    const saved = await save({ defaultTeamId: id });
    setSavingTeam(false);
    return saved;
  }

  return (
    <>
      <PreferenceHeading title="Start-up" status={status}>
        What Azusa shows when you open it.
      </PreferenceHeading>
      <div className={styles.cards}>
        <section aria-labelledby="launch-title">
          <h3 id="launch-title">Open on launch</h3>
          <label className={`${styles.field} ${styles.wide}`}>
            <span id="startup-screen-label">Screen</span>
            <PreferencesSelect
              aria-labelledby="startup-screen-label"
              value={
                resolvedStartupHref === '/calendar' ? 'calendar' : 'capacity'
              }
              onChange={(event) =>
                void save({
                  startupScreen:
                    event.target.value === 'calendar' ? 'calendar' : 'capacity',
                })
              }
            >
              <option value="capacity">Capacity planner</option>
              <option value="calendar">Team calendar</option>
            </PreferencesSelect>
          </label>
          <SaveError message={errors.startupScreen} />
        </section>
        <section aria-labelledby="default-team-title">
          <div className={styles.subheading}>
            <h3 id="default-team-title">Default team</h3>
            <p>
              Where boards and planners open when you haven’t picked a team yet.
            </p>
          </div>
          {defaultTeamStatus === 'unavailable' && (
            <p className={styles.caption}>
              Your previous default Team is unavailable. Choose an active Team
              or clear the preference.
            </p>
          )}
          {unavailable && (
            <>
              <p role="alert" className={styles.error}>
                ARTs and Teams are unavailable.
              </p>
              <button
                type="button"
                className={styles.button}
                disabled={loading}
                onClick={() => void refresh()}
              >
                Retry loading ARTs and Teams
              </button>
            </>
          )}
          <div className={styles.teamFields}>
            <label className={styles.field}>
              <span id="startup-art-label">ART</span>
              <PreferencesSelect
                aria-labelledby="startup-art-label"
                value={art?.id ?? ''}
                disabled={loading || unavailable || savingTeam}
                onChange={async (event) => {
                  const train = activeTrains.find(
                    ({ id }) => id === event.target.value,
                  );
                  const first = train?.teams.find(
                    (team) => team.recordStatus === 'active',
                  );
                  if (first) {
                    if (await saveTeam(first.id)) setEmptyArt('');
                  } else if (train) setEmptyArt(train.id);
                  else if (await saveTeam(null)) setEmptyArt('');
                }}
              >
                <option value="">Select an ART</option>
                {activeTrains.map((train) => (
                  <option key={train.id} value={train.id}>
                    {train.name}
                  </option>
                ))}
              </PreferencesSelect>
            </label>
            <label className={styles.field}>
              <span id="startup-team-label">Team</span>
              <PreferencesSelect
                aria-labelledby="startup-team-label"
                value={
                  teamId || (defaultTeamStatus !== 'none' ? 'unavailable' : '')
                }
                disabled={loading || savingTeam}
                onChange={(event) => void saveTeam(event.target.value || null)}
              >
                {defaultTeamStatus !== 'none' && !teamId && (
                  <option value="unavailable" disabled>
                    {defaultTeamStatus === 'unavailable'
                      ? 'Unavailable Team'
                      : 'Choose a Team'}
                  </option>
                )}
                <option value="">No default team</option>
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </PreferencesSelect>
            </label>
          </div>
          <SaveError message={errors.defaultTeamId} />
          {art && teams.length === 0 && (
            <p className={styles.caption}>This ART has no active Teams.</p>
          )}
        </section>
      </div>
    </>
  );
}
