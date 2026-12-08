# Phase 0 Research: Preferences (F021)

**Feature**: `021-preferences` | **Date**: 2026-12-08

## 1. Existing Member Schema & Avatar Propagation

- **Finding**: `src/persistence/schema/organization.ts` already defines `members` with:
  - `full_name` (`text`, non-empty check)
  - `nickname` (`text`, default `''`)
  - `initials` (`text`, `length(trim(initials)) between 1 and 4`)
  - `avatar_color` (`text`, default `'#2F62C8'`, regex `^#[0-9A-Fa-f]{6}$`)
  - `role`, `location_id`, `fte_factor`, `record_status` (`'active' | 'archived'`)
- **Finding**: `avatarColor` is already rendered in `CalendarTables.tsx`, `DayEntryModal.tsx`, `MemberCapacityTable.tsx`, and `TeamsAndMembersPanel.tsx`. Updating `members.avatar_color`, `full_name`, `nickname`, and `initials` immediately updates all of those views on fetch/reload. Only `ProfileMenu.tsx` currently hardcodes `"SM"` / `"Scrum Master"` / `#1A1B22`.
- **Decision**: Reuse `members` directly for the 4 editable Profile fields; never add a duplicate Person/User table and never allow Preferences to write `role`, `location_id`, `fte_factor`, or `record_status`.

## 2. Local Operator Binding Without Authentication

- **Finding**: `src/persistence/schema/app-metadata.ts` provides a generic `app_metadata (key UNIQUE, value JSONB)` table with `auditColumns()`.
- **Decision (`A1`)**: Store `key = 'local_operator_member_id'` with `{ "memberId": "<uuid>" }`.
  - `GET /api/preferences` remains 100% read-only.
  - `PUT /api/preferences/operator` validates the chosen `memberId` is active, upserts `app_metadata`, and atomically initializes `member_preferences` (`INSERT ... ON CONFLICT (member_id) DO NOTHING`) using the browser-detected IANA time zone (falling back to `UTC`).
  - If `local_operator_member_id` is unset or references an archived/missing Member, `/preferences` renders an explicit active-Member picker (or an empty state linking to `/settings/organization/arts-and-teams` if no active Members exist).

## 3. IANA Time Zones, DST & Multi-Clock `TodayWidget`

- **Finding**: `src/domain/calendar/iso-week.ts` already provides `normalizeTimeZone`, `formatLocalDate`, `computeIsoCalendarWeek`, `resolveTimeZoneAbbreviation`, `formatViewerClock`, and `getTodayWidgetModel` using native `Intl.DateTimeFormat` (no third-party timezone library needed).
- **Finding**: Node.js 22+ and modern browsers support `Intl.supportedValuesOf('timeZone')`, **but** on Node 24.14 it returns legacy IDs (e.g., `Asia/Calcutta` rather than `Asia/Kolkata`) and omits `'UTC'` and `'Europe/Kyiv'`. Because `normalizeTimeZone` in `iso-week.ts` rewrites `Asia/Calcutta → Asia/Kolkata`, raw `supportedValuesOf` would drop stored normalized values and the `'UTC'` fallback from the selector list. Additionally, `resolveTimeZoneAbbreviation` currently falls back to `UTC±HH:MM` offsets for zones outside its `labels` map, which would duplicate the offset in `<Zone> · <Abbrev> · <UTC offset>`.
- **Decision (`A5`)**:
  - Define one authoritative `canonicalizeTimeZone(tz)`: resolve via `new Intl.DateTimeFormat('en-US', { timeZone: tz }).resolvedOptions().timeZone` (so `US/Eastern` → `America/New_York`), then apply the `aliases` map (`aliases[resolved] ?? resolved`, mapping `Asia/Calcutta` → `Asia/Kolkata`, `Etc/UTC` / `Etc/GMT` / `GMT` → `UTC`).
  - Build `getSupportedTimeZones()` on the server as `Intl.supportedValuesOf('timeZone')` → `canonicalizeTimeZone` → deduplicate → add `'UTC'` → sort, and return `supportedTimeZones` in `PreferencesStateResponse` (`GET /api/preferences`). The client picker consumes `state.supportedTimeZones` (plus any currently saved value) rather than building a separate browser-side list, avoiding Node-vs-browser ICU divergence. Server validation accepts a time zone **only** if `canonicalizeTimeZone(value)` is in `getSupportedTimeZones()` (rejecting `+05:30` and `Etc/GMT+5` with `400 VALIDATION_ERROR`, while accepting `GMT` → `'UTC'`). Browser-detected zones outside `getSupportedTimeZones()` fall back to `'UTC'`.
  - Extend the `labels` map (and DST-aware short-name helper for prototype zones such as `Asia/Manila` → `PHT`, `Asia/Kolkata` → `IST`, `America/Chicago` → `CST`/`CDT`, `Europe/Warsaw` → `CET`/`CEST`, `Asia/Tokyo` → `JST`, `Asia/Singapore` → `SGT`, `UTC` → `UTC`). For zones without a named abbreviation, omit the duplicate abbreviation segment so `formatTimeZoneOption` renders `<Zone> · <UTC±HH:MM>` instead of repeating the offset twice.
  - Extend `src/domain/calendar/iso-week.ts` with `getMultiClockTodayModel(date, homeTimeZone, additionalTimeZones, cadenceOverride)` so both the inline Today widget preview and the header `TodayWidget` consume the exact same pure rule: `homeTimeZone` drives `dateText`, `cwText` (Monday-based ISO CW), and the primary orange clock (`#C2650E`), while `additionalTimeZones` (0..2) render alongside in ink (`#1A1B22`).

## 4. `Week starts on` & Live Mini-Calendar Preview

- **Finding**: All existing date inputs in Azusa (`DayEntryModal`, `HolidayManagementView`, `TeamsAndMembersPanel`, `TrainsAndCadencePanel`) use native `<input type="date">`, whose popup week-start follows the OS/browser locale. Team Calendar (`src/domain/calendar/grid.ts`) is a Sprint-start horizontal timeline, and Holiday Management is a 12-month × Location table.
- **Decision (`A3`, `D2`)**:
  - Persist `week_starts_on` (`'monday' | 'sunday'`, default `'monday'`) in `member_preferences` and expose it via `PreferencesContext` for future Azusa-owned calendar/date-picker components.
  - Render a clean, compact `MiniCalendarPreview` directly below the `Monday | Sunday` switch in **Preferences → Time and calendar**, showing a 7-column month grid (`Mon..Sun` or `Sun..Sat`) with Monday-based ISO `CW` numbers on each row (computed via `computeIsoCalendarWeek`) so the distinction between visual week start and ISO CW is immediately visible and testable.
  - Do not replace native `<input type="date">` inputs or modify `src/domain/calendar/grid.ts` in F021.

## 5. `OrganizationContext` Default Team Precedence & Hydration Ordering

- **Finding**: `src/ui/shell/OrganizationContext.tsx` reads `azusa:active-context:v1` from `localStorage`, fetches `/api/organization/context`, calls `reconcileActiveContext(trains, stored, today)`, and writes the reconciled `{ trainId, teamId, piId, iterationId }` back to `localStorage` as soon as `loaded` is `true`.
- **Risk**: Two separate hazards exist: (a) every pre-F021 install and every cold load already writes an automatically chosen `teamId` to `localStorage`, which would masquerade as an explicit pick and block `default_team_id` permanently; (b) if `OrganizationContext` finishes fetching before `PreferencesContext`, it would write its first-Team fallback before `default_team_id` is read.
- **Decision (`A4`)**:
  - Mount `PreferencesContextProvider` as the parent of `OrganizationContextProvider` in `AppShell.tsx`.
  - Mark explicit user picks (`setTeamId`, `setSelection`) with `explicit: true` in `azusa:active-context:v1`; treat entries without `explicit: true` (including all legacy pre-F021 entries) as automatic.
  - Pass `preferredTeamId` (only when `preferences.defaultTeamStatus === 'active'`) into `reconcileActiveContext(trains, stored, today, preferredTeamId)` with precedence: `explicit stored Team → active preferredTeamId → automatic stored Team → first active Team`.
  - Gate `OrganizationContext`'s `localStorage` persistence effect on `loaded && preferencesSettled` (where `preferencesSettled` becomes `true` once `/api/preferences` resolves or fails).
  - Never overwrite a valid explicit `stored.teamId` in `localStorage` when `preferredTeamId` changes.

## 6. Start-Up Screen Redirect & Backward Compatibility

- **Finding**: `src/app/page.tsx` currently renders `PlaceholderScreen` for `Team PI board` (`/`). Existing M0/F020 Playwright tests visit `/` when testing shell navigation and placeholders. Furthermore, if `azusa:launch-handled` were only set on `/`, a user who opened the app on `/capacity` and later clicked `Team PI board` would get unexpectedly redirected.
- **Decision (`A2`, `D1`)**:
  - Supported `startup_screen` values in F021: `'capacity'` (`Capacity planner` → `/capacity`, default) and `'calendar'` (`Team calendar` → `/calendar`).
  - Mount a lightweight client component `StartupRedirect` inside `AppShell.tsx`:
    - On the shell's first mount in a tab (when `sessionStorage.getItem('azusa:launch-handled')` is absent), immediately record `initialPathname` and set `sessionStorage.setItem('azusa:launch-handled', '1')` regardless of route.
    - ONLY when `initialPathname === '/'`, current `pathname` is STILL `'/'` when `PreferencesContext` settles (cancelling if the user navigated away while `/api/preferences` was in flight), AND `status === 'active'`, call `router.replace(state.preferences.resolvedStartupHref)`.
    - When `status !== 'active'` (fresh unlinked DB / existing M0/F020 fixtures) or when the tab started off `/` or navigated away before settlement, never redirect.

## 7. Header Layout Parity on `/preferences`

- **Finding**: `FloatingHeader.tsx` already hides `HeaderContextSelector` and `TodayWidget` when `pathname` is `/settings` or `/settings/*`. Prototype Board 9 (`Preferences.dc.html`) uses the exact same clean header (navigation logo left, Search + ProfileMenu right).
- **Decision**: Extend the `FloatingHeader.tsx` check to hide `HeaderContextSelector` and `TodayWidget` on `/preferences` and `/preferences/*` as well.
