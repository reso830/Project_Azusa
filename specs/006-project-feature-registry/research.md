# Research & Design Decisions: Project & Feature Registry (F006)

**Feature**: `006-project-feature-registry` | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

This document captures the technical research and architectural decisions made during F006 planning so implementation requires zero guesswork.

---

## 1. Per-ART Monotonic Feature Key Generation (`A1`, `A3`)

- **Decision**: Maintain a dedicated `feature_key_sequences` table keyed by `train_id` (`last_number integer NOT NULL DEFAULT 0`), updated atomically inside the Feature-creation transaction.
- **Rationale**:
  - Computing `MAX(number) + 1` from `features` would violate `A1` & `A3` ("never reuse previously issued automatic keys") whenever the highest-numbered Feature is deleted.
  - A dedicated per-ART counter row survives Feature deletions and key edits, works identically in embedded PGlite and PostgreSQL, and is cleanly included in `db:backup`/`db:restore` without needing PostgreSQL `CREATE SEQUENCE` DDL per ART.
- **Manual Override Collision Handling**:
  - If an operator manually enters `F-5` while `last_number` is `2`, manual creation succeeds (if unused) without altering `last_number` (or only checking uniqueness). Later, when auto-generation increments from `4` to `5`, the service checks `features` for case-insensitive collision on `(train_id, 'f-5')`, skips `5`, claims `6`, and updates `last_number = 6` in the same transaction.
  - This guarantees automatic generation never fails on manual-override collisions and never reuses issued automatic numbers.
- **Key Format Validation**:
  - Auto-generated keys: `F-<n>` (e.g. `F-1`, `F-2`, …).
  - Manual override / edited keys: trimmed nonblank string, 1–32 characters, no embedded newlines or control characters. Case-insensitive uniqueness is enforced via `UNIQUE (train_id, lower(trim(feature_key)))`.

---

## 2. Denormalized `train_id` on `features` for DB-Level Uniqueness

- **Decision**: Store `train_id` directly on `features` (referencing `trains.id ON DELETE RESTRICT`) in addition to `project_id`, `owning_team_id`, and `pi_id`.
- **Rationale**:
  - PostgreSQL / PGlite cannot create a unique index spanning a joined table (`projects.train_id`). Storing `train_id` on `features` allows a native database unique index `features_train_key_unique ON features (train_id, lower(trim(feature_key)))`, enforcing `A1`'s per-ART case-insensitive uniqueness even under concurrent writes.
  - `projects.train_id` is immutable after creation in F006, and `registry-service.ts` always derives `features.train_id` from `project.train_id` and verifies `project.train_id === team.train_id === pi.train_id` inside every create/update transaction.

---

## 3. High-Level Estimate Storage & Precision (`A2`)

- **Decision**: Store `feature_estimate_revisions.estimate_value` as `numeric(10, 2)` with `CHECK (estimate_value > 0)` and `estimate_unit` as `text CHECK (estimate_unit IN ('days', 'weeks', 'sp'))`.
- **Rationale**:
  - `numeric(10, 2)` enforces exact decimal storage up to 2 decimal places in PostgreSQL/PGlite, eliminating binary floating-point rounding artifacts (e.g., `4.1` vs `4.099999999`).
  - Zod validates finite numbers `> 0`, `<= 99999999.99`, with at most 2 decimal places using the decimal-string check `/^\d+(\.\d{1,2})?$/` on `String(value)` — NOT `Math.round(v * 100) === v * 100` (which rejects `0.29`, `1.1`, `1.13`, `4.35`) and NOT a tolerance check (which would accept excess-precision values like `1.000000000001`).
  - `estimate_unit` stores lowercase canonical tokens (`'days' | 'weeks' | 'sp'`) and formats `'SP'` in uppercase in UI display (`"15 days"`, `"4.5 weeks"`, `"20 SP"`).
  - Append-only, **except the latest revision, which can be edited until the next one is added** (Handoff v3.2 §1.1): `PATCH /api/registry/features/[id]/estimates/[revisionId]` updates only the latest revision (`409 CONFLICT` on earlier revisions), preserving `revision_number` and `created_*` and updating `updated_at`/`updated_by` (exposed as `editedAt`/`editedBy` when `updated_at !== created_at`). No `DELETE` endpoint exists for individual estimate revisions. `revision_number` is `1, 2, 3, …` with `UNIQUE (feature_id, revision_number)`.
  - Units display singular at `1` (`"1 day"`, `"1 week"`, `"1 SP"`) and plural otherwise (`"15 days"`, `"4.5 weeks"`, `"20 SP"`).

---

## 4. Canonical 16-Colour Feature Pastel Palette (`A4`)

- **Decision**: Create one shared pure module `src/domain/registry/feature-palette.ts` exporting `FEATURE_PASTEL_PALETTE` (ordered array of 16 entries) and `FEATURE_PASTEL_BY_TOKEN` lookup map, plus `PROJECT_COLOR_PRESETS` (preset hex swatches for Projects).
- **Rationale**:
  - Storing the semantic token (`color_token`, e.g. `'sky'`, `'coral'`) on `features` guarantees F006, F009 (Team PI Board card feature strips), and F019 (ART Program Board feature bars) always resolve identical `bg`, `border`, and `swatch` hex values from one source of truth.
  - Retains all 8 original Handoff §14.2 tokens (`sky`, `aqua`, `lilac`, `sand`, `rose`, `moss`, `slate`, `clay`) verbatim and adds the 8 approved tokens (`coral`, `butter`, `mint`, `ice`, `periwinkle`, `orchid`, `tangerine`, `olive`).
  - Projects store a validated 6-digit hex (`^#[0-9A-Fa-f]{6}$`), supporting **16 preset swatches derived directly from `FEATURE_PASTEL_PALETTE.map((p) => p.swatch)`** (Handoff v3.2 §1.2, so there is one palette definition, not two) plus a **Custom colour…** native `<input type="color">` picker. Both Project hex swatches and Feature 16-pastel swatches use `role="radiogroup"` with `role="radio"` and `aria-checked` in an 8 × 2 grid. Feature creation defaults `colorToken` to `'sky'` (first palette entry) in the UI.

---

## 5. Navigation Icon, Shell Integration & Default ART (`A5`, Handoff v3.2 §2.1)

- **Decision**: Add `{ group: 'PI', title: 'Projects & features', href: '/projects', icon: 'projects', milestone: 'M1', feature: 'F006' }` as the **4th entry** (index 3, immediately after `Team PI brief`) in `src/ui/shell/nav-config.ts`, add `projects` to `src/ui/icons/kumiko-icons.ts` from `azusa-handoff-v3.2/icons/svg/projects.svg`, and add `getDestinationByHref(href)` so placeholder pages no longer index `destinations[N]` by array position.
- **Rationale**:
  - Handoff v3.2 supplies the dedicated canonical Kumiko `projects` icon (`icons/svg/projects.svg`), replacing the temporary `legend` icon used prior to v3.2.
  - `FloatingHeader.tsx` hosts a page-specific context pill slot on `/projects` for the ART switcher (`Payments ART ⌄`, persimmon tint `#FCEFE2` when browsing another ART), replacing the page-level `artBar`. The `/projects` page waits for `OrganizationContext.loading === false` (which already waits for `preferencesSettled`), then reads `OrganizationContext.selected.train?.id` once to initialize local `selectedTrainId` (no `?art=` URL query parameter). Subsequent ART switcher changes stay local to `/projects` and never invoke `OrganizationContext.setTeamId` or `setSelection`, preserving global Team/PI/Sprint state (`A5`).
  - Active PIs (`record_status = 'active'`) with `lifecycle_status = 'closed'` remain selectable in the PI picker, matching existing F002/F004/F020 active-record conventions.
  - Existing shell tests (`tests/e2e/foundation-smoke.spec.ts` and `tests/visual/shell-fidelity.spec.ts`) are updated for 10 destinations and `/projects` being implemented rather than a placeholder.

---

## 6. Error Envelope, `requireActive`, `writeOrganization` & HTTP Adapter Reuse

- **Decision**: Reuse `src/app/api/organization/http.ts` (`readQuery`, `readBody`, `readId`, `requireNoQuery`, `organizationDb`, `organizationResponse`) and `src/application/organization/errors.ts` (`ValidationError`, `NotFoundError`, `ConflictError`, `requireActive`, `writeOrganization`) for all `/api/registry/*` routes and service mutations.
- **Rationale**:
  - Maintains identical JSON error envelopes (`{ error: { code, message, details } }`), `Cache-Control: no-store` headers, and `503 DB_UNAVAILABLE` handling across all Azusa APIs with zero boilerplate duplication.
  - Reusing `requireActive()` standardizes archived ART, Team, and PI rejections on `409 CONFLICT` across every read and write path.
  - Reusing `writeOrganization()` automatically maps PostgreSQL/PGlite SQLSTATE `23505` (unique), `23503` (FK violation), and `23001` (`ON DELETE RESTRICT`) to `ConflictError` (`409 CONFLICT`) with accurate messages. Upstream `deleteTrain`, `deleteTeam`, and `deletePi` also gain explicit `$count(projects)` / `$count(features)` guards so they return accurate messages instead of falling through to legacy messages.
