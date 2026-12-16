'use client';

import { useState } from 'react';
import type { WorkItemDetail } from '@/domain/work-items/read-models';
import { AuditTime, type WorkItemWrite } from './WorkItemFields';
import styles from './work-items.module.css';

export function DiscussionPanel({
  comments,
  write,
  busy,
}: Pick<WorkItemDetail, 'comments'> & { write: WorkItemWrite; busy: boolean }) {
  const [body, setBody] = useState('');
  return (
    <section aria-label="Discussion">
      <h2>Discussion</h2>
      {comments.length > 0 && (
        <ol className={styles.commentList} role="list">
          {comments.map((comment) => (
            <li key={comment.id}>
              <span
                className={styles.avatar}
                style={{
                  backgroundColor: comment.authorAvatarColor ?? undefined,
                }}
                aria-hidden="true"
              >
                {comment.authorInitials}
              </span>
              <div>
                <strong>{comment.authorDisplayName}</strong>{' '}
                <AuditTime value={comment.createdAt} />
                <p>{comment.body}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      <form
        className={styles.composer}
        onSubmit={async (event) => {
          event.preventDefault();
          if (
            !busy &&
            body.trim() &&
            (await write('POST', '/comments', { body }))
          )
            setBody('');
        }}
      >
        <textarea
          rows={2}
          aria-label="Add a comment"
          placeholder="Add a comment"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          readOnly={busy}
        />
        {body.trim() && (
          <button type="submit" className={styles.primary} disabled={busy}>
            Post comment
          </button>
        )}
      </form>
    </section>
  );
}
