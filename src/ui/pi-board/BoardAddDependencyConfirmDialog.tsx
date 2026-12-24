import { useEffect, useRef, useState } from 'react';
import { getFeaturePastel } from '@/domain/registry/feature-palette';
import type { PiBoardWorkItemCard, TeamPiBoardView } from '@/domain/pi-board';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { api, MutationDialog } from '../organization/controls';
import type { Write } from './TeamPiBoardWorkspace';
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
  consumers?: string[];
  arrived?: boolean;
};

export function BoardAddDependencyConfirmDialog({
  board,
  from: start,
  to: end,
  busy,
  write,
  close,
}: {
  board: TeamPiBoardView;
  from: Party;
  to: Party;
  busy: boolean;
  write: Write;
  close: () => void;
}) {
  const [[from, to], swap] = useState([start, end]);
  const cancel = useRef<HTMLButtonElement>(null);
  // Runs after showModal, which would otherwise focus the first glossary term.
  useEffect(() => cancel.current?.focus(), []);
  const pair = from.id + '>' + to.id;
  const [check, setCheck] = useState<{ pair: string; issue: string | null }>();
  const external = from.type === 'external_dependency';
  // Drawing from a mirror or tracker fixes it as the predecessor.
  const canSwap = start.type === 'work_item';
  const issue = external
    ? from.consumers?.includes(to.id)
      ? 'This dependency already exists.'
      : null
    : check?.pair === pair
      ? check.issue
      : undefined;
  useEffect(() => {
    if (external) return;
    const a = new AbortController();
    const setIssue = (issue: string | null) => setCheck({ pair, issue });
    api<{
      candidates: {
        id: string;
        alreadyLinked: boolean;
        wouldCreateCycle: boolean;
      }[];
    }>(
      `/api/dependencies/candidates?workItemId=${to.id}&direction=needs&q=${encodeURIComponent(from.key)}&tz=${encodeURIComponent(board.timeZone)}`,
      a.signal,
    ).then(
      ({ candidates }) => {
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
  }, [from, to, pair, external, board.timeZone]);
  // An Arrived delivery never raises a Cross-team check (OD3).
  const late = !from.arrived && from.sprintIndex > to.sprintIndex;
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
  return (
    <MutationDialog
      title="Add dependency?"
      busy={busy}
      close={close}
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
            onClick={() => swap([to, from])}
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
      {late && !issue && (
        <p className={s.lateNote}>
          <KumikoIcon name="warning" size={16} />
          {from.type === 'work_item'
            ? 'The successor is planned before its predecessor, so the Order plan check will flag it and the line will turn red.'
            : 'This delivery lands after the Sprint where the card needs it, so the Cross-team plan check will flag it.'}
        </p>
      )}
      {issue && <p role="alert">{issue}</p>}
      <footer>
        <button type="button" ref={cancel} onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          className={s.primary}
          disabled={busy || issue !== null}
          onClick={() =>
            void write(
              ...((external
                ? [
                    `/api/external-dependencies/${from.id}/links`,
                    'POST',
                    { workItemId: to.id },
                  ]
                : [
                    '/api/dependencies',
                    'POST',
                    { fromWorkItemId: from.id, toWorkItemId: to.id },
                  ]) as Parameters<Write>),
            ).then(close)
          }
        >
          Add dependency
        </button>
      </footer>
    </MutationDialog>
  );
}
