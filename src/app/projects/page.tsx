import { RegistryWorkspace } from '@/ui/registry/RegistryWorkspace';
import styles from '@/ui/registry/registry.module.css';

export const metadata = { title: 'Projects & features · Azusa' };
export const dynamic = 'force-dynamic';

export default function Page() {
  return (
    <div className={styles.workspace}>
      <h1>Projects &amp; features</h1>
      <RegistryWorkspace />
    </div>
  );
}
