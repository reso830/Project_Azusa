import {
  ROAM_METADATA,
  type PiBriefObjectiveItem,
  type PiBriefRiskItem,
} from '@/domain/pi-brief';
import s from './pi-brief.module.css';

export function Commitment({
  value,
}: {
  value: PiBriefObjectiveItem['commitment'];
}) {
  return (
    <span className={s.commitment} data-commitment={value}>
      {value === 'committed' ? 'Committed' : 'Uncommitted'}
    </span>
  );
}

export function RoamChip({
  status,
}: {
  status: PiBriefRiskItem['roamStatus'];
}) {
  const { label, color, background } = ROAM_METADATA[status];
  return (
    <span className={s.roam} style={{ color, background }}>
      {label}
    </span>
  );
}

/** The objectives and risks a confirmed change unlinks. */
export function AffectedBriefItems({
  objectives = [],
  risks,
}: {
  objectives?: readonly Pick<
    PiBriefObjectiveItem,
    'id' | 'text' | 'commitment' | 'bvPlanned'
  >[];
  risks: readonly (Pick<PiBriefRiskItem, 'riskKey' | 'title' | 'roamStatus'> &
    ({ id: string } | { riskId: string }))[];
}) {
  return (
    <>
      {objectives.length > 0 && (
        <>
          <p>
            Its links to these PI objectives will be removed. The objectives
            stay.
          </p>
          <ul aria-label="Affected PI objectives" className={s.affected}>
            {objectives.map((o) => (
              <li key={o.id}>
                <Commitment value={o.commitment} />
                <span>{o.text}</span>
                <small>{o.bvPlanned} BV</small>
              </li>
            ))}
          </ul>
        </>
      )}
      {risks.length > 0 && (
        <>
          <p>
            Links from these risks that no longer apply will be removed. The
            risks stay.
          </p>
          <ul aria-label="Affected risks" className={s.affected}>
            {risks.map((r) => (
              <li key={'id' in r ? r.id : r.riskId}>
                <RoamChip status={r.roamStatus} />
                <span>
                  <b>{r.riskKey}</b> {r.title}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
