# API Contract: Preferences (F021)

**Base Path**: `/api/preferences`  
**Common Headers**: `Cache-Control: no-store`, `Content-Type: application/json`  
**Error Envelope**: Matches `src/app/api/organization/http.ts`:
- `400 VALIDATION_ERROR` / `404 NOT_FOUND` / `409 CONFLICT`:
```json
{
  "error": {
    "code": "VALIDATION_ERROR | NOT_FOUND | CONFLICT",
    "message": "Human-readable actionable error message",
    "details": [{ "path": ["field"], "message": "Detail" }]
  }
}
```
- `503 DB_UNAVAILABLE` (exact shape returned by `organizationResponse` in `src/app/api/organization/http.ts:84-96`):
```json
{
  "error": {
    "code": "DB_UNAVAILABLE",
    "message": "The organization database is unavailable.",
    "details": [{ "stage": "init | backup | migration | query", "recoveryHint": "..." }]
  }
}
```

---

## Shared Response Shape: `PreferencesStateResponse`

Returned by `GET /api/preferences`, `PUT /api/preferences/operator`, `DELETE /api/preferences/operator`, `PATCH /api/preferences/profile`, and `PATCH /api/preferences`:

```ts
type PreferencesStateResponse = {
  status: 'active' | 'unlinked' | 'archived_or_missing';
  archivedMemberName: string | null; // populated when status === 'archived_or_missing' and row exists as archived
  activeMember: {
    id: string;
    fullName: string;
    nickname: string;
    initials: string;
    avatarColor: string;
    role: 'Admin' | 'RTE' | 'SM' | 'PO' | 'Team member';
  } | null;
  teamDetails: {
    role: string;
    teamId: string | null;
    teamName: string | null;
    trainId: string | null;
    trainName: string | null;
    locationCode: string;
    locationName: string;
  } | null;
  preferences: {
    homeTimeZone: string;
    additionalTimeZones: string[]; // 0..2 unique valid IANA zones distinct from homeTimeZone
    weekStartsOn: 'monday' | 'sunday';
    startupScreen: string; // 'capacity' | 'calendar' (or legacy unknown slug; UI resolves safely via resolveStartupHref)
    resolvedStartupHref: '/capacity' | '/calendar';
    defaultTeamId: string | null;
    defaultTrainId: string | null; // derived from active defaultTeamId, else null
    defaultTeamStatus: 'none' | 'active' | 'unavailable';
  } | null;
  selectableMembers: Array<{
    id: string;
    fullName: string;
    nickname: string;
    initials: string;
    avatarColor: string;
    role: string;
    teamName: string | null;
    trainName: string | null;
  }>;
  supportedTimeZones: string[]; // server-authoritative canonicalized IANA catalog (from getSupportedTimeZones(), includes 'UTC')
};
```

---

## 1. `GET /api/preferences`

Read-only endpoint returning the current local operator binding, linked Member profile & read-only Team details, persisted Preferences, and active selectable Members. **Performs zero database writes.**

- **Query params**: None (extra query params rejected with `400 VALIDATION_ERROR`).
- **Responses**:
  - `200 OK`: `PreferencesStateResponse`
  - `503 Service Unavailable`: `DB_UNAVAILABLE` if local database is unavailable.

---

## 2. `PUT /api/preferences/operator` & `DELETE /api/preferences/operator`

### `PUT /api/preferences/operator`

Explicitly binds the local operator (`app_metadata.key = 'local_operator_member_id'`) to an active Member and initializes their `member_preferences` row if not yet present. Only permitted when no active operator binding currently exists (`status === 'unlinked'` or `status === 'archived_or_missing'`), or as an **idempotent retry** for the already-linked active `memberId` (returning `200 OK` without overwriting existing preferences). Attempting to bind a *different* Member while an active operator is linked returns `409 CONFLICT`.

- **Request Body** (strict Zod object):
  ```json
  {
    "memberId": "uuid",
    "detectedTimeZone": "Asia/Manila"
  }
  ```
  - `memberId`: required valid UUID of an **active** Member.
  - `detectedTimeZone`: optional string (browser `Intl.DateTimeFormat().resolvedOptions().timeZone`); canonicalized via `canonicalizeTimeZone` or `'UTC'` if omitted/invalid. Used **only** when creating a new `member_preferences` row (`ON CONFLICT DO NOTHING`); never overwrites an existing `home_time_zone`.
- **Responses**:
  - `200 OK`: `PreferencesStateResponse` (with `status: 'active'`)
  - `400 VALIDATION_ERROR`: invalid UUID or unknown fields
  - `404 NOT_FOUND`: Member does not exist
  - `409 CONFLICT`: a different active operator is already bound (`A1` — no API-level profile switching), or target Member is archived (`record_status = 'archived'`)
  - `503 Service Unavailable`: `DB_UNAVAILABLE`

### `DELETE /api/preferences/operator`

Identity-link recovery action (`"Not you? Unlink"`, `[OP 2026-12-08]`). Accepts the expected `memberId` to prevent a stale tab from clearing a newer binding. Clears **only** `app_metadata['local_operator_member_id']`. Preserves all `member_preferences` rows and does not modify, archive, or deactivate any Member. Idempotent when already unlinked.

- **Request Body** (strict Zod object):
  ```json
  {
    "memberId": "uuid"
  }
  ```
  - `memberId`: required UUID of the expected currently linked Member.
- **Responses**:
  - `200 OK`: `PreferencesStateResponse` (with `status: 'unlinked'`) — returned when already unlinked OR when `memberId` matches the stored binding and is cleared
  - `400 VALIDATION_ERROR`: missing/invalid `memberId`, unknown fields, or unexpected query parameters
  - `409 CONFLICT`: `app_metadata['local_operator_member_id']` currently points to a *different* Member (stale-tab unlink rejected without clearing the newer binding)
  - `503 Service Unavailable`: `DB_UNAVAILABLE`

---

## 3. `PATCH /api/preferences/profile`

Autosaves editable Profile identity fields directly onto the active linked Member's `members` row inside a single transaction.

- **Request Body** (strict Zod object — `memberId` required + at least one editable field):
  ```json
  {
    "memberId": "uuid",
    "fullName": "Sam Morales",
    "nickname": "Sam",
    "initials": "SM",
    "avatarColor": "#1A1B22"
  }
  ```
  - `memberId`: required UUID of the expected active linked Member (returns `409 CONFLICT` if it does not match the current active binding, preventing stale-tab overwrites).
  - `fullName`: optional non-empty trimmed string (reuses Settings `memberFields.fullName`).
  - `nickname`: optional trimmed string (reuses Settings `memberFields.nickname`).
  - `initials`: optional trimmed string converted to uppercase and validated `1..4` chars **after** uppercasing (so Unicode expansions like `"ßßß"` → `"SSSSSS"` fail with `400 VALIDATION_ERROR`; UI enforces `maxLength=3`).
  - `avatarColor`: optional hex colour matching `^#[0-9A-Fa-f]{6}$` (normalized uppercase).
  - Rejects unknown keys (including `role`, `fteFactor`, `locationId`, `teamId`, `recordStatus`) via `z.strictObject`.
- **Responses**:
  - `200 OK`: `PreferencesStateResponse`
  - `400 VALIDATION_ERROR`: missing/invalid `memberId`, empty `fullName`/`initials`, initials `> 4` chars, invalid hex colour, unknown fields, or no editable fields supplied
  - `409 CONFLICT`: no active linked local operator (`status !== 'active'`), or `memberId` does not match the currently linked active operator
  - `503 Service Unavailable`: `DB_UNAVAILABLE`

---

## 4. `PATCH /api/preferences`

Autosaves personal preference fields onto the active linked Member's `member_preferences` row. Inside a **single transaction**, the server verifies the active linked operator matches `memberId`, reads the current row, merges the patch, validates the merged state, and upserts.

- **Request Body** (strict Zod object — `memberId` required + at least one preference field):
  ```json
  {
    "memberId": "uuid",
    "homeTimeZone": "Asia/Manila",
    "additionalTimeZones": ["Asia/Kolkata", "America/Chicago"],
    "weekStartsOn": "monday",
    "startupScreen": "capacity",
    "defaultTeamId": "team-uuid-or-null"
  }
  ```
  - `memberId`: required UUID of the expected active linked Member (returns `409 CONFLICT` if stale/mismatched).
  - `homeTimeZone`: optional IANA time zone whose `canonicalizeTimeZone(value)` is in `getSupportedTimeZones()` (e.g. `Asia/Calcutta` → `Asia/Kolkata`, `GMT` → `UTC`; offset strings like `+05:30` and `Etc/GMT+5` are rejected with `400 VALIDATION_ERROR`).
  - `additionalTimeZones`: optional array of `0..2` unique time zones whose `canonicalizeTimeZone(value)` is in `getSupportedTimeZones()`.
  - **Duplicate-zone rule**: Server returns `400 VALIDATION_ERROR` whenever the merged `(homeTimeZone, additionalTimeZones)` contains any duplicate zone; the UI picker also prevents selecting a duplicate zone.
  - `weekStartsOn`: optional `'monday' | 'sunday'`.
  - `startupScreen`: optional `'capacity' | 'calendar'` (rejects placeholder/unsupported destinations with `400 VALIDATION_ERROR`).
  - `defaultTeamId`: optional valid UUID of an **active** Team, or `null` to clear.
- **Responses**:
  - `200 OK`: `PreferencesStateResponse`
  - `400 VALIDATION_ERROR`: missing/invalid `memberId`, invalid IANA zone, `> 2` additional clocks, duplicate zone in merged row, unsupported `startupScreen`, no preference fields supplied, or unknown fields
  - `404 NOT_FOUND`: `defaultTeamId` does not exist
  - `409 CONFLICT`: no active linked local operator, `memberId` does not match the currently linked active operator, or `defaultTeamId` references an archived Team
  - `503 Service Unavailable`: `DB_UNAVAILABLE`
