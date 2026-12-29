'use client';
import { useEffect, useState, type MouseEventHandler } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { getFeaturePage } from '@/application/registry/registry-service';
import {
  formatHighLevelEstimate,
  type EstimateRevisionView,
} from '@/domain/registry/read-models';
import {
  FEATURE_PASTEL_PALETTE,
  getFeaturePastel,
  projectColorLabel,
} from '@/domain/registry/feature-palette';
import { api, MutationDialog } from '../organization/controls';
import { useOrganizationContext } from '../shell/OrganizationContext';
import { KumikoIcon } from '../icons/KumikoIcon';
import { Status } from '../pi-board/WorkItemBoardCard';
import { GlossaryTerm } from '../glossary/GlossaryTerm';
import { RegistryMenu } from '../registry/RegistryMenu';
import {
  WorkItemDatePicker,
  WorkItemSelect,
} from '../registry/WorkItemPickers';
import { EstimateRevisionModal } from '../registry/EstimateRevisionModal';
import { WorkItemModal } from '../work-items/WorkItemModal';
import { FeatureDependenciesSection } from '../dependencies/FeatureDependenciesSection';
import { NewWorkItemModal } from '../work-items/NewWorkItemModal';
import { FeatureProgressSection } from './FeatureProgressSection';
import { FeatureLinkedObjectives, FeatureLinkedRisks } from './FeatureLinked';
import { FeatureStoriesTable } from './FeatureStoriesTable';
import { FeatureHistoryTab } from './FeatureHistoryTab';
import { FeatureDiscussionSection } from './FeatureDiscussionSection';
import {
  FeatureImpactConfirmModal,
  type Change,
} from './FeatureImpactConfirmModal';
import s from './feature-page.module.css';
export type PageData = Awaited<ReturnType<typeof getFeaturePage>>;
const estimate = (r: EstimateRevisionView) =>
  formatHighLevelEstimate(r.estimateValue, r.estimateUnit);
export function FeaturePageWorkspace({ id }: { id: string }) {
  const { timeZone, setSelection } = useOrganizationContext();
  const [data, set] = useState<PageData>();
  const [revision, load] = useState(0);
  const [history, tab] = useState(false);
  const [editing, edit] = useState(false);
  const [error, fail] = useState('');
  const [message, notice] = useState('');
  const [busy, pending] = useState(false);
  const [change, preview] = useState<Change | 'delete'>();
  const [modal, show] = useState<'story' | 'project' | 'pi'>();
  const [item, open] = useState<string>();
  const [rev, setRev] = useState<EstimateRevisionView | null>();
  const router = useRouter();
  const path = '/api/registry/features/' + id;
  const reload = () => load((n) => n + 1);
  const close = () => show(undefined);
  useEffect(() => {
    const a = new AbortController();
    api<PageData>(
      path + '/page?' + new URLSearchParams({ tz: timeZone }),
      a.signal,
    ).then(
      (d) => {
        if (!a.signal.aborted) set(d);
      },
      (e) => {
        if (!a.signal.aborted) fail(e.message);
      },
    );
    return () => a.abort();
  }, [path, timeZone, revision]);
  async function save(fields: object, method = 'PATCH') {
    if (busy) return false;
    pending(true);
    fail('');
    notice('');
    try {
      await api(
        path + (method === 'POST' ? '/comments' : ''),
        undefined,
        method,
        fields,
      );
      reload();
      return true;
    } catch (e) {
      fail((e as Error).message);
      return false;
    } finally {
      pending(false);
    }
  }
  if (!data) return <p role="status">{error || 'Loading Feature…'}</p>;
  const { feature: f, pickerOptions: p, status } = data;
  const label = {
    not_started: 'Not started',
    in_progress: 'In progress',
    done: 'Done',
  }[status];
  const add = () => show('story');
  const select = () => setSelection({ teamId: f.owningTeamId, piId: f.piId });
  const selectBrief: MouseEventHandler<HTMLAnchorElement> = (event) => {
    if (select()) return;
    event.preventDefault();
    notice(
      'Cannot open the PI brief. This feature’s Team or PI is archived or unavailable.',
    );
  };
  const active = p.pis.filter(
    (x) => x.recordStatus === 'active' || x.id === f.piId,
  );
  const choose = (value: Change | 'delete') => {
    close();
    preview(value);
  };
  return (
    <div className={s.page}>
      <header>
        <div
          style={{
            borderLeft: '4px solid ' + getFeaturePastel(f.colorToken).swatch,
            paddingLeft: 16,
          }}
        >
          <GlossaryTerm termId="feature-key">{f.featureKey}</GlossaryTerm> ·
          Feature
          <h1>
            <input
              key={f.name}
              aria-label="Feature title"
              disabled={busy}
              defaultValue={f.name}
              required
              maxLength={160}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (!name) e.target.value = f.name;
                else if (name !== f.name) void save({ name });
              }}
            />
          </h1>
        </div>
        <button className={s.primary} onClick={add}>
          + Story
        </button>
        <Link href="/" title="Team PI board" onClick={select}>
          <KumikoIcon name="team-board" label="Team PI board" />
        </Link>
        <Link href="/projects" title="Projects & features">
          <KumikoIcon name="projects" label="Projects & features" />
        </Link>
        <button
          aria-label="Copy link"
          onClick={() =>
            navigator.clipboard.writeText(location.href).then(
              () => notice('Link copied'),
              () => fail('Could not copy link.'),
            )
          }
        >
          <KumikoIcon name="copy-link" />
        </button>
        <RegistryMenu label="Feature actions">
          {(dismiss) => (
            <>
              <button
                onClick={() => {
                  dismiss();
                  setRev(null);
                }}
              >
                Add estimate revision
              </button>
              <button
                onClick={() => {
                  dismiss();
                  show('pi');
                }}
              >
                Move to another PI
              </button>
              <button
                onClick={() => {
                  dismiss();
                  show('project');
                }}
              >
                Change project
              </button>
              <button
                style={{ color: '#aa251d' }}
                onClick={() => {
                  dismiss();
                  choose('delete');
                }}
              >
                Delete feature
              </button>
            </>
          )}
        </RegistryMenu>
      </header>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <div className={s.meta}>
        <div>
          <span>Status</span>
          <b>
            <Status state={status} label={label} /> {label}
          </b>
        </div>
        <WorkItemSelect
          label="Project"
          value={f.projectId}
          options={p.projects}
          disabled={busy}
          onChange={(projectId) => choose({ projectId })}
        />
        <WorkItemSelect
          label="Team"
          value={f.owningTeamId}
          options={p.teams.filter(
            (x) => x.recordStatus === 'active' || x.id === f.owningTeamId,
          )}
          disabled={busy}
          onChange={(owningTeamId) => choose({ owningTeamId })}
        />
        <WorkItemSelect
          label="PI"
          value={f.piId}
          options={active}
          disabled={busy}
          onChange={(piId) => choose({ piId })}
        />
        <WorkItemDatePicker
          value={f.targetDate}
          disabled={busy}
          onChange={(targetDate) => void save({ targetDate })}
        />
        <div>
          <span>
            <GlossaryTerm termId="current-high-level-estimate">
              High-Level Estimate
            </GlossaryTerm>
          </span>
          <b>{f.currentEstimate ? estimate(f.currentEstimate) : '—'}</b>
        </div>
      </div>
      <nav aria-label="Feature sections">
        {['Details', 'History'].map((name, i) => (
          <button
            key={name}
            aria-pressed={history === !!i}
            onClick={() => tab(!!i)}
          >
            {name}
          </button>
        ))}
      </nav>
      {history ? (
        <FeatureHistoryTab history={data.history} />
      ) : (
        <div className={s.columns}>
          <div>
            <section>
              <h2>
                Description{' '}
                <button onClick={() => edit(!editing)}>
                  {editing ? 'Cancel' : 'Edit'}
                </button>
              </h2>
              {editing ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (
                      await save({
                        description: new FormData(e.currentTarget).get(
                          'description',
                        ),
                      })
                    )
                      edit(false);
                  }}
                >
                  <textarea
                    name="description"
                    aria-label="Description"
                    defaultValue={f.description ?? ''}
                  />
                  <button disabled={busy}>Save</button>
                </form>
              ) : (
                <p>{f.description || 'No description'}</p>
              )}
            </section>
            <FeatureProgressSection progress={data.progress} />
            <FeatureStoriesTable stories={data.stories} add={add} open={open} />
            <FeatureDiscussionSection
              busy={busy}
              comments={data.comments}
              post={(body) => save({ body }, 'POST')}
            />
          </div>
          <aside>
            <FeatureDependenciesSection
              dependencies={data.dependencies}
              open={open}
              reload={reload}
              objectives={
                <FeatureLinkedObjectives
                  objectives={data.linkedObjectives}
                  select={selectBrief}
                />
              }
              risks={
                <FeatureLinkedRisks
                  risks={data.linkedRisks}
                  select={selectBrief}
                />
              }
            />
            <section>
              <h2>
                <GlossaryTerm termId="estimate-history">
                  Estimate History
                </GlossaryTerm>
                <button onClick={() => setRev(null)}>+ Add revision</button>
              </h2>
              {f.estimateHistory.map((r) => (
                <div className={s.revision} key={r.id}>
                  <div className={s.revisionHeader}>
                    <b>Revision {r.revisionNumber}</b>
                    {r.id === f.currentEstimate?.id && (
                      <>
                        <span className={s.current}>CURRENT</span>
                        <button onClick={() => setRev(r)}>Edit latest</button>
                      </>
                    )}
                    <strong>{estimate(r)}</strong>
                  </div>
                  <p>{r.note}</p>
                  <small>
                    {new Date(r.createdAt).toLocaleDateString()} ·{' '}
                    {r.createdByName}
                  </small>
                </div>
              ))}
            </section>
            <section>
              <h2>Details</h2>
              <label>
                Key{' '}
                <input
                  key={f.featureKey}
                  aria-label="Feature key"
                  disabled={busy}
                  defaultValue={f.featureKey}
                  onBlur={(e) => {
                    if (e.target.value !== f.featureKey)
                      void save({ featureKey: e.target.value });
                  }}
                />
              </label>
              <label>
                Colour
                <span
                  aria-hidden="true"
                  className={s.colour}
                  style={{ background: getFeaturePastel(f.colorToken).swatch }}
                />
                <select
                  disabled={busy}
                  value={f.colorToken}
                  onChange={(e) => void save({ colorToken: e.target.value })}
                >
                  {FEATURE_PASTEL_PALETTE.map((c) => (
                    <option key={c.token} value={c.token}>
                      {projectColorLabel(c.swatch)}
                    </option>
                  ))}
                </select>
              </label>
              <p className={s.spaced}>
                <span>ART</span>
                {f.artName}
              </p>
              <small>
                Created {new Date(f.createdAt).toLocaleDateString()} by{' '}
                {f.createdByName} · Updated{' '}
                {new Date(f.updatedAt).toLocaleDateString()} by{' '}
                {f.updatedByName}
              </small>
            </section>
          </aside>
        </div>
      )}
      {item && (
        <WorkItemModal
          workItemId={item}
          onClose={() => open(undefined)}
          onMutated={reload}
        />
      )}
      {modal === 'story' && (
        <NewWorkItemModal
          trainId={f.trainId}
          projectId={f.projectId}
          featureId={id}
          teamId={f.owningTeamId}
          piId={f.piId}
          close={close}
          created={(_, another) => {
            reload();
            if (!another) close();
          }}
        />
      )}
      {rev !== undefined && (
        <EstimateRevisionModal
          feature={f}
          revision={rev ?? undefined}
          close={() => setRev(undefined)}
          saved={() => {
            setRev(undefined);
            reload();
          }}
        />
      )}
      {change && (
        <FeatureImpactConfirmModal
          id={id}
          name={f.name}
          change={change}
          deleted={() => router.push('/projects')}
          close={() => preview(undefined)}
          saved={() => {
            preview(undefined);
            reload();
          }}
        />
      )}
      {(modal === 'project' || modal === 'pi') && (
        <MutationDialog
          title={modal === 'pi' ? 'Move to another PI' : 'Change project'}
          busy={false}
          close={close}
          className={s.confirm}
        >
          {(modal === 'pi' ? active : p.projects)
            .filter((x) => x.id !== (modal === 'pi' ? f.piId : f.projectId))
            .map((x) => (
              <button
                key={x.id}
                onClick={() =>
                  choose(modal === 'pi' ? { piId: x.id } : { projectId: x.id })
                }
              >
                {x.name}
              </button>
            ))}
          <button onClick={close}>Cancel</button>
        </MutationDialog>
      )}
    </div>
  );
}
