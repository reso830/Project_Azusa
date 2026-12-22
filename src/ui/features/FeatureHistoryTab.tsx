import type { PageData } from './FeaturePageWorkspace';
export function FeatureHistoryTab({
  history,
}: {
  history: PageData['history'];
}) {
  return (
    <section>
      <h2>History</h2>
      {history.map((e) => (
        <p key={e.id}>
          {e.summary}
          <br />
          <small>
            {e.actorName} · {new Date(e.recordedAt).toLocaleString()}
          </small>
        </p>
      ))}
    </section>
  );
}
