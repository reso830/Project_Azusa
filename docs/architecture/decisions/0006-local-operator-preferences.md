# ADR 0006 — Local operator preferences

**Date** 2026-12-09

**Status** Accepted for implementation. Operator UAT is tracked in the [F021 tasks](../../../specs/021-preferences/tasks.md).

## Context

The local installation needs a stable owner for personal settings, independent of the Team currently selected in the shell. People already have Member records. Using that record keeps identity consistent across the profile menu, boards, and Settings and avoids introducing an account or sign-in system.

## Decision

- **A1. Local operator.** Store the explicitly selected active Member’s ID under `app_metadata.local_operator_member_id`. Require selection again if the Member is archived or missing. Unlink clears only the binding and preserves Member data and preferences. A stale request cannot change another Member’s binding.
- **A2. Launch.** Apply the saved screen only on the first visit when a tab opens at `/`. Offer Capacity Planner and Team Calendar. Unsupported stored values fall back to Capacity Planner and remain stored for future resolution.
- **A3. Week start.** The Monday or Sunday setting is saved for future calendar layouts and date pickers. The operator removed the mini-calendar preview during UAT. ISO week numbers stay Monday-based. The Sprint timeline and native date controls keep their existing rules.
- **A4. Team.** Store the optional Team ID and derive its ART. Resolve valid explicit Team choice first, then an active default, then an automatic stored Team, then the existing first-active fallback. An archived Team or ART is ineligible.
- **A5. Clocks.** Persist the detected IANA home zone on first link, with `UTC` as fallback. The saved zone drives the date, ISO week, primary clock, and automatic PI and Sprint selection. Each of the two optional additional clocks uses its own zone.

## Consequences

Migration `0007_preferences.sql` adds `member_preferences` with one row per Member. Profile edits continue writing the existing Member identity fields. The local binding and preferences are included in database backups. See the [F021 specification](../../../specs/021-preferences/spec.md) for the interaction and validation rules.
