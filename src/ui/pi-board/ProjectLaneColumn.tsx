import type { PiBoardLane } from '@/domain/pi-board';
import s from './pi-board.module.css';
export function ProjectLaneColumn({
  lanes,
  zoom,
}: {
  lanes: PiBoardLane[];
  zoom: number;
}) {
  return (
    <div className={s.lanes}>
      {lanes.map((l) => (
        <div
          key={l.laneKey}
          style={{ height: l.effectiveHeightPx * zoom }}
          title={l.name}
          data-external={l.isExternalDependenciesLane}
        >
          <b>{l.name}</b>
        </div>
      ))}
    </div>
  );
}
