import Link from 'next/link';
import type { MouseEventHandler } from 'react';
import type { PageData } from './FeaturePageWorkspace';
import d from '../dependencies/dependencies.module.css';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { Commitment, RoamChip } from '../pi-brief/BriefImpact';
import s from './feature-page.module.css';

/** Each link opens the brief on the Feature's own Team and PI. */
export function FeatureLinkedObjectives({
  objectives,
  select,
}: {
  objectives: PageData['linkedObjectives'];
  select: MouseEventHandler<HTMLAnchorElement>;
}) {
  return (
    <>
      <span className={d.group}>
        <GlossaryTerm termId="pi-objective">PI objective</GlossaryTerm>
      </span>
      {objectives.length === 0 && <p className={d.empty}>No PI objective</p>}
      {objectives.map((o) => (
        <Link
          key={o.id}
          href="/pi-brief"
          className={s.linkedObjective}
          onClick={select}
        >
          <Commitment value={o.commitment} />
          <span>{o.text}</span>
          <b>
            {o.bvPlanned} <small>BV</small>
          </b>
        </Link>
      ))}
    </>
  );
}

export function FeatureLinkedRisks({
  risks,
  select,
}: {
  risks: PageData['linkedRisks'];
  select: MouseEventHandler<HTMLAnchorElement>;
}) {
  return (
    <>
      <span className={d.group}>
        <GlossaryTerm termId="risk">Risks</GlossaryTerm>
      </span>
      {risks.length === 0 && <p className={d.empty}>No risks</p>}
      {risks.map((r) => (
        <Link
          key={r.id}
          href="/pi-brief"
          className={s.linkedRisk}
          onClick={select}
        >
          <RoamChip status={r.roamStatus} />
          <span>
            <b>{r.riskKey}</b> {r.title}
          </span>
        </Link>
      ))}
    </>
  );
}
