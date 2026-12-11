import type { ProjectSummary } from '@/domain/registry/read-models';
import { KumikoIcon } from '../icons/KumikoIcon';
import styles from './registry.module.css';

export function ProjectsPanel({
  projects,
  selected,
  onSelect,
  onCreate,
  onEdit,
  onDelete,
}: {
  projects: ProjectSummary[];
  selected: string;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onEdit: (project: ProjectSummary) => void;
  onDelete: (project: ProjectSummary) => void;
}) {
  return (
    <section className={styles.card} aria-label="Projects">
      <header className={styles.cardHeader}>
        <h2>Projects</h2>
        <button className={styles.primary} type="button" onClick={onCreate}>
          <KumikoIcon name="add" size={15} /> Create Project
        </button>
      </header>
      {projects.length ? (
        <ul className={styles.projectList}>
          <li>
            <button
              type="button"
              className={styles.projectSelect}
              aria-pressed={!selected}
              onClick={() => onSelect('')}
            >
              All projects
            </button>
          </li>
          {projects.map((project) => (
            <li key={project.id} className={styles.projectItem}>
              <button
                type="button"
                className={styles.projectSelect}
                aria-pressed={selected === project.id}
                onClick={() => onSelect(project.id)}
              >
                <span
                  className={styles.swatchDot}
                  style={{ backgroundColor: project.color }}
                  aria-hidden="true"
                />
                <strong>{project.name}</strong>
                <span className={styles.badge}>
                  {project.featureCount}{' '}
                  {project.featureCount === 1 ? 'Feature' : 'Features'}
                </span>
              </button>
              {project.description && (
                <p className={styles.preview}>{project.description}</p>
              )}
              {project.participatingTeams.length > 0 && (
                <div
                  className={styles.chips}
                  role="group"
                  aria-label="Participating Teams"
                >
                  {project.participatingTeams.map((team) => (
                    <span className={styles.badge} key={team.id}>
                      {team.name}
                      {team.recordStatus === 'archived' ? ' (Archived)' : ''}
                    </span>
                  ))}
                </div>
              )}
              <div className={styles.itemActions}>
                <button
                  type="button"
                  aria-label={`Edit Project ${project.name}`}
                  onClick={() => onEdit(project)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  aria-label={`Delete Project ${project.name}`}
                  onClick={() => onDelete(project)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>
          No Projects in this ART yet. Create a Project to begin.
        </p>
      )}
    </section>
  );
}
