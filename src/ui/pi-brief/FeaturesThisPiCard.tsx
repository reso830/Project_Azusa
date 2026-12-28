import Link from 'next/link';
import type { PiBriefView } from '@/domain/pi-brief';
import {
  getFeaturePastel,
  type FeatureColorToken,
} from '@/domain/registry/feature-palette';
import { Status } from '../pi-board/WorkItemBoardCard';
import { Swatch } from './PiObjectivesCard';
import s from './pi-brief.module.css';

const statusLabels = {
  not_started: 'Not started',
  in_progress: 'In progress',
  done: 'Done',
};

export function FeaturesThisPiCard({
  features: { items, sprints },
}: {
  features: PiBriefView['features'];
}) {
  return (
    <section aria-labelledby="brief-features" className={s.card}>
      <header>
        <h2 id="brief-features">Features this PI</h2>
      </header>
      {items.length === 0 ? (
        <p className={s.empty}>No features in this PI yet.</p>
      ) : (
        <>
          <div className={`${s.featureRow} ${s.columns}`} aria-hidden="true">
            <span />
            <span>ID / Name</span>
            <span>Sprints</span>
            <span>Size</span>
          </div>
          <ul aria-label="Features" className={s.features}>
            {items.map((f) => {
              const { spanStartIndex: start, spanEndIndex: end } = f;
              const planned = start !== null && end !== null;
              const span = !planned
                ? 'Not scheduled'
                : start === end
                  ? sprints[start]?.name
                  : `${sprints[start]?.name} to ${sprints[end]?.name}`;
              return (
                <li key={f.id}>
                  <Link href={'/features/' + f.id} className={s.featureRow}>
                    <Swatch token={f.colorToken} />
                    <span className={s.featureName}>
                      <Status
                        state={f.rollupStatus}
                        label={statusLabels[f.rollupStatus]}
                      />
                      <span title={f.name}>
                        <b>{f.featureKey}</b> {f.name}
                      </span>
                    </span>
                    <span
                      role="img"
                      aria-label={span}
                      title={span}
                      className={s.span}
                    >
                      {sprints.map((sprint, index) => (
                        <i
                          key={sprint.id}
                          data-filled={
                            planned && index >= start && index <= end
                              ? true
                              : undefined
                          }
                          style={
                            planned && index >= start && index <= end
                              ? {
                                  background: getFeaturePastel(
                                    f.colorToken as FeatureColorToken,
                                  ).swatch,
                                }
                              : undefined
                          }
                        />
                      ))}
                    </span>
                    <span>{f.totalSp} SP</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
