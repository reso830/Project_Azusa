import type { ReactNode } from 'react';
import { SettingsShell } from '@/ui/settings/SettingsShell';

export const metadata = { title: 'Settings · Azusa' };

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return <SettingsShell>{children}</SettingsShell>;
}
