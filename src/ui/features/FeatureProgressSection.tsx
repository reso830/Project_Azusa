import type { PageData } from './FeaturePageWorkspace';
import { sprintDisplayName } from '@/domain/organization/cadence';
import s from './feature-page.module.css';
export function FeatureProgressSection({
  progress: p,
}: {
  progress: PageData['progress'];
}) {
  return (
    <section>
      <h2>Progress</h2>
      <p className={s.spaced}>
        <span>
          <b className={s.total}>{p.doneSp}</b> / {p.totalSp} SP done
        </span>
        <span>
          {p.doneStories} of {p.totalStories} stories done · {p.inProgressSp} SP
          in progress
        </span>
      </p>
      <div className={s.progress}>
        <i style={{ width: (p.doneSp / (p.totalSp || 1)) * 100 + '%' }} />
        <i style={{ width: (p.inProgressSp / (p.totalSp || 1)) * 100 + '%' }} />
      </div>
      <small className={s.spaced}>
        {['Done', 'In progress', 'Not started'].map((label) => (
          <span key={label}>
            <span aria-hidden="true" className={s.swatch} />
            {label}
          </span>
        ))}
      </small>
      <div className={s.tiles}>
        {p.sprintTiles.map((t) => (
          <div key={t.iterationId}>
            {sprintDisplayName(t)} {t.isCurrent && <em>NOW</em>}
            <strong>{t.storyCount ? t.sp + ' SP' : '—'}</strong>
            {t.storyCount
              ? t.storyCount + (t.storyCount === 1 ? ' story' : ' stories')
              : 'Nothing planned'}
          </div>
        ))}
      </div>
    </section>
  );
}
