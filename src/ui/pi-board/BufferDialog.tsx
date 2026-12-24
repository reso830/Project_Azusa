import { BoardDropConfirmDialog, type Drop } from './BoardDropConfirmDialog';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { useState } from 'react';
import { MutationDialog } from '../organization/controls';
import {
  autoPlaceCardsInLane,
  isBufferEligibleLane,
  defaultBufferTitleForCategory,
  type TeamPiBoardView,
  type PiBoardBufferCard,
} from '@/domain/pi-board';
import type { Write } from './TeamPiBoardWorkspace';
import s from './pi-board.module.css';
const dates = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
export function BufferDialog({
  board: b,
  card: c,
  close,
  write,
  busy,
  error,
}: {
  board: TeamPiBoardView;
  card?: PiBoardBufferCard;
  close: () => void;
  write: Write;
  busy: boolean;
  error: string;
}) {
  const lanes = b.lanes.filter(isBufferEligibleLane);
  const cats = b.categories.filter(
    (x) => x.recordStatus === 'active' || x.id === c?.categoryId,
  );
  const [categoryId, setCategoryId] = useState(
    c?.categoryId ??
      cats.find((x) => x.semanticRole === 'maintenance_bugs')?.id ??
      cats[0]?.id,
  );
  const category = cats.find((x) => x.id === categoryId);
  const [title, setTitle] = useState(c?.title);
  const [remove, ask] = useState(false);
  const [drop, setDrop] = useState<Drop>();
  const [dirty, setDirty] = useState(false);
  const path = '/buffers' + (c ? '/' + c.id : '');
  const members =
    c?.holder && !b.members.some((m) => m.id === c.holder?.id)
      ? [c.holder, ...b.members]
      : b.members;
  const eligible = b.sprints.filter(
    (x) => !x.isEnded && !x.isStarted && x.iterationId !== c?.iterationId,
  );
  const source = c && b.sprints[c.sprintIndex];
  if (drop)
    return (
      <BoardDropConfirmDialog
        board={b}
        drop={drop}
        busy={busy}
        close={() => setDrop(undefined)}
        confirm={async () => {
          await write(drop.path, 'POST', drop.body);
          setDrop(undefined);
        }}
      />
    );
  function move(targetIterationId: string) {
    if (!c || !targetIterationId) return;
    const to = b.sprints.findIndex((s) => s.iterationId === targetIterationId);
    const { visualLaneKey } = c.placement;
    const occupied = [...b.workItems, ...b.buffers].filter(
      (card) =>
        card.id !== c.id && card.placement.visualLaneKey === visualLaneKey,
    );
    const { xPx, yPx } = autoPlaceCardsInLane(
      [...occupied, { id: c.id, sprintIndex: to }],
      b.sprints.length,
    ).at(-1)!;
    setDrop({
      title: 'Move ' + c.title + ' to ' + b.sprints[to]!.name + '?',
      subject: c.title,
      action: 'move',
      from: c.sprintIndex,
      to,
      sp: c.sizeSp,
      path: path + '/move',
      body: {
        teamId: b.team.id,
        piId: b.pi.id,
        targetIterationId,
        visualLaneKey,
        xPx,
        yPx,
        expectedMutationVersion: c.mutationVersion,
      },
    });
  }
  return (
    <MutationDialog
      title={
        remove ? (
          'Delete buffer?'
        ) : c ? (
          'Edit buffer'
        ) : (
          <>
            Add <GlossaryTerm termId="buffer">buffer</GlossaryTerm>
          </>
        )
      }
      busy={busy}
      close={close}
      className={s.dialog + ' ' + s.bufferDialog}
    >
      {!remove && (
        <p className={s.bufferContext}>
          {b.team.name} · {b.pi.name}
        </p>
      )}
      <form
        onChange={(e) => {
          if (c && e.target.name) setDirty(true);
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (remove && c) {
            void write(
              path + '?expectedMutationVersion=' + c.mutationVersion,
              'DELETE',
            );
            return;
          }
          const fields = Object.fromEntries(new FormData(e.currentTarget));
          void write(path, c ? 'PATCH' : 'POST', {
            ...fields,
            holderMemberId: fields.holderMemberId || null,
            sizeSp: Number(fields.sizeSp),
            ...(c
              ? { expectedMutationVersion: c.mutationVersion }
              : { teamId: b.team.id, piId: b.pi.id }),
          });
        }}
      >
        {remove ? (
          <p>{title} will be permanently deleted.</p>
        ) : (
          <>
            <label>
              Title
              <input
                name="title"
                ref={(input) => {
                  if (!c && input) input.autofocus = true;
                }}
                value={
                  title ??
                  (category ? defaultBufferTitleForCategory(category) : '')
                }
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={160}
              />
            </label>
            <div className={s.bufferGrid}>
              <label>
                Sprint
                {c ? (
                  <select
                    aria-label="Move buffer to Sprint"
                    value=""
                    disabled={
                      busy || dirty || source?.isStarted || !eligible.length
                    }
                    onChange={(e) => move(e.target.value)}
                  >
                    <option value="">{source?.name}</option>
                    {eligible.map((x) => (
                      <option key={x.iterationId} value={x.iterationId}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    name="iterationId"
                    required
                    defaultValue={eligible[0]?.iterationId}
                  >
                    {!eligible.length && (
                      <option value="">No eligible Sprints</option>
                    )}
                    {eligible.map((x) => (
                      <option key={x.iterationId} value={x.iterationId}>
                        {x.name} ·{' '}
                        {dates.formatRange(
                          new Date(x.scheduledStartDate),
                          new Date(x.scheduledEndDate),
                        )}
                      </option>
                    ))}
                  </select>
                )}
                {dirty && (
                  <small>Save changes before moving this buffer.</small>
                )}
              </label>
              <label>
                Project
                <select
                  name="visualLaneKey"
                  disabled={!!c || !lanes.length}
                  defaultValue={
                    c?.placement.visualLaneKey ?? lanes.at(-1)?.laneKey
                  }
                >
                  {!lanes.length && <option>Team buffers</option>}
                  {lanes.map((l) => (
                    <option key={l.laneKey} value={l.laneKey}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Category
                <span className={s.categoryPicker}>
                  <i style={{ background: category?.color }} />
                  <select
                    name="categoryId"
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    {cats.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
              <label>
                Story Points
                <input
                  name="sizeSp"
                  type="number"
                  min={1}
                  max={1000}
                  required
                  defaultValue={c?.sizeSp}
                />
              </label>
            </div>
            <div>
              <GlossaryTerm termId="buffer-holder">Held by</GlossaryTerm>{' '}
              <span>· optional</span>
              <div className={s.holderPicker}>
                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </svg>
                <select
                  name="holderMemberId"
                  aria-label="Held by"
                  defaultValue={c?.holder?.id ?? ''}
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label>
              Note <span>· optional</span>
              <textarea
                name="note"
                placeholder="What this covers, e.g. bugs picked from triage"
                maxLength={2000}
                defaultValue={c?.note ?? ''}
              />
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          {c && !remove && (
            <button
              type="button"
              className={s.danger}
              onClick={() => ask(true)}
            >
              Delete buffer
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => (remove ? ask(false) : close())}
          >
            Cancel
          </button>
          <button disabled={busy} className={remove ? s.danger : s.primary}>
            {remove ? 'Delete buffer' : c ? 'Save' : 'Add buffer'}
          </button>
        </footer>
      </form>
    </MutationDialog>
  );
}
