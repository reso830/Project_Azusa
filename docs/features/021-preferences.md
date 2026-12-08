# Azusa — Feature Brief F021: Preferences

**Milestone:** M1 — Prerequisite (after F020, before F006)  
**Feature ID:** F021  
**Version:** 0.1 — Draft for SDD  
**Date:** December 3, 2026  
**Dependencies:** F001 — Application Foundation; F002 — Organization & PI Cadence; F020 — Settings Consolidation & M0 Alignment

## 1. Objective

Introduce a per-person Preferences experience that allows individuals to customize how Azusa presents information and behaves when they use the application.

Preferences are distinct from Settings.

- **Settings** define how an ART and its Teams operate. They are shared organizational configuration.
- **Preferences** define how Azusa behaves for an individual person.

Preferences are associated with the person's existing record in People.

Azusa remains a local-first application. Preferences must not introduce authentication, cloud synchronization or multi-user sign-in.

**User outcome:** I can customize my profile presentation, time zones, calendar layout and application start-up behavior without changing shared Team or ART configuration.

## 2. Canonical References

1. Azusa Constitution.
2. `AZUSA_HANDOFF.md`
3. `AZUSA_HANDOFF_UPDATE_2026-11-20.md`
4. `AZUSA_HANDOFF_UPDATE_v3.md` — authoritative.
5. Prototype board 9: `Preferences.dc.html`.
6. Prototype board 9.1: `PreferencesDialogs.dc.html`.
7. Existing F001 and F002 implementations.
8. F020 Settings and profile menu implementation.

The prototype is the visual authority for the Preferences experience.

## 3. Preferences Experience

### 3.1 Entry Point

Preferences is accessed from the application profile menu.

Proposed route: `/preferences`.

The page follows the same general navigation layout as Settings:

- Left navigation.
- Main content area.
- Independently scrollable navigation where required.
- Selected section highlighted using the established visual treatment.

Preferences changes autosave. There is no Save button.

### 3.2 Navigation Sections

Implement three sections:

1. Profile.
2. Time and calendar.
3. Start-up.

Do not introduce additional sections beyond those specified in v3.

## 4. Functional Scope

### 4.1 Profile

Allow the person to customize how their identity appears across Azusa.

**Profile fields:**

| Field | Behavior |
|---|---|
| Display name | Editable |
| Short name | Editable |
| Initials | Editable |
| Avatar colour | Editable |

Requirements:

- Show a live avatar preview.
- Display name, Short name and Initials update the corresponding person's record in People.
- Avatar colour uses rounded-square colour swatches.
- The final swatch opens the native custom colour picker.
- Apply the selected avatar colour consistently across cards, boards, Team strips and the profile menu.

**Team details**

Display the following as read-only information:

- Role.
- Team.
- Location.

These details are managed through Settings → ARTs and teams.

Provide a link to the appropriate Settings section.

Do not allow Preferences to change organizational membership, role, FTE or Location.

### 4.2 Time and Calendar

#### Home Time Zone

Allow the person to select their home time zone.

Requirements:

- Use the selected time zone as the person's primary clock.
- The primary clock is highlighted in orange in the header Today widget.
- Support appropriate time-zone display and daylight-saving transitions.

#### Additional Clocks

Allow up to two additional time zones.

Requirements:

- Each additional clock has its own time-zone selector.
- Each entry can be removed.
- Provide an Add clock action.
- Disable Add clock once two additional clocks exist.
- Display a live preview of the Today widget.
- Additional clocks appear alongside the primary clock.
- The primary clock remains highlighted in orange.

The person chooses which additional clocks to display. Do not automatically populate them based on Team or Location.

#### Week Starts On

Allow the person to select:

- Monday.
- Sunday.

This preference affects:

- Calendar layouts.
- Date pickers.

It must not change ISO calendar week numbering. CW numbering continues to follow ISO conventions and starts on Monday.

### 4.3 Start-up

#### Open on Launch

Allow the person to choose which application screen is displayed when Azusa starts.

Default:

`Iteration board`

The available choices should correspond to supported application destinations.

Do not include destinations that are not yet implemented or usable.

#### Default Team

Allow the person to select:

- ART.
- Team.

The selected Team is used when opening boards and planners if the person has not already selected a Team.

Requirements:

- Team choices are grouped by ART.
- The Team must belong to the selected ART.
- Changing the ART updates available Team choices.
- An explicitly selected Team in the application context takes precedence over the default.
- Archived or invalid Teams must not silently become active selections.

The default Team is a personal preference. It must not change the Team's shared organizational configuration.

## 5. Persistence and Data Model

### 5.1 Person Association

The v3 handoff defines Preferences as per-person data associated with the person's record in People.

The current repository represents these people through its existing `members` table.

Use the existing Member identity rather than introducing a duplicate Person entity without a clear domain requirement.

Existing Member fields include:

- `full_name`
- `nickname`
- `initials`
- `avatar_color`

Map the editable Profile fields to these existing attributes.

### 5.2 Preference-Specific Data

Persist the following preference values against the associated Member:

- Home time zone.
- Additional time zones (maximum two).
- Week start (`monday` | `sunday`).
- Start-up screen.
- Default Team and its associated ART context.

Use a clearly defined persistence model with referential integrity.

Do not duplicate role, Location, Team membership or FTE information in the Preferences record.

The exact physical schema should be established during Specify.

### 5.3 Autosave

All Preferences changes autosave.

Requirements:

- No Save button.
- Persist changes without requiring a page reload.
- Reflect successful changes in the UI.
- Validate values before persistence.
- Show an actionable error if a change cannot be saved.
- Do not silently display unsaved values as persisted preferences.
- Preferences survive application restarts.

## 6. Local-First and Identity Constraints

Azusa currently has no authentication or sign-in functionality.

Preferences must work within this constraint.

Requirements:

- Do not introduce authentication.
- Do not introduce cloud accounts.
- Do not introduce multi-user sign-in.
- Do not enable the Sign out menu action.
- Keep preferences associated with the relevant person record.

The active Person resolution mechanism must be established during Specify.

The existing `local:sm` audit actor convention does not, by itself, identify a Member record.

Do not assume that the currently selected Team's Scrum Master is automatically the active person.

Do not introduce a profile-switching experience unless explicitly approved.

## 7. Explicitly Out of Scope

The following are explicitly excluded or deferred:

| Capability | Status |
|---|---|
| Themes and dark mode | Future enhancement |
| Notifications | Out |
| Keyboard shortcuts | Out |
| Language selection | Out |
| Decimal-place configuration | Dropped |
| Confirmation / Are-you-sure toggles | Dropped |
| Sign out | Disabled until multi-user support |
| Authentication | Out |
| Cloud synchronization | Out |
| Organizational membership changes | Settings-owned |

Do not expand Preferences into a general application configuration screen.

## 8. Acceptance Criteria

**AC01 — Preferences entry:** Preferences is accessible through the application profile menu.

**AC02 — Navigation:** Profile, Time and calendar, and Start-up sections are available.

**AC03 — Profile editing:** Display name, Short name, Initials and Avatar colour can be edited.

**AC04 — Identity consistency:** Profile changes are reflected consistently across the application.

**AC05 — Team details:** Role, Team and Location are displayed read-only, with a link to Settings.

**AC06 — Home time zone:** The selected time zone controls the primary header clock and its orange highlight.

**AC07 — Additional clocks:** Up to two additional time zones can be configured and displayed.

**AC08 — Clock preview:** The Today widget preview reflects preference changes.

**AC09 — Week start:** Monday/Sunday selection changes calendar and date-picker layouts without changing ISO CW numbering.

**AC10 — Start-up screen:** The selected screen is opened on application start. The default is Iteration board.

**AC11 — Default Team:** The selected Team is used when no Team has already been selected in the application context.

**AC12 — Autosave:** Preference changes persist without a Save action and survive application restarts.

**AC13 — Local-first:** No authentication, cloud synchronization or multi-user sign-in is introduced.

**AC14 — Data integrity:** Preferences remain associated with the correct Member record and do not duplicate organizational attributes.

**AC15 — Documentation:** The data model, data dictionary, README, repository map and changelog are updated.

## 9. Specify/Plan Questions

1. **Active Person resolution:** How is the active Person identified in the current local-only installation? Should there be one configured local operator profile, or another minimal mechanism? No sign-in is to be introduced.

2. **Default Team persistence:** Should the preference store only the Team ID and derive its ART, or retain both ART and Team selections independently? Recommended: store the Team reference and derive its ART unless an independent ART preference is required.

3. **Start-up screen choices:** Which currently implemented screens should be selectable, and what happens if the saved destination becomes unavailable?

4. **Initial time zone:** Should an existing profile's initial home time zone be populated from the operating system/browser time zone, then become an explicit saved preference? The prototype's Asia/Manila value is sample data, not a universal default.

5. **Archived or transferred Members:** What should happen to a Member's preferences if their organizational record is archived or their Team assignment changes?

## 10. Implementation Guidance

- Reuse the existing Member record for profile identity attributes.
- Keep personal preferences separate from shared ART and Team settings.
- Avoid introducing a parallel People or User domain.
- Use IANA time-zone identifiers.
- Persist preferences reliably across application restarts.
- Keep the UI consistent with the v3 Preferences prototype.
- Do not implement deferred preference categories.
- Ensure the Today widget and calendar components consume the same persisted preference values.
- Test time-zone transitions, week-start behavior, autosave and application restart persistence.

**Feature exit:** A person can configure their profile, time zones, calendar layout and start-up behavior independently of shared Settings. The application profile menu is fully aligned with v3, and Azusa is ready to proceed with F006.