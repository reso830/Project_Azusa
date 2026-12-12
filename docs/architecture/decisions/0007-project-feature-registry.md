# ADR 0007 — Project & Feature Registry

**Date** 2026-12-11

**Amended** 2026-12-12 by [design handoff v3.2](../../handoffs/azusa-handoff-v3.2.zip).

**Status** Accepted for implementation. Operator UAT is tracked in the [F006 tasks](../../../specs/006-project-feature-registry/tasks.md).

## Context

Operators need a lightweight register for Projects that span Teams and PIs and Features with one owning Team and PI. Future work items need stable Feature references, and operators need to see how estimates changed.

## Decision

- **A1. Feature keys.** Use stable Feature IDs and editable, case-insensitively unique keys within each ART. A transactional per-ART counter advances automatic `F-<n>` keys, skips keys already taken, and survives Feature deletion. Its `train_id` foreign key uses `ON DELETE CASCADE` so the sequence does not block deletion of an otherwise empty ART.
- **A2. High-Level Estimate (v3.2 §1.1).** Append audited revisions in days, weeks, or SP. Allow editing only the latest revision so corrections can retain its revision number and creation audit fields. Appending a revision makes the previous one read-only. The highest revision is the Current High-Level Estimate, independent of planned, committed, and actual SP.
- **A3. Permanent deletion (v3.2 §1.3).** Confirm deletion and block it while a Project has Features. Offer to move all of its Features to another Project in the same active ART in one transaction so the source can then be deleted. The move preserves keys, owners, PIs, and estimates. Deleting an unreferenced Feature cascades to its revisions and preserves the ART key counter.
- **A4. Colours (v3.2 §1.2).** Store Feature tokens from the shared 16-colour palette. Derive the 16 Project presets from its swatch values so both pickers stay in sync. Projects can also use a custom six-digit hex colour.
- **A5. ART scope.** Place `/projects` under PI with the dedicated Kumiko `projects` icon, which supersedes `legend` for this destination. The header ART switcher starts with the global Team's ART or the first active ART and keeps subsequent selections local to the registry.
- **Visual fidelity.** Use Board 4f for the responsive workspace and Board 4f.1 for the dialogs. The empty-PI state links to **Settings › Iterations** (D1), the existing route for PI setup.

## Consequences

The [registry service](../../../src/application/registry/) owns transactions and same-ART validation. [Migration 0008](../../../src/persistence/migrations/0008_project_feature_registry.sql) adds the four tables and their constraints. See the [F006 specification](../../../specs/006-project-feature-registry/spec.md) for the full contract.
