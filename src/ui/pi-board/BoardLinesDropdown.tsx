import { KumikoIcon } from '../icons/KumikoIcon';
import s from './pi-board.module.css';

export type LinesMode = 'all' | 'card' | 'none';
const modes = [
  ['all', 'All', 'Every dependency on the board'],
  ['card', 'Selected card', 'Click a card to see only its chain'],
  ['none', 'None', 'Hide all lines'],
] as const;

export function BoardLinesDropdown({
  value,
  change,
}: {
  value: LinesMode;
  change: (mode: LinesMode) => void;
}) {
  const name = modes.find((m) => m[0] === value)![1];
  return (
    <>
      <button
        className={s.linesButton}
        popoverTarget="lines"
        aria-haspopup="listbox"
      >
        <span>Lines</span> <b>{name}</b>
        <KumikoIcon name="chevron" size={14} />
      </button>
      <div
        id="lines"
        popover="auto"
        role="listbox"
        aria-label="Dependency lines"
        className={s.pop + ' ' + s.menu + ' ' + s.linesMenu}
      >
        {modes.map(([id, label, meta]) => (
          <button
            key={id}
            role="option"
            aria-selected={id === value}
            popoverTarget="lines"
            popoverTargetAction="hide"
            onClick={() => change(id)}
          >
            <span>
              {label}
              <small>{meta}</small>
            </span>
            {id === value && <KumikoIcon name="check" size={16} />}
          </button>
        ))}
      </div>
    </>
  );
}
