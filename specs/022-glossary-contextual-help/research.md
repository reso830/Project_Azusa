# Research & Design Decisions: Glossary & Contextual Help (F022)

**Feature**: F022 — Glossary & Contextual Help  
**Date**: 2026-12-13  
**Spec**: [spec.md](./spec.md)

---

## 1. Local KaTeX Bundling & Build-Time Pre-Rendering in Next.js 16 (Webpack)

- **Decision**: Install `katex` (MIT) and `@types/katex` (MIT); import `katex/dist/katex.min.css` once in `src/app/layout.tsx`; pre-render all 13 LaTeX formulas from `glossary-data.json` into `src/domain/glossary/data/rendered-formulas.json` via `scripts/glossary/render-formulas.ts` using `katex.renderToString(tex, { displayMode: true, throwOnError: true, strict: 'error', output: 'htmlAndMathml' })`.
- **Rationale**:
  - Follows Handoff v4.0 §13.15 and Brief §7 ("Prefer server-side or build-time rendering where practical"): **zero KaTeX JS runtime is bundled into client routes** (`/glossary`, `/projects`, `/capacity`), while Next.js webpack bundles `katex/dist/katex.min.css` and its `.woff2`/`.woff` fonts locally into `.next/static/` with zero CDN requests.
  - `output: 'htmlAndMathml'` emits both crisp visual HTML (`aria-hidden="true"`) and semantic MathML for assistive technologies. Note: the v4.0 prototype leaves the plain-text `formula` field empty on all 13 formulas, so screen-reader accessibility relies on KaTeX's emitted MathML (`formula` remains supported as an optional plain-text supplement).
  - `tests/unit/glossary-integrity.test.ts` re-renders every `tex` expression with `strict: 'error'` and asserts exact parity with `rendered-formulas.json`, catching syntax errors, strict-mode warnings, and stale pre-rendered output deterministically.
- **Alternatives considered**:
  - *MathJax*: Heavier runtime, async font loading complexity, larger bundle. Rejected in favor of KaTeX (also explicitly specified in Brief §7 and Handoff §13.15).
  - *Pre-baked HTML strings from `Glossary.dc.html`*: Fragile to maintain when future features add formulas and violates Brief §7 ("Formulas remain part of the structured dataset" + "Validate formula syntax"). Rejected.

---

## 2. Dataset Storage Format & Extraction

- **Decision**: Extract the v4.0 baseline dataset (`304` terms, `23` aliases, `9` categories) from `docs/handoffs/azusa-handoff-v4.0.zip` (`prototype/Glossary.dc.html`) into a clean, formatted JSON data file (`src/domain/glossary/data/glossary-data.json`), reconcile it with the 7 new Settled F006 terms, update the 5 existing related entries (`project`, `feature`, `planned-sp`, `committed-sp`, `completed-sp`), replace raw `[label, route, href, ...]` destination tuples with stable `DestinationId` keys referencing `src/domain/glossary/destinations.ts`, and expose typed accessors via `src/domain/glossary/dataset.ts`.
- **Rationale**:
  - Keeps data cleanly separated from code, easy to diff in PRs, and directly importable by Next.js / TypeScript (`resolveJsonModule`) and Vitest with zero runtime I/O or DB overhead.
  - Centralized `DestinationId` mapping eliminates duplicated hardcoded URLs across 311 entries (`A1`) and makes future screen launches a one-line flip in `destinations.ts` (e.g. changing `implemented: false, route: null` → `implemented: true, route: '/backlog'` when F008 ships).
- **Alternatives considered**:
  - *SQLite/PGlite table*: Explicitly forbidden by Brief §3.3 & §10 ("No user-editable Glossary records or database tables are required").

---

## 3. Destination Reconciliation Matrix (`A1`)

Audit of all 26 unique `where` destinations in `Glossary.dc.html` v4.0 against Azusa's actual `src/app/**/page.tsx` routes:

| Prototype v4.0 Label | Prototype Route | F022 Destination ID | Implemented? | Canonical F022 Route / Label |
|---|---|---|---|---|
| Capacity planner | `/capacity` | `capacity-planner` | Yes | `/capacity` (`Capacity planner`) |
| Team calendar | `/calendar` | `team-calendar` | Yes | `/calendar` (`Team calendar`) |
| Projects and features | *(empty)* | `projects-and-features` | Yes | `/projects` (`Projects & features`) |
| Preferences *(redirect shim)* | *(empty)* | Split by specific F021 Preferences subpage: `preferences-profile`, `preferences-time-and-calendar`, `preferences-start-up` | Yes | `/preferences/profile` (`profile`, `preferences`), `/preferences/time-and-calendar` (`home-time-zone`, `additional-clock`, `week-starts-on`), `/preferences/start-up` (`start-up-screen`, `default-team`) |
| Settings *(redirect shim)* | *(empty)* | Mapped to `settings-arts-and-teams` (no generic `/settings` redirect ID) | Yes | `/settings/organization/arts-and-teams` (`Settings › ARTs and teams`) |
| Settings › Planning and capacity | *(empty)* | `settings-planning-and-capacity` | Yes | `/settings/team/planning-and-capacity` (`Settings › Planning and capacity`) |
| Organization *(obsolete redirect)* | `/organization` | Split by specific F020 Settings subpage: `settings-arts-and-teams`, `settings-iterations`, `settings-work-categories`, `settings-backup-and-data` | Yes | `/settings/organization/arts-and-teams`, `/settings/organization/iterations`, `/settings/art/work-categories`, `/settings/app/backup-and-data` |
| Holidays *(obsolete redirect)* | `/calendar/holidays` | `settings-locations-and-holidays` | Yes | `/settings/organization/locations-and-holidays` (`Settings › Locations and holidays`) |
| Settings › Workflows | *(empty)* | `settings-workflows` | No (Future) | `null` (`Settings › Workflows · Future`) |
| Settings › Sprint board | *(empty)* | `settings-sprint-board` | No (Future) | `null` (`Settings › Sprint board · Future`) |
| Settings › Tags | *(empty)* | `settings-tags` | No (Future) | `null` (`Settings › Tags · Future`) |
| Settings › Work item templates | *(empty)* | `settings-work-item-templates` | No (Future) | `null` (`Settings › Work item templates · Future`) |
| Team PI board, ART program board, Team PI brief, Team backlog, Sprint planning, Sprint board, Start sprint, Close sprint, Work item, Work item · Bug, Dependencies, Plan versions, Team dashboard, ART dashboard | *(empty / placeholder)* | Dedicated stable IDs (`team-pi-board`, `art-program-board`, `team-pi-brief`, `team-backlog`, `sprint-planning`, `sprint-board`, `start-sprint`, `close-sprint`, `work-item`, `work-item-bug`, `dependencies`, `plan-versions`, `team-dashboard`, `art-dashboard`) | No (Future) | `null` (`<Label> · Future`, non-clickable) |

---

## 4. Accessible Interactive Popover Pattern (`D3`, Brief §8.2)

- **Decision**: Implement `GlossaryTerm` as an inline `<button type="button">` trigger with `aria-expanded` and `aria-controls`, opening a portal-rendered `<div role="region" aria-label="<Term> glossary definition">` (or non-modal `role="dialog"` with `aria-labelledby`) containing the canonical term, short definition, optional formula/example, and `<Link href="/glossary#<term-id>">Open in Glossary →</Link>`.
- **Rationale**:
  - ARIA forbids interactive elements (like links) inside `role="tooltip"` because screen readers treat tooltips as plain accessible descriptions.
  - Using a button trigger + interactive popover region supports:
    - Pointer hover with a short open delay (~120ms) and close delay (~150ms) so moving the cursor from the trigger into the card never drops it.
    - Keyboard `Focus` / `Enter` / `Space` to open, `Tab` to reach **Open in Glossary →**, and `Escape` to close and return focus to the trigger.
    - Touch tap to toggle open and tap outside to close.
  - Rendering via a **dialog-aware portal** (`createPortal(..., triggerRef.current?.closest('dialog') ?? document.body)`) with `position: fixed` keeps cards interactive inside native `<dialog>.showModal()` modals (`FeatureDetailModal`, `FeatureModal`, where `document.body` outside the dialog is inert) while escaping `.dialog`'s `overflow: auto` and preventing clipping inside cards/tables. When open, a capture-phase `keydown` listener calls both `event.preventDefault()` and `event.stopPropagation()` on `Escape` so the browser does not fire `<dialog>`'s native `cancel` event (`MutationDialog.onCancel`), closing only the Glossary card while keeping the parent modal open.

---

## 5. Exact F006 & Capacity Planner Integration Points (`A2`)

Inspection of existing source files confirms every target label already exists:
- **`src/ui/registry/FeaturesPanel.tsx`**:
  - Line 196: `<abbr title="...">Teams</abbr>` → `<GlossaryTerm termId="participating-teams">Teams</GlossaryTerm>`
  - Line 322: `<abbr title="...">High-Level Estimate</abbr>` → `<GlossaryTerm termId="high-level-estimate">High-Level Estimate</GlossaryTerm>`
- **`src/ui/registry/FeatureDetailModal.tsx`**:
  - Line 219: `<abbr title="...">High-Level Estimate</abbr>` → `<GlossaryTerm termId="current-high-level-estimate">High-Level Estimate</GlossaryTerm>`
  - Line 308: `<abbr title="...">Estimate History</abbr>` → `<GlossaryTerm termId="estimate-history" contextNote="Only the latest revision can be edited.">Estimate History</GlossaryTerm>`
  - Line 367: `<abbr title="...">Key</abbr>` → `<GlossaryTerm termId="feature-key" contextNote="Change the key if you need to. Links keep working, and old automatic keys are never reused.">Key</GlossaryTerm>` (keeping the adjacent input's accessible label intact without click interference)
- **`src/ui/registry/FeatureModal.tsx`**:
  - Line 137: `<abbr title="...">Key</abbr>` → `<GlossaryTerm termId="feature-key" contextNote="Leave it blank for the next key in this ART, or type your own. A key is never given out twice.">Key</GlossaryTerm>` (so `/projects` explains Feature Key consistently across both create and detail modals without a stray native `title` tooltip)
- **`src/ui/capacity/CapacityKpiStrip.tsx`**:
  - Line 54: `<h2><GlossaryTerm termId="planned-sp">Planned SP</GlossaryTerm></h2>`
  - Line 60: `<h2><GlossaryTerm termId="development-capacity">Development capacity</GlossaryTerm></h2>`
  - Line 74: `<h2><GlossaryTerm termId="normalized-velocity">Normalized velocity</GlossaryTerm></h2>`
  - Line 179: `<h2><GlossaryTerm termId="forecast-sp">Forecast SP</GlossaryTerm></h2>`
