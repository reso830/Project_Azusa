import { KumikoIcon } from '../icons/KumikoIcon';
import styles from './registry.module.css';

export function RegistryErrorBox({
  id,
  message,
}: {
  id?: string;
  message: string;
}) {
  return (
    <div id={id} className={styles.errorBox} role="alert">
      <KumikoIcon name="warning" size={16} />
      <span>{message}</span>
    </div>
  );
}
