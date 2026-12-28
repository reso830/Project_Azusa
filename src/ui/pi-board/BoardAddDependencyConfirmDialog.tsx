import { useEffect, useRef, useState } from 'react';
import { getFeaturePastel } from '@/domain/registry/feature-palette';
import type { PiBoardWorkItemCard, TeamPiBoardView } from '@/domain/pi-board';
import { keyList } from '../dependencies/DeleteDependencyDialog';
import type { ExternalRecord } from '../dependencies/types';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { api, MutationDialog } from '../organization/controls';
import s from './pi-board.module.css';

export type Party = {
  id: string;
  type: 'work_item' | 'cross_team_mirror' | 'external_dependency';
  key: string;
  title: string;
  sprintIndex: number;
  feature?: Pick<
    PiBoardWorkItemCard,
    'featureKey' | 'featureName' | 'featureColorToken'
  >;
};

export function BoardAddDependencyConfirmDialog({
  board,
  from: start,
  to: end,
  refresh,
  close,
}: {
  board: TeamPiBoardView;
  from: Party;
  to: Party;
  refresh: () => void;
  close: () => void;
}) {
  const [[from, to], swap] = useState([start, end]);
  const cancel = useRef<HTMLButtonElement>(null);
  // Runs after showModal, which would otherwise focus the first glossary term.
  useEffect(() => cancel.current?.focus(), []);
  const writing = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const pair = from.id + '>' + to.id;
  const [check, setCheck] = useState<{ pair: string; issue: string | null }>();
  const outside = [from, to].find((p) => p.type === 'external_dependency');
  const outsideId = outside?.id;
  // The board only lists this Team's links, so read the whole record.
  const [found, setRecord] = useState<ExternalRecord | null>();
  const record = found ?? undefined;
  const canSwap = [from, to].every((p) => p.type !== 'cross_team_mirror');
  const item = outside === from ? to : from;
  const direction = outside === from ? 'predecessor' : 'successor';
  const flips = !!record && record.direction !== direction;
  const issue = outside
    ? found === null
      ? 'This dependency could not be read. Close this and try again.'
      : record?.linkedWorkItems.some((i) => i.id === item.id)
        ? 'This dependency already exists.'
        : record
          ? null
          : undefined
    : check?.pair === pair
      ? check.issue
      : undefined;
  useEffect(() => {
    if (!outsideId) return;
    const a = new AbortController();
    api<{ externalDependencies: ExternalRecord[] }>(
      '/api/external-dependencies?' +
        new URLSearchParams({
          trainId: board.team.trainId,
          tz: board.timeZone,
        }),
      a.signal,
    ).then(
      (r) =>
        !a.signal.aborted &&
        setRecord(
          r.externalDependencies.find((e) => e.id === outsideId) ?? null,
        ),
      () => !a.signal.aborted && setRecord(null),
    );
    return () => a.abort();
  }, [outsideId, board.team.trainId, board.timeZone, revision]);
  useEffect(() => {
    if (outsideId) return;
    const a = new AbortController();
    const setIssue = (issue: string | null) => setCheck({ pair, issue });
    api<{
      candidates: {
        id: string;
        alreadyLinked: boolean;
        wouldCreateCycle: boolean;
      }[];
    }>(
      '/api/dependencies/candidates?' +
        new URLSearchParams({
          workItemId: to.id,
          role: 'predecessor',
          q: from.key,
          limit: '50',
        }),
      a.signal,
    ).then(
      ({ candidates }) => {
        if (a.signal.aborted) return;
        const c = candidates.find((c) => c.id === from.id);
        setIssue(
          !c
            ? 'This work item cannot be linked.'
            : c.alreadyLinked
              ? 'This dependency already exists.'
              : c.wouldCreateCycle
                ? 'This link would create a cycle, including through removed work items.'
                : null,
        );
      },
      () => !a.signal.aborted && setIssue(null),
    );
    return () => a.abort();
  }, [from, to, pair, outsideId, revision]);
  // An Arrived delivery never raises a Cross-team check (OD3); turning it round reopens it.
  const arrived = record?.status === 'arrived' && !flips;
  // An undated tracker nobody has dragged follows its items, so it never lands late.
  const follows =
    !!record && !record.expectedDate && !record.landingSprintManual;
  const late =
    (!outside || (!!record && !arrived && !follows)) &&
    from.sprintIndex > to.sprintIndex;
  const row = (label: string, term: string, p: Party) => (
    <div className={s.party}>
      <span>
        <GlossaryTerm termId={term}>{label}</GlossaryTerm>
      </span>
      <span>
        <span className={s.partyTitle}>
          <b>{p.key}</b>
          <span title={p.title}>{p.title}</span>
        </span>
        {p.feature?.featureKey && (
          <span className={s.partyFeature}>
            {p.feature.featureColorToken && (
              <i
                aria-hidden="true"
                style={{
                  background: getFeaturePastel(p.feature.featureColorToken)
                    .swatch,
                }}
              />
            )}
            <span>
              {p.feature.featureKey} {p.feature.featureName}
            </span>
          </span>
        )}
      </span>
      <span>{board.sprints[p.sprintIndex]?.name}</span>
    </div>
  );
  async function add() {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      if (outside)
        await api(
          `/api/external-dependencies/${outside.id}/links`,
          undefined,
          'POST',
          {
            workItemId: item.id,
            expectedMutationVersion: record!.mutationVersion,
            ...(flips && {
              flipDirectionConfirmed: true,
              expectedLinkedWorkItemIds: record.linkedWorkItems.map(
                (i) => i.id,
              ),
            }),
          },
        );
      else
        await api('/api/dependencies', undefined, 'POST', {
          fromWorkItemId: from.id,
          toWorkItemId: to.id,
        });
      close();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'The dependency could not be saved.',
      );
      // Check again before another try: the links may have changed.
      setRecord(undefined);
      setCheck(undefined);
      setRevision((n) => n + 1);
    } finally {
      writing.current = false;
      setBusy(false);
      refresh();
    }
  }
  return (
    <MutationDialog
      title="Add dependency?"
      busy={busy}
      close={() => !writing.current && close()}
      className={[s.confirm, s.dependencyConfirm].join(' ')}
    >
      <div>
        {row('Predecessor', 'predecessor', from)}
        <div className={s.swap}>
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M12 4V19M6.5 13.5L12 19L17.5 13.5" />
          </svg>
          <button
            type="button"
            disabled={!canSwap || busy}
            aria-label="Swap predecessor and successor"
            title={
              canSwap
                ? undefined
                : 'A work item from another Team can only be the predecessor here'
            }
            onClick={() => {
              setError('');
              swap([to, from]);
            }}
          >
            <svg
              aria-hidden="true"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M8 4V20M8 4L4 8M8 4L12 8M16 20V4M16 20L12 16M16 20L20 16" />
            </svg>
            Swap
          </button>
        </div>
        {row('Successor', 'successor', to)}
      </div>
      {flips && !issue && (
        <p className={s.lateNote} role="status">
          <KumikoIcon name="warning" size={16} />
          <span>
            {outside!.title} is already a {record.direction}.{' '}
            {record.linkedWorkItems.length > 0
              ? `Adding this also reverses it for ${keyList(record.linkedWorkItems)}.`
              : 'Adding this reverses it.'}
            {record.status === 'arrived' && ' It goes back to Upcoming.'}
          </span>
        </p>
      )}
      {late && !issue && (
        <p className={s.lateNote}>
          <KumikoIcon name="warning" size={16} />
          {to.type === 'external_dependency'
            ? 'This card is planned after the Sprint where the outside party needs it, so the Cross-team plan check will flag it.'
            : from.type === 'work_item'
              ? 'The successor is planned before its predecessor, so the Order plan check will flag it and the line will turn red.'
              : 'This delivery lands after the Sprint where the card needs it, so the Cross-team plan check will flag it.'}
        </p>
      )}
      {(issue || error) && <p role="alert">{issue || error}</p>}
      <footer>
        <button type="button" ref={cancel} disabled={busy} onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          className={s.primary}
          disabled={busy || issue !== null}
          onClick={() => void add()}
        >
          {busy ? 'Saving…' : 'Add dependency'}
        </button>
      </footer>
    </MutationDialog>
  );
}
