# Feature Specification: Project & Feature Registry

**Feature Branch**: `006-project-feature-registry`  
**Created**: 2026-12-11  
**Updated**: 2026-12-12 (Handoff v3.2 — amendments 1.1–1.3 and Visual-Fidelity Boards 4f & 4f.1)  
**Status**: Ready for Planning  
**Input**: `docs/features/006-project-feature-registry.md` (v0.1, 2026-12-11)  
**Design Reference**: `docs/handoffs/azusa-handoff-v3.2.zip` (`AZUSA_HANDOFF_UPDATE_v3.2.md`, `prototype/ProjectsRegistry.dc.html` [Board 4f], `prototype/ProjectsDialogs.dc.html` [Board 4f.1], `screenshots/04f-projects-features*.png`, `screenshots/04f.1-projects-features-dialogs.png`, `icons/svg/projects.svg`); `docs/handoffs/azusa-handoff-v3.1.zip` for everything outside F006.

---

## Clarifications

### Session 2026-12-11

- **Q1 (Feature key generation, uniqueness scope & editing — Brief §3.2, §3.5, §9.1)**: *How should Feature keys be generated, scoped for uniqueness, and edited?*  
  → **A1**: Auto-generate Feature keys per ART in the form `F-1`, `F-2`, `F-3`, … with optional manual key override on creation and subsequent editing.
  - Enforce case-insensitive uniqueness (`lower(trim(feature_key))`) within each ART, including any future archived Features.
  - Maintain an immutable internal Feature ID (`id`, UUIDv4) for all relationships; editing the display key MUST NOT alter the Feature ID or invalidate references.
  - Generate automatic keys safely and never reuse previously issued automatic keys (even after a Feature is deleted or its key is edited).
  - Validate manual overrides and key edits, returning a clear conflict error when a duplicate key exists in the same ART.
  - Preserve audit metadata (`updated_at`, `updated_by`, while retaining `created_at`/`created_by`) whenever a key changes.
  - Do not introduce configurable key formats or a general-purpose numbering framework in F006.

- **Q2 (High-Level Estimate terminology, format, units & revision rules — Brief §3.3, §9.2; amended by Handoff v3.2 §1.1)**: *What format, unit, and terminology should Feature effort estimate revisions use?*  
  → **A2**: Remove the draft brief's legacy abbreviated estimate labels throughout the specification, UI, and documentation, and use the following canonical terminology consistently:
  - **High-Level Estimate** — the manually entered Feature estimate.
  - **Estimate History** — historical revisions.
  - **Revision 1, Revision 2, …** — ordered revision labels.
  - **Current High-Level Estimate** — the latest revision.
  - Each revision stores a positive numeric value (up to 2 decimal places), a selectable unit (`days`, `weeks`, or `SP`; displayed singular at `1`, e.g. `1 day`, `1 week`), and an optional short revision note.
  - **v3.2 Amendment (§1.1)**: Revisions are **append-only, except the latest revision, which can be edited until the next one is added** (`PATCH /api/registry/features/[id]/estimates/[revisionId]`). Earlier revisions stay read-only (`409 CONFLICT`), and single revisions can never be deleted. Editing the latest revision preserves `revision_number` and `created_*`, updates `updated_at`/`updated_by`, and exposes `editedAt`/`editedBy` (`null` when unedited, i.e., `updated_at` equals `created_at`).
  - Keep a strict distinction between High-Level Estimation and bottom-up planning: Feature Planned SP, Committed SP, and Actual SP belong to downstream work-item and commitment features and MUST NOT be manually edited or computed as roll-ups in F006. Never automatically convert `days` or `weeks` into Story Points.

- **Q3 (Record deletion & lifecycle policy — Brief §3.6, §9.4; amended by Handoff v3.2 §1.3)**: *What record deletion/lifecycle policy should F006 implement?*  
  → **A3**: Support **permanent hard deletion with explicit confirmation for unreferenced records only**; do not implement archive/restore UI or lifecycle in F006.
  - Allow Project deletion only when the Project contains **zero** Features (and no downstream work records).
  - **v3.2 Amendment (§1.3)**: Deleting a Project with Features still returns `409 CONFLICT`, and the blocked-delete dialog now offers a one-step **Move N features** flow (`POST /api/registry/projects/[id]/move-features`, targeting another active Project in the same ART in a single transaction, leaving keys/owners/PIs/estimates untouched) plus a **Show its features** link, so the operator can empty and then delete the Project.
  - Allow Feature deletion only when no external work or planning records reference it.
  - Cascade deletion to the Feature's High-Level Estimate revision history when an unreferenced Feature is deleted (Estimate History immutability applies during a Feature's lifetime and does not block deleting an unreferenced Feature).
  - Require explicit confirmation warning that deletion is permanent.
  - Return a clear `409 CONFLICT` response if deletion is blocked by dependent references.
  - Preserve the per-ART non-reuse rule for automatically generated Feature keys after deletion.
  - Future features MUST respect these referential integrity rules; archival can be introduced separately if the eventual work-item lifecycle requires it.

- **Q4 (Colour model for Features and Projects — Brief §3.1, §3.2, §4.4; Handoff §14.2 & v3.2 §1.2)**: *How should colours be selected and stored for Features and Projects?*  
  → **A4**:
  - **Features** use an expanded **16-colour predefined pastel palette** (8 original Handoff §14.2 colours retained unchanged + 8 new pastel entries). Persist the semantic colour token (e.g. `sky`, `coral`) and resolve `bg`, `border`, and `swatch` hex values from one shared palette definition reused across F006, F009, and F019. Do not implement custom Feature colours or a palette-management UI.
  - **Projects (v3.2 Amendment §1.2)**: Use the **16 Feature palette `swatch` hex values** (in palette order, derived from `feature-palette.ts`: `#4A7FD4` sky … `#878A41` olive) in an 8 × 2 swatch grid plus a **Custom colour…** native hex picker (`role="radiogroup"`), persisted as a 6-digit hex string (`^#[0-9A-Fa-f]{6}$`). Picker labels show `Colour · <Token>` for presets or `Colour · Custom` for custom hexes. Feature creation defaults `colorToken` to `'sky'` (first palette entry) in the UI so every new Feature starts with a valid pastel colour.

- **Q5 (Navigation placement, ART context scoping & Start-up screen — Brief §4.1, §4.3, §9.3; refined by Handoff v3.2 §2.1)**: *Where should the registry live in navigation, how should ART context work, and should F021 Preferences change?*  
  → **A5**:
  - Add `/projects` labeled **"Projects & features"** under the **PI** navigation group using the canonical Kumiko `projects` icon (`icons/svg/projects.svg`).
  - Default the registry's ART context to the ART associated with the globally selected Team (falling back to the first active ART if unavailable).
  - Provide the ART switcher as a **page-specific context pill in the floating header** on `/projects` (replacing the page-local `artBar`; tinted `#FCEFE2` when browsing another ART) to browse and manage Projects and Features in any active ART. Changing the ART switcher MUST NOT change the global active Team, PI, or Sprint.
  - Scope Project lists, Feature lists, search/filters, and Feature Team/PI selectors to the registry's selected ART.
  - Handle unavailable or archived ARTs, Teams, and PIs using existing active-record conventions: archived ARTs are excluded from `/projects` (browsing an archived ART in the registry is out of scope for F006; `GET /api/registry?trainId=<archived>` and all writes under an archived ART return `409 CONFLICT` via `requireActive`). Within an active ART, archived Teams and PIs are excluded from selectors for new Features while existing Feature associations remain readable with an `(Archived)` badge.
  - Leave F021 **Preferences → Start-up → Open on launch** unchanged; do not modify Preferences in F006.

---

## Problem Statement

M0 (`F001`–`F005`) and the inter-milestone prerequisites (`F020`, `F021`) established Azusa's local-first foundation, organization and PI cadence, work categories, capacity engine, dated Team Calendar, consolidated Settings, and personal Preferences. Before Milestone 1 can introduce Stories and Bugs (`F007`), Team Backlog (`F008`), or the Team PI Board (`F009`), operators need an authoritative place to register long-lived **Projects** and PI-scoped **Features** owned by individual Teams.

F006 introduces the lightweight **Project & Feature Registry** at `/projects`: ART-scoped Projects, Team- and PI-owned Features with stable human-readable keys and canonical pastel colours, and **High-Level Estimate** revision history with editing limited to the latest revision — providing the clean domain and persistence foundation downstream M1–M4 features will build on without prematurely building a Project management workspace or planning board.

---

## Scope

### In Scope

1. **Navigation & Registry Workspace (`/projects`)**:
   - Add a **"Projects & features"** entry linking to `/projects` as the 4th item in `src/ui/shell/nav-config.ts` (immediately after `Team PI brief` in the **PI** navigation group), directly accessible without navigating through placeholder screens (`A5`). Page `<title>` is `Projects & features · Azusa` and page `<h1>` is `Projects & features`.
   - Header **ART switcher** defaulting to the ART of the globally selected active Team (or first active ART if none is active), allowing the operator to inspect and manage Projects and Features across active ARTs without mutating the global header Team, PI, or Sprint context (`A5`).
   - Lightweight, single-page registry experience consistent with the Azusa v3 design system:
     - **Projects panel/section**: ART-scoped Project filter displaying Project name, colour, and Feature count, with **Edit project** and **Delete project** actions. At narrow widths, use the Project filter pill.
     - **Features panel/section**: Sortable table for the selected Project or all Features in the ART, with key/title search and filters by Project, owning Team, and PI. When a Project is selected, show its description and derived participating Teams above the table. Rows show key, title, colour, owning Team, PI, optional Target date, and Current High-Level Estimate. The **New** menu opens Project and Feature creation. Row actions open Feature details, add an estimate revision, or delete the Feature.
   - Actionable empty states when no active ARTs exist (linking to `/settings/organization/arts-and-teams`), when the selected ART has no Projects, when a Project has no Features, or when active filters match no Features.

2. **Project Registry**:
   - Create, list, inspect, edit, and safely delete Projects scoped to an active ART.
   - Attributes: `Name` (required, nonblank, case-insensitively unique per ART), `ART` (required owning active ART; immutable once created in F006 so editing a Project cannot silently invalidate its Features), `Description` (optional), and `Colour` (required 6-digit hex via preset swatches + optional custom `<input type="color">` picker, `A4`).
   - Participating Teams are **derived** at read time from the Project's Features (never stored or manually edited). Empty Projects (zero Features) are valid.

3. **Feature Registry**:
   - Create, list, inspect, edit, and safely delete Features.
   - Single conceptual entity for Feature/Epic, using **Feature** as the UI terminology. No `priority` field (ordering belongs to backlog rank in `F008`).
   - Attributes:
     - `id`: immutable internal UUIDv4 primary key used for all relationships (`A1`).
     - `Feature key`: auto-generated per ART as `F-1`, `F-2`, `F-3`, … with optional manual override at creation and editable afterwards; case-insensitively unique per ART; automatic sequence numbers are never reused (`A1`).
     - `Name`: required nonblank Feature title.
     - `Project`: required parent Project within the selected ART.
     - `Owning Team`: required single active Team belonging to the same ART as the Project.
     - `PI`: required single active PI belonging to the same ART as the Project.
     - `Description`: optional text.
     - `Target date`: optional ISO calendar date (`YYYY-MM-DD`).
     - `Colour`: required semantic token from the canonical **16-colour Feature pastel palette** (`A4`).
     - `High-Level Estimate`: optional initial estimate + **Estimate History** with latest-only editing (`A2`).
   - Cross-ART ownership is prevented in both UI selectors (scoped to the Project's/registry's ART) and server/domain validation (rejecting mismatched ART ownership across Project, Team, and PI).
   - A single Project may contain Features owned by different Teams and assigned to different PIs within the same ART. Features with no Stories are valid.

4. **High-Level Estimate & Estimate History**:
   - A Feature may start with no High-Level Estimate or with an initial estimate (`Revision 1`).
   - Operators can record an initial High-Level Estimate or append subsequent revisions (`Revision 2`, `Revision 3`, …) from the Feature inspect/edit view.
   - Each revision captures:
     - `revision_number` (sequential integer starting at `1`, labeled `Revision 1`, `Revision 2`, …).
     - `estimate_value` (positive number `> 0`, up to 2 decimal places).
     - `estimate_unit` (`days`, `weeks`, or `SP`).
     - `note` (optional short revision note).
     - Creation audit metadata (`created_at`, `created_by`).
   - The highest revision number represents the **Current High-Level Estimate** and can be edited until another revision is added. Earlier revisions are read-only.
   - History displays in clear chronological/revision order. No automatic conversion between `days`, `weeks`, and `SP`, and no Story Point roll-up or capacity calculation (`A2`).

5. **Safe Permanent Deletion & Referential Integrity**:
   - Permanent hard delete with an explicit confirmation modal warning that deletion cannot be undone (`A3`):
     - **Project**: allowed only when the Project has zero Features. Otherwise deletion returns `409 CONFLICT`, and the registry offers to show or move its Features to another Project in the same active ART.
     - **Feature**: allowed only when no external work or planning records reference it; cascades deletion to its `feature_estimate_revisions` rows while preserving the ART's automatic Feature key counter so deleted automatic keys are never reused (`A1`, `A3`).

6. **Persistence, Migration, Testing & Living Documentation**:
   - Additive Drizzle migration `0008_project_feature_registry.sql` (with journal and snapshot) adding `projects`, `feature_key_sequences`, `features`, and `feature_estimate_revisions`, preserving all existing M0, F020, and F021 data, and passing `db:backup`/`db:restore` round-trips.
   - Domain unit tests, API/persistence/migration tests with deterministic fixtures (multi-Project ART, multi-Team Project, multi-PI Project, multi-revision High-Level Estimate, invalid cross-ART ownership, empty Projects/Features, key non-reuse, blocked vs allowed deletion), and Playwright E2E + accessibility tests.
   - Updates to living documentation (`README.md`, `docs/REPO_MAP.md`, `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0007-project-feature-registry.md`, `docs/operations/database-and-recovery.md`, `docs/feature-roadmap.md`, and `CHANGELOG.md`).

### Non-Goals (Out of Scope)

1. **Stories, Bugs, StorySlices, Tasks & Checklists (`F007`)**: No work-item creation, detail views, tags, checklists, or Story/Bug associations. (The F006 schema simply ensures Projects can later parent standalone Stories/Bugs directly without requiring a Feature.)
2. **Backlog Ranking & Prioritization (`F008`)**: No `priority` field, no backlog list, and no drag-and-drop ranking of Features or work items.
3. **PI Board, Feature Spans & Visual Placement (`F009`, `F019`)**: No Team PI Board, ART Program Board, kanban board, timeline, derived Sprint spans, or freehand positioning.
4. **Dependencies & Delivery Flow (`F010`)**: No internal or external dependency links, nor cross-Team shared ownership of a single Feature.
5. **PI Objectives, Plan Versions, Commitments & Actuals (`F011`–`F015`)**: No PI Brief, no Plan Versions, no PI/Sprint Commitments, no Story Point roll-ups (Planned/Committed/Actual SP), and no capacity forecasting or automatic distribution of High-Level Estimates across Sprints.
6. **Project Workspace, Dashboards & Analytics (`F016`–`F018`)**: No multi-tab Project workspace, Project-level capacity calculations, progress bars, timelines, or dashboards.
7. **Archive/Restore & Cross-ART Transfer (`A3`, Brief §3.6)**: No archive/restore UI for Projects or Features, and no moving a Project or Feature across ARTs in F006.
8. **Configurable Key Formats, Feature/Epic Naming UI & Custom Feature Palettes (`A1`, `A4`, Brief §7)**: No custom key format templates, no UI toggle to rename "Feature" to "Epic", no custom hex Feature colours, and no palette management UI.
9. **Preferences Changes (`A5`)**: No changes to F021 `/preferences` or `Open on launch` destinations.
10. **Authentication & RBAC**: Single local operator with existing audit actor provenance (`local:sm` / `AZUSA_ACTOR_ID`); no user accounts or permission enforcement.

---

## Visual & Interaction Target (Constitution Principle II)

Approved visual and interaction targets in `docs/handoffs/azusa-handoff-v3.2.zip`:
- **Board 4f**: `prototype/ProjectsRegistry.dc.html` (`screenshots/04f-projects-features.png`, `04f-projects-features-project.png`, `04f-projects-features-1024.png`, `04f-projects-features-768.png`) — header ART switcher pill, title row with single `+ New ⌄` menu, left `300px` Projects card (sole project filter + `⋯` menus), right Features card (header with derived Teams & description, search + Team/PI pills, sortable table, full-row click, `1180px`/`900px` narrow adaptations).
- **Board 4f.1**: `prototype/ProjectsDialogs.dc.html` (`screenshots/04f.1-projects-features-dialogs.png`) — `960px` work-item-skeleton Feature details modal (instant inline autosave, meta strip, Description, Estimate History with `CURRENT` chip & pencil edit on latest revision, Details panel), New/Edit project (`460px`), New feature (`540px`, `Next: F-<n>` placeholder, collapsed estimate), Add/Edit estimate revision (`460px`, segmented Days/Weeks/SP control), Delete project (empty confirm & Move-all dialog), Delete feature, shared Toast (`role="status"`, bottom-left, 4s), and `#FDECEA` Error box (`role="alert"`, `aria-describedby`).
- **Navigation icon**: `icons/svg/projects.svg` added as `projects` in `src/ui/icons/kumiko-icons.ts`.

Fidelity is guaranteed at the `1440px` baseline width; `1024px` (`<=1180px`) and `768px` (`<=900px`) adapt cleanly under Constitution Principle VII.

### Intentional, Justified Deviations from Prototype v3.2 in F006

| Area | Prototype v3.2 Reference | F006 Specified Behavior | Justification |
|---|---|---|---|
| **D1 — "No active PI" Settings link wording** | `AZUSA_HANDOFF_UPDATE_v3.2.md §2.3` refers to `"Settings › Sprints"`. | Links to `/settings/organization/iterations` labeled `Settings › Iterations`. | Matches Azusa's shipped F020 Settings navigation hierarchy and route path (same alignment as F021 `D4`). |

### Canonical 16-Colour Feature Pastel Palette (`A4`)

Stored as a semantic token on `features.color_token` and resolved from one shared palette module reused by F006, F009, and F019. The first 8 entries match `AZUSA_HANDOFF.md` §14.2 verbatim; 8 new entries extend the palette for larger ARTs:

| Token | Group | Background (`bg`) | Border (`border`) | Swatch (`swatch`) |
|---|---|---|---|---|
| `sky` | Original (Handoff §14.2) | `#E4EEFC` | `#A8C3EE` | `#4A7FD4` |
| `aqua` | Original (Handoff §14.2) | `#DDF3F1` | `#96D3CC` | `#2A9D8F` |
| `lilac` | Original (Handoff §14.2) | `#EEE7FB` | `#C3B0EC` | `#8B6BD1` |
| `sand` | Original (Handoff §14.2) | `#F6EEDB` | `#DCC79A` | `#B8932E` |
| `rose` | Original (Handoff §14.2) | `#FBE6EC` | `#EDB0C0` | `#CC5A7A` |
| `moss` | Original (Handoff §14.2) | `#E8F1D9` | `#B9D394` | `#6E9A2E` |
| `slate` | Original (Handoff §14.2) | `#E5E9F0` | `#B4BFCF` | `#5F6F86` |
| `clay` | Original (Handoff §14.2) | `#F3E3DC` | `#D9B3A3` | `#A86A52` |
| `coral` | Extended (F006 `A4`) | `#FCE4DF` | `#EEAD9F` | `#C96D5B` |
| `butter` | Extended (F006 `A4`) | `#FBF4D2` | `#E6D786` | `#A48B23` |
| `mint` | Extended (F006 `A4`) | `#DDF5E4` | `#9FD8B0` | `#3B9B68` |
| `ice` | Extended (F006 `A4`) | `#E1F3FA` | `#A0D2E7` | `#387FA4` |
| `periwinkle` | Extended (F006 `A4`) | `#E6E9FC` | `#ABB7F0` | `#6076C7` |
| `orchid` | Extended (F006 `A4`) | `#F4E5F7` | `#DAB4E4` | `#9B63B0` |
| `tangerine` | Extended (F006 `A4`) | `#FCE8D6` | `#EFB88A` | `#C6732D` |
| `olive` | Extended (F006 `A4`) | `#F0F0D8` | `#CED09C` | `#878A41` |

---

## User Behavior

### User Story 1 — Registry Navigation, ART Context & Project Management (Priority: P1)

As a Scrum Master, I want to open **Projects & features** directly from the PI navigation group, switch the registry's ART selector without altering my global header Team/PI/Sprint context, and create, inspect, and edit Projects within an ART, so I can organize work into long-lived containers before planning begins.

**Why this priority**: Establishes the `/projects` entry point, ART-scoped registry context, and Project lifecycle required before any Features can be registered (`AC01`, `AC02`, `AC08`, `AC10`, `A4`, `A5`).

**Independent Test**: (1) Open the main navigation menu and verify **Projects & features** appears under the **PI** group and navigates directly to `/projects` without passing through any placeholder screen; (2) verify the header ART switcher defaults to the ART of the globally selected Team, switch it to a second active ART, and verify the global header's active Team, PI, and Sprint remain unchanged; (3) create a Project with a name, optional description, and colour (testing both a preset hex swatch and a custom hex colour), verify it appears in the Projects list with `0` Features and remains valid as an empty Project; (4) edit the Project's name, description, and colour, verify changes persist after a full page reload and do not affect other Projects; (5) attempt to create a duplicate Project name (differing only in case/whitespace) in the same ART and verify validation rejects it cleanly, while allowing the same Project name in a different ART.

**Acceptance Scenarios**:
1. **Given** any screen in Azusa, **When** opening the navigation menu, **Then** **Projects & features** is listed under **PI** and routes to `/projects`.
2. **Given** two active ARTs (`ART A` and `ART B`) with `ART A`'s Team active in the header, **When** opening `/projects` and switching the header ART switcher to `ART B`, **Then** the registry shows only `ART B`'s Projects and Features while the global header Team, PI, and Sprint remain unchanged.
3. **Given** an active ART on `/projects`, **When** creating a Project with a valid name, optional description, and hex colour, **Then** the Project is persisted, displayed with a Feature count of `0`, and survives page reload.
4. **Given** an existing Project, **When** editing its name, description, or colour, **Then** the updated fields persist without altering unrelated Projects or invalidating associated Features.

---

### User Story 2 — Feature Registration, Keys, Multi-Team/Multi-PI Ownership & Validation (Priority: P1)

As a Scrum Master, I want to create and edit Features under a Project—assigning each Feature to one owning Team and one PI within the same ART, with an auto-generated or custom key and a canonical pastel colour—so multiple Teams and PIs can collaborate under one Project while enforcing strict ART ownership boundaries.

**Why this priority**: Core domain capability for M1 planning, establishing Feature identity, single-Team/single-PI ownership, and cross-ART integrity (`AC03`, `AC04`, `AC05`, `AC06`, `AC08`, `A1`, `A4`).

**Independent Test**: (1) Under one Project in `ART A`, create Feature 1 assigned to `Team 1` and `PI 1` leaving the key field blank (or accepting the suggested default) and verify it receives automatic key `F-1` and one of the 16 pastel colours; (2) under the same Project, create Feature 2 assigned to `Team 2` and `PI 2` with a manual key override `PAY-100`, verify both Features belong to the same Project without duplicating the Project, and verify the Project now displays both `Team 1` and `Team 2` as derived participating Teams; (3) create Feature 3 with automatic key generation and verify it receives `F-2` (monotonic sequence); (4) edit Feature 1's key to `F-1A`, name, target date, owning Team, PI, and pastel colour, verify its internal ID is unchanged and all edits persist after reload; (5) verify the Team and PI selectors only list active Teams and active PIs belonging to the Project's ART, and submit an API request attempting to assign a Team or PI from `ART B` to an `ART A` Project—verify the server rejects it with `400 VALIDATION_ERROR` and a clear message; (6) attempt to create or edit a Feature with a key colliding case-insensitively (`f-1a`) in the same ART and verify rejection with `409 CONFLICT`.

**Acceptance Scenarios**:
1. **Given** a Project in `ART A`, **When** creating a Feature without a manual key override, **Then** the system assigns the next monotonic ART-scoped key (`F-1`, `F-2`, …), stores an immutable internal UUID, and saves the Feature with its owning Team, PI, optional description/target date, and 16-palette pastel colour token.
2. **Given** a Project in `ART A`, **When** creating Features for different active Teams and different active PIs within `ART A`, **Then** both Features are accepted under the same Project and the Project's derived participating Teams reflect those owning Teams.
3. **Given** a Project in `ART A`, **When** creating or editing a Feature, **Then** UI selectors expose only active Teams and active PIs in `ART A` (excluding archived records and `ART B` records), and the API rejects any cross-ART Team, PI, or Project combination.
4. **Given** an existing Feature, **When** editing its display key to another unused key in the same ART, **Then** the display key updates, audit `updated_at`/`updated_by` advance, and the internal `id` remains unchanged.

---

### User Story 3 — Finding, Filtering & Inspecting Features Across Projects (Priority: P1)

As a Scrum Master, I want to search Features by key or title and filter by Project, owning Team, or PI within the selected ART, so I can locate and inspect any Feature quickly without manually opening every Project.

**Why this priority**: Makes the registry practical for multi-Project ARTs and satisfies direct discoverability before F008/F009 exist (`AC06`, `AC10`, `A5`).

**Independent Test**: (1) Seed an ART with 2 Projects containing Features across 2 Teams and 2 PIs; (2) on `/projects` with `"All projects"` selected, verify Features from both Projects are visible with their key, title, Project, owning Team, PI, Target date, and Current High-Level Estimate; (3) filter by a specific Project, then by Team, then by PI, and combine with a text search matching a Feature key or partial title—verify the visible list narrows accurately and resets cleanly when filters are cleared; (4) open a Feature's inspect/edit view and verify all metadata, ownership context (ART, Project, Team, PI), and Estimate History are clearly visible.

**Acceptance Scenarios**:
1. **Given** multiple Projects and Features in the selected ART, **When** viewing `/projects` without restricting to one Project, **Then** the operator can browse and search Features across all Projects in that ART.
2. **Given** active filters (Project, Team, PI, or search text), **When** filtering the Feature list, **Then** only matching Features in the selected ART are shown; if none match, an empty filter state with a clear reset action appears.

---

### User Story 4 — High-Level Estimate & Estimate History (Priority: P1)

As a Scrum Master, I want to record a Feature's initial High-Level Estimate and add later estimate revisions with numeric value, unit (`days`, `weeks`, or `SP`), and optional note, so I can see how our understanding evolved without ever overwriting earlier revisions.

**Why this priority**: Preserves estimation history from day one while keeping High-Level Estimates strictly separate from downstream Story Point roll-ups and commitments (`AC07`, `A2`).

**Independent Test**: (1) Create a Feature with no initial High-Level Estimate and verify it saves cleanly and shows `—` (`"No estimate"`); (2) record an initial High-Level Estimate of `15` `days` with note `"Initial discovery sizing"`, verify it appears as **Revision 1** (`CURRENT`) and becomes the **Current High-Level Estimate** (`15 days`) on the Feature row; (3) record a second revision of `4.5` `weeks` with note `"Added integration scope"`, verify **Revision 1** (`15 days`) remains intact with its original timestamp and actor, **Revision 2** (`4.5 weeks`, `CURRENT`) is appended and becomes the **Current High-Level Estimate**, and no automatic unit conversion to `SP` occurs; (4) with Revision 2 present, verify Revision 1 cannot be edited (no UI action, `409 CONFLICT` from `PATCH /api/registry/features/[id]/estimates/[rev1Id]`), then edit **Revision 2** (latest) via its pencil button, verify it updates in place preserving `revisionNumber` and `created_*` while showing `"edited"` (`editedAt`/`editedBy`), then append Revision 3 and verify Revision 2 now returns `409` on edit; (5) attempt to submit invalid values (`0`, `-5`, `1.234` with >2 decimal places, or an unsupported unit) and verify validation rejects them; (6) reload the page and verify the full ordered Estimate History persists.

**Acceptance Scenarios**:
1. **Given** a Feature with no estimate, **When** recording a positive numeric value (up to 2 decimal places) with unit `days`, `weeks`, or `SP` and an optional note, **Then** **Revision 1** is created with audit metadata and displayed as the **Current High-Level Estimate**.
2. **Given** a Feature with existing estimate revisions, **When** recording a new High-Level Estimate, **Then** a new sequential revision (`Revision N+1`) is appended, all prior revisions and their audit metadata remain untouched, and the latest revision becomes the **Current High-Level Estimate**.
3. **Given** a Feature's Estimate History, **When** inspecting the UI, **Then** the terminology uses **High-Level Estimate**, **Estimate History**, **Revision 1 / 2 / …**, and **Current High-Level Estimate** consistently, with no legacy abbreviated labels and no automatic conversion between `days`, `weeks`, and `SP`.

---

### User Story 5 — Safe Permanent Deletion, Integrity, Migration & Living Docs (Priority: P2)

As an operator, I want safe permanent deletion (restricted to unreferenced Projects and Features with explicit confirmation), durable PGlite persistence across restarts, clean migration from `0007_preferences`, backup/restore round-trip safety, automated tests, and updated living documentation, so F007 can build directly on F006 without redesign.

**Why this priority**: Enforces Constitution Principles III, IV, V, VI, and VII (`AC09`, `AC11`, `AC12`, `A1`, `A3`).

**Independent Test**: (1) Attempt to delete a Project that still has 1 Feature—verify deletion is blocked with a clear conflict explanation (`409 CONFLICT`) and the Project and Feature remain intact; (2) delete an unreferenced Feature that has 2 High-Level Estimate revisions via the explicit permanent-deletion confirmation dialog—verify the Feature and its estimate revisions are removed; (3) create a new Feature in the same ART using automatic key generation and verify the deleted Feature's automatic key is **not** reused (sequence continues monotonically); (4) delete the newly created Feature (and any other remaining Features under the Project) via the permanent-deletion confirmation dialog, then delete the now-empty Project via the permanent-deletion confirmation dialog and verify it is removed; (5) run migration `0008_project_feature_registry.sql` against a populated `0007` database and run `db:backup` → `db:restore` round-trip verifying all M0, F020, F021, and F006 records (including `feature_key_sequences` and `feature_estimate_revisions`) survive; (6) run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, and `npm run test:e2e` (including `@axe-core/playwright` at `1440px`, `1024px`, and `768px`), and confirm all living docs (`AC12`) are updated.

**Acceptance Scenarios**:
1. **Given** a Project with one or more Features, **When** attempting to delete it, **Then** deletion is rejected (`409 CONFLICT`) with a clear message and zero records are removed.
2. **Given** an unreferenced Feature with Estimate History, **When** confirming permanent deletion, **Then** the Feature and its estimate revisions are permanently deleted while the ART's automatic Feature key sequence continues monotonically without reusing the deleted key.
3. **Given** a populated `0007_preferences` database, **When** upgrading via `0008_project_feature_registry.sql` and running `db:backup` / `db:restore`, **Then** all existing and F006 records remain intact.

---

## Acceptance Criteria

### Functional Requirements

- **FR-001** *(AC10, A5)*: Add `/projects` labeled **"Projects & features"** to the **PI** group in `src/ui/shell/nav-config.ts`. The page MUST default its header ART switcher to the ART of the globally selected active Team (falling back to the first active ART), allow switching between active ARTs locally without mutating the global header Team, PI, or Sprint context, and leave F021 `Open on launch` Preferences unchanged.
- **FR-002** *(AC01, AC02, AC08, A4)*: Support creating, listing, inspecting, and editing **Projects** scoped to an active ART with required nonblank `name` (case-insensitively unique per ART), optional `description`, and required 6-digit hex `color` (preset swatches + optional custom hex picker). Project `train_id` MUST remain immutable on edit in F006 so editing a Project cannot silently invalidate its Features. Empty Projects (0 Features) MUST remain valid. Participating Teams MUST be derived from the Project's Features at read time and never stored or manually edited.
- **FR-003** *(AC03, AC04, AC06, AC08, A1, A4)*: Support creating, listing, inspecting, and editing **Features** as a single conceptual entity (no separate Epic entity; no `priority` field) with immutable UUIDv4 `id`, required `project_id`, required single `owning_team_id`, required single `pi_id`, required nonblank `name`, optional `description`, optional ISO `target_date` (`YYYY-MM-DD`), and required `color_token` restricted to the canonical **16-colour Feature pastel palette** (8 Handoff §14.2 tokens unchanged + 8 extended tokens resolved from one shared palette module). Features without Stories MUST remain valid.
- **FR-004** *(AC04, AC06, AC09, A1)*: Auto-generate per-ART Feature keys as `F-1`, `F-2`, `F-3`, … using a persistent monotonic per-ART sequence counter (`feature_key_sequences`) that never reuses previously issued automatic keys (and skips any number already claimed by a manual key). Support optional manual key override on creation and key editing afterwards, enforcing case-insensitive uniqueness (`lower(trim(feature_key))`) within the ART (`409 CONFLICT` on duplicate), preserving the immutable `id` and updating audit provenance on key changes.
- **FR-005** *(AC03, AC05, AC09)*: Enforce same-ART ownership invariants in both UI selectors and domain/API validation: a Feature's `project_id`, `owning_team_id`, and `pi_id` MUST exist and MUST all belong to the same ART (`train_id`), and edits MUST match the Feature's persisted `train_id` (cross-ART moves are rejected with `400 VALIDATION_ERROR`). Exclude archived ARTs, Teams, and PIs from selectors for new Features and reject archived ART, Team, or PI references with `409 CONFLICT` (`requireActive`) on creation, reassignment, or archived-ART registry reads. Existing Features in an active ART whose Team or PI was later archived MUST remain readable and display an `(Archived)` indicator without silent reassignment.
- **FR-006** *(AC06, AC10, A5)*: Provide ART-scoped search (matching Feature key or title) and filters (by Project, owning Team, and PI) on `/projects` so operators can locate and inspect any Feature without opening every Project individually.
- **FR-007** *(AC07, A2, v3.2 §1.1)*: Support optional **High-Level Estimate** and **Estimate History** (`Revision 1`, `Revision 2`, …) per Feature — append-only, except the latest revision, which can be edited until the next one is added (`PATCH /api/registry/features/[id]/estimates/[revisionId]`). Each revision stores a positive numeric value (`> 0`, up to 2 decimal places), selectable unit (`days`, `weeks`, or `SP`; displayed singular at `1`), optional short note, and audit fields (`created_at`, `created_by`, `updated_at`, `updated_by`; exposing `editedAt`/`editedBy` when `updated_at` differs from `created_at`). The highest revision number is the **Current High-Level Estimate**. Reject edits to any non-latest revision (`409 CONFLICT`) and never allow deleting individual revisions, never auto-convert units to `SP`, and never compute or edit Planned/Committed/Actual SP roll-ups in F006. Use the canonical terminology (**High-Level Estimate**, **Estimate History**, **Revision N**, **Current High-Level Estimate**) consistently across spec, UI, API, and docs.
- **FR-008** *(AC09, A3, v3.2 §1.3)*: Support permanent hard deletion with an explicit confirmation modal warning that deletion is permanent: allow Project deletion only when the Project has zero Features (`409 CONFLICT` otherwise), and when blocked, offer the one-step **Move N features** dialog (`POST /api/registry/projects/[id]/move-features` moving all features to another active Project in the same ART in one transaction) plus a **Show its features** link. Allow Feature deletion only when no external work or planning records reference it (`409 CONFLICT` otherwise), cascading deletion to the Feature's `feature_estimate_revisions` rows while preserving the ART's automatic Feature key sequence. Do not implement archive/restore UI in F006.
- **FR-009** *(AC09)*: Validate all create/edit/delete/revision payloads with Zod on the server, persist through PGlite + Drizzle ORM with standard `auditColumns()` and `ON DELETE RESTRICT` foreign keys on parent work entities (with `ON DELETE CASCADE` on `feature_estimate_revisions.feature_id` and `feature_key_sequences.train_id`), and preserve all records across application restarts.
- **FR-010** *(AC11, AC12)*: Ship additive migration `0008_project_feature_registry.sql` upgrading cleanly from `0007_preferences`, verify `db:backup`/`db:restore` round-trips, provide comprehensive unit/API/migration/E2E/accessibility tests using deterministic fixtures, and update `README.md`, `docs/REPO_MAP.md`, `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0007-project-feature-registry.md`, `docs/operations/database-and-recovery.md`, `docs/feature-roadmap.md`, and `CHANGELOG.md`.

### Measurable Success Criteria

- **SC-001**: 100% of Vitest domain, validation, persistence, and API contract tests pass, covering Project/Feature CRUD, per-ART case-insensitive uniqueness, monotonic non-reused auto-keys + manual key collision skipping, same-ART ownership enforcement, archived Team/PI guards, High-Level Estimate revisions (precision, units, ordering, and latest-only editing), derived participating Teams, and blocked vs. allowed permanent deletion.
- **SC-002**: Upgrade migration `0007 → 0008` preserves 100% of existing M0, F020, and F021 data, and CLI `db:backup` → `db:restore` round-trips 100% of `projects`, `feature_key_sequences`, `features`, and `feature_estimate_revisions`.
- **SC-003**: Playwright E2E tests verify `/projects` navigation from the **PI** group, ART selector isolation from the global header, Project create/edit/delete, multi-Team/multi-PI Feature create/edit/search/filter, High-Level Estimate revision creation and preservation, blocked Project deletion when Features exist, Feature deletion with key non-reuse, and full reload persistence.
- **SC-004**: `/projects` and its modals pass `@axe-core/playwright` zero-violation checks and render cleanly without layout collisions at `1440px`, `1024px`, and `768px`.
- **SC-005**: All repository quality gates (`npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, `npm run test:e2e`) exit `0`, and all required living documentation (`AC12`) is updated.

---

## Edge Cases

- **No active ARTs exist**: `/projects` renders an actionable empty state linking to `/settings/organization/arts-and-teams` (`Settings › ARTs and teams`) without crashing.
- **Selected ART has no active Teams or no active PIs**: Projects can still be created and edited; the **Create Feature** modal clearly explains which prerequisite (active Team or active PI in the selected ART) is missing and links to Settings rather than allowing an invalid submission.
- **Manual key collides with a future automatic key**: If the ART sequence is at `2` and an operator manually creates `F-3`, the next automatic key generation MUST advance past `3` (e.g., to `F-4`) and update `feature_key_sequences.last_number` atomically inside the transaction so automatic generation never fails with a duplicate key error or reuses a previously issued number.
- **Deleting a Feature with an automatic key**: Deleting `F-2` removes the Feature and cascades its `feature_estimate_revisions`, but `feature_key_sequences.last_number` remains `>= 2`; the next auto-generated Feature receives `F-3`, never `F-2`.
- **Duplicate keys differing only in case or whitespace**: `" f-12 "` and `"F-12"` in the same ART are treated as duplicates and rejected with `409 CONFLICT`; `"F-12"` in `ART A` and `"F-12"` in `ART B` are both permitted because uniqueness is ART-scoped.
- **Cross-ART ownership tampering via API**: Submitting a `project_id` in `ART A` paired with an `owning_team_id` or `pi_id` in `ART B` is rejected with `400 VALIDATION_ERROR` (enforced in the domain/service layer, not only in the UI).
- **Existing Feature whose Team or PI is later archived in Settings**: The Feature remains readable and editable on `/projects` with a clear `(Archived)` badge next to the archived Team or PI. Editing unrelated fields (such as Title, Description, Target date, or adding a High-Level Estimate revision) MUST still succeed without forcing immediate reassignment; however, changing the Team or PI field to a *different* archived Team or PI is rejected.
- **Editing a Feature's Project / cross-ART move attempt**: Moving a Feature to another Project is permitted only if the target Project belongs to the Feature's **persisted `train_id`**; switching `projectId`, `owningTeamId`, and `piId` together to another ART's IDs is also rejected (`400 VALIDATION_ERROR`).
- **Closed vs. archived PIs**: Active PIs (`record_status = 'active'`) with `lifecycle_status = 'closed'` remain eligible in the PI selector (archival `record_status`, not lifecycle status, governs active selection).
- **Deleting an ART after issuing automatic Feature keys**: Because `feature_key_sequences.train_id` uses `ON DELETE CASCADE` (while `projects` and `features` use `ON DELETE RESTRICT`), an ART that once issued automatic keys can still be cleanly deleted once all its Features and Projects are removed.
- **Invalid High-Level Estimate input**: Zero (`0`), negative values (`-1`), non-finite values, values with more than 2 decimal places (e.g. `1.255`), or units outside `days | weeks | sp` are rejected with `400 VALIDATION_ERROR`.
- **Invalid Target date**: Non-existent calendar dates (e.g. `2027-02-30`) or non-ISO formats are rejected with `400 VALIDATION_ERROR`.
- **Deleting a Project that contains Features**: Rejected with `409 CONFLICT` and a clear message stating how many Features must be removed first; zero records are modified.
- **Concurrent Project or Feature edits / deletions**: Database unique constraints and `ON DELETE RESTRICT` foreign keys guarantee integrity under concurrent requests, translating constraint violations into clean `409 CONFLICT` responses rather than unhandled `500` errors.

---

## Data Considerations

### 1. Persistence Conventions & Constitution Principle III

- Local PGlite managed by Drizzle ORM via additive migration `0008_project_feature_registry.sql` (plus Drizzle journal and snapshot), using standard `auditColumns()` (`id`, `created_at`, `updated_at`, `created_by`, `updated_by`).
- **Constitution Principle III**: F006 introduces zero `PlanVersion`, `PICommitment`, `SprintCommitment`, `Actuals`, Story Point roll-up, or capacity allocation records. **High-Level Estimate** revisions are explicitly distinct from bottom-up Planned, Committed, and Actual SP.
- **Downstream F007 readiness**: `projects` and `features` expose immutable UUIDv4 primary keys so `F007` Stories and Bugs can reference `project_id` (required) and `feature_id` (optional) without redesigning F006's schema or forcing all Project work to belong to a Feature.
- **No redundant derived storage**: Participating Teams for a Project and Current High-Level Estimate for a Feature are derived at query/service time rather than duplicated as mutable columns.

### 2. Physical Schema (`0008_project_feature_registry.sql`)

| Conceptual Entity | Table & Key Fields | Key Invariants & Constraints |
|---|---|---|
| **Project** | `projects`: `id`, `train_id` (text, not null, FK → `trains.id` `ON DELETE RESTRICT`), `name` (text, not null), `description` (text, nullable), `color` (text, not null), `auditColumns()`. | `CHECK (length(trim(name)) > 0)`; `CHECK (color ~ '^#[0-9A-Fa-f]{6}$')`; unique index `projects_train_name_unique` on `(train_id, lower(trim(name)))`; index on `train_id`. |
| **Per-ART Feature Key Sequence** | `feature_key_sequences`: `train_id` (text, primary key, FK → `trains.id` `ON DELETE CASCADE`), `last_number` (integer, not null, default `0`), `auditColumns()`. | `CHECK (last_number >= 0)`. Updated atomically inside the Feature-creation transaction when generating an automatic `F-<n>` key so deleted automatic keys are never reused (`A1`, `A3`), while allowing an empty ART to be deleted once all Projects and Features are removed. |
| **Feature** | `features`: `id` (immutable UUIDv4 PK), `train_id` (text, not null, FK → `trains.id` `ON DELETE RESTRICT`), `project_id` (text, not null, FK → `projects.id` `ON DELETE RESTRICT`), `owning_team_id` (text, not null, FK → `teams.id` `ON DELETE RESTRICT`), `pi_id` (text, not null, FK → `pis.id` `ON DELETE RESTRICT`), `feature_key` (text, not null), `name` (text, not null), `description` (text, nullable), `target_date` (text, nullable), `color_token` (text, not null), `auditColumns()`. | `CHECK (length(trim(feature_key)) > 0)`; `CHECK (length(trim(name)) > 0)`; `CHECK (target_date IS NULL OR target_date ~ '^\d{4}-\d{2}-\d{2}$')`; `CHECK (color_token IN ('sky','aqua','lilac','sand','rose','moss','slate','clay','coral','butter','mint','ice','periwinkle','orchid','tangerine','olive'))`; unique index `features_train_key_unique` on `(train_id, lower(trim(feature_key)))`; indexes on `(train_id, project_id)`, `(train_id, owning_team_id)`, and `(train_id, pi_id)`. Domain/service layer enforces `train_id === project.train_id === owning_team.train_id === pi.train_id` and validates real calendar dates for `target_date`. No `priority` column. |
| **High-Level Estimate Revision** | `feature_estimate_revisions`: `id`, `feature_id` (text, not null, FK → `features.id` `ON DELETE CASCADE`), `revision_number` (integer, not null), `estimate_value` (`numeric(10, 2)`, not null), `estimate_unit` (text, not null), `note` (text, nullable), `auditColumns()`. | `CHECK (revision_number >= 1)`; `CHECK (estimate_value > 0)`; `CHECK (estimate_unit IN ('days', 'weeks', 'sp'))`; unique index `feature_estimate_revisions_feature_rev_unique` on `(feature_id, revision_number)`. The service limits edits to the latest revision. Rows cascade only when an unreferenced parent Feature is permanently deleted (`A2`, `A3`). |
