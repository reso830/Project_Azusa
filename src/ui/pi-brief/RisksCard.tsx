'use client';

import { useState } from 'react';
import type { PiBriefRiskItem } from '@/domain/pi-brief';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { RoamChip } from './BriefImpact';
import type { CardProps } from './BriefFields';
import { RiskDialog } from './RiskDialog';
import s from './pi-brief.module.css';

export function RisksCard(props: CardProps) {
  const { risks, context } = props.view;
  const [dialog, setDialog] = useState<PiBriefRiskItem | 'raise'>();
  return (
    <section aria-labelledby="brief-risks" className={s.card}>
      <header>
        <h2 id="brief-risks">
          <GlossaryTerm termId="risk">Risks</GlossaryTerm>
        </h2>
        {!context.readOnly && (
          <button
            type="button"
            className={s.add}
            aria-haspopup="dialog"
            onClick={() => setDialog('raise')}
          >
            + Risk
          </button>
        )}
      </header>
      {risks.items.length === 0 ? (
        <p className={s.empty}>No risks raised yet.</p>
      ) : (
        <ul aria-label="Risk rows" tabIndex={0} className={s.risks}>
          {risks.items.map((risk) => (
            <li key={risk.id}>
              <RoamChip status={risk.roamStatus} />
              <span>{risk.title}</span>
              <small>
                {risk.owner?.fullName ?? <span aria-label="No owner">—</span>}
              </small>
              {!context.readOnly && (
                <button
                  type="button"
                  className={s.pencil}
                  aria-haspopup="dialog"
                  aria-label={`Edit risk ${risk.riskKey}: ${risk.title}`}
                  title="Edit risk"
                  onClick={() => setDialog(risk)}
                >
                  <KumikoIcon name="edit" size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {dialog && (
        <RiskDialog
          {...props}
          risk={dialog === 'raise' ? undefined : dialog}
          close={() => setDialog(undefined)}
        />
      )}
    </section>
  );
}
