# Technical Research & Decisions: F020 Settings Consolidation & M0 Alignment

**Feature**: `020-settings-m0-alignment` | **Date**: 2026-12-04 (Review Pass 3)

---

## 1. Pre-Migration Pending-Migration Detection & `skipped_unverified` Precedence

- **Context**: `src/persistence/client.ts` runs `createStartupSnapshotIfNeeded()` **before** `new PGlite(dbDir)` so automatic backups copy a cold cluster. Handoff v3 §12 requires an automatic snapshot if none exists for today's local date OR if a migration is pending.
- **Decision**:
  1. Persist `latestMigrationTag` in `<dbDir>/.azusa-last-healthy.json` after `runMigrations()` completes.
  2. **Precedence**: If an existing cluster (`PG_VERSION` present) has a **missing or invalid** `.azusa-last-healthy.json`, `skipped_unverified` **wins** even if a migration is pending (never snapshot an unverified cluster or prune healthy recovery points).
  3. If `.azusa-last-healthy.json` is valid and `latestMigrationTag` is absent (valid pre-F020 marker) or differs from `meta/_journal.json`'s final tag, `migrationPending = true` and a pre-migration `-auto` snapshot is taken before PGlite opens.
  4. **Local-date extraction**: For new `backup-YYYYMMDD-HHMM-auto` snapshots, parse local `YYYYMMDD` from the directory name; for legacy `backup-*-startup` snapshots (whose filename used UTC), convert `manifest.createdAt` to server-local `YYYYMMDD` so snapshots near UTC midnight are never misclassified. Sort completed snapshots by `manifest.createdAt` descending (not filename, since `-auto` omits seconds).

## 2. Explicit PI-Creation Copy Boundary & Single Team `deduction_mode` (`[OP 2026-12-03]`)

- **Context**: Previously, PIs without `team_category_allocations` rows inherited ART defaults live on `GET`, and `teams.deduction_mode` used `fixed_days | percent`.
- **Decision**:
  - **Explicit PI snapshot copy (`R2`)**: `createPi()` (and `createTeam()` for active non-closed PIs) writes `team_category_allocations` atomically (`INSERT ... ON CONFLICT DO NOTHING`) from `team_category_defaults` falling back to `categories.default_pct`. Migration `0005` backfills missing categories on existing pairs (`ON CONFLICT DO NOTHING`). Zero live inheritance and zero writes on `GET`. Per-PI editing moves to `/capacity`'s `TeamAllocationMatrix` (`R1`).
  - **Single Team `deduction_mode` (`R3`)**: Reuse `teams.deduction_mode` (migrating `fixed_days` → `fixed_hours`) with no per-category `mode` column on `team_overhead_defaults`. Store separate `fixed_hours_value` and `percent_value` columns so switching mode never silently reinterprets stored values or mutates existing `overhead_deductions`. Bulk apply (`POST /api/capacity/overhead-deductions/bulk`) remains the sole path resolving defaults into hours.

## 3. Capacity Engine Post-FTE Reconciliation, `/calendar` Daily Cells & Velocity Window (`A2`, `R4`, `R6`, `R7`)

- **Decision**:
  - `Net Dev Hours = max(0, (Gross − Leave) × FTE − Training − General Work) + Planned Overtime` (used identically by `/capacity` and `/calendar`).
  - F005 `sprint_ceremonies` and `meetings` are covered by General Work: they do not deduct from `/capacity` or `/calendar` daily `Dev h` cells (`availableDayMinutes × FTE / 60 + plannedOvertime / 60`), and `'events_exceed_day'` / `'events_exceed_sprint'` warnings are removed. `/calendar` retains the separate `Overhead` column showing **unscaled** Sprint overhead hours (`sprintOverheadHours`) beside Member `Dev h` and `Team Dev h = Σ Member Dev h` (per-Member clamping, `D9`). Migration `0005` seeds `team_pi_capacity_reviews` **only** for pre-0005 Team × PI pairs with **any** ceremony (including Daily stand-ups) or meeting in their Team-shifted PI window (`computeTeamIterationSchedule`, dismissible via `"Reviewed"` per `D8`; new PIs never get it). (Note: v3 §9.1's Add meeting copy *"shows whose hours it takes"* is out of F020 scope.)
  - `resolveNormalizedVelocity()` wires `teams.velocity_rolling_window` (`1..12`, default `4`, renaming `'rolling_4_sprint'` → `'rolling_window'`) and prefers `seedValue` (`manual_seed`) until `completedSprints.length >= windowSize`, matching Handoff v3 §4 (`R7`).
  - `teams.daily_standup_minutes` (`0..120` in `15`-min steps, aligned with `CreateCeremonySchema`) prefills new recurring Daily stand-up creation on `/calendar` (`0` = no prefill, manual fallback `15` min) (`R7`).

## 4. Overtime Edit Identity & Server-Side `kind` Enforcement (`R5`)

- **Context**: Upserting by `(memberId, date, kind)` where `kind` is re-derived from `date < today` would cause editing a past `planned` overtime row to write/overwrite an `actual` row.
- **Decision**: Add `PATCH /api/calendar/overtime/[id]` and `DELETE /api/calendar/overtime/[id]` so edits always target the exact row by `id` and preserve `memberId` and `kind`. Enforce server-side: `actual => date < today`, new `planned => date >= today`, and `durationMinutes >= 60` (`% 15 === 0`) on writes while keeping SQL `CHECK >= 15` so legacy `< 60` min rows migrate cleanly.

## 5. 47-Icon Kumiko Sync & Stroke-Width Scaling

- Generate `src/ui/icons/kumiko-icons.ts` directly from `azusa-handoff-v3.zip/azusa-handoff/icons/icons.json` (47 icons) and compute `strokeWidth` from `size` in `KumikoIcon.tsx` (`>=16px → 1.75`, `13–15px → 2.2`, `<=12px → 2.6`).
