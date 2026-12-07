import { KumikoIcon } from '../icons/KumikoIcon';
import styles from './settings.module.css';

export function SettingsArtPicker({
  arts,
  value,
  onChange,
}: {
  arts: readonly { id: string; name: string; recordStatus?: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <span className={styles.artPicker}>
      <select
        aria-label="ART"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      >
        {arts.map(({ id, name, recordStatus }) => (
          <option key={id} value={id}>
            {recordStatus === 'archived' ? `${name} (Archived)` : name}
          </option>
        ))}
      </select>
      <KumikoIcon name="chevron" size={13} />
    </span>
  );
}
