# ADR 0009 — Work Item Management

**Status** — Accepted in F007 / 0.10.0

The [F007 brief](../../features/007-work-item-management.md) and [approved clarifications and deviations](../../../specs/007-work-item-management/spec.md) establish the work-item foundation for backlog, commitment, and execution features. The [v4.0 handoff](../../handoffs/azusa-handoff-v4.0.zip) defines the visual and interaction baseline.

| Decision | Adopted behavior |
| --- | --- |
| A1 / D1 | An internal UUID identifies each row. Creation allocates an immutable, type-neutral `WI-N` from one global counter in the same transaction. Move, conversion, and deletion preserve sequence progression. Restoring a backup resumes from the counter stored in that snapshot. |
| A2 | The shared library has ten canonical states. Each ART receives read-only Delivery and Bug workflows. Development categories reference the appropriate workflow. Transitions log State IDs and the local operator. Removed uses a flag, reason, and nullable State reference. Verification is done-type, Parked is waiting-type, and Blocked is a separate flag. F014 owns workflow configuration. |
| A3 / D6 | A same-ART Team move retains Project and Category and clears incompatible Feature, Owner, Milestone, and PI/Sprint assignments. A cross-ART move requires an active destination Project and compatible development Category. The transaction preserves identity and work-item history, maps the state where applicable, and appends a Team change. Removed items retain their removal details. Task reassignment belongs to F013. |
| A4 / D4 | Projects & features supplies contextual create and lookup links. `/work-items` provides search and filters, rows share the detail modal, and `/work-items/[id]` is the canonical full page. Primary navigation is unchanged. F008 owns Team Backlog and rank management. |
| A5 / D5 | Ordinary Full ↔ Light recategorization preserves hidden Story statement and DoR values. First-time Full Story DoR items can come from the Team template. Explicit Story ↔ Bug conversion validates the preview against the current item, writes dropped values to an immutable History snapshot, clears incompatible fields, and loads applicable target templates. Restore a Removed item before converting it. |
| D2 / D3 | Round 1 F008 UAT replaces omission with disabled Follow. Tasks, Dependencies, and Commitment trail use read-only unavailable states until their owning features ship. |
| D7 / D8 | Duplicate offers applicable content, checklist, Tag, and related-link options. Copied DoR/DoD entries start at Not done. Creation Step 1 lists active development categories only. |

## Deletion and recovery

Current work items protect their Project, Feature, and organizational parents. A Project's bulk Feature move reconciles affected work items within the same transaction. Historical Team changes keep restrictive references to their ARTs, Teams, and Projects. Cleared Features are recorded by key and name so former Feature references remain readable after deletion.

Permanent deletion is a confirmed mistake-correction action. The lifecycle service exposes a commitment check that rejects Delete and Duplicate Undo if the item appears in an authoritative PI or Sprint commitment. The commitment features will supply that lookup. Undo also requires duplicate provenance and an untouched mutation version. Permanent deletion removes owned child rows, clears surviving optional links to the deleted item, and keeps the global counter.

Migration [0009](../../../src/persistence/migrations/0009_work_item_management.sql) adds work-item tables and backfills workflows on existing development categories. Physical backup and restore carry these rows alongside the F006 registry. The [data dictionary](../data-dictionary.md#f007-work-item-management) records storage and constraints.
