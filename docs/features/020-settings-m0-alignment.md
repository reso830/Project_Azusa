# Azusa — Feature Brief F020: Settings Consolidation & M0 Alignment

**Milestone:** M1 — Prerequisite (before F006)  
**Feature ID:** F020  
**Version:** 0.1 — Draft for SDD  
**Date:** December 3, 2026  
**Dependencies:** F001–F005 (completed)

## 1. Objective

Consolidate Azusa's application and organizational configuration under a unified Settings experience, while aligning the completed M0 implementation with the refined requirements and design established in Handoff v3.

M0 was implemented while several aspects of the application were still being refined. Some implementation decisions were consequently based on assumptions rather than finalized requirements.

This feature addresses those gaps without unnecessarily rebuilding completed functionality.

The objectives are:

1. Establish the shared Settings architecture.
2. Migrate existing M0 configuration interfaces into their appropriate Settings sections.
3. Apply the confirmed design and functional changes identified in Handoff v3.
4. Update the application profile menu and introduce the About dialog.
5. Synchronize the application with the updated 47-icon Kumiko set.
6. Align the Backup and data experience with the latest requirements.
7. Reconcile the affected domain models, particularly Team defaults and capacity configuration.
8. Update project documentation to reflect the resulting architecture.

**User outcome:** I can manage Azusa's organizational, category, capacity, calendar and application configuration through one consistent Settings experience without losing existing functionality or historical data.

## 2. Canonical References

Use the following references:

1. Azusa Constitution.
2. `AZUSA_HANDOFF.md`
3. `AZUSA_HANDOFF_UPDATE_2026-11-20.md`
4. `AZUSA_HANDOFF_UPDATE_v3.md` — authoritative over earlier handoffs.
5. Existing F001–F005 feature briefs and ADRs, except where explicitly superseded by confirmed decisions.
6. Repository baseline: `main`, version 0.5.1, commit `dca83c194ee54f6f15f873762ab0ae547adb8272`.

Relevant v3 prototype sources:

- `Settings.dc.html` — Settings experience.
- `SettingsPeopleDialogs.dc.html`
- `SettingsDialogs.dc.html`
- `SettingsLocDialogs.dc.html`
- `SettingsCatDialogs.dc.html`
- `SettingsDataDialogs.dc.html`
- `PreferencesDialogs.dc.html` — profile menu and About reference.
- `Icons.dc.html` — canonical icon set.

The prototype is a design reference. Do not port its prototype runtime or replace existing application architecture unnecessarily.

## 3. Settings Architecture

### 3.1 Settings Entry Point

Create a dedicated `/settings` experience, accessible through the profile menu.

The Settings page contains:

- Independently scrollable left navigation.
- Four navigation groups.
- Main content area for the selected section.
- Context selectors appropriate to the selected section.

Follow Prototype board 7.

### 3.2 Navigation Structure

Implement the following navigation hierarchy:

| Group | Sections | Scope |
|---|---|---|
| Organization | ARTs and teams; Iterations; Locations and holidays | ART tree / application |
| ART settings | Work categories; Workflows; Flags and thresholds | Selected ART |
| Team settings | Planning and capacity; Work item templates; Iteration board | Selected Team |
| App settings | Tags; Backup and data | Application |

F020 implements the Settings framework and sections owned by completed M0 features.

Future sections are owned by their respective features and must not be prematurely implemented here.

### 3.3 Scope Selectors

- ART-specific pages provide an ART selector.
- Team-specific pages provide an ART breadcrumb and Team selector.
- The ART breadcrumb is derived from the selected Team.
- Team choices are grouped by ART.
- Application-wide sections do not require an ART or Team selector.

Descriptions must remain generic. For example, use "Applies from the next Sprint" rather than naming a particular Team, PI or Sprint.

### 3.4 Interaction and Visual Conventions

Follow the v3 Settings design:

- Every create, edit, rename, merge, delete and confirmation action opens a modal.
- Row actions are accessed through a three-dot menu.
- Settings cards use the established full-width layout.
- Editable settings use light-grey tiles (`#F3F3F5`).
- Grey information boxes explain configuration behavior.
- Amber boxes indicate warnings.
- Red boxes indicate problems requiring attention.
- Use the established Kumiko icons and design tokens.

Avoid building a monolithic Settings component. Each section should retain clear ownership and reuse its existing domain services.

## 4. Functional Scope

### 4.1 F002 — Organization Migration

Move the existing `/organization` experience into Settings.

Redistribute the existing functionality into:

**Organization → ARTs and teams**
- ART management.
- Team management.
- Member management.
- Member roles, FTE and Location.
- Dated Team assignments and transfers.

**Organization → Iterations**
- PI management.
- Sprint/Iteration management.
- Configurable PI and Sprint cadence.
- Custom Sprint names and dates.
- Team lead/lag scheduling.

**Organization → Locations and holidays**
- Location management.
- Time zones.
- Public holiday calendars.
- Company holidays.
- Manual holiday overrides.

Requirements:

1. Preserve existing CRUD functionality and domain services.
2. Preserve all existing organizational relationships.
3. Preserve soft-archive and deletion rules.
4. Preserve historical records.
5. Redirect `/organization` to the appropriate Settings section.
6. Do not duplicate existing organization persistence or business logic.

### 4.2 F003 — Work Categories

Move Work Categories into:

**ART settings → Work categories**

Apply the v3 refinements:

- Training colour changes to `#00B0F0`.
- Category colour swatches use rounded squares with an 8 px radius.
- Custom-colour swatch is the final option.
- Custom colour opens the native colour picker.
- Remove the separate hexadecimal input row.
- Preserve existing category semantics and allocation validation.

Preserve the distinction between development and overhead categories.

Category-to-workflow association (`workflow_id`) belongs to F014 and is not implemented in F020.

### 4.3 F004 — Planning and Capacity Settings

Create:

**Team settings → Planning and capacity**

Move existing Team-level capacity configuration into this section.

The page follows the v3 prototype and includes:

**Planning style**
- Owner model.
- Distributed model.
- A change applies to the next Sprint.
- Each Sprint retains the planning style it started with.

**Capacity and velocity**
- Workday hours: default 8.0 hours.
- Daily stand-up: default 15 minutes.
- Velocity rolling window: default 4 Sprints.
- Seed velocity: used until sufficient rolling history exists.

**Overhead deduction defaults**

Configure the Team's defaults for:
- Training.
- General Work.

Support:
- Fixed hours.
- Percentage of available capacity.

These defaults prefill the corresponding per-Member deductions when a PI is planned.

Overhead deductions are guaranteed obligations, not discretionary capacity reserves.

Overhead is recorded and calculated in hours, never Story Points.

**Team allocation defaults**

Display:
- Category.
- ART default.
- Team override.
- Effective percentage.
- Development total.

Requirements:

- Team overrides may inherit ART defaults.
- Effective development allocation must total 100%.
- Team defaults prefill the category distribution when a PI is planned.
- Per-PI allocation changes belong in PI Planning, not Settings.

**Normalized Velocity on Capacity Planner**

Align the existing PI velocity override interaction with v3:

- Edit action (`✎`).
- Reset action (`↺`).
- Amber visual treatment for an overridden value.
- Tooltip identifying the velocity source.

Preserve the existing precedence:

`Sprint override → PI override → Rolling velocity → Team seed`

Each Sprint retains the velocity it started with.

Do not rebuild the existing capacity engine merely to relocate its configuration.

#### Capacity calculation semantics

Preserve the following confirmed calculation sequence:

1. Establish gross working capacity. Weekends and public holidays are automatically excluded.
2. Deduct Leaves.
3. Apply Member FTE. A fully ramped developer normally has 1.0 FTE; lower values represent reduced contribution, such as a new joiner ramping up.
4. Deduct Training.
5. Deduct General Work, including the usual ceremonies and meetings.
6. Add planned Overtime.
7. Convert remaining development hours into development man-days.
8. Apply Normalized Velocity (SP/man-day) to calculate Forecast SP.
9. Allocate Forecast SP across development categories.

The governing calculation is:

`Net Dev Hours = max(0, (Gross Hours - Leave Hours) × FTE - Training Hours - General Work Hours) + Planned Overtime Hours`

Actual overtime is a record only and does not change committed capacity.

Category allocation happens after Forecast SP is calculated. It does not increase or decrease the underlying development capacity.

Do not introduce separate generic "availability deduction" or "calendar deduction" categories in place of the actual Capacity Planner terminology.

The Capacity Planner's additional visual refinement may be revisited when an updated prototype is supplied. Do not invent a replacement layout in F020.

### 4.4 F005 — Team Calendar and Day Entry

Align the existing Team Calendar with the unified Day Entry dialog in Prototype board 3.1.

The dialog has a segmented switch:

- Day off.
- Overtime.

**Day off fields:**
- From.
- To.
- Absence type.
- Portion: Full day / AM / PM.
- Kind: Planned / Unplanned.
- Optional note.

**Overtime fields:**
- Date.
- Hours.
- Minimum one hour.
- 0.25-hour increments.
- Planned or Actual classification based on entry point.

**Overtime behavior:**

- Planned overtime is entered from Sprint Planning and contributes to forecast development hours.
- Actual overtime is entered from the Team Calendar for past dates.
- Actual overtime is a record only.
- There is no Team-level overtime setting.

**Absence behavior:**

- Notes are visible to everyone.
- Cancelling leave sets `status = cancelled`.
- Cancelled records remain in history.
- Delete is reserved for entries made by mistake.

**Entry points:**

The Day Entry dialog must be reusable from:

- Team Calendar Member × Day cell.
- Capacity Planner's `+ Day off` action.
- Sprint Planning Team strip when F013 is implemented.

Preserve the existing dated Absence model unless a specific requirement necessitates a different persistence structure.

The Team Calendar remains the single source of truth for leave.

### 4.5 Holiday Management

Move Holiday Management into:

**Settings → Organization → Locations and holidays**

The existing implementation already supports public holiday refresh, manual overrides and suppression records.

Reuse those services and persistence mechanisms.

Requirements:

- Preserve Location records.
- Preserve public holiday refresh behavior.
- Preserve company and manual holidays.
- Editing a library holiday creates a manual override.
- Suppressed library holidays must not reappear during refresh.
- Refresh must not overwrite manual overrides.
- Preserve the existing holiday impact on Member working-day calculations.

Redirect `/calendar/holidays` to the corresponding Settings section.

Do not rebuild the Holiday Management service.

### 4.6 F001 — Profile Menu

Update the application profile menu according to v3.

The final menu structure is:

- Preferences.
- Settings.
- About.
- Divider.
- Sign out (disabled).

Visual requirements:

- Text-only menu items.
- No decorative icons.
- No underlines.
- Current page highlighted with `#FCEFE2`.
- Sign out includes the note: "Available when Azusa supports multiple users".

F021 supplies the Preferences page and activates its menu destination. F020 establishes the menu structure and Settings/About destinations.

### 4.7 F001 — About Dialog

Implement the About dialog from Prototype board 9.1.

Display:

- Azusa logo.
- Application version.
- Build identifier.
- Tagline: "SAFe planning for Scrum Masters".
- Database path with copy action.
- Last backup information.
- Link to Settings → Backup and data.
- Close action.

Use actual application metadata.

Do not hardcode the prototype's sample version `0.3.0` or build date.

### 4.8 F001 — Kumiko Icon Set

Synchronize the application with the canonical v3 47-icon set.

Sources:
- `icons/icons.json`
- `icons/svg/`
- Prototype board 8.

Requirements:

- Replace the current 42-icon set.
- Add the five new icons.
- Correct chevron, check, warning and other documented geometry.
- Apply the documented stroke-width scaling by rendered icon size.
- Preserve `currentColor`, fixed status colours, mitred joins and butt caps.
- Apply the updated icons consistently across the application.

### 4.9 F001 — Backup and Data Settings

Create:

**App settings → Backup and data**

Follow Prototype board 7.8.

**Database card**

Display:
- Healthy / Problem found.
- Database location.
- Schema version.
- Last checked.
- Issue and next steps when applicable.

**Backups card**

Display:
- Snapshot.
- Kind: Automatic / Manual.
- Date and time.

**Back up or restore card**

Display the existing terminal commands and recovery warnings.

Backup and restore remain terminal operations with Azusa stopped. Do not introduce a separate graphical restore workflow.

**Automatic backup rules**

Align the existing startup behavior with v3:

1. Check once during startup, before migrations.
2. Create an automatic snapshot if none exists for today's local date.
3. Also create one when a migration is pending.
4. Determine today's snapshot date from its filename.
5. Keep the newest 10 automatic snapshots.
6. Preserve manual snapshots until explicitly deleted.
7. Verify every snapshot.
8. Preserve the existing recoverable restore behavior, including `db-replaced-…`.

The proposed read-only behavior on startup integrity failure remains subject to confirmation. Do not implement it without resolving the open decision.

## 5. Domain and Data Reconciliation

The following domain changes require explicit SDD and migration review.

### 5.1 Team Allocation Defaults

The current model contains ART category defaults and Team × PI allocation overrides.

V3 introduces separate Team allocation defaults.

The resulting distinction is:

- ART defaults: starting category percentages.
- Team defaults: Team-specific category percentages, inheriting ART defaults where no override exists.
- PI allocations: actual percentages for a specific Team and PI.

Team defaults are copied into PI allocations when the PI is planned.

Changing Team defaults must not silently mutate existing PI plans or historical commitments.

Preserve existing `team_category_allocations` records.

Do not use Team × PI allocation records as Team defaults.

### 5.2 Overhead Deduction Defaults

V3 introduces Team-level defaults for Training and General Work.

These are distinct from the existing Member × Team × Iteration × Category `overhead_deductions` records.

The intended model is:

- Team-level defaults configure the expected deductions.
- Defaults are copied into PI-specific Member deductions when the PI is planned.
- PI-specific deductions remain recorded in hours.
- Per-Member values can be refined during PI/Sprint Planning to reflect legitimate changes to obligations.

These deductions are guaranteed and must not be reduced merely to accommodate additional development work.

The existing `deduction_mode` and overhead persistence model must be reconciled with the v3 Fixed hours / % of available configuration.

Do not introduce a second authoritative deduction engine.

### 5.3 Capacity Calculation

The latest operator-approved calculation sequence supersedes conflicting formulas in older F004 documentation and ADRs.

Update the relevant ADRs, domain model, physical data dictionary and golden tests.

The calculation must be consistent at Member and Team levels.

### 5.4 Planning Style

Persist the Team's Owner / Distributed planning style.

Each Sprint retains the model it started with. A change to the Team default applies to subsequent Sprints.

F013 consumes the selected and snapshotted planning style in Sprint Planning.

## 6. Explicitly Out of Scope

The following Settings sections belong to future features:

| Section | Owning feature |
|---|---|
| Workflows | F014 |
| Flags and thresholds | F014 / F016 |
| Work item templates | F007 |
| Iteration board | F014 |
| Tags | F007 |

F020 establishes the extensible Settings architecture but does not implement these features.

Other exclusions:

- Preferences page — F021.
- Project and Feature management — F006.
- Team PI Board — F009.
- ART Program Board refresh — F019.
- Dashboards — M3.
- New authentication or multi-user sign-in.
- Broad application redesign.
- Reimplementation of existing M0 business logic.

## 7. Acceptance Criteria

**AC01 — Settings shell:** Settings is accessible through the profile menu and follows the v3 navigation structure.

**AC02 — Organization migration:** ARTs, Teams, Members, Iterations and Locations are accessible through the appropriate Settings sections.

**AC03 — Legacy routes:** Existing Organization and Holiday Management URLs redirect appropriately.

**AC04 — Categories:** Training colour, colour swatches and custom-colour selection match v3.

**AC05 — Planning and capacity:** Team capacity settings and Team defaults are accessible through Settings.

**AC06 — Velocity override:** PI velocity override follows the v3 Normalized Velocity tile interaction.

**AC07 — Capacity semantics:** The engine follows the approved calculation sequence, with Holidays automatically excluded and the correct treatment of Leaves, FTE, Training, General Work and Overtime.

**AC08 — Team defaults:** Allocation defaults and overhead deduction defaults remain distinct from PI-specific records.

**AC09 — Day Entry:** One reusable Day Entry dialog supports Day off and Overtime.

**AC10 — Overtime:** Planned and actual overtime are distinguishable and follow their respective capacity behavior.

**AC11 — Holiday management:** Existing refresh, override and suppression behavior remains intact.

**AC12 — Profile menu and About:** The application shell follows the v3 design.

**AC13 — Icons:** The application uses the canonical 47-icon set.

**AC14 — Backup and data:** The Settings page exposes database and snapshot information, and startup backup behavior follows v3.

**AC15 — Data preservation:** Existing M0 records, commitments, capacity history, absences, holidays and deductions remain intact.

**AC16 — Documentation:** README, repository map, domain model, data dictionary, ADRs, changelog and roadmap are updated.

## 8. Specify/Plan Questions

1. Should future Settings sections appear as disabled navigation entries or only become visible when their owning features ship?

2. For overhead deduction defaults in percentage mode, what is the exact percentage calculation base? The resulting PI deduction must be resolved into hours.

3. Should changing Team defaults affect only newly planned PIs? Recommended: yes.

4. What is the default planning style for newly created Teams? The prototype's Distributed model is sample state; confirm whether it is the actual default.

5. How should a multi-day Day off entry expand into existing dated Absence records, especially across weekends and holidays?

6. Should a startup integrity failure force the application into read-only mode?

7. Should actual overtime contribute to finalized actual development days and normalized velocity? This remains open in v3 and should not be assumed in F020.

## 9. Documentation and Implementation Guidance

- Reuse existing M0 domain services, APIs and calculation engines.
- Prefer moving and refining existing UI over rebuilding completed functionality.
- Introduce database migrations only where required.
- Preserve existing record identifiers and historical data.
- Add migration and regression tests.
- Keep Settings sections independently owned and extensible.
- Update ADR 0004 and ADR 0005 where their capacity calculation decisions are superseded.
- Update the README, repository map, feature roadmap, domain model, data dictionary and changelog.

**Feature exit:** M0 configuration is consolidated and aligned with v3, the application shell is updated, the affected domain decisions are reconciled, and Azusa is ready for F021 followed by F006.