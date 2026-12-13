# Data Model: Glossary & Contextual Help (F022)

**Feature**: F022 — Glossary & Contextual Help  
**Date**: 2026-12-13  
**Spec**: [spec.md](./spec.md)

---

## 1. Storage Strategy

F022 uses **source-controlled static data** (`src/domain/glossary/data/glossary-data.json` + `src/domain/glossary/destinations.ts`) with **zero database tables, zero Drizzle migrations, and zero persistence schema changes** (Brief §3.3, §10). Existing PGlite data and `db:backup` / `db:restore` workflows are unaffected.

---

## 2. Domain Entities & TypeScript Schema

### 2.1 Enumerations

```ts
export type GlossaryCategoryId =
  | 'org'
  | 'capacity'
  | 'work'
  | 'pi'
  | 'sprint'
  | 'flow'
  | 'metrics'
  | 'calendar'
  | 'settings';

export type GlossaryOrigin = 'azusa' | 'scrum' | 'safe' | 'practice';

export type GlossaryStatus = 'settled' | 'provisional' | 'future';
```

Display metadata (matching Board 10):
- **Origins**:
  - `azusa` → badge: *(none)*, detail label: `Azusa term`, filter label: `Azusa`
  - `scrum` → badge: `Scrum`, detail label: `Scrum Guide term`, filter label: `Scrum Guide`
  - `safe` → badge: `SAFe`, detail label: `SAFe term`, filter label: `SAFe`
  - `practice` → badge: `Agile practice`, detail label: `Common Agile practice`, filter label: `Agile practice`
- **Statuses**:
  - `settled` → badge: *(none)*, filter label: `Settled`
  - `provisional` → badge: `Provisional`, filter label: `Provisional` (requires `note` explaining what remains open)
  - `future` → badge: `Future` (dashed outline), filter label: `Future` (must not imply availability)
  - **Rule**: No feature IDs (e.g. `F007`, `F012`) may appear in displayed status labels.

### 2.2 `GlossaryCategory`

| Field | Type | Constraints |
|---|---|---|
| `id` | `GlossaryCategoryId` | Unique; fixed set of 9 categories in canonical display order. |
| `label` | `string` | Non-empty display name (e.g. `"Organization & Cadence"`). |

### 2.3 `GlossaryDestination` (`src/domain/glossary/destinations.ts`)

| Field | Type | Constraints |
|---|---|---|
| `id` | `DestinationId` | Unique kebab-case identifier (e.g. `projects-and-features`, `capacity-planner`, `settings-arts-and-teams`, `sprint-planning`). |
| `label` | `string` | Human-readable screen/section name (e.g. `Projects & features`, `Settings › Planning and capacity`, `Sprint planning`). |
| `implemented` | `boolean` | `true` only when the screen/section is genuinely shipped and usable (never `true` for placeholder pages or redirect shims). |
| `route` | `string \| null` | Non-empty App Router path starting with `/` when `implemented === true`; `null` when `implemented === false`. |

### 2.4 `GlossaryTerm`

| Field | Type | Constraints |
|---|---|---|
| `id` | `string` | Unique kebab-case canonical ID (`^[a-z0-9]+(?:-[a-z0-9]+)*$`). Used as URL fragment `/glossary#<id>`. |
| `name` | `string` | Non-empty canonical display name; case-insensitively unique across all terms and aliases. |
| `abbr` | `string?` | Optional short abbreviation (e.g. `ART`, `PI`, `NV`, `SP`, `CW`). |
| `category` | `GlossaryCategoryId` | Must match one of the 9 categories. |
| `origin` | `GlossaryOrigin` | One of `azusa \| scrum \| safe \| practice`. |
| `status` | `GlossaryStatus` | One of `settled \| provisional \| future`. |
| `def` | `string` | Non-empty authoritative definition. |
| `shortDef` | `string?` | Optional concise 1–2 sentence definition for contextual Glossary cards (defaults to `def` when omitted). |
| `icon` | `KumikoIconName?` | Optional icon name; MUST exist in `src/ui/icons/kumiko-icons.ts`. |
| `tex` | `string?` | Optional LaTeX formula string; MUST compile cleanly with `katex.renderToString(..., { throwOnError: true })`. |
| `formula` | `string?` | Optional plain-text formula explanation / accessible fallback. |
| `rules` | `string[]` | Ordered explanatory rules ("How it's worked out"). |
| `examples` | `string[]` | Illustrative examples (shown in detail pane and optionally on contextual cards). |
| `differs` | `string?` | Optional Scrum/SAFe comparison note ("Compared with Scrum and SAFe"). |
| `note` | `string?` | Explanatory note; **required non-empty** when `status === 'provisional'` to state what remains undecided. |
| `also` | `string[]` | Accepted alternative names (aliases) displayed as `"Also called …"`. |
| `legacy` | `string[]` | Superseded older names (searchable, displayed muted as `Older documents may call this "…"`). MUST NOT contain `EE`, `EEv1`, or `EEv2`. |
| `confuse` | `GlossaryConfusion[]` | Array of `{ targetId?: string; name: string; text: string }`. When `targetId` is present, it MUST resolve to a valid `GlossaryTerm.id`. |
| `where` | `DestinationId[]` | Array of destination IDs; every ID MUST exist in `GLOSSARY_DESTINATIONS`. |
| `related` | `string[]` | Array of canonical `GlossaryTerm.id`s; every ID MUST resolve to a valid `GlossaryTerm.id` and MUST NOT self-reference. |

### 2.5 `GlossaryAlias`

| Field | Type | Constraints |
|---|---|---|
| `id` | `string` | Unique slug (e.g. `alias-iteration`). |
| `name` | `string` | Display alias name (e.g. `Iteration`, `Actual SP`). Must not duplicate a canonical `GlossaryTerm.name`. |
| `to` | `string` | Canonical `GlossaryTerm.id`; MUST resolve to an existing `GlossaryTerm`. |
| `category` | `GlossaryCategoryId` | Category group where the `"See <canonical>"` row appears. |

---

## 3. F006 Reconciled Additions & Updates (`A4`)

### 3.1 Seven New Canonical Entries (all `category: 'work'`, `origin: 'azusa'`, `status: 'settled'`)

| ID | Name | Icon | Destinations (`where`) | Key `related` Links |
|---|---|---|---|---|
| `projects-and-features` | Projects & Features | `projects` | `projects-and-features` (`/projects`) | `project`, `feature`, `agile-release-train` |
| `feature-key` | Feature Key | — | `projects-and-features` (`/projects`) | `feature`, `projects-and-features` |
| `owning-team` | Owning Team | `members` | `projects-and-features` (`/projects`) | `feature`, `team`, `participating-teams` |
| `participating-teams` | Participating Teams | `members` | `projects-and-features` (`/projects`) | `project`, `owning-team`, `team` |
| `high-level-estimate` | High-Level Estimate | — | `projects-and-features` (`/projects`) | `current-high-level-estimate`, `estimate-history`, `planned-sp`, `committed-sp`, `completed-sp` |
| `current-high-level-estimate` | Current High-Level Estimate | — | `projects-and-features` (`/projects`) | `high-level-estimate`, `estimate-history` |
| `estimate-history` | Estimate History | — | `projects-and-features` (`/projects`) | `high-level-estimate`, `current-high-level-estimate` |

### 3.2 Five Updated Existing Canonical Entries (No Duplicates)

- `project`: Updated definition/rules to reflect ART ownership, multi-PI lifetime, derived participating Teams, no dedicated Project-level capacity/workflow, 6-digit hex colour, and moving Features within the same ART before deleting an empty Project; links to `projects-and-features` (`/projects`).
- `feature`: Updated definition/rules to reflect exactly one Project, one owning Team, one PI, immutable internal ID separate from editable Feature Key, optional target date, High-Level Estimate & Estimate History, 16 predefined pastel colour tokens, and derived planned span; links to `projects-and-features` (`/projects`).
- `planned-sp`, `committed-sp`, `completed-sp`: Updated rules/confuse/related entries to clarify Feature-level roll-ups and explicitly document **High-Level Estimate ≠ Planned SP ≠ Committed SP ≠ Completed SP** (with `Actual SP` remaining an alias of `completed-sp`).

### 3.3 Integrity Invariants Enforced by `tests/unit/glossary-integrity.test.ts`

1. Exact reconciled counts recorded and asserted (311 canonical terms, 23 aliases, 9 categories, 17 Scrum/SAFe comparisons, 13 LaTeX formulas).
2. Zero duplicate canonical IDs, zero duplicate alias IDs, zero canonical/alias name collisions.
3. 100% referential integrity for `alias.to`, `term.related`, `term.confuse[].targetId`, `term.where`, and `term.icon`.
4. Every `provisional` term has a non-empty `note`; zero feature IDs (`/\bF0\d{2}\b/`) in status labels.
5. Every `tex` formula compiles cleanly via local `katex.renderToString(..., { displayMode: true, throwOnError: true, strict: 'error', output: 'htmlAndMathml' })` and matches `src/domain/glossary/data/rendered-formulas.json` byte-for-byte.
6. Every `implemented: true` destination route matches the explicit implemented allowlist AND maps to a real `src/app/**/page.tsx` file on disk whose source does NOT call `redirect(` or render `PlaceholderScreen` (catching both redirect shims like `/settings`, `/preferences`, `/organization`, `/calendar/holidays` and placeholder screens like `/backlog`, `/dashboard`, `/iteration`, `/pi-brief`, `/program-board`, `/sprint-planning`).
7. Zero whole-word, case-sensitive `/\bEE(v\d+)?\b/` matches in canonical names, abbreviations, aliases, legacy names, or definitions (`A4`).
8. `sprint-predictability.legacy` includes `"Say/Do"` (Brief §6.2 & §6.4), and baseline entries audited against accepted F001–F005/F020/F021 behavior (including `overhead-deduction.differs` and `development-capacity.rules` reflecting F003/F004's general `overhead`-kind categories) are reconciled and recorded in ADR `0008`.
