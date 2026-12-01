# ADR 0005 — Team Calendar and availability

**Date** 2026-11-30

**Status** Accepted for implementation. Operator UAT is tracked in [Phase 07](../../../specs/005-team-calendar-availability/tasks.md).

## Context

Team Calendar records dated availability and events. It must reconcile with Capacity Planner for members on shifted Sprints or dated Team assignments and keep local holiday edits through refresh.

## Decision

- **Sprint events (A1).** Store one optional recurring Daily stand-up per Team and Iteration using `is_recurring_daily = true` and a null date. Other ceremonies take place on a specified date. Meetings are dated and cover the whole Team or named attendees. Ceremonies and meetings use durations without a time-of-day field.
- **Capacity (A2, A3, R3).** Deduct stored overhead from available working time before scaling by FTE. Deduct applicable ceremony and attended meeting minutes as clock time after FTE. Cap event minutes at each day's post-FTE availability and clamp Sprint capacity after applying those deductions. Add overtime after that clamp. Team Calendar keeps a separate post-FTE Sprint-level reconciliation column for `OverheadDeduction`. The shared engine feeds the Capacity Planner breakdown with event and overtime rows and distinct `over_deducted`, `events_exceed_day`, and `events_exceed_sprint` warnings. With no ceremonies, meetings, or overtime, `/capacity` numbers stay unchanged at upgrade. Applicable ceremonies and meetings reduce development days and can lower forecast SP once logged.
- **Overtime and absence lifecycle (A3, R1, R5, R9).** Use a dedicated `planned_overtime` row per Member and date, with integer minutes in 15-minute increments. The operator approved departing from Brief §2.9 on 2026-11-29. Preserve legacy `absences.extra_hours` values and reject new non-null values. Overtime can coexist with leave or fall in an inter-Iteration gap, with advisory warnings. Member-level writes reject archived Members. Active absence edits require a dated weekday assignment and pass overlap checks. Cancellation can be repeated and can update its note without changing other fields. Archived Team/PI calendar views are read-only.
- **Holiday identity and operations (A4, R2, R8).** Store a manual replacement's original library key in `overrides_library_key` and explicit removals in `holiday_suppressions`. Load rows by effective or referenced original date, then resolve before filtering to assigned dates. This removes the original deduction when an override moves a holiday outside the window. Refresh rebuilds library rows while preserving company and manual rows and suppressions. Restore removes the suppression and reports if the library holiday is missing or still covered by an override. The Calendar Holidays card links to provisional, decoupled Holiday Management pending Prototype v3. Its ART selector scopes the view while records stay shared by Location.
- **Sprint windows (R4, R7, R8).** Use a contiguous calendar window from the Team's scheduled start through the trailing Sunday for a Friday finish, clipped before the next Iteration when needed. Both views load dated assignments and overtime across it. Compute ISO week spans from rendered dates and compact layout from scheduled weekdays. For each Location and date, attribute the FTE-weighted effective holiday loss once to the primary holiday, using the largest portion and then source, name, and ID order. Direct Iteration date edits guard dated ceremonies in every affected Iteration. Team offset changes guard current and future Iterations.
- **Interactions and fidelity (A5, R6, R9, D1–D6).** Member-day clicks open an editor with explicit cancellation and access to coexisting entries. The Key and marker colours come from the AbsenceType catalog, and portion and `affects_capacity` govern deductions. The shared grid adds the overhead column and live commitment indicators pending F012/F013. Holiday Management uses the provisional placement above. Milestone headers use `#D00000` for AA contrast with white text and take precedence over ceremony tint.

## Alternatives considered

- Storing overtime in absence rows would couple overtime to absence lifecycle and make coexistence and minute-based reconciliation harder.
- Rewriting generated holiday rows during edits would lose the stable identity needed to preserve overrides and suppressions on refresh.
- Duplicating capacity rules in the grid would let Calendar and Capacity Planner disagree for the same Sprint.

## Consequences

Migration `0004_team_calendar_availability.sql` adds the operational calendar tables and holiday override column. F005 reuses dated assignments and calculates a live view. F012 and F013 own persisted commitment snapshots. The [F005 specification](../../../specs/005-team-calendar-availability/spec.md) records operator decisions, and the [API contract](../../../specs/005-team-calendar-availability/contracts/api.md) defines the read and write shapes.
