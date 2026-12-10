'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, useRef, useState, type ReactNode } from 'react';
import { formatProfileMenuSubtitle } from '@/domain/preferences/resolution';
import { usePreferencesContext } from '../shell/PreferencesContext';
import { PreferencesSelect } from './PreferencesSelect';
import styles from './preferences.module.css';

const sections = [
  ['profile', 'Profile'],
  ['time-and-calendar', 'Time and calendar'],
  ['start-up', 'Start-up'],
] as const;

export const peopleSettingsHref = '/settings/organization/arts-and-teams';

export function usePreferenceAutosave() {
  const { savePreferences } = usePreferencesContext();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(0);

  async function save(patch: Parameters<typeof savePreferences>[0]) {
    pending.current += 1;
    setStatus('Saving…');
    setError('');
    const result = await savePreferences(patch);
    pending.current -= 1;
    if (!pending.current) setStatus(result.ok ? 'Saved' : '');
    if (!result.ok) setError(result.error.message);
    return result.ok;
  }

  return { save, status, error };
}

export function SaveFeedback({
  status,
  error,
}: {
  status: string;
  error: string;
}) {
  return (
    <>
      <p role="status" className={styles.status}>
        {status}
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </>
  );
}

function OperatorSelection() {
  const { state, selectOperator } = usePreferencesContext();
  const [memberId, setMemberId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const members = state?.selectableMembers ?? [];
  const selected = members.some(({ id }) => id === memberId) ? memberId : '';

  return (
    <div className={styles.cards}>
      <section aria-labelledby="operator-title">
        <h2 id="operator-title">Choose your local profile</h2>
        {state?.status === 'archived_or_missing' && (
          <p>
            {state.archivedMemberName
              ? `The linked profile for ${state.archivedMemberName} is archived.`
              : 'The linked profile is unavailable.'}{' '}
            Choose an active Member to continue.
          </p>
        )}
        {members.length === 0 ? (
          <p>
            No active Members are available. Add a Member in{' '}
            <Link href={peopleSettingsHref}>Settings › ARTs and teams</Link>.
          </p>
        ) : (
          <form
            className={styles.operatorForm}
            onSubmit={async (event) => {
              event.preventDefault();
              if (!selected || saving) return;
              setSaving(true);
              setError('');
              const result = await selectOperator(selected);
              if (!result.ok) setError(result.error.message);
              setSaving(false);
            }}
          >
            <label className={styles.field}>
              <span>Member</span>
              <PreferencesSelect
                value={selected}
                disabled={saving}
                onChange={(event) => setMemberId(event.target.value)}
              >
                <option value="">Select a Member</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.fullName} ·{' '}
                    {formatProfileMenuSubtitle(member.role, member.teamName)}
                  </option>
                ))}
              </PreferencesSelect>
            </label>
            <button className={styles.primary} disabled={!selected || saving}>
              {saving ? 'Linking profile…' : 'Link profile'}
            </button>
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
          </form>
        )}
      </section>
    </div>
  );
}

export function PreferencesShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { state, settled, unavailable, loading, refresh } =
    usePreferencesContext();

  // Render the index page's server redirect even before an operator is linked.
  if (pathname === '/preferences') return children;

  return (
    <div className={styles.shell}>
      <nav aria-label="Preferences sections" className={styles.nav}>
        <h1>Preferences</h1>
        {sections.map(([route, name]) => {
          const href = `/preferences/${route}`;
          return (
            <Link
              key={route}
              href={href}
              prefetch={false}
              aria-current={pathname === href ? 'page' : undefined}
            >
              {name}
            </Link>
          );
        })}
      </nav>
      <div className={styles.content}>
        {unavailable && (
          <div className={styles.cards}>
            <section>
              <h2>Preferences unavailable</h2>
              <p role="alert" className={styles.error}>
                The local database could not be reached. Try again.
              </p>
              <button
                type="button"
                className={styles.button}
                disabled={loading}
                onClick={() => void refresh()}
              >
                Retry
              </button>
            </section>
          </div>
        )}
        {!settled && <p role="status">Loading Preferences…</p>}
        {state?.activeMember && state.preferences ? (
          <Fragment key={state.activeMember.id}>{children}</Fragment>
        ) : state ? (
          <OperatorSelection />
        ) : null}
      </div>
    </div>
  );
}
