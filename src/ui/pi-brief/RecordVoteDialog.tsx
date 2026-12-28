'use client';

import { useState } from 'react';
import {
  calculateConfidenceTally,
  type ConfidenceCounts,
} from '@/domain/pi-brief';
import d from '../dependencies/dependencies.module.css';
import { api, MutationDialog } from '../organization/controls';
import { useRegistryAction } from '../registry/registry-form';
import { Actions, type CardProps } from './BriefFields';
import { Average } from './ConfidenceVoteCard';
import s from './pi-brief.module.css';

const names = [
  [5, 'Very confident'],
  [4, 'Confident'],
  [3, 'Some concerns'],
  [2, 'Low'],
  [1, 'No confidence'],
] as const;

export function RecordVoteDialog({
  view,
  saved,
  close,
}: CardProps & { close: () => void }) {
  const [counts, setCounts] = useState<ConfidenceCounts>(
    view.confidenceVote.current?.counts ?? { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  );
  const action = useRegistryAction();
  const { voteCount, average } = calculateConfidenceTally(counts);
  const dismiss = () => {
    if (!action.busy) close();
  };
  return (
    <MutationDialog
      title="Record confidence vote"
      subtitle="Count the hands for each score"
      busy={action.busy}
      close={dismiss}
      className={`${d.dialog} ${s.voteDialog}`}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (!voteCount || action.busy) return;
          const { team, pi } = view.context;
          const done = await action.run(() =>
            api('/api/pi-brief/confidence-votes', undefined, 'POST', {
              teamId: team.id,
              piId: pi.id,
              counts,
            }),
          );
          if (!done) return;
          saved('Confidence vote saved');
          close();
        }}
      >
        <fieldset disabled={action.busy}>
          <ul className={s.steppers}>
            {names.map(([score, name]) => (
              <li key={score}>
                <span className={s.scoreChip} data-score={score}>
                  {score}
                </span>
                <span>{name}</span>
                <button
                  type="button"
                  aria-label={'One fewer ' + score}
                  disabled={!counts[score]}
                  onClick={() =>
                    setCounts({ ...counts, [score]: counts[score] - 1 })
                  }
                >
                  −
                </button>
                <output aria-label={`${name}, votes of ${score}`}>
                  {counts[score]}
                </output>
                <button
                  type="button"
                  aria-label={'One more ' + score}
                  onClick={() =>
                    setCounts({ ...counts, [score]: counts[score] + 1 })
                  }
                >
                  +
                </button>
              </li>
            ))}
          </ul>
          <dl className={s.preview}>
            <div>
              <dt>Votes</dt>
              <dd>{voteCount}</dd>
            </div>
            <div>
              <dt>Average</dt>
              <dd>
                <Average value={average} />
              </dd>
            </div>
          </dl>
          <p className={s.note}>
            Votes are counted, not attributed. Saving replaces the current
            tally; earlier tallies stay in history.
          </p>
          <Actions
            {...action}
            close={dismiss}
            label="Save tally"
            blocked={voteCount ? null : 'Count at least one vote'}
          />
        </fieldset>
      </form>
    </MutationDialog>
  );
}
