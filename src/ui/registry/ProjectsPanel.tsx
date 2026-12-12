import type { ProjectSummary } from '@/domain/registry/read-models';
import { RegistryMenu } from './RegistryMenu';
import styles from './registry.module.css';

export function ProjectActions({
  project,
  onEdit,
  onDelete,
}: {
  project: ProjectSummary;
  onEdit: (project: ProjectSummary) => void;
  onDelete: (project: ProjectSummary) => void;
}) {
  return (
    <RegistryMenu
      label={`Actions for ${project.name}`}
      className={styles.projectActions}
    >
      {(close) => (
        <>
          <button
            onClick={() => {
              close();
              onEdit(project);
            }}
          >
            Edit project
          </button>
          <button
            className={styles.deleteAction}
            onClick={() => {
              close();
              onDelete(project);
            }}
          >
            Delete project
          </button>
        </>
      )}
    </RegistryMenu>
  );
}

export function ProjectsPanel({
  projects,
  artName,
  selected,
  onSelect,
  onCreate,
  onEdit,
  onDelete,
}: {
  projects: ProjectSummary[];
  artName: string;
  selected: string;
  onSelect: (project: string) => void;
  onCreate: () => void;
  onEdit: (project: ProjectSummary) => void;
  onDelete: (project: ProjectSummary) => void;
}) {
  const total = projects.reduce(
    (count, project) => count + project.featureCount,
    0,
  );
  return (
    <section
      className={`${styles.card} ${styles.projectsCard}`}
      aria-labelledby="registry-projects"
    >
      <div className={styles.projectHeading}>
        <h2 id="registry-projects">Projects</h2>
        <span>Features</span>
      </div>
      {projects.length === 0 ? (
        <div className={styles.empty}>
          <p>No projects in {artName} yet</p>
          <button className={styles.primary} onClick={onCreate}>
            + Project
          </button>
        </div>
      ) : (
        <ul className={styles.projectList}>
          <li>
            <button
              type="button"
              aria-pressed={!selected}
              onClick={() => onSelect('')}
            >
              <span>All projects</span>
              <span className={styles.mono} title={`${total} features`}>
                {total}
              </span>
            </button>
          </li>
          {projects.map((project) => (
            <li key={project.id}>
              <button
                type="button"
                aria-pressed={selected === project.id}
                onClick={() => onSelect(project.id)}
              >
                <span className={styles.projectLabel}>
                  <i
                    aria-hidden="true"
                    style={{ backgroundColor: project.color }}
                  />
                  {project.name}
                </span>
                <span
                  className={styles.mono}
                  title={`${project.featureCount} features`}
                >
                  {project.featureCount}
                </span>
              </button>
              <ProjectActions
                project={project}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
