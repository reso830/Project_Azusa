import type { PageData } from './FeaturePageWorkspace';
import { useState } from 'react';
import s from './feature-page.module.css';
export function FeatureDiscussionSection({
  comments,
  post,
  busy,
}: {
  comments: PageData['comments'];
  post: (body: string) => Promise<boolean>;
  busy: boolean;
}) {
  const [body, set] = useState('');
  return (
    <section>
      <h2>Discussion</h2>
      {comments.map((c) => (
        <div className={s.comment} key={c.id}>
          <span
            className={s.avatar}
            style={{ background: c.authorAvatarColor }}
          >
            {c.authorInitials}
          </span>
          <div>
            <b>{c.authorName}</b>{' '}
            <small>{new Date(c.createdAt).toLocaleString()}</small>
            <p>{c.body}</p>
          </div>
        </div>
      ))}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await post(body)) set('');
        }}
      >
        <textarea
          aria-label="Add a comment"
          placeholder="Add a comment…"
          value={body}
          onChange={(e) => set(e.target.value)}
          required
        />
        {body.trim() && <button disabled={busy}>Post comment</button>}
      </form>
    </section>
  );
}
