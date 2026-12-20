import Link from 'next/link';
import type { PiBoardFeatureBar } from '@/domain/pi-board';
import { getFeaturePastel } from '@/domain/registry/feature-palette';
import { Status } from './WorkItemBoardCard';
import s from './pi-board.module.css';
export function FeatureSpanBar({ bar: f }: { bar: PiBoardFeatureBar }) {
  const p = getFeaturePastel(f.colorToken);
  return (
    <div className={s.span} style={{ background: p.bg, borderColor: p.border }}>
      <Status state={f.status} label={f.status.replace('_', ' ')} />
      <Link className="nodrag" href={'/features/' + f.id}>
        {f.featureKey} · {f.name}
      </Link>
      <b>{f.totalActiveSp} SP</b>
      <progress
        aria-label="Stories done"
        value={f.doneStories}
        max={f.totalActiveStories || 1}
      />
      {f.doneStories}/{f.totalActiveStories}
    </div>
  );
}
