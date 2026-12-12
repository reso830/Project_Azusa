'use client';

import { useCallback, useState } from 'react';
import { usePathname } from 'next/navigation';
import { NavigationMenu } from './NavigationMenu';
import { TodayWidget } from './TodayWidget';
import { ExpandableSearch } from './ExpandableSearch';
import { ProfileMenu } from './ProfileMenu';
import { HeaderContextSelector } from './HeaderContextSelector';
import { AsanohaBackground } from './AsanohaBackground';
import styles from './shell.module.css';

type Overlay = 'navigation' | 'profile' | 'team' | 'pi' | 'sprint' | 'search';

export function FloatingHeader() {
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const setOpen = useCallback((id: Overlay, open: boolean) => {
    setOverlay((current) => (open ? id : current === id ? null : current));
  }, []);
  const navigation = useCallback(
    (open: boolean) => setOpen('navigation', open),
    [setOpen],
  );
  const profile = useCallback(
    (open: boolean) => setOpen('profile', open),
    [setOpen],
  );
  const team = useCallback((open: boolean) => setOpen('team', open), [setOpen]);
  const pi = useCallback((open: boolean) => setOpen('pi', open), [setOpen]);
  const sprint = useCallback(
    (open: boolean) => setOpen('sprint', open),
    [setOpen],
  );
  const search = useCallback(
    (open: boolean) => setOpen('search', open),
    [setOpen],
  );
  const pathname = usePathname();
  const organization =
    pathname === '/settings' || pathname.startsWith('/settings/');
  const preferences =
    pathname === '/preferences' || pathname.startsWith('/preferences/');
  const hideContext = organization || preferences;
  const calendar = pathname === '/calendar';
  const registry = pathname === '/projects';
  return (
    <header className={styles.header}>
      <div aria-hidden="true" className={styles.headerFade}>
        <AsanohaBackground id="asanoha-header" />
      </div>
      <NavigationMenu
        open={overlay === 'navigation'}
        onOpenChange={navigation}
      />
      {!hideContext && (
        <>
          {registry ? (
            <nav
              aria-label="Context"
              id="registry-art-slot"
              className={styles.registryContext}
              inert={overlay !== null}
            />
          ) : (
            <HeaderContextSelector
              open={
                overlay === 'team' ||
                overlay === 'pi' ||
                (calendar && overlay === 'sprint')
                  ? overlay
                  : null
              }
              showSprint={calendar}
              onTeamOpenChange={team}
              onPiOpenChange={pi}
              onSprintOpenChange={sprint}
            />
          )}
          <TodayWidget hiddenForSearchOverlap={overlay === 'search'} />
        </>
      )}
      <div
        className={`${styles.headerActions} ${hideContext ? styles.organizationActions : ''}`}
      >
        <ExpandableSearch
          expanded={overlay === 'search'}
          onExpandedChange={search}
          placeholder={
            organization ? 'Search organization…' : 'Search stories, features…'
          }
        />
        <ProfileMenu open={overlay === 'profile'} onOpenChange={profile} />
      </div>
    </header>
  );
}
