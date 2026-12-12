# Azusa — Feature Brief F006: Project & Feature Registry

**Milestone:** M1 — Team PI Planning  
**Feature ID:** F006  
**Version:** 0.1 — Draft for SDD  
**Date:** December 11, 2026  
**Dependencies:** F002 — Organization & PI Cadence; F020 — Settings Consolidation & M0 Alignment; F021 — Preferences  
**Status:** Ready for specification

---

## 1. Objective

Establish the Project and Feature registry that Azusa will use to organize work throughout PI Planning, Sprint Planning, and execution.

Projects serve as lightweight, long-lived containers for related work. Features represent planned deliverables owned by a specific Team within a specific PI.

F006 introduces the creation, management, and association of these entities before Stories, Bugs, and planning boards are implemented.

**User outcome:** As a Scrum Master, I can create Projects, register Features under them, assign each Feature to a Team and PI, maintain its identifying information and Estimate History, and inspect the resulting structure for future planning.

This feature provides the necessary organizational foundation without introducing comprehensive Project management functionality.

## 2. Canonical References

Use the following references:

1. Azusa Constitution.
2. `AZUSA_HANDOFF.md` — Project and Feature domain requirements.
3. `AZUSA_HANDOFF_UPDATE_2026-11-20.md`.
4. `AZUSA_HANDOFF_UPDATE_v3.md`.
5. `AZUSA_HANDOFF_UPDATE_v3.2.md` for F006. Use v3.1 for the rest of Azusa.
6. `docs/azusa-data-model.md` — conceptual model v0.6, except where superseded.
7. Repository `docs/architecture/domain-model.md`.
8. Repository `docs/feature-roadmap.md`.
9. Current implemented F001–F005, F020, and F021 architecture.

The [v3.2 handoff](../handoffs/azusa-handoff-v3.2.zip) defines the registry and dialog designs in Boards 4f and 4f.1. It also specifies the latest-revision edit, shared colour presets, and same-ART move flow for Projects with Features. The [F006 specification](../../specs/006-project-feature-registry/spec.md) records the resulting requirements.

Do not treat screenshots of the Team PI Board or ART Program Board as specifications for a full Project management workspace.

## 3. Functional Scope

### 3.1 Project Registry

Implement a Project entity with the following attributes:

| Attribute | Description |
|---|---|
| Name | Required Project name |
| ART | Owning Agile Release Train |
| Description | Optional description of Project scope or purpose |
| Colour | Visual identifier used in later planning views |

A Project is a long-lived organizational container.

Rules:

- Every Project belongs to exactly one ART.
- A Project may contain multiple Features.
- A Project may span multiple PIs.
- A Project may involve multiple Teams.
- A Project does not have its own PI or Sprint allocation.
- A Project does not own a fixed Team assignment.
- Participating Teams are derived from the work associated with that Project, not maintained as a separate editable Team list.
- An empty Project is valid.

The operator must be able to create, list, inspect, and edit Projects.

Project management remains lightweight. No Project-level capacity calculation, dashboard, timeline, or independent workflow is required.

### 3.2 Feature Registry

Implement a Feature entity with the following attributes:

| Attribute | Description |
|---|---|
| Feature key | Stable, human-readable Feature identifier |
| Name | Required Feature title |
| Project | Required parent Project |
| Owning Team | Exactly one Team responsible for delivery |
| PI | Exactly one PI containing the Feature |
| Description | Optional explanation of the deliverable |
| Target date | Optional expected delivery date |
| Colour | Visual identifier for future boards and cards |
| High-Level Estimate | Estimate History with latest-revision editing |

Rules:

1. Every Feature belongs to exactly one Project.
2. Every Feature has exactly one owning Team.
3. Every Feature belongs to exactly one PI.
4. The Feature's Project, Team, and PI must belong to the same ART.
5. A Feature cannot span multiple PIs.
6. Cross-Team delivery does not imply shared Feature ownership.
7. If another Team contributes deliverable work, it should be represented through its own Feature or Stories and connected through dependencies in F010.
8. Features may exist before Stories are created.
9. Do not introduce a separate `priority` field. Ordering is represented through rank when the relevant backlog and planning capabilities are introduced.

The operator must be able to create, list, inspect, and edit Features.

**Feature and Epic represent one conceptual entity.** Do not create separate Feature and Epic entity types. Use Feature as the initial UI terminology.

### 3.3 Feature High-Level Estimate & Estimate History

A Feature supports multiple revisions of its High-Level Estimate.

The purpose is to preserve how an estimate changes as understanding improves.

For example:

| Revision | High-Level Estimate |
|---|---|
| Revision 1 | Initial estimate |
| Revision 2 | Revised estimate |
| Revision 3 | Current High-Level Estimate |

Requirements:

- A Feature may initially have no estimate.
- The operator can record an initial estimate and subsequent revisions.
- Adding a revision preserves previous estimate values and makes the former latest revision read-only.
- The latest valid revision represents the current estimate.
- The revision history must remain readable and ordered.
- Revision records retain appropriate creation and audit information.
- Do not silently overwrite earlier revisions when an estimate changes.

A High-Level Estimate stores a positive value with up to two decimal places in days, weeks, or SP. It is independent of completed Story Points and Sprint capacity.

F006 does not perform capacity forecasting or automatically distribute estimates across Sprints.

### 3.4 Associations and Ownership

The registry must preserve the following hierarchy:

```text
ART
 └── Project
      ├── Feature A
      │    ├── Owning Team
      │    └── PI
      └── Feature B
           ├── Owning Team
           └── PI
```

Features under the same Project may be owned by different Teams or belong to different PIs.

The hierarchy must support the later work-item model:

```text
Project
 ├── Feature
 │    └── Stories (F007)
 ├── Feature
 │    └── Stories (F007)
 └── Standalone Stories / Bugs (F007)
```

**Important:** Stories and Bugs will require a Project but will not always require a Feature.

F006 must therefore avoid enforcing a model in which all Project work has to belong to a Feature.

No Story, Bug, StorySlice, Task, or Dependency functionality needs to be implemented in this feature.

### 3.5 Validation

The application must validate the following:

- Required fields are populated.
- A Feature cannot reference a nonexistent Project, Team, or PI.
- The selected Team belongs to the same ART as the Project.
- The selected PI belongs to the same ART as the Project.
- Feature identifiers follow an explicitly defined uniqueness rule.
- Estimate revisions contain valid values.
- Editing a Project or Feature cannot silently invalidate its relationships.

The Team and PI selectors must be scoped to the relevant ART.

If a Project belongs to ART A, the operator must not be able to assign its Feature to a Team or PI belonging to ART B.

The exact key-generation and uniqueness conventions should be finalized during F006 specification, without introducing a general-purpose identifier framework.

### 3.6 Record Lifecycle and Referential Integrity

Preserve existing architectural conventions for persistent records, including audit fields and referential integrity.

Requirements:

- Do not automatically delete Features when editing a Project.
- Do not silently reassign Features when an associated Team or PI is unavailable.
- Do not cascade destructive changes into dependent work records.
- If deletion is supported, it must be restricted to records without dependent references and require confirmation.
- Archived ARTs, Teams, and PIs must not be presented as ordinary choices for new Features.

Full archival, transfer, reassignment, and historical commitment interactions are not necessary in F006. Those behaviors should be specified when their owning features introduce the relevant dependencies.

## 4. User Interface

### 4.1 Registry Workspace

Provide one lightweight registry experience for managing Projects and their Features.

A practical initial structure is:

**Projects section**
- ART filter or selector.
- Project list.
- Project name, description, colour, and associated Feature count.
- Create Project action.
- Edit Project action.

**Features section**
- Features associated with the selected Project.
- Feature key and title.
- Owning Team.
- PI.
- Target date.
- Current High-Level Estimate, when available.
- Create Feature action.
- Edit or inspect Feature action.

The operator must also be able to find a Feature without manually opening every Project. A simple search or filter by Project, Team, or PI is sufficient.

The exact layout may be finalized during specification. A table or master-detail list is acceptable.

Do not introduce kanban boards, timelines, complex interactive diagrams, or dashboards.

### 4.2 Create and Edit Interactions

Use the established Azusa UI patterns and component library.

Suggested interactions:

- Create Project: compact modal.
- Edit Project: compact modal.
- Create Feature: modal with Project, Team, PI, and metadata.
- Edit Feature: modal or lightweight detail view.
- Estimate History: inspect revisions and add a new revision without overwriting previous entries.

The application should make the current ART, Project, and Feature context obvious.

Do not create a dedicated multi-tab Project workspace merely to host these forms.

### 4.3 Navigation

F006 must be directly accessible before F009 delivers the Team PI Board.

A dedicated route such as `/projects` is appropriate, with a discoverable entry under the existing PI navigation group.

The route and navigation placement should be resolved during specification while retaining the existing application shell.

The registry must not depend on navigating through placeholder screens for unimplemented features.

### 4.4 Visual Conventions

Follow the existing Azusa design system:

- Neutral surfaces with orange accents.
- Kumiko icon set.
- Existing typography, spacing, and modal conventions.
- Consistent colour selection behavior.
- Appropriate empty states when no Projects or Features exist.
- Accessible form labels, validation feedback, and keyboard interaction.

Feature colours should remain compatible with later Team PI Board cards and ART Program Board visualizations.

Board 4f is the registry reference and Board 4f.1 is the dialog reference.

## 5. Domain Invariants

The following rules are authoritative for this feature:

1. Project ownership is ART-scoped.
2. Project lifetime is not constrained to one PI.
3. A Project may involve multiple Teams.
4. A Project's participating Teams are derived, not manually maintained.
5. Every Feature has exactly one Project.
6. Every Feature has exactly one owning Team.
7. Every Feature has exactly one PI.
8. Feature, Project, Team, and PI ART ownership must be consistent.
9. A Feature cannot span multiple PIs.
10. A Feature may exist without Stories.
11. Stories and Bugs may later exist under a Project without a Feature.
12. Feature estimate revisions are preserved rather than overwritten.
13. Feature ordering uses rank rather than a separate priority field.
14. Feature/Epic is one entity, not two work-item types.
15. The registry must not create commitments, Story Points, or capacity allocations.

## 6. Acceptance Criteria

**AC01 — Project creation**

Given an active ART, the operator can create a Project with a name, optional description, and colour.

**AC02 — Project management**

Given existing Projects, the operator can list, inspect, and edit their information without affecting unrelated Projects.

**AC03 — Multi-Team and multi-PI support**

Given a Project, Features can be created for different Teams and PIs within its ART without changing the Project's ownership or requiring duplicate Projects.

**AC04 — Feature creation**

Given an existing Project and valid Team/PI selections, the operator can create a Feature with a unique key, name, metadata, and ownership.

**AC05 — Ownership validation**

Given a Project in one ART, selecting a Team or PI from another ART is prevented or rejected with clear validation feedback.

**AC06 — Feature management**

Given existing Features, the operator can find, inspect, and edit their metadata and associations while preserving valid ownership constraints.

**AC07 — Estimate History**

Given an existing Feature estimate, recording another estimate creates a new revision while preserving the earlier revision and its audit information.

**AC08 — Empty and independent entities**

Given a Project with no Features, it remains a valid record. Given a Feature with no Stories, it remains valid and visible.

**AC09 — Persistence and integrity**

Project and Feature records survive application restart. Invalid references, duplicate keys within the defined namespace, and unsafe deletion attempts are prevented.

**AC10 — Registry usability**

The operator can access the registry from the application navigation, create and edit Projects/Features, and identify their associated ART, Team, and PI without relying on F007–F009 functionality.

**AC11 — Test coverage**

Automated tests cover domain validation, persistence, ownership constraints, estimate revision behavior, and the primary UI flows.

**AC12 — Documentation**

The domain model, physical data dictionary, repository map, roadmap, and relevant architecture decisions are updated to reflect the implemented registry.

## 7. Out of Scope

The following capabilities belong to later features:

| Capability | Owning Feature |
|---|---|
| Story and Bug creation, detail views, checklists, tags, and work-item history | F007 |
| Team Backlog, ranking, and work-item prioritization | F008 |
| Team PI Board, Story allocation, feature spans, and visual positioning | F009 |
| Internal and external dependencies, delivery flow | F010 |
| PI Objectives and the generated Team PI Brief | F011 |
| Full Plan Versions and PI Commitment | F012 |
| Sprint Planning, execution, and Actuals | F013–F015 |
| Metrics, dashboards, and reporting | F016–F018 |
| ART Program Board and cross-Team visualization | F019 |

Also excluded from F006:

- Project dashboards and analytics.
- Comprehensive Project workspace.
- Project-level capacity management.
- Automatic Feature scheduling.
- Feature progress calculation from Stories.
- Portfolio or large-solution planning layers.
- Cross-Team shared ownership of one Feature.
- Authentication and RBAC enforcement.
- Configurable Feature/Epic naming UI.

F006 must not implement downstream features merely to make the registry appear more complete.

## 8. Implementation Guidance

F006 should follow the architecture established in M0.

### Domain

Define Project and Feature models, validation rules, and estimate revision behavior independently from UI components.

Reuse existing ART, Team, PI, and organizational validation where appropriate.

### Persistence

Use the established PGlite, Drizzle, and migration infrastructure.

Maintain referential integrity and audit provenance.

Keep Feature estimate history as distinct revisions rather than repeatedly overwriting one current-value field.

Do not introduce redundant stored values for derived Project Team membership or Feature progress.

### Application services

Provide narrowly scoped operations for creating, reading, and updating Projects, Features, and estimate revisions.

Do not introduce generic work-item repositories, workflow engines, or planning services ahead of F007–F009.

### Testing

Include domain tests, persistence and migration tests, and focused user-flow coverage.

Use deterministic test fixtures covering:

- One ART with multiple Projects.
- One Project with Features from different Teams.
- One Project spanning multiple PIs.
- A Feature with multiple estimate revisions.
- Invalid cross-ART ownership.
- Empty Projects and Features.

## 9. Specification Boundaries

The following details may be resolved during F006 Specify without reopening the settled domain model:

1. **Feature key convention:** Human-readable identifier generation, uniqueness scope, and editing rules.
2. **High-Level Estimate format:** Numeric representation, unit, and audit metadata for Estimate History (`Revision 1`, `Revision 2`, …).
3. **Registry interaction:** Exact `/projects` layout and form organization, keeping the experience lightweight.
4. **Record deletion:** Minimal safe deletion policy for unreferenced records, consistent with existing application conventions.

These are implementation-level decisions, not reasons to expand F006 into a broader planning system.

## 10. Definition of Completion

F006 is complete when:

- Projects and Features can be created, viewed, and edited.
- Ownership and ART relationships are validated.
- Estimate revision history is preserved.
- The registry is discoverable and usable on its own.
- Data persists safely through the existing database infrastructure.
- Automated tests and required documentation are updated.
- The operator completes UAT.

**Exit condition:** F007 can attach Stories and Bugs to existing Projects and associate eligible Stories with Features without redesigning the F006 persistence or ownership model.

---

**Design principle:** F006 establishes the registry, not the planning workspace. Build the smallest reliable Project and Feature management capability that downstream features can reuse.
