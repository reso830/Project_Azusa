'use client';

import { useId, useState } from 'react';
import type { PiBriefObjectiveItem } from '@/domain/pi-brief';
import d from '../dependencies/dependencies.module.css';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { api, MutationDialog } from '../organization/controls';
import { useRegistryAction } from '../registry/registry-form';
import {
  Actions,
  Combobox,
  explainConflict,
  Segmented,
  type CardProps,
} from './BriefFields';
import { Swatch } from './PiObjectivesCard';
import s from './pi-brief.module.css';

type Draft = {
  text: string;
  commitment: PiBriefObjectiveItem['commitment'];
  bvPlanned: number | null;
  features: PiBriefObjectiveItem['features'];
};
const toDraft = (objective?: PiBriefObjectiveItem): Draft => ({
  text: objective?.text ?? '',
  commitment: objective?.commitment ?? 'committed',
  bvPlanned: objective?.bvPlanned ?? null,
  features: objective?.features ?? [],
});
const none = 'none';
const list = new Intl.ListFormat('en');

export function ObjectiveDialog({
  view,
  objective,
  reload,
  saved,
  close,
}: CardProps & { objective?: PiBriefObjectiveItem; close: () => void }) {
  const id = useId();
  const [base, setBase] = useState(objective);
  const [draft, setDraft] = useState(() => toDraft(objective));
  const [deleting, setDeleting] = useState(false);
  const action = useRegistryAction();
  const change = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const path = '/api/pi-brief/objectives';
  const dismiss = () => {
    if (!action.busy) close();
  };

  async function write(method: string, body: object, message: string) {
    const done = await action.run(async () => {
      try {
        await api(base ? `${path}/${base.id}` : path, undefined, method, body);
        return true;
      } catch (cause) {
        throw base
          ? await explainConflict(
              cause,
              base,
              async () =>
                (await reload()).objectives.items.find((o) => o.id === base.id),
              (latest) => {
                setBase(latest);
                setDraft(toDraft(latest));
              },
              // Feature moves and deletions can unlink without versioning the objective.
              ({ features }) =>
                features.length !== base.features.length ||
                features.some(
                  (f) => !base.features.some((old) => old.id === f.id),
                ),
            )
          : cause;
      }
    });
    if (!done) return;
    saved(message);
    close();
  }

  if (deleting && base) {
    const keys = base.features.map((f) => f.featureKey);
    return (
      <MutationDialog
        key="delete"
        title="Delete this objective?"
        busy={action.busy}
        close={() => !action.busy && setDeleting(false)}
        className={`${d.dialog} ${d.deleteDialog}`}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void write(
              'DELETE',
              {
                confirmed: true,
                expectedMutationVersion: base.mutationVersion,
                expectedLinkedFeatureIds: base.features.map((f) => f.id),
              },
              'Objective deleted',
            );
          }}
        >
          <fieldset disabled={action.busy}>
            <p>
              “{base.text}” will be removed from the PI plan
              {base.commitment === 'committed' &&
                `, and planned BV drops by ${base.bvPlanned}`}
              .
            </p>
            <p>
              {keys.length > 0 &&
                `Its ${keys.length === 1 ? 'link' : 'links'} to ${list.format(keys)} ${keys.length === 1 ? 'goes' : 'go'} with it; the ${keys.length === 1 ? 'feature stays' : 'features stay'}. `}
              This can’t be undone.
            </p>
            <Actions
              {...action}
              close={() => setDeleting(false)}
              label="Delete objective"
              danger
            />
          </fieldset>
        </form>
      </MutationDialog>
    );
  }

  const linked = new Set(draft.features.map((f) => f.id));
  const blocked = !draft.text.trim()
    ? 'Write the objective first'
    : !draft.bvPlanned
      ? 'Choose a business value'
      : null;
  function pick(featureId: string) {
    if (featureId === none) return change({ features: [] });
    change({
      features: linked.has(featureId)
        ? draft.features.filter((f) => f.id !== featureId)
        : [
            ...draft.features,
            view.features.items.find((f) => f.id === featureId)!,
          ],
    });
  }
  return (
    <MutationDialog
      title={
        <span>
          {base ? 'Edit ' : 'Add '}
          <GlossaryTerm termId="pi-objective">PI objective</GlossaryTerm>
        </span>
      }
      busy={action.busy}
      close={dismiss}
      className={`${d.dialog} ${s.form}`}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (blocked || action.busy) return;
          const { features, ...fields } = draft;
          const body = { ...fields, featureIds: features.map((f) => f.id) };
          void (base
            ? write(
                'PATCH',
                { ...body, expectedMutationVersion: base.mutationVersion },
                'Objective saved',
              )
            : write(
                'POST',
                {
                  ...body,
                  teamId: view.context.team.id,
                  piId: view.context.pi.id,
                },
                'Objective added',
              ));
        }}
      >
        <fieldset disabled={action.busy}>
          <label className={d.field}>
            <span>Objective</span>
            <textarea
              ref={(field) => {
                // The dialog itself moves focus when it opens.
                if (field) field.autofocus = true;
              }}
              rows={2}
              maxLength={280}
              placeholder="What the team will deliver, as an outcome"
              value={draft.text}
              onChange={(event) => change({ text: event.target.value })}
            />
          </label>
          <div className={d.field}>
            <span>
              <GlossaryTerm
                termId="committed-objective"
                contextNote="Committed objectives count toward planned BV. Uncommitted ones are planned but not promised."
              >
                Commitment
              </GlossaryTerm>
            </span>
            <Segmented
              label="Commitment"
              className={`${d.segmented} ${s.commitmentPicker}`}
              options={[
                { value: 'committed', label: 'Committed' },
                { value: 'uncommitted', label: 'Uncommitted' },
              ]}
              value={draft.commitment}
              change={(commitment) => commitment && change({ commitment })}
            />
          </div>
          <div className={d.field}>
            <span>
              <GlossaryTerm
                termId="business-value"
                contextNote="Set with the Business Owners during PI planning, from 1 to 10."
              >
                Business value
              </GlossaryTerm>
            </span>
            <Segmented
              label="Business value"
              className={`${d.segmented} ${s.fullWidth}`}
              options={Array.from({ length: 10 }, (_, i) => ({
                value: i + 1,
                label: String(i + 1),
              }))}
              value={draft.bvPlanned}
              change={(bvPlanned) => change({ bvPlanned })}
            />
          </div>
          <div className={d.field}>
            <span id={id}>
              <GlossaryTerm
                termId="feature"
                contextNote="Objectives without a feature count as Platform Hygiene."
              >
                Feature
              </GlossaryTerm>
            </span>
            <Combobox
              multiple
              labelledBy={id}
              listLabel="Features"
              placeholder={
                draft.features.length
                  ? 'Search features to link'
                  : 'No feature · Platform Hygiene'
              }
              options={[
                ...view.features.items.map((f) => ({
                  id: f.id,
                  search: f.featureKey + ' ' + f.name,
                  selected: linked.has(f.id),
                  content: (
                    <>
                      <Swatch token={f.colorToken} />
                      <b>{f.featureKey}</b>
                      <span>{f.name}</span>
                    </>
                  ),
                })),
                {
                  id: none,
                  search: 'No feature · Platform Hygiene',
                  selected: !draft.features.length,
                  content: (
                    <>
                      <Swatch />
                      <b>—</b>
                      <span>No feature · Platform Hygiene</span>
                    </>
                  ),
                },
              ]}
              empty={(query) => `No feature in this PI matches “${query}”`}
              pick={pick}
            />
            {draft.features.length > 0 && (
              <ul aria-label="Linked features" className={s.picked}>
                {draft.features.map((f) => (
                  <li key={f.id}>
                    <Swatch token={f.colorToken} />
                    <b>{f.featureKey}</b>
                    <span>{f.name}</span>
                    <button
                      type="button"
                      aria-label={`Unlink ${f.featureKey} · ${f.name}`}
                      title="Unlink feature"
                      onClick={() => pick(f.id)}
                    >
                      <KumikoIcon name="close" size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Actions
            {...action}
            close={dismiss}
            label={base ? 'Save' : 'Add objective'}
            blocked={blocked}
            remove={
              base && {
                label: 'Delete objective',
                onClick: () => setDeleting(true),
              }
            }
          />
        </fieldset>
      </form>
    </MutationDialog>
  );
}
