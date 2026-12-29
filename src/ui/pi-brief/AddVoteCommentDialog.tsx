'use client';

import { useState } from 'react';
import d from '../dependencies/dependencies.module.css';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { api, MutationDialog } from '../organization/controls';
import { useRegistryAction } from '../registry/registry-form';
import { Actions, type CardProps } from './BriefFields';
import { scores } from './ConfidenceVoteCard';
import s from './pi-brief.module.css';

export function AddVoteCommentDialog({
  view,
  saved,
  close,
}: CardProps & { close: () => void }) {
  const [score, setScore] = useState<number | null>(null);
  const [text, setText] = useState('');
  const action = useRegistryAction();
  const dismiss = () => {
    if (!action.busy) close();
  };
  return (
    <MutationDialog
      title="Add comment"
      busy={action.busy}
      close={dismiss}
      className={`${d.dialog} ${d.deleteDialog} ${s.form}`}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (!text.trim() || action.busy) return;
          const { team, pi } = view.context;
          const done = await action.run(() =>
            api('/api/pi-brief/vote-comments', undefined, 'POST', {
              teamId: team.id,
              piId: pi.id,
              text,
              score,
            }),
          );
          if (!done) return;
          saved('Comment added');
          close();
        }}
      >
        <fieldset disabled={action.busy}>
          <div className={d.field}>
            <span>
              <GlossaryTerm termId="confidence-vote">Vote</GlossaryTerm>{' '}
              <small>· optional</small>
            </span>
            {/* Toggles rather than radios, because picking one again clears it. */}
            <div role="group" aria-label="Vote" className={s.votePicker}>
              {scores.map((value) => (
                <button
                  key={value}
                  type="button"
                  data-score={value}
                  aria-label={'Vote of ' + value}
                  aria-pressed={score === value}
                  onClick={() => setScore(score === value ? null : value)}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
          <label className={d.field}>
            <span>Comment</span>
            <textarea
              ref={(field) => {
                // The dialog itself moves focus when it opens.
                if (field) field.autofocus = true;
              }}
              rows={3}
              maxLength={1000}
              placeholder="What would raise the team’s confidence?"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
          <Actions
            {...action}
            close={dismiss}
            label="Add comment"
            blocked={text.trim() ? null : 'Write the comment first'}
          />
        </fieldset>
      </form>
    </MutationDialog>
  );
}
