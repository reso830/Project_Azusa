# Developer Quickstart: F020 Settings Consolidation & M0 Alignment

## Prerequisites
- Branch: `020-settings-m0-alignment`
- Node.js 22.12+ / 24.x, npm
- Zero new npm dependencies required.

## Authoritative Inputs
- Feature Brief: `docs/features/020-settings-m0-alignment.md`
- Feature Spec: `specs/020-settings-m0-alignment/spec.md`
- Implementation Plan: `specs/020-settings-m0-alignment/plan.md`
- Data Model: `specs/020-settings-m0-alignment/data-model.md`
- API Contracts: `specs/020-settings-m0-alignment/contracts/api.md`
- Design Handoff: `docs/handoffs/azusa-handoff-v3.zip` (`AZUSA_HANDOFF_UPDATE_v3.md`, `prototype/Settings*.dc.html`, `CapacityDialogs.dc.html`, `Capacity.dc.html`, `PreferencesDialogs.dc.html`, `Icons.dc.html`, `icons/icons.json`, `screenshots/`)

## Recommended Implementation Order
1. **Persistence & Migration (`0005_settings_m0_alignment.sql`)**: Schema extensions (`teams`, `team_category_defaults`, `team_overhead_defaults`, `planned_overtime.kind`), conditional `#5C7A1F → #00B0F0` Training update, Drizzle journal/snapshot, `APP_VERSION = '0.6.0'`, and `backup.ts`/`client.ts`/`migrate.ts` daily/pre-migration automatic backup alignment.
2. **Domain & Capacity Engine**: Post-FTE capacity formula (`A2`), `expandMultiDayAbsenceRange()` (`A4`), Settings nav & Team-default schemas, updated golden & unit tests.
3. **Application Services & API Routes**: `team-defaults-service.ts`, `backup-data-service.ts`, updated `calendar-service.ts` & `capacity-service.ts`, and `/api/about`, `/api/settings/*`, `/api/calendar/*` routes + integration tests.
4. **Icons, Shell & Settings UI**: 47-icon Kumiko sync + stroke scaling, v3 `ProfileMenu` + `AboutDialog`, `SettingsShell` + all 6 active Settings sections + disabled future sections (`A1`), and `/organization` + `/calendar/holidays` redirects.
5. **Capacity & Calendar UI Alignment**: Reusable `DayEntryModal` (Board 3.1) wired into `/calendar` and `/capacity` (`+ Day off`), v3 Normalized Velocity override tile (`✎` / `↺` / amber) and post-FTE `BreakdownPopover` on `/capacity`.
6. **Verification & Living Docs**: Full quality gates (`lint`, `format:check`, `typecheck`, `test:run`, `build`, `test:visual`, `test:e2e`), Browser Smoke Test across `1440px` / `1024px` / `768px`, and documentation + ADR `0004` / `0005` updates.

## Verification Commands
```powershell
npm run lint
npm run format:check
npm run typecheck
npm run test:run
npm run build
npm run test:visual
npm run test:e2e
```
*(Run Playwright visual and E2E suites sequentially — they share port 3100 and `.azusa/test-playwright/`.)*
