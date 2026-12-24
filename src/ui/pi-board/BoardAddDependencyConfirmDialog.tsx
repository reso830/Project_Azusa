import { useEffect, useRef, useState } from 'react';
import type { TeamPiBoardView } from '@/domain/pi-board';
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
        <b>{p.key}</b> {p.title}
      </span>
      <span>{board.sprints[p.sprintIndex]?.name}</span>
    </div>
  );
  return (
    <MutationDialog
      title="Add dependency?"
      busy={busy}
      close={close}
      className={s.confirm}
    >
      {row('Predecessor', 'predecessor', from)}
      <div className={s.swap}>
        <KumikoIcon name="arrow-right" size={18} />
        <button
          type="button"
          disabled={!canSwap || busy}
          aria-label="Swap predecessor and successor"
          onClick={() => swap([to, from])}
        >
          Swap
        </button>
      </div>
      {row('Successor', 'successor', to)}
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
