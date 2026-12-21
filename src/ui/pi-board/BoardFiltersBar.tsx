import type { TeamPiBoardView } from '@/domain/pi-board';
import { KumikoIcon } from '../icons/KumikoIcon';
import { getFeaturePastel } from '@/domain/registry/feature-palette';
import s from './pi-board.module.css';
export function BoardFiltersBar({
  board,
  change,
  highlight,
  set,
}: {
  board: TeamPiBoardView;
  change: (v: string) => void;
  highlight: string[];
  set: (v: string[]) => void;
}) {
  const selected = board.features.filter((f) => highlight.includes(f.id));
  const options = [
    ['stories', 'Stories', 'Every story and bug as its own card'],
    ['features', 'Features', 'One card per feature, spanning its sprints'],
  ] as const;
  return (
    <div className={s.filters}>
      <button popoverTarget="boardViews">
        View <b>{board.view === 'stories' ? 'Stories' : 'Features'}</b>
        <KumikoIcon name="chevron" size={16} />
      </button>
      <div popover="auto" id="boardViews" className={s.options}>
        {options.map(([id, name, detail]) => (
          <button
            key={id}
            aria-pressed={board.view === id}
            onClick={(e) => {
              e.currentTarget.parentElement?.hidePopover();
              change(id);
            }}
          >
            <span>
              {name}
              <small>{detail}</small>
            </span>
            {board.view === id && <KumikoIcon name="check" size={16} />}
          </button>
        ))}
      </div>
      <button popoverTarget="highlights">
        Highlight{' '}
        {selected.slice(0, 4).map((f) => (
          <i
            key={f.id}
            style={{ background: getFeaturePastel(f.colorToken).swatch }}
          />
        ))}
        <b>
          {selected.length === 0
            ? 'None'
            : selected.length === 1
              ? selected[0]!.featureKey + ' ' + selected[0]!.name
              : selected.length + ' features'}
        </b>
        <KumikoIcon name="chevron" size={16} />
      </button>
      <div id="highlights" popover="auto" className={s.options}>
        <strong>Highlight features</strong>
        {board.features.map((f) => (
          <label key={f.id}>
            <input
              type="checkbox"
              checked={highlight.includes(f.id)}
              onChange={(e) =>
                set(
                  e.target.checked
                    ? [...highlight, f.id]
                    : highlight.filter((id) => id !== f.id),
                )
              }
            />
            <i style={{ background: getFeaturePastel(f.colorToken).swatch }} />
            {f.featureKey} {f.name}
          </label>
        ))}
        {!board.features.length && <p>No features</p>}
        {!!selected.length && (
          <button onClick={() => set([])}>Clear highlight</button>
        )}
      </div>
    </div>
  );
}
