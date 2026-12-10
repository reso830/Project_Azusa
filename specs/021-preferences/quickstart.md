# Quickstart & Verification Guide: Preferences (F021)

**Feature**: `021-preferences` | **Branch**: `021-preferences`

## 1. Local Development Setup

```powershell
# Run migrations (applies 0007_preferences.sql)
npm run db:migrate

# Start local dev server (127.0.0.1:3000)
npm run dev
```

## 2. Manual Smoke Walkthrough (Matches Spec US1–US5)

1. **Empty / Unlinked State (US1)**:
   - Open the Profile menu (top-right avatar) → verify `Preferences` is clickable (not disabled) and `Sign out` remains disabled with `"Available when Azusa supports multiple users"`.
   - Click `Preferences` → lands on `/preferences/profile`.
   - If no active Members exist, verify the empty state links to **Settings → ARTs and teams**.
   - Create an active Member in Settings, return to `/preferences`, verify Azusa did not auto-bind, select the Member explicitly, and reload to confirm persistence.
2. **Profile & Identity Consistency (US2)**:
   - Edit **Display name**, **Short name**, **Initials**, and pick a preset rounded-square swatch and custom colour.
   - Verify the `64px` live avatar preview and Profile menu update immediately without a Save button.
   - Reload and check `/capacity`, `/calendar`, and `/settings/organization/arts-and-teams` to verify consistent identity and avatar colour.
   - Confirm **Team details** (`Role`, `Team · ART`, `Location`) are read-only with a working link to **Settings → ARTs and teams**.
3. **Time and Calendar (US3)**:
   - Navigate to **Time and calendar**; verify `home_time_zone` initialized to your browser/OS IANA zone.
   - Search by city, region, or UTC offset in the east-first dropdowns. Change Home Time Zone and add 2 Additional Clocks → verify `+ Add clock` disables at 2, verify live Today widget preview shows primary clock in orange (`#A65307`) and additional clocks in ink (`#1A1B22`), then navigate to `/capacity` and verify the header `TodayWidget` matches.
   - Toggle **Week starts on** (`Monday` ↔ `Sunday`) → reload to verify the saved selection and confirm the Today widget and Sprint timeline keep Monday-based ISO `CW` labels.
4. **Start-Up & Default Team Precedence (US4)**:
   - Navigate to **Start-up**; verify **Open on launch** lists only `Capacity planner` (default) and `Team calendar`.
   - Select `Team calendar`, open `/` in a new tab (note: `sessionStorage` is per tab, so each new tab opened at `/` redirects once; the `Team PI board` placeholder may flash briefly before the client redirect completes), and verify launch redirects to `/calendar`, while clicking `Team PI board` in the nav menu still opens `/`. Also open a new tab directly at `/capacity`, click `Team PI board`, and verify it is NOT redirected.
   - Choose a **Default team** (changing ART auto-selects its first active Team and autosaves; `"No default team"` clears it). With a pre-existing automatic (unflagged / legacy) `azusa:active-context:v1` entry in `localStorage` — without clearing `localStorage` — reload `/capacity` and verify the Default team takes precedence. Explicitly switch Teams in the header (`explicit: true`), change Default team in Preferences, and verify the explicit `localStorage` Team is preserved.
5. **Backup & Isolated Restore Round-Trip (US5)**:
   ```powershell
   # Take a verified manual backup (with Azusa stopped)
   npm run db:backup

   # Restore into a fresh sibling directory using scripts/db/restore.ts flags (--from / --to)
   npm run db:restore -- --from <backup-dir> --to <fresh-sibling-dir>
   $env:AZUSA_DB_DIR = "<fresh-sibling-dir>"; npm run db:migrate
   # Start against <fresh-sibling-dir> and confirm GET /api/health is healthy and GET /api/preferences returns the linked operator & saved Preferences
   ```

## 3. Automated Verification Gates

```powershell
npm run lint
npm run format:check
npm run typecheck
npm run test:run
npm run build
npm run test:visual
npm run test:e2e
```
