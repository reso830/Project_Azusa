'use client';

import { Fragment, useRef, useState } from 'react';
import { MEMBER_ROLES } from '../../domain/organization/roles';
import {
  ArchiveToggle,
  Editor,
  Field,
  Picker,
  RecordActions,
  RowsState,
  optionsFor,
  useRows,
  useWrites,
  type PanelProps,
  type RecordState,
} from './controls';
import styles from './organization.module.css';

type Team = RecordState & {
  trainId: string;
  sprintOffsetWorkdays: number;
  hoursPerDay: number;
};
type Location = RecordState & { code: string };
type Member = Omit<RecordState, 'name'> & {
  teamId: string;
  fullName: string;
  initials: string;
  nickname: string;
  role: string;
  fteFactor: number;
  avatarColor: string;
  location: Location;
  locationId: string;
  contributesToDevCapacity: boolean;
  pendingMove: {
    teamId: string;
    teamName: string;
    effectiveDate: string;
  } | null;
};
type Editing =
  | { type: 'art'; record?: RecordState }
  | { type: 'team'; record?: Team }
  | { type: 'member'; teamId: string; record?: Member }
  | { type: 'move'; record: Member };

export function TeamsAndMembersPanel({ onMutated }: PanelProps) {
  const writes = useWrites(onMutated);
  const [trainId, setTrain] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [expanded, setExpanded] = useState<string[] | null>(null);
  const [editing, setEditing] = useState<Editing>();
  const arts = useRows<RecordState>(
    `trains?includeArchived=${showArchived}`,
    writes.revision,
  );
  const art = arts.rows.find(({ id }) => id === trainId) ?? arts.rows[0];
  const teams = useRows<Team>(
    art ? `teams?trainId=${art.id}&includeArchived=${showArchived}` : null,
    writes.revision,
  );
  const members = useRows<Member>(
    art ? `members?includeArchived=${showArchived}` : null,
    writes.revision,
  );
  const firstTeam = teams.rows[0]?.id;
  const openTeams = expanded ?? (firstTeam ? [firstTeam] : []);
  const newMenu = useRef<HTMLDetailsElement>(null);

  function toggle(id: string) {
    setExpanded(
      openTeams.includes(id)
        ? openTeams.filter((teamId) => teamId !== id)
        : [...openTeams, id],
    );
  }

  const locations = useRows<Location>(
    editing?.type === 'member' ? 'locations' : null,
    writes.revision,
  );
  const allTeams = useRows<Team>(
    editing?.type === 'move' ? 'teams' : null,
    writes.revision,
  );

  function open(editor?: Editing) {
    writes.clearError();
    setEditing(editor);
  }

  function submit(data: FormData) {
    if (!editing) return Promise.resolve(false);
    const values = Object.fromEntries(data);
    const id = editing.record?.id;
    if (editing.type === 'art') {
      return writes.write(
        id ? `trains/${id}` : 'trains',
        id ? 'PATCH' : 'POST',
        { name: values.name },
      );
    }
    if (editing.type === 'team') {
      const fields = {
        name: values.name,
        sprintOffsetWorkdays: Number(values.sprintOffsetWorkdays),
      };
      return writes.write(
        id ? `teams/${id}` : 'teams',
        id ? 'PATCH' : 'POST',
        id ? fields : { ...fields, trainId: art?.id },
      );
    }
    if (editing.type === 'move') {
      return writes.write(`members/${editing.record.id}`, 'PATCH', {
        teamId: values.teamId,
        ...(values.effectiveDate && { effectiveDate: values.effectiveDate }),
      });
    }
    const { locationId, ...fields } = values;
    return writes.write(
      id ? `members/${id}` : 'members',
      id ? 'PATCH' : 'POST',
      {
        ...fields,
        fteFactor: Number(values.fteFactor),
        ...(locationId && { locationId }),
        ...(!id && { teamId: editing.teamId }),
      },
    );
  }

  const editor = editing && (
    <Editor
      key={`${editing.type}-${editing.record?.id ?? 'new'}`}
      title={
        editing.type === 'move'
          ? 'Move Member'
          : `${editing.record ? 'Edit' : 'Add'} ${editing.type === 'art' ? 'ART' : editing.type === 'team' ? 'Team' : 'Member'}`
      }
      busy={writes.busy}
      error={writes.errorFor()}
      submit={submit}
      close={() => open()}
    >
      {editing.type === 'art' && (
        <Field label="Name" name="name" value={editing.record?.name} required />
      )}
      {editing.type === 'team' && (
        <>
          <Field
            label="Name"
            name="name"
            value={editing.record?.name}
            required
          />
          <Picker
            label="Sprint offset"
            name="sprintOffsetWorkdays"
            defaultValue={String(editing.record?.sprintOffsetWorkdays ?? 0)}
            options={[
              { value: '-1', label: '−1 working day · lead' },
              { value: '0', label: '0 · aligned' },
              { value: '1', label: '+1 working day · lag' },
            ]}
          />
          <p className={styles.muted}>
            Offsets count Monday–Friday and preserve the ART’s Iteration dates.
          </p>
        </>
      )}
      {editing.type === 'member' && (
        <>
          <Field
            label="Full name"
            name="fullName"
            value={editing.record?.fullName}
            required
          />
          <Field
            label="Nickname"
            name="nickname"
            value={editing.record?.nickname}
          />
          <Field
            label="Initials"
            name="initials"
            value={editing.record?.initials}
            required
          />
          <Picker
            label="Role"
            name="role"
            defaultValue={editing.record?.role ?? 'Team member'}
            options={MEMBER_ROLES.map((role) => ({ value: role, label: role }))}
          />
          <Field
            label="FTE factor"
            name="fteFactor"
            type="number"
            value={editing.record?.fteFactor ?? 1}
            step="any"
            min="0"
            max="1"
            required
          />
          {locations.loading || locations.error ? (
            <RowsState data={locations} />
          ) : (
            <Picker
              label="Location"
              name="locationId"
              required={!editing.record}
              defaultValue={editing.record?.locationId ?? ''}
              placeholder={
                editing.record ? 'Keep existing Location' : 'Select a Location'
              }
              options={locations.rows.map((location) => ({
                value: location.id,
                label: `${location.code} · ${location.name}`,
              }))}
            />
          )}
          <Field
            label="Avatar color"
            name="avatarColor"
            type="color"
            value={editing.record?.avatarColor ?? '#2f62c8'}
          />
        </>
      )}
      {editing.type === 'move' && (
        <>
          {allTeams.loading || allTeams.error ? (
            <RowsState data={allTeams} />
          ) : (
            <Picker
              label="Destination Team"
              name="teamId"
              required
              placeholder="Select a Team"
              defaultValue={editing.record.pendingMove?.teamId ?? ''}
              options={allTeams.rows.map((team) => ({
                value: team.id,
                label: `${team.name} · ${arts.rows.find((art) => art.id === team.trainId)?.name ?? ''}`,
              }))}
            />
          )}
          <Field
            label="Effective date"
            name="effectiveDate"
            type="date"
            value={editing.record.pendingMove?.effectiveDate}
          />
          <p className={styles.muted}>
            Leave the date blank to move today. Cancel a pending move before
            choosing a different date.
          </p>
        </>
      )}
    </Editor>
  );

  return (
    <section className={styles.card} aria-label="ARTs and teams">
      <div className={styles.toolbar}>
        <div className={styles.treeScope}>
          <Picker
            label="ART"
            value={art?.id ?? ''}
            change={(id) => {
              open();
              setTrain(id);
              setExpanded(null);
            }}
            options={optionsFor(arts.rows)}
            placeholder="Select ART"
          />
          {art && (
            <div role="group" aria-label={art.name}>
              <RecordActions
                record={art}
                resource="trains"
                writes={writes}
                edit={() => open({ type: 'art', record: art })}
              />
            </div>
          )}
        </div>
        <div className={styles.treeControls}>
          <button
            type="button"
            className={styles.treeLink}
            disabled={teams.loading || teams.rows.length === 0}
            onClick={() => setExpanded(teams.rows.map(({ id }) => id))}
          >
            Expand all
          </button>
          <button
            type="button"
            className={styles.treeLink}
            onClick={() => setExpanded([])}
          >
            Collapse all
          </button>
          <ArchiveToggle
            checked={showArchived}
            change={(value) => {
              open();
              setShowArchived(value);
            }}
            label="Show archived"
          />
          <details ref={newMenu} className={styles.recordMenu}>
            <summary className={styles.newButton}>+ New</summary>
            <div className={styles.recordMenuItems}>
              <button
                type="button"
                onClick={() => {
                  if (newMenu.current) newMenu.current.open = false;
                  open({ type: 'art' });
                }}
              >
                ART
              </button>
              <button
                type="button"
                disabled={!art || art.recordStatus === 'archived'}
                onClick={() => {
                  if (newMenu.current) newMenu.current.open = false;
                  open({ type: 'team' });
                }}
              >
                Team
              </button>
            </div>
          </details>
        </div>
      </div>
      {editor}
      <RowsState
        data={arts}
        empty={!arts.rows.length ? 'No ARTs configured.' : undefined}
      />
      {art && (
        <RowsState
          data={teams}
          empty={
            !teams.rows.length ? 'No Teams configured for this ART.' : undefined
          }
        />
      )}
      {teams.rows.length > 0 && (
        <div
          className={`${styles.peopleRow} ${styles.treeHead}`}
          aria-hidden="true"
        >
          <span>Team / Member</span>
          <span>Role</span>
          <span>FTE</span>
          <span>Location</span>
          <span />
        </div>
      )}
      {teams.rows.map((team) => {
        const visible = openTeams.includes(team.id);
        const roster = members.rows.filter(({ teamId }) => teamId === team.id);
        const offset = team.sprintOffsetWorkdays;
        return (
          <Fragment key={team.id}>
            <div
              role="group"
              aria-label={team.name}
              className={`${styles.peopleRow} ${styles.teamTreeRow}`}
            >
              <button
                type="button"
                className={styles.treeChoice}
                aria-expanded={visible}
                aria-controls={`roster-${team.id}`}
                onClick={() => toggle(team.id)}
              >
                <span aria-hidden="true">{visible ? '⌄' : '›'}</span>
                {team.name}
                {!members.loading && ` (${roster.length})`}
              </button>
              <div className={styles.treeSummary}>
                {team.recordStatus === 'archived' && (
                  <span className={styles.badge}>Archived</span>
                )}
                <span
                  title={`${team.hoursPerDay.toFixed(1)} h/day`}
                  className={`${styles.badge} ${offset < 0 ? styles.treeUpcoming : offset > 0 ? styles.treeCurrent : ''}`}
                >
                  {offset === 0
                    ? 'In sync with ART'
                    : `Starts 1 day ${offset < 0 ? 'earlier' : 'later'}`}
                </span>
              </div>
              <RecordActions
                record={team}
                resource="teams"
                writes={writes}
                edit={() => open({ type: 'team', record: team })}
                extraActions={[
                  {
                    label: 'Add Member',
                    disabled:
                      team.recordStatus === 'archived' ||
                      art?.recordStatus === 'archived',
                    onClick: () => {
                      if (!visible) toggle(team.id);
                      open({ type: 'member', teamId: team.id });
                    },
                  },
                ]}
              />
            </div>
            <section
              id={`roster-${team.id}`}
              hidden={!visible}
              aria-label={`Members of ${team.name}`}
              className={styles.roster}
            >
              {visible && (
                <>
                  <RowsState
                    data={members}
                    empty={
                      !roster.length
                        ? 'No Members assigned to this Team.'
                        : undefined
                    }
                  />
                  {roster.map((member) => (
                    <div
                      key={member.id}
                      role="group"
                      aria-label={member.fullName}
                      className={`${styles.peopleRow} ${styles.memberTreeRow}`}
                    >
                      <span className={styles.memberName}>
                        <span
                          className={styles.memberAvatar}
                          aria-hidden="true"
                          style={{
                            backgroundColor: member.avatarColor || '#3F4148',
                          }}
                        >
                          {member.initials}
                        </span>
                        <span>
                          <strong>{member.fullName}</strong>
                          {member.recordStatus === 'archived' && (
                            <small>Archived</small>
                          )}
                          {!member.contributesToDevCapacity && (
                            <small>Excluded from dev capacity</small>
                          )}
                          {member.pendingMove && (
                            <small>
                              Pending move to {member.pendingMove.teamName} ·{' '}
                              {member.pendingMove.effectiveDate}
                            </small>
                          )}
                        </span>
                      </span>
                      <span>{member.role}</span>
                      <span>{member.fteFactor.toFixed(2)}</span>
                      <span title={member.location.name}>
                        {member.location.code}
                      </span>
                      <RecordActions
                        record={{ ...member, name: member.fullName }}
                        resource="members"
                        writes={writes}
                        edit={() =>
                          open({
                            type: 'member',
                            teamId: team.id,
                            record: member,
                          })
                        }
                        extraActions={[
                          {
                            label: 'Move',
                            onClick: () =>
                              open({ type: 'move', record: member }),
                          },
                          ...(member.pendingMove
                            ? [
                                {
                                  label: 'Cancel pending move',
                                  onClick: () => {
                                    void writes.write(
                                      `members/${member.id}/pending-move`,
                                      'DELETE',
                                      undefined,
                                      `members/${member.id}`,
                                    );
                                  },
                                },
                              ]
                            : []),
                        ]}
                      />
                    </div>
                  ))}
                </>
              )}
            </section>
          </Fragment>
        );
      })}
    </section>
  );
}
