import type { PageData } from './FeaturePageWorkspace';
import { Status } from '../pi-board/WorkItemBoardCard';
import s from './feature-page.module.css';
export function FeatureStoriesTable({
  stories,
  open,
  add,
}: {
  stories: PageData['stories'];
  open: (id: string) => void;
  add: () => void;
}) {
  return (
    <section>
      <h2>
        Stories <small>{stories.length} items</small>
      </h2>
      <div className={s.table}>
        <table>
          <thead>
            <tr>
              {['ID', 'Title', 'Sprint', 'SP', 'Owner', 'State'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stories.map((c) => (
              <tr key={c.id} onClick={() => open(c.id)}>
                <td>
                  <Status state={c.stateType} label={c.stateName} />{' '}
                  {c.workItemKey}
                </td>
                <td>
                  <button>{c.title}</button>
                </td>
                <td>
                  {c.sprintName ?? '—'}
                  {c.hasPiMismatch && (
                    <strong title={c.piName ?? ''}> · Outside PI</strong>
                  )}
                </td>
                <td>
                  {c.sizeSp == null ? '—' : String(c.sizeSp).padStart(2, '0')}
                </td>
                <td>
                  {c.owner ? (
                    <span
                      className={s.avatar}
                      title={c.owner.fullName}
                      style={{ background: c.owner.avatarColor }}
                    >
                      {c.owner.initials}
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  <b style={{ background: c.stateColor + '22' }}>
                    {c.stateName}
                  </b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button onClick={add}>+ Add story</button>
    </section>
  );
}
