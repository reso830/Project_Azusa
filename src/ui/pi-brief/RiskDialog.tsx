'use client';

import { useId, useRef, useState } from 'react';
import {
  ROAM_METADATA,
  type PiBriefRiskItem,
  type PiBriefView,
} from '@/domain/pi-brief';
import d from '../dependencies/dependencies.module.css';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { KumikoIcon } from '../icons/KumikoIcon';
import { api, MutationDialog } from '../organization/controls';
import { useRegistryAction } from '../registry/registry-form';
import { useOrganizationContext } from '../shell/OrganizationContext';
import {
  Actions,
  Combobox,
  explainConflict,
  Floating,
  Segmented,
  shortDate,
  type CardProps,
} from './BriefFields';
import {
  LinkRiskItemsDialog,
  linkKey,
  type RiskLink,
} from './LinkRiskItemsDialog';
import { RoamChip } from './BriefImpact';
import s from './pi-brief.module.css';

type Due = { id: string; name: string } | { date: string } | null;
type Draft = {
  title: string;
  roamStatus: PiBriefRiskItem['roamStatus'];
  owner: PiBriefRiskItem['owner'];
  due: Due;
  description: string;
  planText: string;
  links: RiskLink[];
  outcome: PiBriefRiskItem['outcome'];
  outcomeNote: string;
};
const toDraft = (risk?: PiBriefRiskItem): Draft => ({
  title: risk?.title ?? '',
  roamStatus: risk?.roamStatus ?? 'unroamed',
  owner: risk?.owner ?? null,
  due: risk?.dueSprintId
    ? { id: risk.dueSprintId, name: risk.dueSprintName ?? 'Sprint' }
    : risk?.dueDate
      ? { date: risk.dueDate }
      : null,
  description: risk?.description ?? '',
  planText: risk?.planText ?? '',
  links: risk?.links ?? [],
  outcome: risk?.outcome ?? null,
  outcomeNote: risk?.outcomeNote ?? '',
});
const roamOptions = (
  ['resolved', 'owned', 'accepted', 'mitigated'] as const
).map((value) => ({ value, label: ROAM_METADATA[value].label }));
const nobody = 'none';

function OwnerPicker({
  labelledBy,
  team,
  members,
  value,
  change,
}: {
  labelledBy: string;
  team: string;
  members: PiBriefView['context']['teamMembers'];
  value: Draft['owner'];
  change: (owner: Draft['owner']) => void;
}) {
  return (
    <Combobox
      labelledBy={labelledBy}
      listLabel={'People on ' + team}
      value={value?.fullName}
      placeholder="Search people…"
      icon="members"
      options={[
        ...members.map((m) => ({
          id: m.memberId,
          search: m.fullName,
          selected: m.memberId === value?.memberId,
          content: (
            <>
              <i
                aria-hidden="true"
                className={s.avatar}
                style={{ background: m.avatarColor ?? '#585c65' }}
              >
                {m.initials}
              </i>
              <span>{m.fullName}</span>
              <small>{m.role}</small>
            </>
          ),
        })),
        ...(value
          ? [
              {
                id: nobody,
                search: 'No owner',
                selected: false,
                content: <span>No owner</span>,
              },
            ]
          : []),
      ]}
      matches={(option, query) => {
        const member = members.find((m) => m.memberId === option.id);
        return (
          option.search.toLowerCase().includes(query) ||
          member?.initials.toLowerCase() === query ||
          !!member?.role.toLowerCase().includes(query)
        );
      }}
      empty={(query) => `No one on ${team} matches “${query}”`}
      pick={(id) => change(members.find((m) => m.memberId === id) ?? null)}
    />
  );
}

function DuePicker({
  invalidDate,
  setInvalidDate,
  labelledBy,
  context: { pi, sprints },
  value,
  change,
}: {
  labelledBy: string;
  context: PiBriefView['context'];
  value: Due;
  invalidDate?: string;
  setInvalidDate: (date?: string) => void;
  change: (due: Due) => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<'sprint' | 'date'>();
  const sprint =
    value && 'id' in value
      ? sprints.find((candidate) => candidate.id === value.id)
      : undefined;
  const label = !value
    ? 'Choose a Sprint or a date'
    : 'date' in value
      ? 'By ' + shortDate(value.date, true)
      : (sprint?.name ?? value.name) +
        (sprint ? ' · ends ' + shortDate(sprint.scheduledEndDate) : '');
  function close() {
    setTab(undefined);
  }
  function choose(due: Due) {
    setInvalidDate();
    change(due);
    close();
    trigger.current?.focus();
  }
  return (
    <div
      className={s.due}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !tab) return;
        // Close the picker and leave the dialog open.
        event.preventDefault();
        event.stopPropagation();
        close();
        trigger.current?.focus();
      }}
    >
      <button
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        aria-expanded={!!tab}
        aria-labelledby={`${labelledBy} ${id}`}
        data-empty={!value || undefined}
        onClick={() =>
          tab
            ? close()
            : setTab(
                invalidDate || (value && 'date' in value) ? 'date' : 'sprint',
              )
        }
      >
        <span id={id}>{invalidDate ? 'Date outside PI' : label}</span>
        <KumikoIcon name="chevron" size={13} />
      </button>
      {tab && (
        <Floating role="dialog" aria-label="Due" tabIndex={-1}>
          <div role="group" aria-label="Due by" className={s.dueTabs}>
            {(['sprint', 'date'] as const).map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={tab === name}
                onClick={() => {
                  if (name === 'sprint') setInvalidDate();
                  setTab(name);
                }}
              >
                {name === 'sprint' ? 'Sprint' : 'Date'}
              </button>
            ))}
          </div>
          {tab === 'date' ? (
            <label className={s.dueDate}>
              <span>Any date in {pi.name}</span>
              <input
                type="date"
                value={
                  invalidDate ?? (value && 'date' in value ? value.date : '')
                }
                min={pi.startDate}
                max={pi.endDate}
                aria-invalid={invalidDate ? true : undefined}
                onChange={(event) => {
                  const { value: date, validity } = event.target;
                  setInvalidDate(date && !validity.valid ? date : undefined);
                  if (!date) change(null);
                  else if (validity.valid) change({ date });
                }}
              />
              {invalidDate && (
                <small role="alert">
                  Choose a date from {shortDate(pi.startDate, true)} to{' '}
                  {shortDate(pi.endDate, true)}.
                </small>
              )}
            </label>
          ) : sprints.length ? (
            <div aria-label={'Sprints in ' + pi.name} role="group">
              {sprints.map((s2) => (
                <button
                  key={s2.id}
                  type="button"
                  aria-pressed={sprint?.id === s2.id}
                  className={s.option}
                  onClick={() => choose({ id: s2.id, name: s2.name })}
                >
                  <b>{s2.name}</b>
                  <span>
                    {shortDate(s2.scheduledStartDate)} –{' '}
                    {shortDate(s2.scheduledEndDate)}
                  </span>
                  <span className={s.tick}>
                    {sprint?.id === s2.id && (
                      <KumikoIcon name="check" size={14} />
                    )}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className={s.noHits}>No Sprints in this PI yet.</p>
          )}
          {value && (
            <button
              type="button"
              className={s.option}
              onClick={() => choose(null)}
            >
              No due date
            </button>
          )}
        </Floating>
      )}
    </div>
  );
}

export function RiskDialog({
  view,
  risk,
  reload,
  saved,
  close,
}: CardProps & { risk?: PiBriefRiskItem; close: () => void }) {
  const id = useId();
  const { context } = view;
  const { timeZone } = useOrganizationContext();
  const scope = { teamId: context.team.id, piId: context.pi.id };
  const [base, setBase] = useState(risk);
  const [draft, setDraft] = useState(() => toDraft(risk));
  // Preserve out-of-range input across blur, including a click on Save.
  const [invalidDate, setInvalidDate] = useState<string>();
  const blocked = !draft.title.trim()
    ? 'Name the risk first'
    : invalidDate
      ? 'Choose a due date within this PI'
      : null;
  const [step, setStep] = useState<'link' | 'delete'>();
  const action = useRegistryAction();
  const change = (patch: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const path = '/api/pi-brief/risks';
  const dismiss = () => {
    if (!action.busy) close();
  };

  async function write(method: string, body: object) {
    const result = await action.run(async () => {
      try {
        const endpoint = base ? `${path}/${base.id}` : path;
        return await api<{ risk?: PiBriefRiskItem }>(
          method === 'DELETE'
            ? endpoint
            : endpoint + '?' + new URLSearchParams({ tz: timeZone }),
          undefined,
          method,
          body,
        );
      } catch (cause) {
        throw base
          ? await explainConflict(
              cause,
              base,
              async () =>
                (await reload()).risks.items.find((r) => r.id === base.id),
              (latest) => {
                setBase(latest);
                setDraft(toDraft(latest));
              },
            )
          : cause;
      }
    });
    if (!result) return;
    if (method === 'DELETE') saved('deleted', base!.riskKey);
    else if (base) saved('saved', base.riskKey);
    else
      saved(
        'raised · ' + ROAM_METADATA[result.risk!.roamStatus].label,
        result.risk!.riskKey,
      );
    close();
  }
  function submit() {
    const { due, owner, links, outcome, outcomeNote, title, ...fields } = draft;
    const body = {
      ...fields,
      ownerMemberId: owner?.memberId ?? null,
      // Clearing the other one is what switches a risk between them.
      dueSprintId: due && 'id' in due ? due.id : null,
      dueDate: due && 'date' in due ? due.date : null,
      links: links.map(({ targetType, targetId }) => ({
        targetType,
        targetId,
      })),
    };
    void (base
      ? write('PATCH', {
          ...body,
          outcome,
          outcomeNote,
          expectedMutationVersion: base.mutationVersion,
        })
      : write('POST', { ...body, ...scope, title }));
  }

  if (step === 'delete' && base)
    return (
      <MutationDialog
        title={`Delete ${base.riskKey}?`}
        busy={action.busy}
        close={() => !action.busy && setStep(undefined)}
        className={`${d.dialog} ${d.deleteDialog}`}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void write('DELETE', {
              confirmed: true,
              expectedMutationVersion: base.mutationVersion,
            });
          }}
        >
          <fieldset disabled={action.busy}>
            <p>
              “{base.title}” and its history will be deleted. Its key won’t be
              used again.
            </p>
            <p>
              {base.links.length > 0 && 'The items linked to it stay. '}This
              can’t be undone.
            </p>
            <Actions
              {...action}
              close={() => setStep(undefined)}
              label="Delete risk"
              danger
            />
          </fieldset>
        </form>
      </MutationDialog>
    );

  const optional = !base && <small> · optional</small>;
  const { planLabel } = ROAM_METADATA[draft.roamStatus];
  return (
    <>
      <MutationDialog
        title={base ? base.title : 'Raise a risk'}
        subtitle={
          base && `Raised ${shortDate(base.raisedAt)} · ${base.raisedBy}`
        }
        busy={action.busy}
        close={dismiss}
        className={`${d.dialog} ${s.form} ${base ? s.editRisk : s.raiseRisk}`}
      >
        {base && (
          <div className={s.riskHeading}>
            <b>{base.riskKey}</b>
            <RoamChip status={draft.roamStatus} />
            <button type="button" aria-label="Close" onClick={dismiss}>
              <KumikoIcon name="close" size={18} />
            </button>
          </div>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (blocked || action.busy) return;
            submit();
          }}
        >
          <fieldset disabled={action.busy}>
            <div className={s.riskBody}>
              {!base && (
                <label className={d.field}>
                  <span>Risk</span>
                  <input
                    autoFocus
                    maxLength={200}
                    placeholder="What could go wrong, in one line"
                    value={draft.title}
                    onChange={(event) => change({ title: event.target.value })}
                  />
                </label>
              )}
              <div className={d.field}>
                <span>
                  <GlossaryTerm
                    termId="roam"
                    contextNote={
                      base
                        ? undefined
                        : 'Leave it empty to raise the risk as Not ROAMed.'
                    }
                  >
                    ROAM
                  </GlossaryTerm>
                  {optional}
                </span>
                <Segmented
                  label="ROAM status"
                  clearable
                  className={
                    base ? s.roamPicker : `${d.segmented} ${s.fullWidth}`
                  }
                  options={roamOptions.map((option) => {
                    const { color, background } = ROAM_METADATA[option.value];
                    return base && option.value === draft.roamStatus
                      ? {
                          ...option,
                          style: { color, background, borderColor: color },
                        }
                      : option;
                  })}
                  value={
                    draft.roamStatus === 'unroamed' ? null : draft.roamStatus
                  }
                  change={(status) =>
                    change({ roamStatus: status ?? 'unroamed' })
                  }
                />
              </div>
              <div className={s.pair}>
                <div className={d.field}>
                  <span id={id + 'owner'}>Owner{optional}</span>
                  <OwnerPicker
                    labelledBy={id + 'owner'}
                    team={context.team.name}
                    members={context.teamMembers}
                    value={draft.owner}
                    change={(owner) => change({ owner })}
                  />
                </div>
                <div className={d.field}>
                  <span id={id + 'due'}>Due{optional}</span>
                  <DuePicker
                    invalidDate={invalidDate}
                    setInvalidDate={setInvalidDate}
                    labelledBy={id + 'due'}
                    context={context}
                    value={draft.due}
                    change={(due) => change({ due })}
                  />
                </div>
              </div>
              <label className={d.field}>
                <span>Description{optional}</span>
                <textarea
                  rows={base ? 3 : 2}
                  maxLength={4000}
                  placeholder="What happens, and what it would affect"
                  value={draft.description}
                  onChange={(event) =>
                    change({ description: event.target.value })
                  }
                />
              </label>
              <label className={d.field}>
                <span>
                  {planLabel}
                  {optional}
                </span>
                <textarea
                  rows={base ? 4 : 2}
                  maxLength={4000}
                  placeholder={
                    draft.roamStatus === 'unroamed'
                      ? 'Can wait until the risk is ROAMed'
                      : undefined
                  }
                  value={draft.planText}
                  onChange={(event) => change({ planText: event.target.value })}
                />
              </label>
              <div className={d.field}>
                <span id={id + 'links'}>Linked{optional}</span>
                <ul aria-labelledby={id + 'links'} className={s.links}>
                  {draft.links.map((link) => {
                    const name = `${link.keyLabel} ${link.titleLabel}`;
                    return (
                      <li key={linkKey(link)}>
                        <b>{link.keyLabel}</b>
                        <span>{link.titleLabel}</span>
                        {link.isRemovedTarget && <small>Removed</small>}
                        <button
                          type="button"
                          aria-label={'Unlink ' + name}
                          title="Unlink"
                          onClick={() =>
                            change({
                              links: draft.links.filter(
                                (other) => linkKey(other) !== linkKey(link),
                              ),
                            })
                          }
                        >
                          <KumikoIcon name="close" size={12} />
                        </button>
                      </li>
                    );
                  })}
                  <li>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      className={s.linkItem}
                      onClick={() => setStep('link')}
                    >
                      + Link item
                    </button>
                  </li>
                </ul>
              </div>
              {base && (
                <>
                  <div className={d.field}>
                    <span>Outcome</span>
                    <div className={s.outcome}>
                      <Segmented
                        label="Outcome"
                        clearable
                        className={`${d.segmented} ${s.outcomePicker}`}
                        options={[
                          { value: 'avoided', label: 'Avoided' },
                          { value: 'happened', label: 'Happened' },
                        ]}
                        value={draft.outcome}
                        change={(outcome) => change({ outcome })}
                      />
                      <input
                        aria-label="Outcome note"
                        maxLength={500}
                        placeholder="What happened, in one line"
                        value={draft.outcomeNote}
                        onChange={(event) =>
                          change({ outcomeNote: event.target.value })
                        }
                      />
                    </div>
                  </div>
                  <div className={d.field}>
                    <span id={id + 'history'}>History</span>
                    <ol aria-labelledby={id + 'history'} className={s.history}>
                      {base.history.map((event) => (
                        <li key={event.id}>
                          <time dateTime={event.createdAt}>
                            {shortDate(event.createdAt)}
                          </time>
                          <span>
                            {event.summary} · {event.createdBy}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </>
              )}
            </div>
            <div className={s.riskFooter}>
              <Actions
                {...action}
                close={dismiss}
                label={base ? 'Save' : 'Raise risk'}
                blocked={blocked}
                remove={
                  base && {
                    label: 'Delete risk',
                    onClick: () => setStep('delete'),
                  }
                }
              />
            </div>
          </fieldset>
        </form>
      </MutationDialog>
      {step === 'link' && (
        <LinkRiskItemsDialog
          target={
            base
              ? `${base.riskKey} · ${base.title}`
              : draft.title.trim() || 'the new risk'
          }
          scope={scope}
          links={draft.links}
          close={() => setStep(undefined)}
          done={(links) => {
            change({ links });
            setStep(undefined);
          }}
        />
      )}
    </>
  );
}
