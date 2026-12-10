# Feature Specification: Preferences

**Feature Branch**: `021-preferences`  
**Created**: 2026-12-08  
**Updated**: 2026-12-08 (Review Pass 3 — single shared write queue across profile & preferences `PATCH`es; strict `getSupportedTimeZones()` membership validation rejecting `+05:30`/`Etc/GMT+5`; expected `memberId` on `DELETE /api/preferences/operator` returning `409` on stale unlink)  
**Status**: Ready for Implementation  
**Input**: `docs/features/021-preferences.md` (v0.1, 2026-12-03)  
**Design Reference**: `docs/handoffs/azusa-handoff-v3.1.zip` (`AZUSA_HANDOFF_UPDATE_v3.md` §§3, 5, 8.3, 8.4, 10, 14; `prototype/Preferences.dc.html` [Board 9], `prototype/PreferencesDialogs.dc.html` [Board 9.1]; `screenshots/09-preferences.png`, `screenshots/09.1-preferences-dialogs.png`)

---

## Clarifications

### Session 2026-12-08

- **Q1 (Active Person resolution & unlinked/archived Member handling — Brief §6, §9.1, §9.5)**: *In this local-only installation with no sign-in, how should Azusa resolve which Member record owns the active Preferences and Profile menu identity?*  
  → **A1**: Persist the active local operator's Member ID in `app_metadata` (key `local_operator_member_id`). Require explicit Member selection during initial setup or whenever the persisted Member is missing or archived — **never** automatically bind to the first Scrum Master or first Member. If no active Members exist, provide navigation to **Settings → ARTs and teams** (`/settings/organization/arts-and-teams`) to create one, without blocking organization setup or recovery. Use the selected Member's identity for Preferences and the Profile menu independently of the active Team/ART header context. Do not introduce a general profile-switching mechanism, authentication, or additional user-account records in F021.
  - **Wrong-profile recovery (`[OP 2026-12-08]`)**: Provide a minimal `"Not you? Unlink"` recovery action under **Preferences → Profile** that requires confirmation and calls `DELETE /api/preferences/operator` to clear **only** `app_metadata.local_operator_member_id` (preserving all `member_preferences` rows and never modifying, archiving, or deactivating the Member), returning to the operator-selection flow. Retain the `409 CONFLICT` guard against directly rebinding an already-linked operator via `PUT /api/preferences/operator`.

- **Q2 (Start-up screen choices & default — Brief §4.3, §9.3)**: *The brief specifies default `"Iteration board"` and `"Do not include destinations that are not yet implemented or usable,"` while Iteration board (`/iteration`) is currently a placeholder until F014. Which screens should be selectable in F021?*  
  → **A2**: Include **only currently implemented and usable screens**: **Capacity planner** (`/capacity`) and **Team calendar** (`/calendar`), with **Capacity planner** as the default. Never offer placeholder destinations as selectable start-up screens. When F014 delivers Sprint board, add it to the available options and make it the default for newly initialized Preferences while preserving existing explicit user selections. If a previously saved destination becomes unavailable, fall back safely to **Capacity planner** without silently overwriting the stored preference. Document this temporary deviation from the v3.1 prototype (`D1`).

- **Q3 (`Week starts on` scope — Brief §4.2, AC09)**: *Existing date fields use native `<input type="date">` (whose popup follows OS/browser locale) and Team Calendar is a Sprint-start timeline. How should Monday/Sunday week start be realized in F021?*  
  → **A3**: Persist `week_starts_on` (`monday` | `sunday`) and render a **live mini-calendar preview** in **Preferences → Time and calendar** that updates immediately when the selection changes. Keep F021 focused on Preferences — do **not** introduce a shared custom DatePicker component or replace existing native `<input type="date">` inputs in F021. Keep ISO Calendar Week (`CW`) numbering Monday-based regardless of the preference, preserve the existing Team Calendar Sprint timeline and grouping, and let existing native date inputs continue following browser/OS locale. Future Azusa-owned calendar and date-picker components will consume this persisted preference. Document this as a deliberate partial implementation of Brief §4.2 / AC09 (`D2`).

- **Q4 (Default Team persistence & precedence — Brief §4.3, §9.2)**: *Should Preferences store only `default_team_id` (deriving its ART from the Team) or store ART and Team independently?*  
  → **A4**: Store **only `default_team_id`** (nullable FK to `teams.id` with `ON DELETE SET NULL`) and derive its ART in the UI from the referenced Team. Allow no default Team (`null`) to be configured; changing the ART selector auto-selects that ART's first active Team and autosaves it, while selecting `"No default team"` saves `null`. Exclude archived Teams from selectable defaults; treat archived or deleted default Teams as unavailable and fall back safely in application logic. Mark explicit user Team picks in `localStorage` (`azusa:active-context:v1`) with `explicit: true`, treating entries without `explicit: true` (including all pre-F021 stored entries) as automatic. Selection precedence on load:
  1. Valid active **explicit** Team selection in `localStorage` (`explicit: true`).
  2. Active preferred Team from Preferences (`default_team_id`).
  3. Valid active **automatic** Team selection in `localStorage`.
  4. Existing first-active-Team fallback logic.
  Changing the default Team preference MUST NOT overwrite an existing valid explicit Team selection in `localStorage`.

- **Q5 (Initial Home Time Zone & Today widget behavior — Brief §4.2, §9.4)**: *How should an unconfigured profile's initial Home Time Zone be populated, and should it drive the Today widget's date/CW as well as the primary orange clock?*  
  → **A5**: On first Preferences initialization for a Member, detect the browser/OS IANA time zone via `Intl.DateTimeFormat().resolvedOptions().timeZone` (falling back to `UTC` if detection fails or is invalid) and persist it explicitly as `home_time_zone`. Do **not** automatically overwrite `home_time_zone` when the browser/OS time zone later changes. Use `home_time_zone` consistently for the Today widget's date, ISO Calendar Week (`CW`), primary orange clock, and the `today` date used by `OrganizationContext` for automatic current-PI / current-Sprint selection (keeping it consistent with the Today widget's cadence label). Additional clocks display their own configured IANA time zones. Keep ISO CW calculations Monday-based independent of `week_starts_on`. Changing `home_time_zone` updates the Today widget immediately without modifying persisted Sprint schedules, calendar records, or capacity calculations.

---

## Problem Statement

F020 consolidated shared organizational and Team configuration into `/settings` and introduced the v3 Profile menu with `Preferences` disabled (`"Available in F021"`). Today, the Profile menu hardcodes a generic `"SM"` / `"Scrum Master"` identity, the header Today widget displays only a single browser-local clock, there is no per-person way to configure additional time zones, preferred week start, launch destination, or personal default Team, and individuals cannot customize their Display name, Short name, Initials, or Avatar colour without editing shared People records in Settings.

F021 introduces the local-first, per-person **Preferences** experience (`/preferences`) keyed to the active operator's existing `members` record, activates `Preferences` in the Profile menu, connects Profile identity and personal clocks to the application shell and member surfaces, and completes the v3 shell ahead of M1 (`F006`+).

---

## Scope

### In Scope

1. **Preferences Entry Point, Active Local Operator Resolution & Shell (`/preferences`)**:
   - Enable `Preferences` in the header `ProfileMenu` (removing the F020 disabled state and `"Available in F021"` note), linking to `/preferences` with `#FCEFE2` active highlight when on `/preferences` or any subsection.
   - Resolve the active local operator via `app_metadata` (`local_operator_member_id`, `A1`):
     - When unset or pointing to a missing/archived Member, render a minimal local operator selection state on `/preferences` listing active Members so the user can explicitly choose their profile (never auto-binding to the first Scrum Master or Member).
     - When no active Members exist in the database, render an actionable empty state linking to `/settings/organization/arts-and-teams` (`Settings → ARTs and teams`) without blocking organization setup or recovery.
     - Once linked, reflect the active Member's `initials`, `avatar_color` (with accessible contrasting ink), `full_name`, and `Role · Team` in the Profile menu trigger and dropdown header across all screens, independent of the active Team/ART header context.
   - Dedicated `/preferences` layout matching Prototype v3 Board 9 and F020 Settings conventions:
     - Left navigation (`236px`, sticky/independently scrollable where required) with `#F2A65A` active highlight and bold ink text.
     - Exactly three sections: **Profile**, **Time and calendar**, and **Start-up**.
     - Main content area (`max-width: 880px`) with full-width white section cards separated by `1px` `#EFEAE3` dividers inside rounded `14px` containers.
     - Autosave on all preference and profile edits — **no Save button**.

2. **Section 1 — Profile**:
   - **Name card**: Live `64px` circular avatar preview (reflecting current `initials` and `avatar_color` with accessible ink contrast) beside editable inputs for:
     - **Display name** → `members.full_name`
     - **Short name** → `members.nickname`
     - **Initials** → `members.initials` (monospace, uppercase, up to 3 characters in UI)
   - **Avatar colour card**: `28px × 28px` rounded-square (`8px` radius) colour swatches (`role="radiogroup"`) matching Prototype Board 9 (`#1A1B22`, `#2E8B57`, `#C93A3A`, `#E8890C`, `#7A4CC2`, `#2F62C8`, `#11806F`, `#B8407E`, `#A39C93`, `#00B0F0`), with the final swatch opening the native `<input type="color">` custom colour picker.
   - **Identity consistency**: Saving Profile fields updates the linked `members` record and propagates immediately across the Profile menu, Capacity Planner member rows, Team Calendar member rows, and Settings → ARTs and teams People lists (and future cards/boards/Team strips).
   - **Team details card (read-only)**: Displays human-readable `Role` (`SM` → `Scrum Master`, `PO` → `Product Owner`, `RTE` → `Release Train Engineer`, `Admin` → `Admin`, `Team member` → `Team member`), `Team` (`Team · ART`, or unassigned indicator if no open assignment), and `Location` (badge + Location name) derived live from `members`, `member_team_assignments`, `teams`, `trains`, and `locations`, with a link to **Settings → ARTs and teams** (`/settings/organization/arts-and-teams`, `D4`). Includes a minimal `"Not you? Unlink"` identity-link recovery action (with confirmation) calling `DELETE /api/preferences/operator` to clear only `app_metadata.local_operator_member_id` while preserving `member_preferences` and leaving the Member untouched (`[OP 2026-12-08]`, `D3`). Organizational membership, role, FTE, and Location cannot be edited from Preferences.

3. **Section 2 — Time and calendar**:
   - **Select your time zone (`home_time_zone`)**: Validated IANA time-zone selector displaying `<Zone> · <Abbrev> · <UTC offset>` (e.g., `Asia/Manila · PHT · UTC+08:00`), supporting daylight-saving transitions. Initialized on first Preferences creation from the browser/OS time zone (fallback `UTC`) and persisted explicitly (`A5`, `D5`).
   - **Additional clocks (`additional_time_zones`)**:
     - Up to **2** additional IANA time zones, each with its own selector and a remove (`×`) button.
     - `+ Add clock` action; disabled (`aria-disabled="true"` / disabled styling with tooltip `"Up to 2 more clocks"`) once 2 additional clocks exist.
     - Info line with Kumiko `info` icon: *"Up to 2 more clocks. They show next to yours in the today widget, with yours in orange."*
     - User-selected only; never auto-populated from Team or Location.
   - **Today widget live preview & header Today widget integration**:
     - Live preview inside **Time and calendar** displaying the current date, ISO `CW`, active PI/Sprint cadence text, primary clock in orange (`#A65307`), and configured additional clocks in ink (`#1A1B22`) with muted zone abbreviations.
     - Header `TodayWidget` consumes the persisted `home_time_zone` (for date, ISO `CW`, and primary orange clock) and `additional_time_zones` (rendered alongside the primary clock in ink), updating immediately when Preferences change (`A5`).
   - **Week starts on (`week_starts_on`)**:
     - Segmented switch (`Monday` | `Sunday`, default `Monday`) with caption *"Used by calendars and date pickers. Calendar weeks (CW) always follow ISO and start on Monday."*
     - Live mini-calendar preview under the switch showing the current month's 7-column weekday grid starting on Monday or Sunday, with ISO `CW` labels remaining Monday-based (`A3`, `D2`).
     - Exposed via shared client Preferences context for future Azusa-owned calendar and date-picker components; Team Calendar's Sprint timeline and native `<input type="date">` controls remain unchanged in F021 (`A3`).

4. **Section 3 — Start-up**:
   - **Open on launch (`startup_screen`)**:
     - Screen selector offering only implemented, usable destinations: **Capacity planner** (`/capacity`, default) and **Team calendar** (`/calendar`) (`A2`, `D1`).
     - Applied on initial application launch at `/` (redirecting to the user's selected start-up screen on initial app entry, while still allowing explicit navigation to any route via the navigation menu or direct URL).
     - If a stored destination is unavailable, falls back safely to **Capacity planner** without silently overwriting the stored value (`A2`).
   - **Default team (`default_team_id`)**:
     - Two-column `ART` and `Team` selectors (active ARTs and active Teams in that ART; changing `ART` auto-selects that ART's first active Team and autosaves it; selecting `"No default team"` saves `null`).
     - Persists only `default_team_id` (`nullable` FK to `teams.id`, `ON DELETE SET NULL`), deriving the ART from the referenced Team (`A4`).
     - Consumed by `OrganizationContext` under precedence: `1. Valid explicit Team in localStorage (explicit: true) → 2. Active default_team_id from Preferences → 3. Valid automatic Team in localStorage → 4. Existing first-active-Team fallback` (`A4`).
     - Archived Teams are excluded from selectable defaults and treated as unavailable at resolution time; changing the default Team never overwrites an existing valid explicit `localStorage` selection (`A4`).

5. **Autosave, Persistence, Migration & Living Documentation**:
   - All changes validate via Zod before persistence, autosave sequentially (one in-flight `PATCH` per endpoint with queued merged updates and transactional server-side merge validation) without a Save button or page reload, show subtle non-blocking save confirmation or actionable inline errors on failure, and never display unsaved values as persisted preferences.
   - Additive Drizzle migration `0007_preferences.sql` creating `member_preferences` (preserving all existing M0/F020 data), upgrade and `db:backup`/`db:restore` verification, and updates to living documentation (`README.md`, `docs/REPO_MAP.md`, `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0006-local-operator-preferences.md`, `docs/operations/database-and-recovery.md`, `CHANGELOG.md`).

### Non-Goals (Out of Scope)

1. **Authentication, Multi-User Sign-In & Profile Switcher (`Brief §6`, `§7`, `A1`)**: No sign-in, no cloud accounts, no cloud sync, no enabling of `Sign out`, no duplicate Person/User entity, and no general profile-switching menu.
2. **Additional Preference Sections (`Brief §3.2`, `§7`)**: No Themes / dark mode (future enhancement), Notifications, Keyboard shortcuts, Language selection, Decimal-place configuration (dropped), or Confirmation / "Are you sure?" toggles (dropped).
3. **Organizational Membership Editing (`Brief §4.1`, `§7`)**: Preferences MUST NOT edit a Member's `role`, `fte_factor`, `location_id`, `record_status`, or `member_team_assignments`; those remain exclusively in Settings.
4. **Placeholder Start-Up Destinations (`A2`, `D1`)**: No placeholder routes (`/`, `/program-board`, `/pi-brief`, `/backlog`, `/sprint-planning`, `/iteration`, `/dashboard`) in the `Open on launch` selector until those screens ship.
5. **Cross-Application Custom DatePicker Migration (`A3`, `D2`)**: Do not replace existing native `<input type="date">` inputs across modals/Settings or alter Team Calendar's Sprint-start timeline in F021.
6. **Automatic Additional Clock Population (`Brief §4.2`)**: Never auto-add clocks based on Team or Location.
7. **Scheduling / Capacity Side Effects (`A5`)**: Changing `home_time_zone` or `week_starts_on` MUST NOT mutate Sprint schedules, calendar records, holiday dates, or capacity calculations.

---

## Visual & Interaction Target (Constitution Principle II)

Approved visual and interaction targets in `docs/handoffs/azusa-handoff-v3.1.zip`:
- **Board 9**: `prototype/Preferences.dc.html` (`screenshots/09-preferences.png`) — Preferences shell, left nav (`Profile`, `Time and calendar`, `Start-up`), Profile cards, Time and calendar cards with Today widget preview, Start-up cards.
- **Board 9.1**: `prototype/PreferencesDialogs.dc.html` (`screenshots/09.1-preferences-dialogs.png`) — Profile menu with active `Preferences` item (`#FCEFE2` highlight when on `/preferences`) and member avatar/name/role·team header.

Fidelity is guaranteed at the `1440px` baseline width; `1024px` and `768px` adapt cleanly under Constitution Principle VII (usable, collision-free, accessible).

### Intentional, Justified Deviations from Prototype v3.1 in F021

| Area | Prototype v3.1 Reference | F021 Specified Behavior | Justification & Acceptance |
|---|---|---|---|
| **D1 — Implemented-only Start-up screen choices** | `Preferences.dc.html` shows `Sprint board` as the default `Open on launch` screen. | Offers only implemented screens: **Capacity planner** (default) and **Team calendar**. Sprint board joins and becomes the new-profile default in F014. | Resolves Brief §4.3's rule not to expose unimplemented/placeholder destinations (`A2`, accepted `2026-12-08`). |
| **D2 — `Week starts on` live mini-calendar preview & deferred DatePicker replacement** | `Preferences.dc.html` renders only the `Monday \| Sunday` segmented switch; Brief §4.2/AC09 references calendars and date pickers. | Adds an inline live mini-calendar preview under `Week starts on` (showing Monday/Sunday columns with Monday-based ISO CW labels) and defers replacing native `<input type="date">` across the app. | Keeps F021 focused on Preferences while giving immediate visual verification of week-start vs. ISO CW behavior (`A3`, accepted `2026-12-08`). |
| **D3 — Unlinked / archived local operator state & unlink recovery** | `Preferences.dc.html` assumes a pre-linked `Sam Morales` record. | When `local_operator_member_id` in `app_metadata` is unset or points to a missing/archived Member, displays a minimal inline Member selection card (or empty state linking to `Settings › ARTs and teams` if no active Members exist). Under **Profile**, includes a minimal `"Not you? Unlink"` confirmation action clearing only `app_metadata.local_operator_member_id` to recover from a wrong pick. | Required by local-first constraint with no sign-in, no silent auto-binding, and safe recovery without archiving a Member (`A1`, `[OP 2026-12-08]`, accepted `2026-12-08`). |
| **D4 — Team details Settings link wording** | `Preferences.dc.html` reads `"Set by your team in Settings › People."` | Links to `/settings/organization/arts-and-teams` labeled `Settings › ARTs and teams`. | Matches Brief §4.1 and F020's implemented Settings navigation hierarchy; Handoff v3 known issues already flagged `"Settings › People"` as outdated (accepted `2026-12-08`). |
| **D5 — Browser-detected initial Home Time Zone** | `Preferences.dc.html` hardcodes sample zone `Asia/Manila`. | Initializes `home_time_zone` from `Intl.DateTimeFormat().resolvedOptions().timeZone` (fallback `UTC`) on first Preferences creation, then persists explicitly. | Prototype value is sample data, not a universal default (`A5`, accepted `2026-12-08`). |
| **D6 — Green avatar initials** | `Preferences.dc.html` shows white initials on the `#2E8B57` preset. | F021 avatars use black initials on that preset. | Black gives 4.95:1 contrast and meets the 4.5:1 requirement. White gives 4.25:1. Accepted `2026-12-08`. |
| **D7 — Primary clock contrast** | The v3.1 prototype uses `#C2650E` on the warm background. | The header and Preferences preview use the existing `--color-clock-orange` token (`#A65307`). | Applies the F001 operator decision of 2026-11-21. Contrast on `#F4F1EC` is 4.83:1 with the existing token and 3.61:1 with the prototype colour. |

---

## User Behavior

### User Story 1 — Profile Menu Entry, Active Local Operator Resolution & Preferences Shell (Priority: P1)

As a local Azusa user, I want to open **Preferences** from the Profile menu, link my existing Member record on first use without any sign-in flow, and navigate between **Profile**, **Time and calendar**, and **Start-up**, so I can manage my personal workspace preferences separately from shared Settings.

**Why this priority**: Establishes the entry point, local-first identity resolution, and three-section Preferences shell required by all other F021 stories (`AC01`, `AC02`, `AC13`, `A1`, `D3`).

**Independent Test**: (1) On a fresh database with no Members, open the Profile menu, verify `Preferences` is enabled (no `"Available in F021"` note), click it to reach `/preferences`, and verify an empty state links to `/settings/organization/arts-and-teams` while Settings remains fully usable; (2) create an active Member in Settings, return to `/preferences`, verify Azusa did not auto-bind silently, select the Member explicitly, reload, and verify the selection persists in `app_metadata`; (3) verify the Profile menu now displays that Member's initials, avatar colour, full name, and `Role · Team` across all screens, highlights `Preferences` in `#FCEFE2` on `/preferences`, and keeps `Sign out` disabled with `"Available when Azusa supports multiple users"`; (4) verify left nav renders exactly three sections (`Profile`, `Time and calendar`, `Start-up`) with `#F2A65A` active highlight and no Save button.

**Acceptance Scenarios**:
1. **Given** any screen, **When** opening the Profile menu, **Then** `Preferences` is interactive (not disabled) and navigates to `/preferences`; `Sign out` remains disabled with its multi-user note.
2. **Given** no `local_operator_member_id` is stored (or the stored Member is archived/missing), **When** opening `/preferences`, **Then** the user is prompted to explicitly pick an active Member (or directed to **Settings → ARTs and teams** if none exist) without auto-binding.
3. **Given** a linked active Member, **When** navigating between `Profile`, `Time and calendar`, and `Start-up`, **Then** the left nav highlights the active section in `#F2A65A` and no Save button appears.

---

### User Story 2 — Profile Editing, Avatar Colour & Cross-App Identity Consistency (Priority: P1)

As a linked Member, I want to edit my Display name, Short name, Initials, and Avatar colour with live preview and autosave, and view my read-only Team details with a link to Settings, so my identity appears consistently across Azusa without risking accidental changes to shared organizational records.

**Why this priority**: Core personal identity customization backed by the existing `members` table (`AC03`, `AC04`, `AC05`, `AC12`, `AC14`, `D4`).

**Independent Test**: (1) On `/preferences` → **Profile**, edit Display name, Short name, and Initials, and select both a preset rounded-square colour swatch and a custom colour via the final native colour picker; (2) verify the `64px` live avatar preview updates immediately with readable ink contrast; (3) reload the page and navigate to the Profile menu, `/capacity`, `/calendar`, and `/settings/organization/arts-and-teams` to verify the updated name, initials, and avatar colour persist and render consistently everywhere; (4) verify **Team details** displays `Role`, `Team · ART`, and `Location` chip read-only with a working link to `/settings/organization/arts-and-teams` and no inputs to edit Role, Team, FTE, or Location; (5) attempt to clear Display name or Initials and verify validation blocks persistence and displays an actionable error without showing the invalid value as saved.

**Acceptance Scenarios**:
1. **Given** **Preferences → Profile**, **When** editing Display name, Short name, Initials, or Avatar colour, **Then** changes validate and autosave to the linked `members` row and immediately update the live preview and Profile menu.
2. **Given** saved Profile edits, **When** viewing `/capacity`, `/calendar`, and **Settings → ARTs and teams**, **Then** the Member's updated identity and avatar colour appear consistently.
3. **Given** **Team details**, **When** inspecting Role, Team, and Location, **Then** all three are read-only and accompanied by a link to **Settings → ARTs and teams** (`D4`).

---

### User Story 3 — Time Zones, Additional Clocks, Today Widget & Week Start (Priority: P1)

As a linked Member, I want to configure my Home Time Zone, add up to two Additional Clocks with a live Today widget preview, and choose whether my week starts on Monday or Sunday, so my header clocks and calendar orientation match how I work without altering ISO week numbers or shared schedules.

**Why this priority**: Delivers the v3 multi-clock Today widget and personal calendar display preferences (`AC06`, `AC07`, `AC08`, `AC09`, `AC12`, `A3`, `A5`, `D2`, `D5`).

**Independent Test**: (1) On first visit for a newly linked Member, verify `home_time_zone` is pre-populated from the browser's IANA time zone (or `UTC` fallback) and explicitly persisted (`A5`); (2) change `home_time_zone` to a different IANA zone (e.g., `America/New_York` or `Asia/Tokyo`) and verify both the inline Today widget preview and the header `TodayWidget` immediately update date, ISO `CW`, and primary orange clock (`#A65307`); (3) click `+ Add clock` twice to add two distinct additional time zones, verify `+ Add clock` becomes disabled with tooltip `"Up to 2 more clocks"`, verify both clocks appear in ink alongside the orange primary clock in the preview and header `TodayWidget`, then remove one clock and verify `+ Add clock` re-enables; (4) toggle **Week starts on** between `Monday` and `Sunday`, verify the inline mini-calendar preview updates its 7-column layout immediately while ISO `CW` labels stay Monday-based (`A3`, `D2`), verify `/calendar` Sprint timeline is unchanged, and reload to verify all Time and calendar preferences survive persistence.

**Acceptance Scenarios**:
1. **Given** a Member with no prior `member_preferences` row, **When** preferences are initialized, **Then** `home_time_zone` is populated from the browser/OS IANA zone (fallback `UTC`) and persisted explicitly without auto-overwriting on later OS timezone changes (`A5`).
2. **Given** a configured Home Time Zone and up to 2 Additional Clocks, **When** viewing the preview or header `TodayWidget`, **Then** the primary clock renders in orange (`#A65307`) driving date and ISO `CW`, and additional clocks render alongside in ink (`#1A1B22`) with DST-aware offsets/abbreviations.
3. **Given** 2 Additional Clocks are configured, **When** inspecting `+ Add clock`, **Then** it is disabled until an additional clock is removed; server-side validation also rejects `> 2` additional clocks.
4. **Given** **Week starts on** is switched to `Sunday`, **When** inspecting the mini-calendar preview, **Then** columns reorder to `Sun..Sat`, ISO `CW` numbering remains Monday-based, and `/calendar`'s Sprint timeline and persisted schedules remain untouched (`A3`, `A5`).

---

### User Story 4 — Start-Up Screen & Default Team Precedence (Priority: P1)

As a linked Member, I want to choose which implemented screen opens when I launch Azusa and pick my personal Default Team (grouped by ART), so Azusa opens where I work without overriding my active session selection or modifying shared Team configuration.

**Why this priority**: Completes the Start-up section and aligns `OrganizationContext` initialization with personal defaults (`AC10`, `AC11`, `AC12`, `A2`, `A4`, `D1`).

**Independent Test**: (1) On `/preferences` → **Start-up**, verify **Open on launch** lists only `Capacity planner` (default) and `Team calendar` (zero placeholder routes, `A2`); (2) select `Team calendar`, open `/` in a fresh tab (new `sessionStorage`) and verify Azusa launches into `/calendar`, then click `Team PI board` in the nav menu and verify `/` opens normally; also start a fresh tab directly on `/capacity`, click `Team PI board`, and verify it is NOT redirected; (3) verify **Default team** shows `ART` and `Team` selectors containing only active ARTs/Teams, where changing `ART` auto-selects that ART's first active Team and autosaves `default_team_id`, and `"No default team"` saves `null` (`A4`); (4) with a pre-existing **automatic** (legacy / `explicit: false`) entry in `localStorage` (`azusa:active-context:v1`) — WITHOUT clearing `localStorage` — reload `/capacity` and verify the saved Default Team takes precedence over the automatic entry (`A4`); (5) explicitly switch to a different Team in the header selector (`explicit: true`), change Default Team in Preferences, and verify the explicit `localStorage` Team selection is NOT overwritten (`A4`); (6) archive the configured Default Team in Settings, reload with no explicit selection, and verify Azusa safely falls back to an active Team without activating the archived Team (`A4`).

**Acceptance Scenarios**:
1. **Given** **Start-up → Open on launch**, **When** choosing a screen, **Then** only `Capacity planner` and `Team calendar` are selectable, defaulting to `Capacity planner` (`A2`, `D1`), and launching `/` opens the saved screen.
2. **Given** a stored `startup_screen` that is no longer available, **When** launching Azusa, **Then** it safely falls back to `Capacity planner` without overwriting the stored preference (`A2`).
3. **Given** a configured active `default_team_id` and no valid explicit Team in `localStorage`, **When** opening `/capacity` or `/calendar`, **Then** `OrganizationContext` selects the preferred Team before falling back to the first active Team (`A4`).
4. **Given** a valid explicit Team already stored in `localStorage`, **When** changing `default_team_id` in Preferences, **Then** the explicit `localStorage` selection remains active (`A4`).

---

### User Story 5 — Autosave Reliability, Persistence, Migration & Living Docs (Priority: P2)

As an operator, I want all Preferences changes to autosave reliably and survive server restarts, migrate cleanly from F020 (`0006_sprint_archive`), pass `db:backup`/`db:restore` round-trips, match Prototype v3.1 at `1440px` (while staying accessible at `1024px` and `768px`), and keep living documentation current.

**Why this priority**: Enforces Constitution Principles II, III, IV, V, VI, and VII (`AC12`, `AC13`, `AC14`, `AC15`).

**Independent Test**: (1) Make changes across all three Preferences sections, verify zero Save buttons exist, restart the application server / reload browser, and verify all preferences survive; (2) simulate a rejected save (validation error or server error) and verify an actionable error message appears while the UI does NOT misrepresent the unsaved input as persisted; (3) run migration `0007_preferences.sql` against a populated `0006` database and run `db:backup` → `db:restore` round-trip verifying all M0, F020, and F021 records survive; (4) run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, and `npm run test:e2e` (including `@axe-core/playwright` at `1440px`, `1024px`, `768px`), and confirm `README.md`, `docs/REPO_MAP.md`, `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, and `CHANGELOG.md` are updated.

**Acceptance Scenarios**:
1. **Given** a populated `0006_sprint_archive` database, **When** migration `0007_preferences.sql` runs, **Then** `member_preferences` is created with all constraints and zero existing records are altered or lost.
2. **Given** a save request fails validation or returns a server error, **When** autosave completes, **Then** an actionable error is shown and the UI never displays the rejected value as persisted.

---

## Acceptance Criteria

### Functional Requirements

- **FR-001** *(AC01, AC02, AC13, A1, D3)*: `ProfileMenu` MUST enable `Preferences` (linking to `/preferences` with `#FCEFE2` active state) and keep `Sign out` disabled with its multi-user note. Active local operator resolution MUST persist `local_operator_member_id` in `app_metadata`, require explicit selection of an active Member when unset or archived (never auto-binding), reject direct re-binding to a different Member via `PUT /api/preferences/operator` (`409 CONFLICT`) while an active operator binding exists, provide a minimal `"Not you? Unlink"` recovery action under **Preferences → Profile** (with confirmation, `DELETE /api/preferences/operator` clearing only `app_metadata.local_operator_member_id` while preserving `member_preferences` and leaving the Member untouched), provide a link to `/settings/organization/arts-and-teams` when no active Members exist, and introduce zero authentication, cloud sync, or general profile-switcher UI.
- **FR-002** *(AC02)*: `/preferences` MUST implement the v3 left-navigation layout (`#F2A65A` active highlight, no Save button) with exactly three sections: **Profile**, **Time and calendar**, and **Start-up**.
- **FR-003** *(AC03, AC04, AC05, AC14, D4)*: **Profile** MUST map Display name (`full_name`), Short name (`nickname`), Initials (`initials`, converted to uppercase; UI `maxLength=3`, server reusing Settings member field validation up to 4 chars), and Avatar colour (`avatar_color`) directly to the linked `members` row, render a live `64px` avatar preview with WCAG `>= 4.5:1` contrasting ink (`#FFFFFF` / `#1A1B22` / `#000000` fallback on F021 surfaces), provide `8px` rounded-square swatches plus a final native custom colour picker, propagate updates across the Profile menu and Member displays (and refresh on route change / Profile menu open after edits in Settings), and render human-readable `Role` (`SM` → `Scrum Master`, `PO` → `Product Owner`, `RTE` → `Release Train Engineer`), `Team · ART`, and `Location` read-only with a link to **Settings → ARTs and teams** (`/settings/organization/arts-and-teams`).
- **FR-004** *(AC06, AC07, AC08, A5, D5)*: **Time and calendar** MUST validate and persist normalized IANA `home_time_zone` (initialized on first creation from browser/OS zone, fallback `UTC`, never silently overwritten later) and up to 2 unique normalized `additional_time_zones` (distinct from `home_time_zone`; `+ Add clock` disabled at 2; removable; never auto-populated; every normalized option present in the selector catalog including `UTC`). Both the inline Today widget preview and the header `TodayWidget` MUST consume `home_time_zone` for date, ISO `CW`, and the primary orange (`#A65307`) clock, and render additional clocks in ink (`#1A1B22`) with DST-aware formatting. `OrganizationContext` MUST also use `home_time_zone` for its `today` date when automatically selecting the current PI and Sprint, without modifying persisted schedules.
- **FR-005** *(AC09, A3, D2)*: **Week starts on** MUST persist `week_starts_on` (`'monday' | 'sunday'`, default `'monday'`), update an inline live mini-calendar preview immediately while keeping ISO `CW` numbering Monday-based, expose the preference via shared client context for future calendar/date-picker components, and leave existing native `<input type="date">` inputs and Team Calendar's Sprint timeline unchanged in F021.
- **FR-006** *(AC10, A2, D1)*: **Open on launch** MUST offer only implemented screens (`capacity` → `Capacity planner` [default], `calendar` → `Team calendar`), record the per-tab launch flag on the shell's first mount regardless of route, redirect ONLY when both the initial route AND the current pathname at settlement are still `/` (cancelling if the user navigated away before `/api/preferences` settled), and fall back safely to `Capacity planner` if a stored destination is unavailable without silently overwriting the stored value.
- **FR-007** *(AC11, A4)*: **Default team** MUST display active ARTs and active Teams in the selected ART (changing ART auto-selects that ART's first active Team and autosaves it; `"No default team"` saves `null`), persist only `default_team_id` (`ON DELETE SET NULL`), exclude archived Teams, mark explicit header Team picks in `localStorage` (`explicit: true`, preserved across `setPiId` updates) while treating legacy/unflagged entries as automatic, and apply under `OrganizationContext` precedence: `explicit localStorage Team → active preferred default_team_id → automatic localStorage Team → first active Team` without overwriting valid explicit selections.
- **FR-008** *(AC12)*: All Preferences and Profile edits MUST validate with Zod before persistence (enforcing `initials` max length after uppercasing to handle Unicode expansion like `ß` → `SS`, and restricting time zones to `getSupportedTimeZones()`), carry the expected `memberId` (including `DELETE /api/preferences/operator`, returning `409 CONFLICT` on stale-tab mismatch), serialize client autosave writes through **one shared write queue across both `PATCH` endpoints** (queuing merged edits with their queued `memberId`, dropping stale queued writes if the binding changes, and ordering all `GET`/`PATCH` state applications with one shared monotonic request counter so counter order matches commit order) and validate merged values transactionally on the server without a Save button or page reload, display actionable errors on failure without presenting unsaved values as persisted, and survive application restarts.
- **FR-009** *(AC13, AC14)*: Preferences MUST NOT duplicate `role`, `location_id`, `fte_factor`, or `member_team_assignments`, MUST NOT modify shared Team/ART settings or Sprint/capacity calculations, and MUST preserve local-first operation.
- **FR-010** *(AC15)*: Additive migration `0007_preferences.sql` MUST upgrade cleanly from `0006_sprint_archive`, pass `db:backup`/`db:restore` round-trips, and update `README.md`, `docs/REPO_MAP.md`, `docs/architecture/domain-model.md`, `docs/architecture/data-dictionary.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0006-local-operator-preferences.md`, `docs/operations/database-and-recovery.md`, and `CHANGELOG.md`.

### Measurable Success Criteria

- **SC-001**: 100% of unit and API contract tests pass in Vitest, covering IANA timezone validation/DST formatting, ISO CW Monday invariance, additional clock max-2/dedup rules, default Team precedence (explicit `localStorage` vs. preferred vs. archived/fallback), startup screen fallback, and active operator resolution.
- **SC-002**: Upgrade migration `0006 → 0007` preserves 100% of existing M0/F020 data, and CLI `db:backup` → `db:restore` round-trips 100% of `member_preferences` and `app_metadata` operator binding.
- **SC-003**: Playwright E2E tests verify Profile menu entry, explicit local operator linking (including empty-Member and archived-Member states), Profile autosave + cross-screen identity consistency, Home/Additional clocks in preview + header `TodayWidget`, `Week starts on` live mini-calendar preview, `Open on launch` redirect, `Default team` precedence, and full reload persistence.
- **SC-004**: `/preferences` and the updated `ProfileMenu` match Prototype v3.1 Boards 9 & 9.1 at `1440px` (with documented deviations `D1`–`D7`) and pass visual + `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px`.
- **SC-005**: All repository quality gates (`lint`, `format:check`, `typecheck`, `test:run`, `build`, `test:visual`, `test:e2e`) exit `0`, and all required living docs (`AC15`) are updated.

---

## Edge Cases

- **Zero active Members on fresh DB (`A1`)**: `/preferences` renders an empty state explaining that no active Member profile exists yet, with a direct link to `/settings/organization/arts-and-teams`; Profile menu falls back to generic `"SM"` / `"Scrum Master"` display without crashing or blocking Settings.
- **Linked Member is archived in Settings (`A1`, `Brief §9.5`)**: The archived Member's `member_preferences` row is preserved in the database (never deleted on archive). On next load, `/preferences` detects that `local_operator_member_id` points to an archived Member and prompts the user to select an active Member (or restore the Member in Settings); the Profile menu falls back gracefully without errors.
- **Linked Member is transferred to another Team or edited in Settings (`Brief §9.5`)**: Because `Role`, `Team`, and `Location` are read live from `members` and `member_team_assignments`, and `PreferencesContext` refetches on route change and Profile menu open, **Team details** and the Profile menu subtitle reflect the new Team/Role/Location immediately upon client navigation without requiring a full page reload.
- **Linked Member has no active Team assignment**: **Team details** displays `"Unassigned"` for Team, and Profile menu subtitle displays only the Member's human-readable role.
- **Stale tab or unauthorized operator re-bind**: `PUT /api/preferences/operator` returns `409 CONFLICT` if an active operator is already bound; `PATCH /api/preferences/profile` and `PATCH /api/preferences` require `memberId` and return `409 CONFLICT` if it no longer matches the active operator.
- **Invalid Profile fields on autosave**: Empty/whitespace Display name, empty Initials, Initials exceeding 4 characters, or malformed hex colour are rejected by Zod (`400 VALIDATION_ERROR`) with an inline actionable message; lowercase initials are converted to uppercase; the persisted `members` row remains unchanged and is not misrepresented as saved.
- **Custom Avatar colour contrast**: Any custom hex colour chosen via the native picker automatically selects WCAG `>= 4.5:1` ink (`#FFFFFF` or `#1A1B22`, falling back to `#000000` for mid-tones like `#787878` where neither reaches `4.5:1`) on F021 surfaces (`ProfileSection` `64px` preview and `ProfileMenu` avatars). Other Member displays remain out of F021 scope.
- **Overlapping rapid autosave edits**: Client serializes one in-flight `PATCH` per endpoint and queues the latest merged patch; server reads, merges, validates, and upserts inside one transaction so rapid edits or concurrent clock updates cannot commit out of order or store duplicate zones.
- **Duplicate or invalid IANA time zones**: Selecting a zone already in `home_time_zone` or `additional_time_zones` is prevented in the picker and rejected server-side (`400 VALIDATION_ERROR`); legacy aliases (e.g., `Asia/Calcutta` → `Asia/Kolkata`) normalize consistently; DST transitions automatically update displayed offsets and abbreviations.
- **Browser time zone changes after initialization (`A5`)**: Once `home_time_zone` is persisted, changing the browser/OS time zone does NOT overwrite it.
- **Saved `startup_screen` becomes unavailable (`A2`)**: Launch resolves to `/capacity` (`Capacity planner`) without overwriting `member_preferences.startup_screen`.
- **Saved `default_team_id` is archived or hard-deleted (`A4`)**: Hard delete triggers `ON DELETE SET NULL`; archival is filtered out at read/resolution time so an archived Team never silently becomes active, and **Start-up → Default team** shows no active default (or an inline notice that the previous default is unavailable).
- **Autosave transport/server failure**: Displays an actionable error message and keeps the field flagged as unsaved (or offers retry), never claiming the failed value is saved.

---

## Data Considerations

### 1. Persistence Conventions & Constitution Principle III

- Local PGlite managed by Drizzle ORM via additive migration `0007_preferences.sql` (plus Drizzle journal and snapshot), using standard `auditColumns()`.
- **Constitution Principle III**: F021 touches no `PlanVersion`, `PICommitment`, `SprintCommitment`, or `Actuals` tables, and introduces zero side effects on Sprint schedules, calendar absences/overtime, or capacity calculations.
- **Zero organizational duplication**: `role`, `fte_factor`, `location_id`, and `member_team_assignments` remain exclusively on `members` and `member_team_assignments`.

### 2. Physical Schema

| Conceptual Entity | Table & Key Fields | Key Invariants |
|---|---|---|
| **Local Operator Binding (`app_metadata` — existing)** | Existing `app_metadata` table: `key = 'local_operator_member_id'`, `value = { "memberId": "<uuid>" }`. | Stores at most one active local operator Member ID (`A1`). Never auto-populated without explicit user selection. |
| **Member Identity (`members` — existing, unchanged)** | Reuses `full_name` (Display name), `nickname` (Short name), `initials` (Initials), `avatar_color` (`^#[0-9A-Fa-f]{6}$`). | Edited in place from **Preferences → Profile**; `role`, `location_id`, `fte_factor`, `record_status` are not writable via Preferences endpoints. |
| **Member Preferences (`member_preferences` — new)** | `id`, `member_id` (text, not null, unique FK → `members.id` `ON DELETE CASCADE`), `home_time_zone` (text, not null), `additional_time_zones` (jsonb, not null, default `'[]'::jsonb`), `week_starts_on` (text, not null, default `'monday'`), `startup_screen` (text, not null, default `'capacity'`), `default_team_id` (text, nullable, FK → `teams.id` `ON DELETE SET NULL`), `auditColumns()`. | `CHECK (length(trim(home_time_zone)) > 0)`; `CHECK (jsonb_typeof(additional_time_zones) = 'array' AND jsonb_array_length(additional_time_zones) <= 2)`; `CHECK (week_starts_on IN ('monday', 'sunday'))`; `CHECK (length(trim(startup_screen)) > 0)`. Application/Zod layer enforces valid IANA identifiers, distinctness across `home_time_zone` and `additional_time_zones`, supported `startup_screen` slugs on write (`'capacity' \| 'calendar'`), and active `default_team_id` on write. Archiving a Member preserves its `member_preferences` row; hard-deleting an unreferenced Member cascades cleanly. |
