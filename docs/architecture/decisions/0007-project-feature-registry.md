# ADR 0007 — Project & Feature Registry

**Date** 2026-12-11

**Status** Accepted for implementation. Operator UAT is tracked in the [F006 tasks](../../../specs/006-project-feature-registry/tasks.md).

## Context

Operators need a lightweight register for Projects that span Teams and PIs and Features with one owning Team and PI. Future work items need stable Feature references, and operators need to see how estimates changed.

## Decision

- **A1. Feature keys.** Use stable Feature IDs and editable, case-insensitively unique keys within each ART. A transactional per-ART counter advances automatic `F-<n>` keys, skips keys already taken, and survives Feature deletion. Its `train_id` foreign key uses `ON DELETE CASCADE` so the sequence does not block deletion of an otherwise empty ART.
- **A2. High-Level Estimate.** Append audited revisions in days, weeks, or SP and derive the Current High-Level Estimate from the latest revision. Keep Estimate History separate from planned, committed, and actual SP.
- **A3. Permanent deletion.** Confirm deletion in the registry. Block deletion of a Project that has Features and protect upstream records with registry references. Feature deletion cascades to its revisions. F006 provides permanent deletion only.
- **A4. Feature colours.** Store a token from the shared 16-colour palette. Keep the eight v3.1 handoff pastels unchanged and add the eight approved extensions. Projects use six-digit hex colours.
- **A5. ART scope.** Place `/projects` under PI and reuse the canonical `legend` Kumiko icon because the 47-icon set has no dedicated Project icon. Start with the global Team's ART, with a first-active fallback, then keep selection local to the registry.

## Consequences

The [registry service](../../../src/application/registry/) owns transactions and same-ART validation. [Migration 0008](../../../src/persistence/migrations/0008_project_feature_registry.sql) adds the four tables and their constraints. See the [F006 specification](../../../specs/006-project-feature-registry/spec.md) for the full contract.
