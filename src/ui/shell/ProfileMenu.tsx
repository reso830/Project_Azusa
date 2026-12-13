'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { formatProfileSubtitle } from '../../domain/organization/context';
import {
  formatProfileMenuSubtitle,
  resolveAvatarInk,
} from '../../domain/preferences/resolution';
import { useOrganizationContext } from './OrganizationContext';
import { usePreferencesContext } from './PreferencesContext';
import { AboutDialog } from './AboutDialog';
import styles from './shell.module.css';

export function ProfileMenu({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [about, setAbout] = useState(false);
  const pathname = usePathname();
  const { selected } = useOrganizationContext();
  const { state, refresh } = usePreferencesContext();
  const member = state?.activeMember;
  const initials = member?.initials ?? 'SM';
  const avatarStyle = member
    ? {
        backgroundColor: member.avatarColor,
        color: resolveAvatarInk(member.avatarColor),
      }
    : undefined;
  const inPreferences =
    pathname === '/preferences' || pathname.startsWith('/preferences/');

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) onOpenChange(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  function closeAbout() {
    setAbout(false);
    trigger.current?.focus();
  }

  return (
    <>
      <div
        ref={root}
        className={styles.profile}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            onOpenChange(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && open) {
            event.preventDefault();
            onOpenChange(false);
            trigger.current?.focus();
          }
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key))
            return;
          event.preventDefault();
          if (!open) onOpenChange(true);
          const key = event.key;
          requestAnimationFrame(() => {
            const options = Array.from(
              root.current?.querySelectorAll<HTMLElement>(
                '[role="menuitem"]:not([aria-disabled])',
              ) ?? [],
            );
            const index = options.indexOf(
              document.activeElement as HTMLElement,
            );
            const next =
              key === 'Home'
                ? 0
                : key === 'End'
                  ? options.length - 1
                  : key === 'ArrowDown'
                    ? (index + 1) % options.length
                    : index <= 0
                      ? options.length - 1
                      : index - 1;
            options[next]?.focus();
          });
        }}
      >
        <button
          ref={trigger}
          className={styles.avatar}
          style={avatarStyle}
          aria-label={
            member
              ? `${initials}, Account menu for ${member.fullName}`
              : `Account menu for ${initials}`
          }
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? 'azusa-profile-menu' : undefined}
          onClick={() => onOpenChange(!open)}
        >
          {initials}
        </button>
        {open && (
          <div
            id="azusa-profile-menu"
            role="menu"
            aria-label="Account"
            className={styles.profilePanel}
          >
            <div className={styles.profileIdentity}>
              <span
                aria-hidden="true"
                className={styles.smallAvatar}
                style={avatarStyle}
              >
                {initials}
              </span>
              <span>
                <b>{member?.fullName ?? 'Scrum Master'}</b>
                <span className={styles.subtitle}>
                  {member
                    ? formatProfileMenuSubtitle(
                        member.role,
                        state?.teamDetails?.teamName,
                      )
                    : formatProfileSubtitle(selected)}
                </span>
              </span>
            </div>
            <Link
              href="/preferences"
              prefetch={false}
              role="menuitem"
              className={styles.profileItem}
              aria-current={inPreferences ? 'page' : undefined}
              onClick={() => onOpenChange(false)}
            >
              Preferences
            </Link>
            <Link
              href="/settings"
              prefetch={false}
              role="menuitem"
              className={styles.profileItem}
              aria-current={
                pathname === '/settings' || pathname.startsWith('/settings/')
                  ? 'page'
                  : undefined
              }
              onClick={() => onOpenChange(false)}
            >
              Settings
            </Link>
            <Link
              href="/glossary"
              prefetch={false}
              role="menuitem"
              className={styles.profileItem}
              aria-current={pathname === '/glossary' ? 'page' : undefined}
              onClick={() => onOpenChange(false)}
            >
              Glossary
            </Link>
            <button
              type="button"
              role="menuitem"
              className={styles.profileItem}
              onClick={() => {
                setAbout(true);
                onOpenChange(false);
              }}
            >
              About
            </button>
            <hr className={styles.profileDivider} />
            <span
              role="menuitem"
              aria-disabled="true"
              className={styles.profileItem}
            >
              Sign out{' '}
              <small>Available when Azusa supports multiple users</small>
            </span>
          </div>
        )}
      </div>
      {about && <AboutDialog onClose={closeAbout} />}
    </>
  );
}
