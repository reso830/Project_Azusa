# ADR 0005 — Team Calendar and availability

**Date** 2026-11-30

**Status** Accepted for implementation. Operator UAT is tracked in [Phase 07](../../../specs/005-team-calendar-availability/tasks.md).

## Context

Team Calendar records dated availability and events. It must reconcile with Capacity Planner for members on shifted Sprints or dated Team assignments and keep local holiday edits through refresh.

## Decision

- **Sprint events (A1).** Store one optional recurring Daily stand-up per Team and Iteration using `is_recurring_daily = true` and a null date. Other ceremonies take place on a specified date. Meetings are dated and cover the whole Team or named attendees. Ceremonies and meetings use durations without a time-of-day field.
- **Capacity (F020 R4, R6).** F020 supersedes the original F005 formula. Apply FTE to time available after holidays and leave. Deduct unscaled Sprint overhead, clamp per Member, then add planned overtime. The daily cells show post-FTE available hours plus planned overtime. A separate Sprint column shows overhead, and the Team Sprint total sums the Member results. Ceremonies and meetings stay visible without deducting development hours. `over_deducted` identifies overhead above post-FTE availability. The accepted upgrade recalculation is described in [ADR 0004](0004-capacity-engine-and-planner.md).
- **Overtime and absence lifecycle (A3, R1, R5, R9).** Use one `planned_overtime` row per Member, date, and `kind`. Planned and actual rows can coexist. Actual overtime is recorded for past dates and has zero capacity impact. New planned overtime is dated today or later. Edit by row ID and preserve the Member and kind. A date change follows the kind's date rule. New and changed durations use 60–1440 minutes in 15-minute increments. Legacy short rows support note-only edits. The operator approved departing from Brief §2.9 on 2026-11-29. Preserve legacy `absences.extra_hours` values and reject new non-null values. Overtime can coexist with leave or fall in an inter-Iteration gap, with advisory warnings. Member-level writes reject archived Members. Active absence edits require a dated weekday assignment and pass overlap checks. Cancellation can be repeated and can update its note without changing other fields. Archived Team/PI calendar views are read-only.
- **Holiday identity and operations (A4, R2, R8).** Store a manual replacement's original library key in `overrides_library_key` and explicit removals in `holiday_suppressions`. Load rows by effective or referenced original date, then resolve before filtering to assigned dates. This removes the original deduction when an override moves a holiday outside the window. Refresh rebuilds library rows while preserving company and manual rows and suppressions. Restore removes the suppression and reports if the library holiday is missing or still covered by an override. The Calendar Holidays card links to **Settings → Locations and holidays**. The old `/calendar/holidays` route redirects there. Its ART selector scopes the view while records stay shared by Location.
- **Sprint windows (R4, R7, R8).** Use a contiguous calendar window from the Team's scheduled start through the trailing Sunday for a Friday finish, clipped before the next Iteration when needed. Both views load dated assignments and overtime across it. Compute ISO week spans from rendered dates and compact layout from scheduled weekdays. For each Location and date, attribute the FTE-weighted effective holiday loss once to the primary holiday, using the largest portion and then source, name, and ID order. Direct Iteration date edits guard dated ceremonies in every affected Iteration. Team offset changes guard current and future Iterations.
- **Interactions and fidelity (A5, R6, R9, D1–D6).** Member-day clicks open the shared Day Entry dialog. A multi-day leave add skips weekends and full-day Location holidays and rejects an overlapping range atomically. Each persisted day is edited, cancelled, or deleted individually. Notes are visible to the Team. The Key and marker colours come from the AbsenceType catalog, and portion and `affects_capacity` govern deductions. The shared grid adds the overhead column and live commitment indicators pending F012/F013. Milestone headers use `#D00000` for AA contrast with white text and take precedence over ceremony tint.

## Alternatives considered

- Storing overtime in absence rows would couple overtime to absence lifecycle and make coexistence and minute-based reconciliation harder.
- Rewriting generated holiday rows during edits would lose the stable identity needed to preserve overrides and suppressions on refresh.
- Duplicating capacity rules in the grid would let Calendar and Capacity Planner disagree for the same Sprint.

## Consequences

Migration `0004_team_calendar_availability.sql` adds the operational calendar tables and holiday override column. F005 reuses dated assignments and calculates a live view. F020 migration `0005` adds the overtime kind and retains existing entries as planned. The [F020 specification](../../../specs/020-settings-m0-alignment/spec.md) and [F020 API contract](../../../specs/020-settings-m0-alignment/contracts/api.md) describe current behavior. F012 and F013 own persisted commitment snapshots. The [F005 specification](../../../specs/005-team-calendar-availability/spec.md) records operator decisions, and the [API contract](../../../specs/005-team-calendar-availability/contracts/api.md) defines the read and write shapes.
