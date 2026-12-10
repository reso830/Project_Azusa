import type { ReactNode } from 'react';
import { PreferencesShell } from '@/ui/preferences/PreferencesShell';

export const metadata = { title: 'Preferences · Azusa' };

export default function Layout({ children }: { children: ReactNode }) {
  return <PreferencesShell>{children}</PreferencesShell>;
}
