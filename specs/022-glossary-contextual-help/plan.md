# Implementation Plan: Glossary & Contextual Help (F022)

**Branch**: `022-glossary-contextual-help` | **Date**: 2026-12-13 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification `/specs/022-glossary-contextual-help/spec.md`, Feature Brief `/docs/features/022-glossary-contextual-help.md` (v0.2), and Design Handoff `/docs/handoffs/azusa-handoff-v4.0.zip`

---

## Summary

Deliver Azusa's centralized, searchable **Glossary** at `/glossary` (accessible from the **Profile menu** between **Settings** and **About**) and a reusable, dataset-backed contextual **Glossary card** mechanism integrated into `/projects` (5 F006 terms) and `/capacity` (4 KPI headings), backed by a source-controlled canonical dataset of **311 canonical terms**, **23 aliases**, **9 topic categories**, **17 Scrum/SAFe comparisons**, and **13 locally rendered KaTeX formulas** — with **zero database tables or migrations** and **one new MIT runtime dependency (`katex`)**.

Key architectural elements:
1. **Source-Controlled Canonical Dataset & Destination Registry (`src/domain/glossary/`)**: Strongly typed TypeScript/JSON dataset importing and reconciling the v4.0 baseline (304 terms → 311 canonical terms with the 7 new **Settled** F006 terms, updating `project`, `feature`, `planned-sp`, `committed-sp`, and `completed-sp`, and omitting abandoned `EE`/`EEv1`/`EEv2` labels), paired with a centralized `GLOSSARY_DESTINATIONS` registry mapping stable destination IDs to canonical implemented App Router paths or non-clickable **Future** indicators (`A1`, `A4`).
2. **Pure Resolution, Search & Build-Time Pre-Rendered Formulas (`src/domain/glossary/lookup.ts`, `formula.ts`)**: Deterministic in-memory filtering across canonical names, abbreviations, aliases, older names, and definitions; live facet counting; case-insensitive canonical & alias hash resolution; and build/script-pre-rendered KaTeX HTML+MathML (`src/domain/glossary/data/rendered-formulas.json`) verified against `katex.renderToString(..., { strict: 'error' })` in Vitest so zero KaTeX JS runtime ships to client bundles and zero CDN assets are requested.
3. **Glossary Page (`/glossary`, `src/ui/glossary/`)**: Three-area Board 10 layout (sticky Discovery sidebar, sticky grouped Term list, sticky Detail pane) with explicit interim **Welcome to the Glossary** and **Term not found** states (`A3`), alias hash normalization via `history.replaceState`, related-term navigation that preserves active filters with an outside-filter indicator, **Copy link to this term**, and responsive reflow at `1024px` and `768px`.
4. **Reusable Contextual Glossary Trigger & Card (`src/ui/glossary/GlossaryTerm.tsx`)**: Single shared dotted-underline trigger (`#A39C93` / `#8A8D96`, zero `ⓘ` icons) and accessible interactive popover card (hover with safe bridge, keyboard focus/Enter/Space/Escape, touch tap + outside dismiss, viewport edge clamping, **Open in Glossary →** deep link), integrated into existing `<abbr>` labels on `/projects` and the 4 KPI headings on `/capacity` (`A2`).

---

## Technical Context

- **Language / Version**: TypeScript 5.x (`strict: true`, `noUncheckedIndexedAccess: true`), Node.js 22.12+ / 24.x
- **Primary Dependencies**: Next.js 16 (App Router, webpack build), React 19, Zod (existing); **new dependencies**: `katex` (MIT, runtime — local LaTeX typesetting with bundled CSS/fonts, zero CDN) and `@types/katex` (MIT, devDependency)
- **Storage**: N/A — source-controlled TypeScript/JSON only (no database tables, no Drizzle migrations, no PGlite schema changes, no backup/restore format changes)
- **Testing**: Vitest (dataset integrity validation, lookup/search/filter/hash-resolution unit tests, local KaTeX compilation tests, destination-route validity checks) + Playwright (E2E acceptance flows for all 9 Brief §12 UAT scenarios + `A3` Welcome/Term-Not-Found/history/filter-preservation flows, visual fidelity checks at `1440px`, and `@axe-core/playwright` zero-violation checks at `1440px`, `1024px`, and `768px`)
- **Target Platform**: Localhost web app (`127.0.0.1`), `NEXT_TELEMETRY_DISABLED=1`, 100% offline-capable
- **Prototype / Design Reference**: `docs/handoffs/azusa-handoff-v4.0.zip` (`AZUSA_HANDOFF_v4.0.md` §§6, 7.4, 11, 13.5, 13.15, 14.5; `DESIGN.md`; `prototype/Glossary.dc.html` [Board 10]; `prototype/GlossaryAccess.dc.html` [Board 10.1]; `screenshots/10-glossary.png`, `screenshots/10b-glossary-sprint-predictability.png`, `screenshots/10.1-glossary-access.png`)
- **Visual-Fidelity Mode**: **`Mixed`** (Board 10 and Board 10.1 are `Visual-fidelity` targets at `1440px` for the three-area Glossary page, Profile menu entry, dotted-underline triggers, and floating Glossary cards; the operator-approved Welcome and Term Not Found detail states are interim designs using Azusa tokens under `A3` until Claude Design optionally replaces them; `1024px` and `768px` adapt cleanly under Principle VII).
  - **Planned Deviations from Prototype v4.0**:
    - **D1 — Welcome & Term Not Found states (`A3`)**: `/glossary` without a hash displays an interim **Welcome to the Glossary** state (no default term highlighted) instead of auto-selecting `normalized-velocity`; `/glossary#<invalid>` displays an interim **Term not found** state with a **Back to Glossary** button while preserving the invalid hash instead of silently falling back to `DATA.terms[0]`.
    - **D2 — Canonical destination routes (`A1`)**: Replaces obsolete `/organization` and `/calendar/holidays` links and generic redirect routes (`/settings`, `/preferences`) with canonical, non-redirecting implemented subpage routes (`/projects`, `/preferences/profile`, `/preferences/time-and-calendar`, `/preferences/start-up`, `/settings/organization/arts-and-teams`, `/settings/organization/locations-and-holidays`, `/settings/organization/iterations`, `/settings/art/work-categories`, `/settings/team/planning-and-capacity`, `/settings/app/backup-and-data`, `/capacity`, `/calendar`) via a centralized destination registry; unbuilt screens/tabs remain non-clickable **Future** chips.
    - **D3 — Accessible interactive popover role (Brief §8.2)**: Uses an accessible interactive popover/disclosure pattern (`aria-expanded`, `aria-controls`, non-tooltip popover) instead of `role="tooltip"` around an interactive **Open in Glossary** link, satisfying WCAG/ARIA under Principle VII.
    - **D4 — Header search Glossary results deferred (Brief §13)**: Board 10.1's 5th panel (*"Header search › Glossary results"*) is explicitly out of scope for F022; `ExpandableSearch` remains unchanged.
    - **D5 — F006 terminology reconciliation (`A4`, Brief §4)**: Adds 7 Settled F006 canonical entries (`304 → 311`), updates `project`, `feature`, `planned-sp`, `committed-sp`, and `completed-sp`, and omits abandoned `EE`/`EEv1`/`EEv2` draft names.

---

## Constitution Check

- [x] **I. Purpose & Scope** — Local-first Glossary and reusable contextual help only; no CMS, user-editable glossary, AI/semantic search, external sync, or enterprise complexity.
- [x] **II. Spec-Driven / Prototype Fidelity** — `Visual-Fidelity Mode: Mixed` (Board 10 & 10.1 fidelity at `1440px` + operator-approved interim Welcome/Term-Not-Found states); all five deviations (`D1`–`D5`) are documented with specific reasons and operator acceptance (`A1`–`A4`).
- [x] **III. Domain & Historical Integrity** — Touches zero `PlanVersion`, `PICommitment`, `SprintCommitment`, `Actuals`, or calculation engine code. Documents the canonical distinction **High-Level Estimate ≠ Planned SP ≠ Committed SP ≠ Completed SP** without altering business rules. Single authoritative dataset and lookup/resolution module in `src/domain/glossary/` reused across `/glossary`, `/projects`, and `/capacity` (zero duplicated definitions).
- [x] **IV. Architecture & Data Safety** — Simplest viable architecture (static source-controlled dataset, zero DB tables/migrations, zero backup/restore impact). One justified new runtime dependency: `katex` (MIT licence, ~18k+ GitHub stars, actively maintained, runs 100% locally with bundled fonts/CSS and zero CDN calls) + `@types/katex` devDependency. Clear `domain → ui → app` boundary.
- [x] **V. Deterministic Testing** — Automated Vitest integrity suite (311 terms, 23 aliases, 13 formulas, 17 comparisons, destination validity, zero `EE*`), pure lookup/filter/hash tests, and Playwright E2E + visual + `@axe-core/playwright` accessibility coverage across `1440px`, `1024px`, and `768px`.
- [x] **VI. Documentation** — Updates `README.md`, `docs/REPO_MAP.md`, `docs/architecture/overview.md`, `docs/feature-roadmap.md`, `CHANGELOG.md`, and adds ADR `docs/architecture/decisions/0008-glossary-and-contextual-help.md` identifying F022 as canonical owner of shared Glossary functionality and recording final reconciled counts.
- [x] **VII. UX & Accessibility** — Follows `DESIGN.md` tokens (`#A39C93` / `#8A8D96` dotted underlines, no `ⓘ` icons, `Float` shadow, `#FCEFE2` selected tint, `#A65307` persimmon links), accessible interactive popover (not `role="tooltip"`), full keyboard/pointer/touch operation, `Escape` dismissal, clear Welcome/Empty/Term-Not-Found states, and zero `@axe-core/playwright` violations.

---

## Architecture

```mermaid
flowchart TD
  subgraph Domain["Domain Layer (src/domain/glossary/)"]
    Types["types.ts\nTerm · Alias · Category · Destination · HashResolution"]
    Dest["destinations.ts\nGLOSSARY_DESTINATIONS\nCanonical routes vs Future flags"]
    Data["data/terms.json + dataset.ts\n311 canonical terms · 23 aliases · 9 categories"]
    Lookup["lookup.ts\ngetTermById · resolveHashTarget\nfilterGlossary · computeFacetCounts"]
    Formula["formula.ts\ngetRenderedFormulaHtml(termId)\nPre-rendered KaTeX (rendered-formulas.json)"]
  end

  subgraph SharedUI["Shared Glossary UI (src/ui/glossary/)"]
    FormComp["GlossaryFormula.tsx\nRenders pre-validated KaTeX HTML+MathML"]
    Trigger["GlossaryTerm.tsx\nDotted-underline trigger + interactive popover GlossaryCard\nHover bridge · Focus/Keyboard · Touch · Edge clamp"]
    Detail["GlossaryDetailPane.tsx\nWelcome · Term Not Found · Full Term Article\nOutside-filter banner · Copy link · Destinations · Related"]
    Workspace["GlossaryWorkspace.tsx\n3-area Board 10 layout\nDiscovery sidebar · Grouped Term list · Hash/History sync"]
  end

  subgraph AppIntegrations["App Routes & Integrations"]
    Layout["src/app/layout.tsx\nImports local katex/dist/katex.min.css"]
    Profile["src/ui/shell/ProfileMenu.tsx\nGlossary link between Settings & About"]
    Page["src/app/glossary/page.tsx\n/glossary (Glossary · Azusa)"]
    F006["src/ui/registry/\nFeaturesPanel · FeatureDetailModal · FeatureModal\n6 <GlossaryTerm> triggers (5 F006 terms)"]
    F004["src/ui/capacity/CapacityKpiStrip.tsx\n4 KPI <GlossaryTerm> triggers"]
  end

  Data --> Types
  Data --> Dest
  Lookup --> Data
  Formula --> Data
  FormComp --> Formula
  Trigger --> Lookup
  Trigger --> FormComp
  Detail --> Lookup
  Detail --> Dest
  Detail --> FormComp
  Workspace --> Lookup
  Workspace --> Detail
  Page --> Workspace
  Profile --> Page
  F006 --> Trigger
  F004 --> Trigger
```

### Data Flow

1. **Glossary Page Load & Hash Synchronization (`/glossary`)**:
   - `src/app/glossary/page.tsx` renders `<GlossaryWorkspace />` inside the existing `AppShell`.
   - On mount and on `window` `hashchange` / `popstate` events, `GlossaryWorkspace` reads `window.location.hash` and passes the raw fragment to `resolveHashTarget(rawHash)`:
     - Empty/whitespace hash → `{ kind: 'welcome' }` (no term highlighted; right pane shows **Welcome to the Glossary**).
     - Matches a canonical term ID (case-insensitive) → `{ kind: 'term', term, normalizedHash: '#' + term.id }`; if casing differed, normalizes via `window.history.replaceState(null, '', '#' + term.id)`.
     - Matches an alias ID or alias name slug (e.g. `#iteration`, `#alias-iteration`, `#actual-sp`) → `{ kind: 'alias', term, normalizedHash: '#' + term.id }`; immediately normalizes the URL hash via `window.history.replaceState(null, '', '#' + term.id)` so refreshes and shared links use the canonical ID without polluting browser history (`A3`).
     - Unrecognized hash → `{ kind: 'not-found', rawId }` (retains `#<rawId>` in the URL; right pane shows **Term not found** with a **Back to Glossary** button that navigates to `/glossary` via `history.pushState(null, '', '/glossary')` and sets `{ kind: 'welcome' }`).
2. **Search, Composed Filtering & Facet Counts**:
   - `GlossaryWorkspace` holds local filter state `{ query, category, origin, status }`.
   - `filterGlossary(state)` runs pure in-memory matching across `name`, `abbr`, `also`, `legacy`, and `definition`, returning grouped canonical + alias rows sorted alphabetically within each of the 9 categories, with `"Older name: <match>"` preview hints when a term matched only via `legacy`.
   - `computeFacetCounts(state)` computes live counts for categories (respecting query, origin, and status), sources (respecting query, category, and status), and statuses (respecting query, category, and origin).
   - Selecting any term from the list, a **Related** chip, or a **Don't confuse with** link calls `history.pushState(null, '', '#' + term.id)` and updates the active selection without clearing active filters; if the selected term is not in the current filtered list, `GlossaryDetailPane` renders a subtle explanatory indicator noting that the term is outside the current filters (`A3`).
3. **Formula Rendering (Pre-Rendered Local KaTeX)**:
   - `src/app/layout.tsx` imports `katex/dist/katex.min.css` directly from `node_modules/katex/dist/`, which Next.js webpack bundles alongside local `.woff2`/`.woff` font assets into `.next/static/` — zero CDN calls and zero KaTeX JS runtime in client bundles.
   - `scripts/glossary/render-formulas.ts` pre-renders all 13 LaTeX formulas from `glossary-data.json` into `src/domain/glossary/data/rendered-formulas.json` using `katex.renderToString(tex, { displayMode: true, throwOnError: true, strict: 'error', output: 'htmlAndMathml' })`. `src/domain/glossary/formula.ts` reads pre-rendered HTML by `termId` (for client components `GlossaryDetailPane` and `GlossaryTerm`), while `tests/unit/glossary-integrity.test.ts` re-renders every `tex` with live KaTeX (`strict: 'error'`) and asserts exact parity with `rendered-formulas.json`.
4. **Contextual Glossary Card Flow (`/projects`, `/capacity`, and future screens)**:
   - Screens render `<GlossaryTerm termId="normalized-velocity">Normalized velocity</GlossaryTerm>` (keeping existing label text and heading semantics).
   - `GlossaryTerm` resolves the entry from `getTermById(termId)` (throwing in dev/test if an invalid ID is passed; rendering `children` as plain text in production).
   - Hovering the trigger opens the popover after a short debounce (~120ms) and cancels close on pointer enter of the popover (safe hover bridge, ~150ms leave delay); focusing with keyboard or clicking/tapping opens it immediately; pressing `Escape`, blurring outside trigger+card, or tapping outside dismisses it.
   - **Dialog-aware portal**: `GlossaryTerm` resolves its portal container as `triggerRef.current?.closest('dialog') ?? document.body` with `position: fixed` so cards opened inside native `showModal()` dialogs (`FeatureDetailModal`, `FeatureModal`) remain inside the top-layer non-inert tree while escaping `.dialog`'s `overflow: auto`. When open, `GlossaryTerm` attaches a capture-phase `keydown` listener calling both `event.preventDefault()` and `event.stopPropagation()` on `Escape` so the browser does not fire `<dialog>`'s native `cancel` event (`MutationDialog.onCancel`), closing only the Glossary card and restoring focus to the trigger. Trigger styles explicitly reset button chrome so `.dialog button` rules do not bleed onto inline dotted-underline triggers. Popover positioning measures `getBoundingClientRect()` against viewport bounds and clamps (`>= 8px` margin) so it never clips off-screen.
   - Clicking **Open in Glossary →** navigates via Next.js `<Link href="/glossary#<term-id>">` directly to the canonical term.

---

## Risks & Tradeoffs

| Risk / Tradeoff | Mitigation |
|---|---|
| **KaTeX CSS/font bundling with Next.js 16 webpack** | Verify in `npm run build` and Playwright network assertions that zero external requests occur and all KaTeX font files load `200 OK` from localhost. Import `katex/dist/katex.min.css` once in `src/app/layout.tsx` so both `/glossary` and contextual cards on `/capacity` share the same local stylesheet. |
| **Popover inertness, `Escape` cancellation, or button-style bleed inside native `showModal()` dialogs (`FeatureDetailModal`, `FeatureModal`)** | Native `<dialog>.showModal()` makes everything outside `<dialog>` (including `document.body` portals) inert, and pressing `Escape` fires `<dialog>`'s native `cancel` event (`MutationDialog.onCancel`) unless prevented. Resolve the portal container dynamically via `triggerRef.current?.closest('dialog') ?? document.body` with `position: fixed` (escaping `.dialog`'s `overflow: auto`), handle `Escape` in a capture-phase `keydown` listener with both `event.preventDefault()` and `event.stopPropagation()` so only the card closes, and explicitly reset button styles on the inline trigger so `.dialog button` rules never bleed onto it. |
| **Trigger inside interactive headings / `<label>` elements (`FeatureDetailModal` Key `<label htmlFor>`, `/capacity` KPI `<h2>`)** | Render `GlossaryTerm`'s trigger as a native `<button type="button">` styled inline (`font: inherit; color: inherit; background: none; border: 0; padding: 0; text-decoration: underline dotted ...`) so it is keyboard-focusable without breaking heading outlines; inside `<label htmlFor>`, place the trigger adjacent to or carefully decoupled from input focus stealing so clicking the trigger opens the card while clicking the input focuses the input. |
| **Dataset extraction fidelity from `Glossary.dc.html` (304 terms + 23 aliases)** | Extract the exact baseline JSON deterministically from `Glossary.dc.html` via a one-time conversion script into `src/domain/glossary/data/terms.json`, then apply the audited F006 additions/updates and destination-ID mappings. Lock all invariants with Vitest integrity tests so regressions are impossible. |
| **Existing Playwright visual/smoke tests touching `ProfileMenu` or `/projects` / `/capacity`** | `ProfileMenu` gains one new menu item (**Glossary** between **Settings** and **About**), and `/projects` + `/capacity` gain dotted underlines on 6 / 4 labels (6 trigger locations covering 5 F006 terms on `/projects` + 4 KPI headings on `/capacity`). Update `tests/e2e/foundation-smoke.spec.ts` (`Settings → Glossary → About`) and `tests/visual/shell-fidelity.spec.ts` while verifying layout dimensions stay identical. |

---

## Validation Approach

1. **Dataset Integrity & Domain Unit Tests (Vitest)**:
   - `tests/unit/glossary-integrity.test.ts`: Validates all 311 canonical terms and 23 aliases — unique IDs, valid category/origin/status enums, all alias/related/confuse targets resolve to canonical IDs, all `provisional` entries have non-empty `note`, all `icon` values exist in `kumikoIcons`, all 13 `tex` formulas compile via `katex.renderToString(..., { throwOnError: true, strict: 'error' })` and match `rendered-formulas.json` byte-for-byte, all `where` destination IDs exist in `GLOSSARY_DESTINATIONS`, every `implemented: true` destination route matches the explicit implemented allowlist AND maps to a real `src/app/**/page.tsx` file that does NOT call `redirect(` or render `PlaceholderScreen`, all 7 new F006 terms are `settled` + `azusa` + `work`, `project`/`feature`/`planned-sp`/`committed-sp`/`completed-sp` reflect F006 reconciliations, `sprint-predictability.legacy` includes `"Say/Do"`, and zero whole-word case-sensitive `/\bEE(v\d+)?\b/` matches exist anywhere in the dataset.
   - `tests/unit/glossary-lookup.test.ts`: Tests case-insensitive partial search across name/abbr/alias/legacy/definition, composed category + source + status filters, live facet counts, older-name preview hints, canonical & alias hash resolution, invalid hash handling, and `formatAlso` / `formatLegacy` helpers.
2. **Browser E2E, Visual Fidelity & Accessibility Tests (Playwright)**:
   - `tests/e2e/glossary.spec.ts`: Walks US1–US5 and all 9 Brief §12 UAT scenarios + all 7 `A3` assertions:
     - Profile menu **Glossary** entry between **Settings** and **About** (and absent from primary left nav).
     - `/glossary` Welcome state (no term highlighted), search + composed filters + empty state reset.
     - Alias search (`Iteration` → `Sprint`), older-name search (`Overhead Reserve` → `Overhead Deduction`), formula rendering (`Normalized Velocity` with zero external network requests).
     - All 7 F006 terms (`Feature Key`, `High-Level Estimate`, `Current High-Level Estimate`, `Estimate History`, `Projects & Features`, `Owning Team`, `Participating Teams`), related links across `High-Level Estimate` / `Planned SP` / `Committed SP` / `Completed SP`, and `/projects` destination link vs. non-clickable `Future` chips.
     - Deep links: `/glossary#normalized-velocity` fresh load + reload, `/glossary#iteration` normalizing to `#sprint` via `replaceState`, `/glossary#unknown-term` showing **Term not found** and **Back to Glossary** restoring Welcome, related-term click preserving active filters with outside-filter indicator, Copy link button, and browser Back/Forward history across all states.
     - Contextual Glossary cards on `/projects` (6 triggers covering 5 F006 terms across `FeaturesPanel`, `FeatureDetailModal`, and `FeatureModal`) and `/capacity` (4 KPI headings including KaTeX formula on Normalized Velocity): pointer hover onto card, **Open in Glossary →** deep link, keyboard-only navigation + `Escape` dismissal (including inside native `showModal()` dialogs), touch tap + outside dismissal, and zero `ⓘ` icons.
     - `@axe-core/playwright` zero-violation checks and zero horizontal overflow at `1440px`, `1024px`, and `768px`.
   - `tests/visual/glossary.spec.ts`: Board 10 (`1440px`) and Board 10.1 (Profile menu + contextual Glossary cards) visual fidelity checks plus narrow-width (`1024px`, `768px`) usability checks.
3. **Required Quality Gates**: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, `npm run test:e2e`.

---

## Affected Areas

### Files / Components Likely to Be Inspected (Inspect Only)
- `src/app/globals.css` — existing CSS custom properties (`--color-*`, `--shadow-*`, typography tokens)
- `src/ui/shell/AppShell.tsx` & `src/ui/shell/shell.module.css` — shell layout, sticky header offsets, and Profile menu styling
- `src/ui/icons/kumiko-icons.ts` & `src/ui/icons/KumikoIcon.tsx` — verifying all 30+ icon names used by Glossary entries
- `src/ui/capacity/BreakdownPopover.tsx` & `src/ui/capacity/capacity.module.css` — existing popover/KPI layout conventions on `/capacity`
- `src/ui/registry/registry.module.css` — existing `<abbr>` and modal styling on `/projects`

### Files / Components Likely to Be Added or Modified
- **Dependencies**:
  - Modify `package.json` & `package-lock.json` (add `katex` dependency and `@types/katex` devDependency)
- **Domain (`src/domain/glossary/`)**:
  - Add `src/domain/glossary/types.ts` (typed entry, alias, category, destination, filter, and hash-resolution models)
  - Add `src/domain/glossary/destinations.ts` (centralized `GLOSSARY_DESTINATIONS` registry)
  - Add `src/domain/glossary/data/glossary-data.json` (reconciled 311 canonical terms, 23 aliases, 9 categories)
  - Add `src/domain/glossary/data/rendered-formulas.json` (build/script pre-rendered KaTeX HTML+MathML for all 13 formulas)
  - Add `scripts/glossary/render-formulas.ts` (deterministic generator for `rendered-formulas.json` using `katex.renderToString(..., { strict: 'error' })`)
  - Add `src/domain/glossary/dataset.ts` (typed dataset loader & maps by ID/alias)
  - Add `src/domain/glossary/lookup.ts` (pure search, composed filter, facet count, and hash resolution functions)
  - Add `src/domain/glossary/formula.ts` (pre-rendered formula accessor for client UI + Node-side KaTeX validator)
  - Add `src/domain/glossary/index.ts` (public barrel exports)
- **Shared Glossary UI (`src/ui/glossary/`)**:
  - Add `src/ui/glossary/GlossaryFormula.tsx` (accessible pre-rendered KaTeX formula block)
  - Add `src/ui/glossary/GlossaryTerm.tsx` (reusable dotted-underline trigger + dialog-aware portal interactive `GlossaryCard` popover)
  - Add `src/ui/glossary/GlossaryDetailPane.tsx` (Welcome state, Term Not Found state, full canonical term article, outside-filter indicator, Copy link)
  - Add `src/ui/glossary/GlossaryWorkspace.tsx` (three-area Board 10 workspace with hash/history sync and Discovery/List/Detail layout)
  - Add `src/ui/glossary/glossary.module.css`
- **App Routes, Version & Screen Integrations**:
  - Modify `src/app/layout.tsx` (import local `katex/dist/katex.min.css`)
  - Add `src/app/glossary/page.tsx` (`Glossary · Azusa`)
  - Modify `src/ui/shell/ProfileMenu.tsx` (add **Glossary** link between **Settings** and **About**)
  - Modify `src/ui/registry/FeaturesPanel.tsx` (wire `<GlossaryTerm>` on **Participating Teams** and **High-Level Estimate** labels)
  - Modify `src/ui/registry/FeatureDetailModal.tsx` (wire `<GlossaryTerm>` on **Current High-Level Estimate**, **Estimate History**, and **Feature Key** labels)
  - Modify `src/ui/registry/FeatureModal.tsx` (wire `<GlossaryTerm termId="feature-key">` on **Key** label for consistency across `/projects`)
  - Modify `src/ui/capacity/CapacityKpiStrip.tsx` (wire `<GlossaryTerm>` on **Planned SP**, **Development capacity**, **Normalized velocity**, and **Forecast SP** headings)
  - Modify `src/persistence/version.ts` (Release Prep version bump `APP_VERSION = '0.9.0'` only — zero schema/migration changes)
- **Documentation**:
  - Modify `README.md`, `docs/REPO_MAP.md`, `docs/architecture/overview.md`, `docs/feature-roadmap.md`, `CHANGELOG.md`
  - Add `docs/architecture/decisions/0008-glossary-and-contextual-help.md`

### Tests Likely to Be Added or Updated
- Add `tests/unit/glossary-integrity.test.ts`
- Add `tests/unit/glossary-lookup.test.ts`
- Add `tests/e2e/glossary.spec.ts`
- Add `tests/visual/glossary.spec.ts`
- Update `tests/e2e/foundation-smoke.spec.ts` (update Profile menu ArrowDown sequence to verify `Settings → Glossary → About` while retaining About dialog assertions) and `tests/visual/shell-fidelity.spec.ts` (update Profile menu assertions for the new **Glossary** item)

### Areas Explicitly Out of Scope
- `src/persistence/schema/` and `src/persistence/migrations/` (zero DB schema changes, zero Drizzle migrations, zero backup/restore changes; only `src/persistence/version.ts` is updated for the `0.9.0` version bump)
- `src/app/api/` (zero new HTTP API routes; dataset is static and source-controlled)
- `src/ui/shell/ExpandableSearch.tsx` (global header search integration is deferred out of scope, `D4`)
- `src/ui/shell/nav-config.ts` (Glossary MUST NOT be added to primary navigation)
- `src/app/preferences/` and `src/ui/preferences/` (no changes to `Open on launch` or Preferences)
- `src/domain/capacity/engine.ts`, `src/ui/capacity/MemberCapacityTable.tsx`, and `src/ui/capacity/TeamAllocationMatrix.tsx` (no calculation changes; table-header tooltips deferred, `A2`)
- `src/application/registry/` and `src/domain/registry/` (no F006 business-rule changes or SP roll-ups)
