'use client';

import { Fragment, useRef, useState } from 'react';
import { KumikoIcon } from '@/ui/icons/KumikoIcon';
import { SettingsArtPicker } from '@/ui/settings/SettingsArtPicker';
import {
  ArchiveToggle,
  Editor,
  Field,
  Picker,
  RecordActions,
  RowsState,
  closeActionDisclosure,
  optionsFor,
  useDismissActionDisclosure,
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

const sprintStartOptions = [
  { value: '-1', label: '1 day earlier' },
  { value: '0', label: 'Same as ART' },
  { value: '1', label: '1 day later' },
];
const teamRoles = ['Team member', 'PO', 'SM'];
const fteLabel = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 3,
});

function SegmentedField({
  label,
  name,
  value,
  options,
}: {
  label: string;
  name: string;
  value: string;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <fieldset className={styles.segmentedField}>
      <legend>{label}</legend>
      <div className={styles.segmentedOptions}>
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={name}
              value={option.value}
              defaultChecked={option.value === value}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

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
  useDismissActionDisclosure(newMenu);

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
        id ? fields : { ...fields, trainId: values.trainId },
      );
    }
    if (editing.type === 'move') {
      return writes.write(`members/${editing.record.id}`, 'PATCH', {
        teamId: values.teamId,
        ...(values.effectiveDate && { effectiveDate: values.effectiveDate }),
      });
    }
    const { locationId, ...fields } = values;
    const initials = String(values.fullName)
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => Array.from(part)[0])
      .join('')
      .toUpperCase()
      .slice(0, 4);
    return writes.write(
      id ? `members/${id}` : 'members',
      id ? 'PATCH' : 'POST',
      {
        ...fields,
        fteFactor: Number(values.fteFactor),
        ...(locationId && { locationId }),
        ...(!id && { teamId: editing.teamId, initials }),
      },
    );
  }

  const memberTeam =
    editing?.type === 'member'
      ? teams.rows.find(({ id }) => id === editing.teamId)
      : editing?.type === 'move'
        ? teams.rows.find(({ id }) => id === editing.record.teamId)
        : undefined;
  const editor = editing && (
    <Editor
      key={`${editing.type}-${editing.record?.id ?? 'new'}`}
      title={
        editing.type === 'move'
          ? `Move ${editing.record.fullName}`
          : editing.type === 'art'
            ? editing.record
              ? 'Rename ART'
              : 'New ART'
            : editing.type === 'team'
              ? editing.record
                ? `Edit ${editing.record.name}`
                : 'New Team'
              : editing.record
                ? `Edit ${editing.record.fullName}`
                : 'Add member'
      }
      subtitle={
        editing.type === 'move' && memberTeam
          ? `Currently in ${memberTeam.name}`
          : memberTeam?.name
      }
      submitLabel={
        editing.type === 'move'
          ? 'Move'
          : editing.record
            ? 'Save'
            : editing.type === 'art'
              ? 'Create ART'
              : editing.type === 'team'
                ? 'Create Team'
                : 'Add member'
      }
      dialogClassName={styles.settingsDialog}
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
          {editing.record ? (
            <label className={styles.field}>
              ART
              <span className={styles.lockedField}>
                {
                  arts.rows.find(({ id }) => id === editing.record?.trainId)
                    ?.name
                }
              </span>
            </label>
          ) : (
            <Picker
              label="ART"
              name="trainId"
              required
              defaultValue={art?.id}
              options={optionsFor(
                arts.rows.filter(
                  ({ recordStatus }) => recordStatus === 'active',
                ),
              )}
            />
          )}
          <SegmentedField
            label="Sprint start"
            name="sprintOffsetWorkdays"
            value={String(editing.record?.sprintOffsetWorkdays ?? 0)}
            options={sprintStartOptions}
          />
        </>
      )}
      {editing.type === 'member' && (
        <>
          <div className={styles.memberNames}>
            <Field
              label="Name"
              name="fullName"
              value={editing.record?.fullName}
              required
            />
            <Field
              label="Nickname"
              name="nickname"
              value={editing.record?.nickname}
            />
          </div>
          <SegmentedField
            label="Role"
            name="role"
            value={editing.record?.role ?? 'Team member'}
            options={[
              ...new Set([...teamRoles, editing.record?.role ?? 'Team member']),
            ].map((role) => ({ value: role, label: role }))}
          />
          <div className={styles.memberCapacityFields}>
            <Field
              label="FTE"
              name="fteFactor"
              type="number"
              value={editing.record ? String(editing.record.fteFactor) : '1.0'}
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
                required
                defaultValue={
                  editing.record?.locationId ??
                  locations.rows.find(({ code }) => code === 'PH')?.id ??
                  locations.rows[0]?.id ??
                  ''
                }
                options={[
                  ...locations.rows,
                  ...(editing.record?.location &&
                  !locations.rows.some(
                    ({ id }) => id === editing.record?.locationId,
                  )
                    ? [editing.record.location]
                    : []),
                ].map((location) => ({
                  value: location.id,
                  label: `${location.code} · ${location.name}`,
                }))}
                placeholder={
                  locations.rows.length || editing.record
                    ? undefined
                    : 'No Locations available'
                }
              />
            )}
          </div>
        </>
      )}
      {editing.type === 'move' && (
        <>
          <div className={styles.dialogFieldPair}>
            {allTeams.loading || allTeams.error ? (
              <RowsState data={allTeams} />
            ) : (
              <Picker
                label="Move to"
                name="teamId"
                required
                placeholder="Select a Team"
                defaultValue={editing.record.pendingMove?.teamId ?? ''}
                options={allTeams.rows
                  .filter(({ id }) => id !== editing.record.teamId)
                  .map((team) => ({
                    value: team.id,
                    label: `${team.name} · ${arts.rows.find((art) => art.id === team.trainId)?.name ?? ''}`,
                  }))}
              />
            )}
            <Field
              label="Effective from"
              name="effectiveDate"
              type="date"
              value={editing.record.pendingMove?.effectiveDate}
            />
          </div>
          <p className={styles.dialogNote}>
            <KumikoIcon name="info" size={16} />
            <span>
              Role, FTE and Location move with them. Capacity changes from that
              date. Leave the date blank to move today.
            </span>
          </p>
        </>
      )}
    </Editor>
  );

  return (
    <section className={styles.card} aria-label="ARTs and teams">
      <div className={styles.toolbar}>
        <div className={styles.treeScope}>
          {art && (
            <>
              <SettingsArtPicker
                arts={arts.rows}
                value={art.id}
                onChange={(id) => {
                  open();
                  setTrain(id);
                  setExpanded(null);
                }}
              />
              <div role="group" aria-label={art.name}>
                <RecordActions
                  record={art}
                  resource="trains"
                  writes={writes}
                  edit={() => open({ type: 'art', record: art })}
                  editLabel="Rename"
                  allowDelete={art.recordStatus === 'archived'}
                  icon
                  className={styles.artRecordMenu}
                  dialogClassName={styles.settingsDialog}
                  archiveDescription={
                    <>
                      <p>
                        {art.name} will be hidden from pickers and boards. Its
                        PIs, plans and history are kept, and you can find it
                        with Show archived.
                      </p>
                      {teams.rows.length > 0 && (
                        <p>
                          {teams.rows.length === 1
                            ? 'Its Team will be hidden with it.'
                            : `Its ${teams.rows.length} Teams will be hidden with it.`}
                        </p>
                      )}
                    </>
                  }
                />
              </div>
            </>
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
                  closeActionDisclosure(newMenu.current);
                  open({ type: 'art' });
                }}
              >
                New ART
              </button>
              <button
                type="button"
                disabled={!art || art.recordStatus === 'archived'}
                onClick={() => {
                  closeActionDisclosure(newMenu.current);
                  open({ type: 'team' });
                }}
              >
                New Team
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
          <span>Teams ({teams.rows.length})</span>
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
                <KumikoIcon name="chevron" size={13} />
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
                allowDelete={false}
                icon
                dialogClassName={styles.settingsDialog}
                archiveDescription={
                  <>
                    <p>
                      {team.name} will be hidden from pickers and boards. Its
                      plans and history are kept, and you can find it with Show
                      archived.
                    </p>
                    {roster.length > 0 && (
                      <p>
                        To keep someone in active Team planning, move them to
                        another Team first.
                      </p>
                    )}
                  </>
                }
                actionsAfterEdit={[
                  {
                    label: 'Add member',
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
                      !roster.length ? (
                        <span className={styles.memberTreeEmpty}>
                          No Members assigned to this Team.
                        </span>
                      ) : undefined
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
                      <span>
                        {member.role === 'PO' || member.role === 'SM' ? (
                          <span className={styles.memberRole}>
                            {member.role}
                          </span>
                        ) : (
                          member.role
                        )}
                      </span>
                      <span>{fteLabel.format(member.fteFactor)}</span>
                      <span>
                        <span
                          className={styles.memberLocation}
                          title={member.location.name}
                        >
                          {member.location.code}
                        </span>
                      </span>
                      <RecordActions
                        record={{ ...member, name: member.fullName }}
                        resource="members"
                        writes={writes}
                        allowDelete={false}
                        icon
                        dialogClassName={styles.settingsDialog}
                        archiveDescription={`${member.fullName} will be removed from ${team.name}’s capacity and hidden from pickers. Their history is kept, and you can find them with Show archived.`}
                        edit={() =>
                          open({
                            type: 'member',
                            teamId: team.id,
                            record: member,
                          })
                        }
                        actionsAfterEdit={[
                          {
                            label: 'Move to another Team',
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
