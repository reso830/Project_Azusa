import type { TeamPiBoardView } from '@/domain/pi-board';
import { useOrganizationContext } from '../shell/OrganizationContext';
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
  const { selected, trains, setTeamId, setPiId } = useOrganizationContext();
  return (
    <div className={s.filters}>
      <label>
        Team{' '}
        <select
          value={board.team.id}
          onChange={(e) => setTeamId(e.target.value)}
        >
          {trains.map((t) => (
            <optgroup key={t.id} label={t.name}>
              {t.teams.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label>
        PI{' '}
        <select value={board.pi.id} onChange={(e) => setPiId(e.target.value)}>
          {selected.train?.pis.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        View{' '}
        <select value={board.view} onChange={(e) => change(e.target.value)}>
          <option value="stories">Stories</option>
          <option value="features">Features</option>
        </select>
      </label>
      <button popoverTarget="highlights">
        Highlight {highlight.length || '▾'}
      </button>
      <div id="highlights" popover="auto" className={s.pop}>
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
            {f.name}
          </label>
        ))}
        <button onClick={() => set([])}>Clear</button>
      </div>
    </div>
  );
}
