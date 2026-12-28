'use client';

import { useState } from 'react';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { AddVoteCommentDialog } from './AddVoteCommentDialog';
import type { CardProps } from './BriefFields';
import { RecordVoteDialog } from './RecordVoteDialog';
import s from './pi-brief.module.css';

export const scores = [1, 2, 3, 4, 5] as const;

export function Average({ value }: { value: number | null }) {
  return (
    <b
      className={s.average}
      data-score={value === null ? '' : Math.floor(value)}
    >
      {value === null ? '—' : value.toFixed(1)}
    </b>
  );
}

export function ConfidenceVoteCard(props: CardProps) {
  const { context, confidenceVote } = props.view;
  const { current, comments } = confidenceVote;
  const [dialog, setDialog] = useState<'vote' | 'comment'>();
  const counts = current?.counts ?? { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  // One vote is 16px tall until the tallest bar would leave the chart.
  const scale = Math.min(16, 80 / Math.max(...Object.values(counts), 1));
  const close = () => setDialog(undefined);
  return (
    <section aria-labelledby="brief-confidence" className={s.card} data-narrow>
      <header>
        <h2 id="brief-confidence">
          <GlossaryTerm termId="confidence-vote">Confidence vote</GlossaryTerm>
        </h2>
        {!context.readOnly && (
          <>
            <button
              type="button"
              className={s.add}
              aria-haspopup="dialog"
              onClick={() => setDialog('comment')}
            >
              + Add comment
            </button>
            <button
              type="button"
              className={s.record}
              aria-haspopup="dialog"
              onClick={() => setDialog('vote')}
            >
              Record vote
            </button>
          </>
        )}
      </header>
      {current ? (
        <p className={s.score}>
          <Average value={current.average} />
          <span>/ 5.0</span>
          <small>
            <b>{current.voteCount}</b>{' '}
            {current.voteCount === 1 ? 'vote' : 'votes'}
          </small>
        </p>
      ) : (
        <p className={s.score}>
          <Average value={null} />
          <span className={s.unrecorded}>No votes recorded yet</span>
        </p>
      )}
      <ul className={s.chart} aria-label="Votes by score">
        {scores.map((score) => (
          <li key={score}>
            <b>{counts[score]}</b>
            <i
              data-score={score}
              style={{ height: Math.max(4, counts[score] * scale) }}
            />
            <span>{score}</span>
          </li>
        ))}
      </ul>
      {comments.length > 0 && (
        <ul className={s.comments} aria-label="Vote comments" tabIndex={0}>
          {comments.map((comment) => (
            <li key={comment.id}>
              {comment.score !== null && (
                <span
                  className={s.scoreChip}
                  data-score={comment.score}
                  role="img"
                  title={'Vote of ' + comment.score}
                  aria-label={'Vote of ' + comment.score}
                >
                  {comment.score}
                </span>
              )}
              <p>{comment.text}</p>
            </li>
          ))}
        </ul>
      )}
      {dialog === 'vote' && <RecordVoteDialog {...props} close={close} />}
      {dialog === 'comment' && (
        <AddVoteCommentDialog {...props} close={close} />
      )}
    </section>
  );
}
