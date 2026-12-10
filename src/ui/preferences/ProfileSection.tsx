'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatMemberRoleLabel,
  resolveAvatarInk,
} from '@/domain/preferences/resolution';
import {
  AVATAR_SWATCHES,
  UpdateProfileSchema,
} from '@/domain/preferences/schemas';
import { usePreferencesContext } from '../shell/PreferencesContext';
import { peopleSettingsHref } from './PreferencesShell';
import styles from './preferences.module.css';

const fields = [
  ['fullName', 'Display name'],
  ['nickname', 'Short name'],
  ['initials', 'Initials'],
] as const;
type Field = (typeof fields)[number][0] | 'avatarColor';

export function ProfileSection() {
  const { state, saveProfile, unlinkOperator } = usePreferencesContext();
  const member = state!.activeMember!;
  const details = state!.teamDetails;
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [status, setStatus] = useState('');
  const revision = useRef<Partial<Record<Field, number>>>({});
  const pending = useRef<Partial<Record<Field, number>>>({});
  const colourInput = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const confirmMemberId = useRef<string>(null);
  const [unlinking, setUnlinking] = useState(false);
  const [unlinkError, setUnlinkError] = useState('');

  function edit(field: Field, value: string) {
    revision.current[field] = (revision.current[field] ?? 0) + 1;
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setStatus('');
  }

  const commit = useCallback(
    async (field: Field, input: string) => {
      const value = input.trim();
      const version = (revision.current[field] ?? 0) + 1;
      revision.current[field] = version;
      if (value === member[field] && pending.current[field] === undefined) {
        setDraft((current) => ({ ...current, [field]: undefined }));
        return;
      }
      const parsed = UpdateProfileSchema.safeParse({
        memberId: member.id,
        [field]: value,
      });
      const invalid =
        field === 'initials' && value.length > 3
          ? 'Enter up to three initials.'
          : parsed.success
            ? ''
            : (parsed.error.issues[0]?.message ?? 'Enter a valid value.');
      if (invalid) {
        setDraft((current) => ({ ...current, [field]: undefined }));
        setErrors((current) => ({ ...current, [field]: invalid }));
        return;
      }

      setDraft((current) => ({ ...current, [field]: value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
      setStatus('Saving…');
      pending.current[field] = version;
      const result = await saveProfile({ [field]: value });
      if (pending.current[field] === version) delete pending.current[field];
      if (revision.current[field] !== version) return;
      setDraft((current) => ({ ...current, [field]: undefined }));
      if (!result.ok)
        setErrors((current) => ({ ...current, [field]: result.error.message }));
      setStatus(
        Object.keys(pending.current).length
          ? 'Saving…'
          : result.ok
            ? 'Saved'
            : '',
      );
    },
    [member, saveProfile],
  );

  useEffect(() => {
    const input = colourInput.current!;
    const saveColour = () =>
      void commit('avatarColor', input.value.toUpperCase());
    // A native change event commits the picker; input events only update the preview.
    input.addEventListener('change', saveColour);
    return () => input.removeEventListener('change', saveColour);
  }, [commit]);

  const initials = draft.initials ?? member.initials;
  const colour = draft.avatarColor ?? member.avatarColor.toUpperCase();
  const custom = !AVATAR_SWATCHES.some((swatch) => swatch === colour);

  return (
    <>
      <header className={styles.heading}>
        <h2>Profile</h2>
        <p>
          How you appear across Azusa: on cards, boards and in the team strip.
        </p>
      </header>
      <div className={styles.cards}>
        <section aria-labelledby="profile-name">
          <h3 id="profile-name">Name</h3>
          <div className={styles.nameRow}>
            <span
              aria-hidden="true"
              data-testid="avatar-preview"
              className={styles.avatar}
              style={{
                backgroundColor: colour,
                color: resolveAvatarInk(colour),
              }}
            >
              {initials}
            </span>
            <div className={styles.nameFields}>
              {fields.map(([field, label]) => (
                <label className={styles.field} key={field}>
                  <span id={`profile-${field}-label`}>{label}</span>
                  <input
                    aria-labelledby={`profile-${field}-label`}
                    className={
                      field === 'initials' ? styles.initials : undefined
                    }
                    value={draft[field] ?? member[field]}
                    maxLength={field === 'initials' ? 3 : undefined}
                    aria-invalid={Boolean(errors[field])}
                    aria-describedby={
                      errors[field] ? `profile-${field}-error` : undefined
                    }
                    onChange={(event) =>
                      edit(
                        field,
                        field === 'initials'
                          ? event.target.value.toUpperCase()
                          : event.target.value,
                      )
                    }
                    onBlur={(event) => {
                      if (draft[field] !== undefined)
                        void commit(field, event.target.value);
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === 'Enter' &&
                        !event.nativeEvent.isComposing
                      )
                        event.currentTarget.blur();
                    }}
                  />
                  {errors[field] && (
                    <span
                      id={`profile-${field}-error`}
                      className={styles.error}
                      role="alert"
                    >
                      {errors[field]}
                    </span>
                  )}
                </label>
              ))}
            </div>
          </div>
        </section>
        <section aria-labelledby="profile-avatar-colour">
          <h3 id="profile-avatar-colour">Avatar colour</h3>
          <div className={styles.swatchRow}>
            <div
              className={styles.swatches}
              role="radiogroup"
              aria-labelledby="profile-avatar-colour"
            >
              {AVATAR_SWATCHES.map((swatch) => (
                <label
                  key={swatch}
                  className={styles.swatch}
                  style={{ backgroundColor: swatch }}
                >
                  <input
                    type="radio"
                    name="avatar-colour"
                    aria-label={swatch}
                    checked={swatch === colour}
                    onChange={() => void commit('avatarColor', swatch)}
                  />
                </label>
              ))}
            </div>
            <label
              title="Custom colour"
              className={`${styles.swatch} ${styles.custom}`}
              data-custom-selected={custom || undefined}
            >
              <span aria-hidden="true">+</span>
              <input
                ref={colourInput}
                type="color"
                aria-label="Custom colour"
                value={colour.toLowerCase()}
                onInput={(event) =>
                  edit('avatarColor', event.currentTarget.value.toUpperCase())
                }
                onChange={() => {}}
              />
            </label>
          </div>
          {errors.avatarColor && (
            <p role="alert" className={styles.error}>
              {errors.avatarColor}
            </p>
          )}
        </section>
        <section aria-labelledby="profile-team-details">
          <h3 id="profile-team-details">Team details</h3>
          <dl className={styles.details}>
            <div>
              <dt>Role</dt>
              <dd>{details?.role ?? formatMemberRoleLabel(member.role)}</dd>
            </div>
            <div>
              <dt>Team</dt>
              <dd>
                {details?.teamName
                  ? `${details.teamName} · ${details.trainName}`
                  : 'Unassigned'}
              </dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd className={styles.location}>
                {details ? (
                  <>
                    <b>{details.locationCode}</b>
                    {details.locationName}
                  </>
                ) : (
                  'Unassigned'
                )}
              </dd>
            </div>
          </dl>
          <div className={styles.footer}>
            <p>
              Set by your team in{' '}
              <Link href={peopleSettingsHref}>Settings › ARTs and teams</Link>.
            </p>
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => {
                confirmMemberId.current = member.id;
                setUnlinkError('');
                dialog.current?.showModal();
              }}
            >
              Not you? Unlink
            </button>
          </div>
        </section>
      </div>
      <p role="status" className={styles.status}>
        {status}
      </p>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="unlink-title"
        onCancel={(event) => {
          if (unlinking) event.preventDefault();
        }}
      >
        <h2 id="unlink-title">Unlink local profile?</h2>
        <p>
          You can choose another Member. {member.fullName}’s preferences will be
          kept.
        </p>
        {unlinkError && (
          <p role="alert" className={styles.error}>
            {unlinkError}
          </p>
        )}
        <div className={styles.dialogActions}>
          <button
            type="button"
            className={styles.button}
            disabled={unlinking}
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          <button
            type="button"
            className={styles.primary}
            disabled={unlinking}
            onClick={async () => {
              const id = confirmMemberId.current;
              if (!id || unlinking) return;
              setUnlinking(true);
              setUnlinkError('');
              const result = await unlinkOperator(id);
              if (result.ok) dialog.current?.close();
              else setUnlinkError(result.error.message);
              setUnlinking(false);
            }}
          >
            Unlink
          </button>
        </div>
      </dialog>
    </>
  );
}
