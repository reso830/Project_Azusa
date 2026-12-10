'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { usePreferencesContext } from './PreferencesContext';

const launchKey = 'azusa:launch-handled';

export function StartupRedirect() {
  const pathname = usePathname();
  const router = useRouter();
  const { state, settled } = usePreferencesContext();
  const status = state?.status;
  const destination = state?.preferences?.resolvedStartupHref;
  const launch = useRef<'pending' | 'handled' | undefined>(undefined);

  useEffect(() => {
    if (launch.current === undefined) {
      launch.current = 'handled';
      try {
        if (sessionStorage.getItem(launchKey)) return;
        sessionStorage.setItem(launchKey, '1');
      } catch {
        return;
      }
      if (pathname === '/') launch.current = 'pending';
    }
    if (launch.current !== 'pending') return;
    if (pathname !== '/') {
      launch.current = 'handled';
      return;
    }
    if (!settled) {
      function cancelOnNavigation(event: MouseEvent) {
        if (
          event.button ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey
        )
          return;
        const link =
          event.target instanceof Element && event.target.closest('a[href]');
        if (
          link instanceof HTMLAnchorElement &&
          (!link.target || link.target === '_self') &&
          !link.hasAttribute('download') &&
          link.origin === window.location.origin &&
          link.pathname !== '/'
        ) {
          launch.current = 'handled';
        }
      }

      document.addEventListener('click', cancelOnNavigation, true);
      return () =>
        document.removeEventListener('click', cancelOnNavigation, true);
    }
    launch.current = 'handled';
    if (status === 'active')
      router.replace(destination === '/calendar' ? '/calendar' : '/capacity');
  }, [destination, pathname, router, settled, status]);

  return null;
}
