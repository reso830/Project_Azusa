import { BoardDropConfirmDialog, type Drop } from './BoardDropConfirmDialog';
import { useState } from 'react';
import { MutationDialog } from '../organization/controls';
import {
  autoPlaceCardsInLane,
  defaultBufferTitleForCategory,
  type TeamPiBoardView,
  type PiBoardBufferCard,
} from '@/domain/pi-board';
import type { Write } from './TeamPiBoardWorkspace';
import s from './pi-board.module.css';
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
  const cats = b.categories.filter(
    (x) => x.recordStatus === 'active' || x.id === c?.categoryId,
  );
  const [categoryId, setCategoryId] = useState(c?.categoryId ?? cats[0]?.id);
  const category = cats.find((x) => x.id === categoryId);
  const [title, setTitle] = useState(c?.title);
  const [remove, ask] = useState(false);
  const [drop, setDrop] = useState<Drop>();
  const [dirty, setDirty] = useState(false);
  const path = '/buffers' + (c ? '/' + c.id : '');
  const members =
    c && !b.members.some((m) => m.id === c.holder.id)
      ? [c.holder, ...b.members]
      : b.members;
  const eligible = b.sprints.filter((x) => !x.isEnded && !x.isStarted);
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
      title={remove ? 'Delete buffer?' : c ? 'Edit buffer' : 'Add buffer'}
      busy={busy}
      close={close}
      className={s.dialog}
    >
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
            {c ? (
              <label>
                Sprint
                <select
                  aria-label="Move buffer to Sprint"
                  value=""
                  disabled={
                    busy ||
                    dirty ||
                    source?.isStarted ||
                    source?.isEnded ||
                    eligible.length < 2
                  }
                  onChange={(e) => move(e.target.value)}
                >
                  <option value="">{source?.name}</option>
                  {eligible
                    .filter((s) => s.iterationId !== c.iterationId)
                    .map((s) => (
                      <option key={s.iterationId} value={s.iterationId}>
                        {s.name}
                      </option>
                    ))}
                </select>
                {dirty && (
                  <small>Save changes before moving this buffer.</small>
                )}
              </label>
            ) : (
              <label>
                Sprint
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
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Category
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
            </label>
            <label>
              Title
              <input
                name="title"
                value={
                  title ??
                  (category ? defaultBufferTitleForCategory(category) : '')
                }
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={160}
              />
            </label>
            <label>
              Holder
              <select
                name="holderMemberId"
                required
                defaultValue={c?.holder.id}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </label>
            <label>
              SP
              <input
                name="sizeSp"
                type="number"
                required
                min={1}
                max={1000}
                defaultValue={c?.sizeSp}
              />
            </label>
            {!c && !b.lanes.length && <p>Visual lane · Team buffers</p>}
            {!c && b.lanes.length > 0 && (
              <label>
                Visual lane
                <select
                  name="visualLaneKey"
                  defaultValue={b.lanes.at(-1)?.laneKey}
                >
                  {b.lanes.map((l) => (
                    <option key={l.laneKey} value={l.laneKey}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Note
              <textarea
                name="note"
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
            {remove ? 'Delete buffer' : c ? 'Save' : 'Create buffer'}
          </button>
        </footer>
      </form>
    </MutationDialog>
  );
}
