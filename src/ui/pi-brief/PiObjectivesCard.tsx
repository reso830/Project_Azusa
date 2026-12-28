'use client';

import { useState } from 'react';
import type { PiBriefObjectiveItem } from '@/domain/pi-brief';
import {
  getFeaturePastel,
  type FeatureColorToken,
} from '@/domain/registry/feature-palette';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import type { CardProps } from './BriefFields';
import { ObjectiveDialog } from './ObjectiveDialog';
import { Commitment } from './BriefImpact';
import s from './pi-brief.module.css';

export function Swatch({ token }: { token?: string }) {
  return (
    <i
      aria-hidden="true"
      className={s.swatch}
      style={{
        background: token
          ? getFeaturePastel(token as FeatureColorToken).swatch
          : '#b9b2a8',
      }}
    />
  );
}

export function PiObjectivesCard(props: CardProps) {
  const { objectives, context } = props.view;
  const [dialog, setDialog] = useState<PiBriefObjectiveItem | 'add'>();
  return (
    <section aria-labelledby="brief-objectives" className={s.card} data-wide>
      <header>
        <h2 id="brief-objectives">
          <GlossaryTerm termId="pi-objective">PI objectives</GlossaryTerm>
        </h2>
        {!context.readOnly && (
          <button
            type="button"
            className={s.add}
            aria-haspopup="dialog"
            onClick={() => setDialog('add')}
          >
            + Objective
          </button>
        )}
      </header>
      <p className={s.bvTotal}>
        <strong>{objectives.committedBvTotal}</strong>
        <span>{objectives.items.length ? 'BV committed' : 'BV'}</span>
        {objectives.items.length > 0 && (
          <>
            <i aria-hidden="true">·</i>
            <small>
              <b>{objectives.uncommittedBvTotal}</b>{' '}
              <GlossaryTerm termId="uncommitted-objective">
                uncommitted
              </GlossaryTerm>
            </small>
          </>
        )}
      </p>
      {objectives.items.length === 0 ? (
        <p className={s.empty}>No PI objectives yet.</p>
      ) : (
        <ul
          tabIndex={0}
          aria-label="PI objective rows"
          className={s.objectives}
        >
          {objectives.items.map((objective) => (
            <li key={objective.id}>
              <Commitment value={objective.commitment} />
              <div>
                <span>{objective.text}</span>
                <span className={s.linkedFeatures}>
                  {objective.features.length ? (
                    objective.features.map((feature) => (
                      <span key={feature.id}>
                        <Swatch token={feature.colorToken} />
                        {feature.featureKey} {feature.name}
                      </span>
                    ))
                  ) : (
                    <span>
                      <Swatch />
                      No feature · Platform Hygiene
                    </span>
                  )}
                </span>
              </div>
              <span className={s.bv}>
                <b>{objective.bvPlanned}</b>
                <small>BV</small>
              </span>
              {!context.readOnly && (
                <button
                  type="button"
                  className={s.pencil}
                  aria-haspopup="dialog"
                  aria-label={'Edit objective: ' + objective.text}
                  title="Edit objective"
                  onClick={() => setDialog(objective)}
                >
                  <KumikoIcon name="edit" size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {dialog && (
        <ObjectiveDialog
          {...props}
          objective={dialog === 'add' ? undefined : dialog}
          close={() => setDialog(undefined)}
        />
      )}
    </section>
  );
}
