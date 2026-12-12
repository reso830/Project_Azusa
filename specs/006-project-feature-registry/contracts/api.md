# HTTP API Contracts: Project & Feature Registry (F006)

**Feature**: `006-project-feature-registry` | **Date**: 2026-12-11  
All endpoints return `Cache-Control: no-store`, validate strict JSON payloads/queries with Zod, resolve audit actor server-side (`AZUSA_ACTOR_ID` → `local:sm`; never writable from HTTP bodies), and use the standard error envelope:

```json
{
  "error": {
    "code": "VALIDATION_ERROR | NOT_FOUND | CONFLICT | DB_UNAVAILABLE | INTERNAL_ERROR",
    "message": "Human-readable explanation",
    "details": []
  }
}
```

---

## 1. `GET /api/registry`

Read-only ART-scoped registry snapshot for `/projects`.

- **Query parameters**:
  - `trainId` *(optional UUID)* — ART to load. If omitted, selects the first active ART (or returns an empty state when no active ARTs exist).
  - Unknown or duplicate query parameters → `400 VALIDATION_ERROR`.
- **Responses**:
  - `200 OK`:
    ```json
    {
      "trains": [
        { "id": "<uuid>", "name": "Payments ART", "recordStatus": "active" }
      ],
      "selectedTrainId": "<uuid | null>",
      "nextFeatureKey": "F-17",
      "teams": [
        { "id": "<uuid>", "name": "Team Palawan", "recordStatus": "active" }
      ],
      "pis": [
        {
          "id": "<uuid>",
          "name": "PI 2027.1",
          "startDate": "2027-01-04",
          "endDate": "2027-03-19",
          "lifecycleStatus": "planning",
          "recordStatus": "active"
        }
      ],
      "projects": [
        {
          "id": "<uuid>",
          "trainId": "<uuid>",
          "name": "Saved Payments",
          "description": "Long-lived container for stored payment methods",
          "color": "#2F62C8",
          "featureCount": 2,
          "participatingTeams": [
            { "id": "<uuid>", "name": "Team Palawan", "recordStatus": "active" }
          ],
          "createdAt": "2026-12-11T09:00:00.000Z",
          "updatedAt": "2026-12-11T09:00:00.000Z",
          "createdBy": "local:sm",
          "updatedBy": "local:sm"
        }
      ],
      "features": [
        {
          "id": "<uuid>",
          "trainId": "<uuid>",
          "projectId": "<uuid>",
          "projectName": "Saved Payments",
          "projectColor": "#2F62C8",
          "owningTeamId": "<uuid>",
          "owningTeamName": "Team Palawan",
          "owningTeamStatus": "active",
          "piId": "<uuid>",
          "piName": "PI 2027.1",
          "piStatus": "active",
          "featureKey": "F-1",
          "name": "Saved cards",
          "description": "Allow shoppers to pay with a saved card",
          "targetDate": "2027-02-26",
          "colorToken": "sky",
          "currentEstimate": {
            "id": "<uuid>",
            "revisionNumber": 2,
            "estimateValue": 4.5,
            "estimateUnit": "weeks",
            "note": "Added tokenization scope",
            "createdAt": "2026-12-11T09:30:00.000Z",
            "createdBy": "local:sm",
            "editedAt": null,
            "editedBy": null
          },
          "estimateRevisionCount": 2,
          "createdAt": "2026-12-11T09:05:00.000Z",
          "updatedAt": "2026-12-11T09:30:00.000Z",
          "createdBy": "local:sm",
          "updatedBy": "local:sm"
        }
      ]
    }
    ```
    *Notes*: `nextFeatureKey` is a read-only preview of the next unused automatic `F-<n>` key for `selectedTrainId` (computed without incrementing `feature_key_sequences`, or `null` when `selectedTrainId` is `null`), used as the New feature modal's `"Next: F-<n>"` placeholder (v3.2 §4.2). `teams` and `pis` include all active records in `selectedTrainId`, plus any archived Team/PI still referenced by an existing Feature in `selectedTrainId` (with `recordStatus: 'archived'`) so UI rows display accurate names and `(Archived)` badges while create/edit selectors filter to `recordStatus === 'active'`. `editedAt` and `editedBy` on each estimate revision are `null` when `updated_at` equals `created_at`, and populated from `updated_at`/`updated_by` once edited (v3.2 §1.1).
  - `400 VALIDATION_ERROR`: malformed `trainId`.
  - `404 NOT_FOUND`: explicit `trainId` does not exist.
  - `409 CONFLICT`: explicit `trainId` refers to an archived ART (`requireActive`; browsing archived ARTs on `/projects` is out of scope for F006, and all writes under an archived ART also return `409 CONFLICT`).
  - `503 DB_UNAVAILABLE`: database unavailable.

---

## 2. `POST /api/registry/projects`

Create a new Project under an active ART.

- **Request Body** (strict JSON):
  ```json
  {
    "trainId": "<uuid>",
    "name": "Saved Payments",
    "description": "Optional scope description",
    "color": "#2F62C8"
  }
  ```
  - `trainId`: required UUID of an existing **active** ART.
  - `name`: required trimmed nonblank string (1–120 chars), case-insensitively unique within `trainId`.
  - `description`: optional nullable string (trimmed; blank normalized to `null`, max 2000 chars).
  - `color`: required 6-digit hex (`^#[0-9A-Fa-f]{6}$`).
- **Responses**:
  - `201 Created`: `{ "project": { ... } }` (same shape as item in `GET /api/registry`).
  - `400 VALIDATION_ERROR`: missing/invalid fields.
  - `404 NOT_FOUND`: ART not found.
  - `409 CONFLICT`: ART is archived (`requireActive`) or Project name already exists (case-insensitive) in that ART.

---

## 3. `PATCH /api/registry/projects/[id]`

Edit an existing Project's `name`, `description`, or `color`. `trainId` is immutable in F006 (rejected as unknown field by strict Zod schema).

- **Request Body** (strict JSON, at least one field):
  ```json
  {
    "name": "Saved Payments v2",
    "description": "Updated description",
    "color": "#2E8B57"
  }
  ```
- **Responses**:
  - `200 OK`: `{ "project": { ... } }`.
  - `400 VALIDATION_ERROR`: invalid UUID, empty patch, unknown fields (e.g. `trainId`), or invalid field values.
  - `404 NOT_FOUND`: Project not found.
  - `409 CONFLICT`: parent ART is archived (`requireActive`) or duplicate Project name in the same ART.

---

## 4. `DELETE /api/registry/projects/[id]`

Permanently delete an unreferenced Project (must have zero Features).

- **Responses**:
  - `200 OK`: `{ "deletedId": "<uuid>" }`.
  - `400 VALIDATION_ERROR`: invalid UUID or unexpected query params.
  - `404 NOT_FOUND`: Project not found.
  - `409 CONFLICT`: parent ART is archived (`requireActive`), or Project still contains one or more Features (or future dependent records).

---

## 4a. `POST /api/registry/projects/[id]/move-features` *(v3.2 §1.3)*

Move all Features belonging to a Project into another active Project in the **same ART** in a single transaction (so the source Project becomes empty and eligible for deletion). Updates only `features.project_id`, `updated_at`, and `updated_by`; Feature keys, owning Teams, PIs, and Estimate History remain untouched.

- **Request Body** (strict JSON):
  ```json
  {
    "targetProjectId": "<uuid>"
  }
  ```
- **Responses**:
  - `200 OK`: `{ "moved": 5, "project": { ...sourceProject, "featureCount": 0 }, "target": { ...targetProject } }`.
  - `400 VALIDATION_ERROR`: `targetProjectId` equals source `id`, cross-ART target Project, or invalid UUID.
  - `404 NOT_FOUND`: source or target Project not found.
  - `409 CONFLICT`: parent ART is archived (`requireActive`).

---

## 5. `POST /api/registry/features`

Create a new Feature under a Project with automatic (`F-1`, `F-2`, …) or manually overridden key, and optional initial High-Level Estimate (`Revision 1`).

- **Request Body** (strict JSON):
  ```json
  {
    "projectId": "<uuid>",
    "owningTeamId": "<uuid>",
    "piId": "<uuid>",
    "featureKey": "F-112",
    "name": "Saved cards",
    "description": "Optional deliverable explanation",
    "targetDate": "2027-02-26",
    "colorToken": "sky",
    "initialEstimate": {
      "value": 15,
      "unit": "days",
      "note": "Initial discovery sizing"
    }
  }
  ```
  - `projectId`, `owningTeamId`, `piId`: required UUIDs; all must exist, belong to the **same active ART**, and `owningTeamId` and `piId` must be `active`.
  - `featureKey`: optional nullable string. If omitted, `null`, or blank whitespace, auto-generates the next unused monotonic `F-<n>` for the ART. If provided, trimmed nonblank 1–32 chars, case-insensitively unique in the ART.
  - `name`: required trimmed nonblank string (1–160 chars).
  - `description`: optional nullable string (max 4000 chars).
  - `targetDate`: optional nullable valid ISO calendar date (`YYYY-MM-DD`).
  - `colorToken`: required token from the 16-colour Feature pastel palette (UI defaults to `'sky'`).
  - `initialEstimate`: optional nullable `{ value: number (>0, <=99999999.99, max 2 decimals), unit: 'days' | 'weeks' | 'sp', note?: string | null (max 500 chars) }`.
- **Responses**:
  - `201 Created`: `{ "feature": { ...FeatureDetail } }` (includes `estimateHistory`).
  - `400 VALIDATION_ERROR`: invalid payload, cross-ART Team/PI mismatch, or invalid calendar date.
  - `404 NOT_FOUND`: Project, Team, or PI not found.
  - `409 CONFLICT`: ART, Team, or PI is archived (`requireActive`), or duplicate `featureKey` (case-insensitive) in the ART.

---

## 6. `GET /api/registry/features/[id]`

Inspect a single Feature with its full ordered **Estimate History** (`Revision 1`, `Revision 2`, …).

- **Responses**:
  - `200 OK`: `{ "feature": { ...FeatureSummary, "estimateHistory": [ ... ] } }`.
  - `400 VALIDATION_ERROR`: invalid UUID.
  - `404 NOT_FOUND`: Feature not found.
  - `409 CONFLICT`: parent ART is archived (`requireActive`, consistent with `GET /api/registry`).

---

## 7. `PATCH /api/registry/features/[id]`

Edit a Feature's metadata, display key, or same-ART associations. Does **not** edit Estimate History (append new revisions via `POST /api/registry/features/[id]/estimates`).

- **Request Body** (strict JSON, at least one field):
  ```json
  {
    "featureKey": "F-1A",
    "name": "Saved cards v2",
    "projectId": "<uuid>",
    "owningTeamId": "<uuid>",
    "piId": "<uuid>",
    "description": "Updated deliverable scope",
    "targetDate": "2027-03-05",
    "colorToken": "coral"
  }
  ```
  - `projectId`, `owningTeamId`, and `piId` MUST all belong to the Feature's **persisted `train_id`** (switching all three together to another ART's IDs is rejected with `400 VALIDATION_ERROR`).
  - Parent ART must be active (`409 CONFLICT` via `requireActive` if archived). Leaving an already-archived `owningTeamId` or `piId` unchanged while editing unrelated fields is permitted; changing `owningTeamId` or `piId` to a *different* archived Team/PI is rejected (`409 CONFLICT` via `requireActive`).
  - Changing `featureKey` preserves `id`, enforces case-insensitive ART uniqueness (`409 CONFLICT`), and updates `updated_at`/`updated_by`.
- **Responses**:
  - `200 OK`: `{ "feature": { ...FeatureDetail } }`.
  - `400 VALIDATION_ERROR`: invalid payload or cross-ART mismatch against the Feature's persisted `train_id`.
  - `404 NOT_FOUND`: Feature or referenced Project/Team/PI not found.
  - `409 CONFLICT`: parent ART is archived, reassigning to an archived Team/PI (`requireActive`), or duplicate `featureKey` in the ART.

---

## 8. `DELETE /api/registry/features/[id]`

Permanently delete an unreferenced Feature, cascading its `feature_estimate_revisions` while preserving `feature_key_sequences`.

- **Responses**:
  - `200 OK`: `{ "deletedId": "<uuid>" }`.
  - `400 VALIDATION_ERROR`: invalid UUID.
  - `404 NOT_FOUND`: Feature not found.
  - `409 CONFLICT`: parent ART is archived (`requireActive`), or Feature is referenced by external work or planning records.

---

## 9. `POST /api/registry/features/[id]/estimates`

Append a new **High-Level Estimate** revision (`Revision N+1`) to a Feature's **Estimate History**. Only the latest revision may be edited via `PATCH /api/registry/features/[id]/estimates/[revisionId]` (§9a); no `DELETE` endpoint exists for individual revisions.

- **Request Body** (strict JSON):
  ```json
  {
    "value": 4.5,
    "unit": "weeks",
    "note": "Refined after architecture review"
  }
  ```
  - `value`: required positive finite number `> 0` and `<= 99999999.99`, at most 2 decimal places.
  - `unit`: required `'days' | 'weeks' | 'sp'`.
  - `note`: optional nullable string (trimmed; blank normalized to `null`, max 500 chars).
- **Responses**:
  - `201 Created`: `{ "revision": { ... }, "feature": { ...FeatureDetail } }`.
  - `400 VALIDATION_ERROR`: invalid value, precision, unit, or note.
  - `404 NOT_FOUND`: Feature not found.
  - `409 CONFLICT`: parent ART is archived (`requireActive`).

---

## 9a. `PATCH /api/registry/features/[id]/estimates/[revisionId]` *(v3.2 §1.1)*

Edit the **latest** High-Level Estimate revision for a Feature (only permitted until another revision is added). Preserves `revision_number`, `created_at`, and `created_by`; updates `updated_at` and `updated_by` (exposed as `editedAt` and `editedBy` in the read model). Earlier revisions remain strictly read-only.

- **Request Body** (strict JSON, at least one field):
  ```json
  {
    "value": 5,
    "unit": "weeks",
    "note": "Fraud checks added after review"
  }
  ```
  - Same validation rules as `POST /api/registry/features/[id]/estimates`.
- **Responses**:
  - `200 OK`: `{ "revision": { ... }, "feature": { ...FeatureDetail } }`.
  - `400 VALIDATION_ERROR`: invalid value, precision, unit, note, UUID, or empty patch.
  - `404 NOT_FOUND`: Feature not found, or revision not found on that Feature.
  - `409 CONFLICT`: revision is not the latest for this Feature, or parent ART is archived (`requireActive`).
