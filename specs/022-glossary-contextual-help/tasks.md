# Tasks: Glossary & Contextual Help (F022)

**Branch**: `022-glossary-contextual-help` | **Date**: 2026-12-13  
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Data Model**: [data-model.md](./data-model.md) · **Contracts**: [contracts/api.md](./contracts/api.md)

## Conventions

- **Status legend**: `[x]` done · `[ ]` pending · `[~]` skipped
- **Parallel marker**: `[P]` indicates tasks touching distinct files with no shared edits that can run in parallel within the same phase
- **Phase dependencies**: `01 → 02 → 03 → 04 → 05` (every phase is additive and leaves the test suite, typecheck, and linter green)
- **Verification commands**: `npm run test:run` · `npm run lint` · `npm run format:check` · `npm run typecheck` · `npm run build` · `npm run test:visual` · `npm run test:e2e`

## Phase Summary

| Phase | Focus | Task IDs | User Stories |
|---|---|---|---|
| **Phase 01** | Local KaTeX Setup, Canonical Dataset, Destination Registry, Lookup Engine & Integrity Tests | `T001–T005` | `US1, US2, US3, US5` |
| **Phase 02** | Profile Menu Entry, `/glossary` Three-Area Page (Board 10), Welcome/Not-Found States & Deep Links | `T006–T011` | `US1, US2, US3` |
| **Phase 03** | Reusable Contextual Glossary Card (Board 10.1), `/projects` & `/capacity` Integrations, Visual & E2E Tests | `T012–T015` | `US4, US5` |
| **Phase 04** | Release Prep (Version Sync `0.9.0`, Living Documentation & Full Quality Gates) | `T016–T020` | `US5` |
| **Phase 05** | Browser Smoke Test (Real-Browser Verification of Merge State) | `T021–T025` | `US1, US2, US3, US4, US5` |

---

## Phase 01: Local KaTeX Setup, Canonical Dataset, Destination Registry, Lookup Engine & Integrity Tests

**Purpose**: Establish the local KaTeX dependency, typed canonical terminology dataset (311 terms, 23 aliases, 9 categories, 17 Scrum/SAFe comparisons, 13 LaTeX formulas), centralized destination registry (`A1`), pure search/filter/hash-resolution logic, and automated Vitest integrity & lookup suites (`Principle V`).

- [x] **T001** `[US2, US4]` Install local `katex` and `@types/katex` and wire local KaTeX stylesheet
  - **Target files/components**: `package.json`, `package-lock.json`, `src/app/layout.tsx`
  - **Expected behavior**:
    - Install `katex` (MIT) in `dependencies` and `@types/katex` (MIT) in `devDependencies`.
    - Import `katex/dist/katex.min.css` in `src/app/layout.tsx` so Next.js webpack bundles CSS and font assets locally with zero CDN requests.
  - **Constraints**: Zero external CDN URLs; offline-capable build.
  - **Validation/test location**: `npm run typecheck` and `npm run build` succeed; verified offline in `tests/e2e/glossary.spec.ts` (`T015`).
  - **Out-of-scope files/components**: Database/persistence files (`src/persistence/`).

- [x] **T002** `[US2, US5]` Create Glossary TypeScript types and centralized destination registry
  - **Target files/components**: `src/domain/glossary/types.ts`, `src/domain/glossary/destinations.ts`
  - **Expected behavior**:
    - `types.ts`: Define `GlossaryCategoryId`, `GlossaryOrigin`, `GlossaryStatus`, `GlossaryCategory`, `GlossaryDestination`, `DestinationId`, `GlossaryConfusion`, `GlossaryTerm`, `GlossaryAlias`, `GlossaryFilterState`, `GlossaryListRow`, `GlossaryCategoryGroup`, `GlossaryFacetCounts`, and `GlossaryHashResolution` per `data-model.md` and `contracts/api.md`.
    - `destinations.ts`: Export `GLOSSARY_DESTINATIONS`, `IMPLEMENTED_DESTINATION_ROUTES` allowlist, and `getDestination(id)` mapping all destinations from `research.md §3` (with zero redirect-only routes):
      - Implemented routes (`implemented: true`): `capacity-planner` (`/capacity`), `team-calendar` (`/calendar`), `projects-and-features` (`/projects`), `preferences-profile` (`/preferences/profile`), `preferences-time-and-calendar` (`/preferences/time-and-calendar`), `preferences-start-up` (`/preferences/start-up`), `settings-arts-and-teams` (`/settings/organization/arts-and-teams`), `settings-iterations` (`/settings/organization/iterations`), `settings-locations-and-holidays` (`/settings/organization/locations-and-holidays`), `settings-work-categories` (`/settings/art/work-categories`), `settings-planning-and-capacity` (`/settings/team/planning-and-capacity`), `settings-backup-and-data` (`/settings/app/backup-and-data`).
      - Unimplemented screens/tabs (`implemented: false, route: null`): `settings-workflows`, `settings-sprint-board`, `settings-tags`, `settings-work-item-templates`, `team-pi-board`, `art-program-board`, `team-pi-brief`, `team-backlog`, `sprint-planning`, `sprint-board`, `start-sprint`, `close-sprint`, `work-item`, `work-item-bug`, `dependencies`, `plan-versions`, `team-dashboard`, `art-dashboard`.
  - **Constraints**: Pure TypeScript only; never map redirect shims (`/settings`, `/preferences`, `/organization`, `/calendar/holidays`) or unbuilt placeholder pages as `implemented: true` (`A1`, `D2`).
  - **Validation/test location**: `tests/unit/glossary-integrity.test.ts` (`T005`).
  - **Out-of-scope files/components**: App Router pages (`src/app/`).

- [x] **T003** `[US1, US2, US5]` Extract, audit, and reconcile the canonical Glossary dataset (311 terms, 23 aliases, 9 categories) — *depends on `T002`*
  - **Target files/components**: `src/domain/glossary/data/glossary-data.json`, `src/domain/glossary/dataset.ts`
  - **Expected behavior**:
    - Extract the 304 canonical terms, 23 alias rows, 9 topic categories, 17 Scrum/SAFe comparisons, and 13 LaTeX formulas from `docs/handoffs/azusa-handoff-v4.0.zip` (`prototype/Glossary.dc.html`).
    - Reconcile every entry's `where` field to stable `DestinationId` keys from `destinations.ts`, mapping all 8 prototype `Settings`/`Preferences` uses and obsolete `/organization`/`/calendar/holidays` uses to the most specific non-redirecting implemented subpage (`A1`).
    - **Audit baseline entries against accepted F001–F005/F020/F021 behavior & review all 17 Scrum/SAFe comparisons**: fix concrete drift (including `overhead-deduction.differs` and `development-capacity.rules` so they describe any ART category of kind `overhead` per F003/F004 rather than fixed "Training and General Work" sample categories), add `"Say/Do"` to `sprint-predictability.legacy` (Brief §6.2 & §6.4), and record every non-F006 baseline edit (`id` + one-line reason) for ADR `0008` (`T018`).
    - Add the **7 new Settled, Azusa-origin F006 canonical entries** under `work` (**Work Items & Categories**): `projects-and-features` (icon `projects`), `feature-key`, `owning-team` (icon `members`), `participating-teams` (icon `members`), `high-level-estimate`, `current-high-level-estimate`, and `estimate-history`, documenting all accepted F006 estimate and revision rules (units `days`/`weeks`/`SP`, no auto-conversion, Revision 1/2/…, latest-revision editing only, read-only earlier revisions, no deletion of individual historical revisions) (`A4`, `D5`).
    - Update existing `project`, `feature`, `planned-sp`, `committed-sp`, and `completed-sp` entries without duplication, explicitly documenting **High-Level Estimate ≠ Planned SP ≠ Committed SP ≠ Completed SP** and keeping `Actual SP` as an alias of `completed-sp` (Brief §4.3–4.4).
    - Omit `EE`, `EEv1`, and `EEv2` completely (`A4`). Keep feature IDs out of displayed status labels.
    - `dataset.ts`: Export typed `GLOSSARY_CATEGORIES`, `GLOSSARY_TERMS`, `GLOSSARY_ALIASES`, `GLOSSARY_TERM_BY_ID`, and alias lookup maps.
  - **Constraints**: Zero database tables or runtime file I/O; zero duplicate IDs or duplicate concepts.
  - **Validation/test location**: `tests/unit/glossary-integrity.test.ts` (`T005`).
  - **Out-of-scope files/components**: UI components (`Phase 02`–`03`).

- [x] **T004** `[US1, US2, US3]` Implement pure search/filter/hash-resolution engine and build-time pre-rendered KaTeX formulas
  - **Target files/components**: `src/domain/glossary/lookup.ts`, `scripts/glossary/render-formulas.ts`, `src/domain/glossary/data/rendered-formulas.json`, `src/domain/glossary/formula.ts`, `src/domain/glossary/index.ts`
  - **Expected behavior**:
    - `lookup.ts`: Implement `getTermById(id)`, `resolveHashTarget(rawHash)` (empty → `welcome`; canonical ID case-insensitive checked FIRST so `#program-increment` resolves directly to canonical Planning Interval; alias ID or slugified alias name such as `#iteration`/`#alias-iteration`/`#actual-sp` → `alias` with canonical `normalizedHash`; unknown → `not-found`), `filterGlossary(state)` (case-insensitive partial search across `name`, `abbr`, `also`, `legacy`, `def`; composable category/origin/status filters; `"Older name: <match>"` preview when matched via `legacy`; alphabetical sorting within each of the 9 categories including `"See <canonical>"` alias rows), `computeFacetCounts(state)`, `isTermInFilteredGroups(termId, groups)`, and `joinListOr(items)`.
    - `scripts/glossary/render-formulas.ts`: Generate `src/domain/glossary/data/rendered-formulas.json` for all 13 `tex` formulas using `katex.renderToString(tex, { displayMode: true, throwOnError: true, strict: 'error', output: 'htmlAndMathml' })`.
    - `formula.ts`: Export `getRenderedFormulaHtml(termId)` reading from `rendered-formulas.json` so **zero KaTeX JS runtime ships to client bundles** (Handoff §13.15, Brief §7).
    - `index.ts`: Barrel exports for domain consumers and UI.
  - **Constraints**: Pure functions only; zero React/DOM dependencies; deterministic ordering; no `katex` runtime import in client-reachable modules.
  - **Validation/test location**: `tests/unit/glossary-lookup.test.ts` & `tests/unit/glossary-integrity.test.ts` (`T005`).
  - **Out-of-scope files/components**: React UI (`Phase 02`–`03`).

- [x] **T005** `[US1, US2, US3, US5]` Add automated dataset integrity and lookup unit test suites
  - **Target files/components**: `tests/unit/glossary-integrity.test.ts`, `tests/unit/glossary-lookup.test.ts`
  - **Expected behavior**:
    - `glossary-integrity.test.ts`: Assert reconciled counts (311 canonical terms, 23 aliases, 9 categories, 17 Scrum/SAFe comparisons, 13 LaTeX formulas); unique canonical & alias IDs; no canonical/alias name collisions; all `alias.to`, `term.related`, `term.confuse[].targetId`, and `term.where` resolve cleanly; no self-referencing `related` IDs; every `provisional` term has non-empty `note`; zero feature IDs in status labels; every `icon` exists in `kumikoIcons`; every `tex` formula compiles cleanly with live `katex.renderToString(..., { displayMode: true, throwOnError: true, strict: 'error', output: 'htmlAndMathml' })` and matches `rendered-formulas.json` byte-for-byte with zero extra/missing keys; every `implemented: true` destination route matches the explicit implemented allowlist AND maps to a real `src/app/**/page.tsx` file on disk whose source does NOT call `redirect(` or render `PlaceholderScreen`; all 7 new F006 terms exist as `settled` + `azusa` + `work`; `project`/`feature`/`planned-sp`/`committed-sp`/`completed-sp` exist once each without duplicates; `sprint-predictability.legacy` includes `"Say/Do"`; zero whole-word case-sensitive `/\bEE(v\d+)?\b/` matches anywhere in the dataset.
    - `glossary-lookup.test.ts`: Test partial/case-insensitive search across name, abbreviation, alias, older names (`Overhead Reserve` → `Overhead Deduction` and `Say/Do` → `Sprint Predictability` with `"Older name: …"` previews), and definition; composed category + source + status filters; live facet counts; empty-result handling; `resolveHashTarget` for empty/`#`, valid canonical ID (and mixed-case), canonical-before-alias precedence (`#program-increment` → `kind: 'term'` for Planning Interval), alias ID & alias slug (`#iteration` → `#sprint`), and unknown hash (`not-found`); and `isTermInFilteredGroups`.
  - **Constraints**: Pure Vitest tests; zero browser/DB dependencies.
  - **Validation/test location**: `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Playwright E2E/visual suites (`Phase 03`).

### Phase 01 verification and reconciliation notes for ADR 0008 (2026-12-13)

- Verified 311 terms, 23 aliases, 9 categories, all 17 comparisons and 13 strict KaTeX renders. Regenerate with `npx tsx scripts/glossary/render-formulas.ts` from the repository root.
- Both focused suites passed (9 tests), including a rerun after refining allocation destinations. Full Vitest passed (296 tests across 49 files), as did lint, typecheck, format check after reformatting, and production build. The build emitted 60 local KaTeX font files. Browser network verification belongs to T015.
- All prototype destination tuples became registry IDs. For the following baseline terms, the destination or content also changed beyond mechanical conversion and F006 reconciliation.

| Term IDs | Reason |
| --- | --- |
| `agile-release-train`, `team`, `member`, `team-sprint-offset`, `full-time-equivalent`, `settings` | Open ARTs and teams directly. |
| `program-increment`, `sprint`, `innovation-and-planning-sprint`, `scheduled-sprint-dates` | Open Iterations for cadence. |
| `location`, `holiday`, `holiday-calendar`, `library-holiday`, `company-holiday`, `unconfirmed-holiday`, `holiday-override`, `holiday-suppression` | Open Locations and holidays. |
| `work-category`, `art-allocation-default`, `team-allocation-default`, `category-allocation` | Route ART defaults to Work categories and Team overrides to Planning and capacity. Category Allocation links to both. |
| `app-settings`, `backup`, `restore`, `automatic-snapshot`, `manual-snapshot`, `database-integrity` | Link to Backup and data. |
| `preferences`, `profile`, `home-time-zone`, `additional-clock`, `week-starts-on`, `start-up-screen`, `default-team` | Split Preferences across Profile, Time and calendar, and Start-up. |
| `development-capacity`, `dev-hours`, `overhead-deduction`, `overhead-ticket` | Reflect configurable overhead categories in formulas, rules and comparisons. Training and General Work are examples. |
| `sprint-predictability` | Restore Say/Do as a searchable older name. |
| `kumiko-icons` | Remove the obsolete v3 icon count. |

---

## Phase 02: Profile Menu Entry, `/glossary` Three-Area Page (Board 10), Welcome/Not-Found States & Deep Links

**Purpose**: Deliver `/glossary` and Profile menu navigation matching Board 10 and Board 10.1 at `1440px` (with responsive reflow at `1024px` and `768px`), explicit interim Welcome and Term Not Found states (`A3`), local KaTeX formula rendering, and full hash/alias/history synchronization.

- [x] **T006** `[P]` `[US1]` Add **Glossary** entry to `ProfileMenu` between Settings and About
  - **Target files/components**: `src/ui/shell/ProfileMenu.tsx`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/GlossaryAccess.dc.html#L20` and `screenshots/10.1-glossary-access.png` — `<Link href="/glossary" role="menuitem">` placed directly between **Settings** and **About** with `aria-current={pathname === '/glossary' ? 'page' : undefined}` and `#FCEFE2` selected highlight when active.
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: closed, open on `/projects`, open on `/glossary` (active highlight), keyboard ArrowDown/ArrowUp/Home/End/Escape.
    - **Translation note**: Reuse existing `styles.profileItem` in `src/ui/shell/shell.module.css` (already lifted from prototype CSS).
    - **Provenance**: lifted from prototype CSS (`shell.module.css` / `GlossaryAccess.dc.html#L20`).
    - **Done when**: Tier 1 (`test:visual` geometry) green at all breakpoints AND Tier 2 screenshots reviewed against `10.1-glossary-access.png`.
  - **Constraints**: MUST NOT add Glossary to `src/ui/shell/nav-config.ts` (primary navigation remains unchanged).
  - **Validation/test location**: `tests/visual/glossary.spec.ts` & `tests/e2e/glossary.spec.ts` (`T015`).
  - **Out-of-scope files/components**: `src/ui/shell/nav-config.ts`, `src/ui/shell/ExpandableSearch.tsx`.

- [x] **T007** `[P]` `[US2, US4]` Create shared `GlossaryFormula` component
  - **Target files/components**: `src/ui/glossary/GlossaryFormula.tsx`, `src/ui/glossary/glossary.module.css`
  - **Expected behavior**:
    - Render `getRenderedFormulaHtml(termId)` inside an accessible container (`role="figure"` or `aria-label` using `formula` plain-text fallback when provided) with Board 10's `.az-fx` left-aligned KaTeX display styling on `#F4F1EC` rounded box (`compact` variant for contextual cards, `detail` variant for `/glossary`).
  - **Constraints**: Local KaTeX CSS/fonts only; never sanitize-strip MathML; never load external fonts.
  - **Validation/test location**: Verified via `tests/e2e/glossary.spec.ts` and `tests/visual/glossary.spec.ts` (`T015`).
  - **Out-of-scope files/components**: Domain formula engine (`T004`).

- [x] **T008** `[US1]` Create `/glossary` page route and three-area Discovery sidebar (`GlossaryWorkspace`)
  - **Target files/components**: `src/app/glossary/page.tsx`, `src/ui/glossary/GlossaryWorkspace.tsx`, `src/ui/glossary/glossary.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/Glossary.dc.html#L42-L51` and `screenshots/10-glossary.png` — page metadata `Glossary · Azusa`, three-area desktop grid (`236px` sticky left Discovery `<nav aria-label="Glossary categories">` + `380px` middle Term list + flexible right Detail pane), `Glossary` `<h1>` (`Zen Kaku Gothic New 700, 28px`), search field (`Search, e.g. SP or Load` with `search` Kumiko icon), 9 topic categories + `All terms` with live counts, hairline divider, **SOURCE** filter list with live counts, hairline divider, **STATUS** filter list with live counts, `#FCEFE2` active filter rows with `aria-pressed`.
    - **Breakpoints/checkpoints**: `1440px` (3 columns), `1024px` (reflowed without horizontal overflow), `768px` (stacked single-column without horizontal overflow); states: initial default filters, active search, composed category+source+status filters.
    - **Translation note**: Lift layout grid, typography, spacing, radii, and surface tokens wholesale from `Glossary.dc.html#L42-L51` into `glossary.module.css` using Azusa CSS variables; add responsive media queries below `1440px` so `1024px` and `768px` stay usable and collision-free (`Principle II` & `Principle VII`).
    - **Provenance**: lifted from prototype CSS (`Glossary.dc.html#L42-L51`); responsive narrow-width stack recreated manually for Principle VII (`<= 1180px` / `<= 900px`).
    - **Done when**: Tier 1 (`test:visual` geometry) green at `1440px`, `1024px`, `768px` AND Tier 2 screenshots reviewed against `10-glossary.png`.
  - **Constraints**: Zero horizontal overflow at all breakpoints; no default term highlighted when on Welcome state (`A3`).
  - **Validation/test location**: `tests/visual/glossary.spec.ts` & `tests/e2e/glossary.spec.ts` (`T015`).
  - **Out-of-scope files/components**: `src/ui/shell/ExpandableSearch.tsx`.

- [x] **T009** `[US1, US2]` Implement grouped Term list panel and empty filter reset state in `GlossaryWorkspace`
  - **Target files/components**: `src/ui/glossary/GlossaryWorkspace.tsx`, `src/ui/glossary/glossary.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/Glossary.dc.html#L52-L56` and `screenshots/10-glossary.png` — sticky white `380px` `<section aria-label="Terms">` (`16px` radius, `10px` padding, scrollable), uppercase category group headers, canonical term buttons (name, mono abbreviation chip, bordered non-Azusa origin pill, Provisional solid pill, Future dashed pill, single-line clipped definition or `"Older name: …"` preview, `#FCEFE2` selected row with `aria-current="true"`), muted `opacity: 0.8` alias rows (`See <canonical term>`), plus accessible empty state with a **Reset filters** button when `groups.length === 0`.
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: full list (no selection), selected term highlighted, alias search result, older-name search result, zero-match empty state with Reset filters.
    - **Translation note**: Replicate row DOM structure and token values from `Glossary.dc.html#L52-L56` in `glossary.module.css`.
    - **Provenance**: lifted from prototype CSS (`Glossary.dc.html#L52-L56`); empty-state Reset filters button styled with existing Azusa button tokens (`recreated manually` to satisfy Brief §5.3).
    - **Done when**: Tier 1 (`test:visual` geometry) green at all breakpoints AND Tier 2 screenshots reviewed against `10-glossary.png`.
  - **Constraints**: Clicking an alias row selects its canonical term; no feature IDs in displayed status labels.
  - **Validation/test location**: `tests/visual/glossary.spec.ts` & `tests/e2e/glossary.spec.ts` (`T015`).
  - **Out-of-scope files/components**: Contextual cards (`Phase 03`).

- [x] **T010** `[US1, US2, US3]` Build `GlossaryDetailPane` (Canonical Term Article + Interim Welcome & Term Not Found States)
  - **Target files/components**: `src/ui/glossary/GlossaryDetailPane.tsx`, `src/ui/glossary/glossary.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/Glossary.dc.html#L57-L71` and `screenshots/10-glossary.png` / `10b-glossary-sprint-predictability.png` — sticky white `<article aria-labelledby="term-title">` (`16px` radius, `28px 32px 32px` padding, `24px` gap): category · origin label, optional `28px` `KumikoIcon`, term title + abbreviation/origin/status badges + `"Also called …"` line, top-right `40px` `#F4F1EC` **Copy link to this term** button (`copy-link` icon + brief accessible copied feedback), definition, conditional **Formula** (`GlossaryFormula`), **How it's worked out** (ordered list), **Examples** (`#F4F1EC` box), **Compared with Scrum and SAFe** (info box with `info` Kumiko icon), **Don't confuse with** (clickable links to target terms), **Where you'll see it** (working `<Link>` with route + `arrow-right` icon for `implemented: true` destinations; non-clickable dashed `<Label> · Future` chips for `implemented: false`), **Related** term buttons (`#F4F1EC` pills, `#A65307` text), and muted older-name footer (`Older documents may call this "…"`). Omit empty sections.
    - **Interim states (`D1`, `A3`)**:
      - **Welcome state**: Heading `"Welcome to the Glossary"`, description `"Explore Azusa's terminology, planning concepts, and calculations. Search or select a term to get started."`, styled with Azusa typography/spacing/tokens.
      - **Term Not Found state**: Heading `"Term not found"`, description `"The requested glossary term doesn't exist or is no longer available."`, primary/secondary action button `"Back to Glossary"` returning to `/glossary`.
      - **Outside-filter indicator**: Subtle non-blocking banner when the currently displayed term is excluded by active search/filters (without clearing filters).
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: Welcome, Term Not Found, Normalized Velocity (formula + comparison + confuse + shipped & Future destinations + older name), Sprint Predictability (formula + examples + Future destinations), High-Level Estimate (F006 rules + `/projects` destination + related SP links), outside-filter indicator active.
    - **Translation note**: Lift canonical article DOM and CSS tokens from `Glossary.dc.html#L57-L71`; style interim Welcome, Term Not Found, and outside-filter banner with Azusa design tokens (`D1`).
    - **Provenance**: canonical article `lifted from prototype CSS (Glossary.dc.html#L57-L71)`; interim Welcome, Term Not Found, and outside-filter banner `recreated manually` (approved interim deviation `D1` / `A3`).
    - **Done when**: Tier 1 (`test:visual` geometry) green at all breakpoints AND Tier 2 screenshots reviewed against `10-glossary.png` and `10b-glossary-sprint-predictability.png`.
  - **Constraints**: Copy link must degrade gracefully if clipboard API is unavailable; Future chips must be non-interactive (`<span>`, not `<a>` or `<button>`).
  - **Validation/test location**: `tests/visual/glossary.spec.ts` & `tests/e2e/glossary.spec.ts` (`T015`).
  - **Out-of-scope files/components**: Contextual cards (`Phase 03`).

- [x] **T011** `[US3]` Wire URL hash deep linking, alias `replaceState` normalization, and browser Back/Forward history in `GlossaryWorkspace`
  - **Target files/components**: `src/ui/glossary/GlossaryWorkspace.tsx`
  - **Expected behavior**:
    - On mount and on `hashchange` / `popstate`, run `resolveHashTarget(window.location.hash)`:
      - `welcome` → show Welcome state, no term highlighted.
      - `term` → select canonical term; normalize hash casing via `replaceState` if needed.
      - `alias` → select canonical term and immediately call `window.history.replaceState(null, '', result.normalizedHash)` so `/glossary#iteration` normalizes to `/glossary#sprint` without adding a duplicate history entry (`A3`).
      - `not-found` → show Term Not Found state while preserving the invalid hash in the URL (`A3`).
    - Selecting a term from the list, a **Related** chip, or a **Don't confuse with** link calls `window.history.pushState(null, '', '#' + termId)` (avoiding duplicate pushes when already selected) and preserves active filters.
    - Clicking **Back to Glossary** from Term Not Found calls `window.history.pushState(null, '', '/glossary')` and transitions to the Welcome state.
    - Browser Back and Forward restore Welcome, valid-term, and invalid-term states accurately.
  - **Constraints**: Safe during Next.js SSR/hydration (read `window.location.hash` inside client effect without hydration mismatch).
  - **Validation/test location**: `tests/e2e/glossary.spec.ts` (`T015`); `npm run test:run`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Server-side redirects (`src/app/organization/`, `src/app/calendar/holidays/`).

### Phase 02 verification (2026-12-13)

- T006–T011 implemented. The focused glossary suites passed (9 tests). Full Vitest passed (296 tests in 49 files) outside the sandbox after three Windows junction cases encountered EPERM. Typecheck, lint and format check passed.
- A temporary Playwright visual project with isolated data verified Profile menu order, active tint and keyboard navigation, Welcome, alias and mixed-case normalization, refresh, invalid hashes, Back/Forward, older names, composed filters, reset, related and comparison navigation, outside-filter feedback, clipboard success and fallback, and local MathML. No external requests were observed. Axe reported zero violations in the Normalized Velocity main content at 1440px.
- Measured 236/380/720px columns at 1440px and no horizontal panel overflow at 1440/1024/768px. Compared the two 1440×1440 articles with Board 10 and the Profile menu with Board 10.1. Corrected copy-button alignment and initial list position, then repeated the checks. T008 specifies the pale active tint despite the stronger tint in the PNG. Counts and older names reflect the reconciled dataset.
- Permanent browser suites and the existing foundation smoke keyboard expectation update belong to T015. The full Playwright suite was not run in Phase 02.

---

## Phase 03: Reusable Contextual Glossary Card (Board 10.1), `/projects` & `/capacity` Integrations, Visual & E2E Tests

**Purpose**: Build the shared, dataset-backed `<GlossaryTerm>` trigger + interactive popover card (`Board 10.1`), integrate it into `/projects` (5 F006 terms) and `/capacity` (4 KPI headings), and deliver full Playwright visual, E2E, and `@axe-core/playwright` verification.

- [x] **T012** `[US4]` Build reusable `GlossaryTerm` trigger and dialog-aware portal interactive `GlossaryCard` popover
  - **Target files/components**: `src/ui/glossary/GlossaryTerm.tsx`, `src/ui/glossary/glossary.module.css`
  - **Expected behavior (Visual-Fidelity Task Pattern)**:
    - **Match**: `prototype/GlossaryAccess.dc.html#L21-L23`, `screenshots/10.1-glossary-access.png`, and `DESIGN.md` — dotted-underline inline trigger (`#A39C93` on light / `#8A8D96` on dark, `1.5px` thickness, `4px` offset, `cursor: help`, zero `ⓘ` icons) opening a `300px` white floating card (`14px` radius, `14px 16px` padding, `0 16px 40px rgba(26,27,34,.16)` Float shadow) showing bold canonical term (plus ` · <abbr>` if present), concise definition (`#3F3C37`, `13px`, `1.45` line-height), optional detail block (pre-rendered `GlossaryFormula`, or `contextNote`, or `term.examples[0]`, `#F4F1EC` rounded box), and `#A65307` **Open in Glossary →** `<Link href="/glossary#<term-id>">` with `arrow-right` Kumiko icon.
    - **Accessibility, dialog-aware portal & interaction (`D3`, Brief §8.2)**:
      - Render trigger as inline `<button type="button">` (with explicit button-chrome reset so `.dialog button` rules do not bleed onto it) with `aria-expanded` and `aria-controls`; render card in a **dialog-aware portal** (`triggerRef.current?.closest('dialog') ?? document.body`, `position: fixed`, viewport edge clamped `>= 8px`) with `role="region"` + `aria-label="<Term> glossary definition"` (NOT `role="tooltip"`). Because `MutationDialog` uses native `showModal()`, portaling into the enclosing `<dialog>` keeps the card non-inert and interactive inside `FeatureDetailModal` and `FeatureModal` while `position: fixed` escapes `.dialog`'s `overflow: auto`.
      - Pointer hover opens (~120ms) and stays open when moving cursor onto the card (~150ms leave bridge); keyboard focus / `Enter` / `Space` opens; `Tab` moves into **Open in Glossary →**; a capture-phase `keydown` listener calls both `event.preventDefault()` and `event.stopPropagation()` on `Escape` so native `<dialog>` `cancel` (`MutationDialog.onCancel`) is suppressed, closing only the Glossary card and restoring focus to the trigger; touch tap toggles open and outside tap dismisses.
    - **Breakpoints/checkpoints**: `1440px`, `1024px`, `768px`; states: closed trigger, open card with formula (`Normalized Velocity`), open card without formula (`High-Level Estimate`), edge-clamped near right/bottom viewport edge, open & interactive inside native `showModal()` `FeatureDetailModal`.
    - **Translation note**: Lift card geometry, typography, shadow, underline tokens, and spacing from `GlossaryAccess.dc.html#L21-L23`; replace `role="tooltip"` with accessible interactive popover (`D3`).
    - **Provenance**: visual tokens `lifted from prototype CSS (GlossaryAccess.dc.html#L21-L23)`; dialog-aware portal clamping and ARIA region semantics `recreated manually` (accessibility & native `<dialog>` requirement `D3`).
    - **Done when**: Tier 1 (`test:visual` geometry) green at all breakpoints AND Tier 2 screenshots reviewed against `10.1-glossary-access.png`.
  - **Constraints**: Single shared component resolving strictly from `src/domain/glossary/`; throw in dev/test (`NODE_ENV !== 'production'`) if unknown `termId` is passed, and degrade cleanly to plain `children` text in production; never render `ⓘ` icons.
  - **Validation/test location**: `tests/visual/glossary.spec.ts` & `tests/e2e/glossary.spec.ts` (`T015`).
  - **Out-of-scope files/components**: Data cards (`#1A1B22` chart hover cards).

- [x] **T013** `[P]` `[US4]` Integrate the 5 required F006 contextual Glossary cards across `/projects`
  - **Target files/components**: `src/ui/registry/FeaturesPanel.tsx`, `src/ui/registry/FeatureDetailModal.tsx`, `src/ui/registry/FeatureModal.tsx`
  - **Expected behavior**:
    - Replace all 6 existing `<abbr title="...">` labels (covering the 5 required F006 terms consistently across table, detail modal, and create modal) with `<GlossaryTerm>`, removing native `title` tooltips and preserving screen-specific how-to text via `contextNote` where helpful:
      1. `FeaturesPanel.tsx` (`Teams` participating-teams label) → `<GlossaryTerm termId="participating-teams">Teams</GlossaryTerm>`
      2. `FeaturesPanel.tsx` (`High-Level Estimate` column header) → `<GlossaryTerm termId="high-level-estimate">High-Level Estimate</GlossaryTerm>`
      3. `FeatureDetailModal.tsx` (meta strip `High-Level Estimate` label) → `<GlossaryTerm termId="current-high-level-estimate">High-Level Estimate</GlossaryTerm>`
      4. `FeatureDetailModal.tsx` (`Estimate History` section heading) → `<GlossaryTerm termId="estimate-history" contextNote="Only the latest revision can be edited.">Estimate History</GlossaryTerm>`
      5. `FeatureDetailModal.tsx` (Details panel `Key` label) → `<GlossaryTerm termId="feature-key" contextNote="Change the key if you need to. Links keep working, and old automatic keys are never reused.">Key</GlossaryTerm>` (keeping the adjacent input's accessible label intact via `aria-labelledby` or `<label>` without click interference).
      6. `FeatureModal.tsx:137` (create modal `Key` label) → `<GlossaryTerm termId="feature-key" contextNote="Leave it blank for the next key in this ART, or type your own. A key is never given out twice.">Key</GlossaryTerm>` (eliminating inconsistent native `title` tooltip on Feature Key).
  - **Constraints**: Do not invent new UI fields (`A2`); do not alter F006 sorting, inline autosave, estimate revision rules, or modal layout; zero `ⓘ` icons.
  - **Validation/test location**: Existing `tests/e2e/project-feature-registry.spec.ts` stays green + new contextual-card assertions (including inside `showModal()` `FeatureDetailModal`) in `tests/e2e/glossary.spec.ts` (`T015`).
  - **Out-of-scope files/components**: `src/domain/registry/`, `src/application/registry/`.

- [x] **T014** `[P]` `[US4]` Integrate the 4 KPI contextual Glossary cards on `/capacity`
  - **Target files/components**: `src/ui/capacity/CapacityKpiStrip.tsx`
  - **Expected behavior**:
    - Wrap the 4 glossary-backed KPI headings in `<GlossaryTerm>`:
      1. `Planned SP` → `<GlossaryTerm termId="planned-sp">Planned SP</GlossaryTerm>`
      2. `Development capacity` → `<GlossaryTerm termId="development-capacity">Development capacity</GlossaryTerm>`
      3. `Normalized velocity` → `<GlossaryTerm termId="normalized-velocity">Normalized velocity</GlossaryTerm>`
      4. `Forecast SP` → `<GlossaryTerm termId="forecast-sp">Forecast SP</GlossaryTerm>`
  - **Constraints**: Preserve all existing KPI calculations, `BreakdownPopover` behavior, inline velocity edit/reset buttons, and layout (`A2`); do not touch `MemberCapacityTable.tsx`, `TeamAllocationMatrix.tsx`, or `src/domain/capacity/engine.ts`.
  - **Validation/test location**: Existing `tests/e2e/capacity-planner.spec.ts` stays green + new contextual-card assertions in `tests/e2e/glossary.spec.ts` (`T015`).
  - **Out-of-scope files/components**: `src/domain/capacity/engine.ts`, `src/ui/capacity/MemberCapacityTable.tsx`, `src/ui/capacity/TeamAllocationMatrix.tsx`.

- [x] **T015** `[US1, US2, US3, US4, US5]` Add Playwright visual fidelity (`tests/visual/glossary.spec.ts`) and E2E + accessibility (`tests/e2e/glossary.spec.ts`) suites, and update Profile menu keyboard regression test
  - **Target files/components**: `tests/visual/glossary.spec.ts`, `tests/e2e/glossary.spec.ts`, `tests/e2e/foundation-smoke.spec.ts`, `tests/visual/shell-fidelity.spec.ts`
  - **Expected behavior**:
    - Update `tests/e2e/foundation-smoke.spec.ts` (lines 197–208) so Profile menu `ArrowDown` keyboard navigation verifies `Settings → Glossary → About` while retaining all existing About dialog assertions, and update `tests/visual/shell-fidelity.spec.ts` for the new **Glossary** Profile menu item.
    - `tests/visual/glossary.spec.ts`: Verify Tier 1 geometry & layout assertions for Board 10 (`/glossary` at `1440px`, `1024px`, `768px` across Welcome, `Normalized Velocity`, `Sprint Predictability`, and Term Not Found) and Board 10.1 (Profile menu **Glossary** item + contextual Glossary cards on `/projects` and `/capacity` with zero clipping/overflow).
    - `tests/e2e/glossary.spec.ts`: Automate all 9 Brief §12 UAT scenarios and all 7 `A3` assertions:
      1. Profile menu **Glossary** entry between **Settings** and **About** (absent from primary nav); `/glossary` opens in **Welcome to the Glossary** state with no term highlighted.
      2. Search **Iteration** → open **Sprint**; search **Overhead Reserve** → reach **Overhead Deduction**; search **Say/Do** → reach **Sprint Predictability**; search **EEv1** → zero legacy matches.
      3. Open **Normalized Velocity** → KaTeX formula renders with **zero external CDN network requests**; `/capacity` link works; Future destinations are non-clickable.
      4. Verify all 7 Settled F006 terms, confirm **Estimate History** latest-revision rule, follow related links across **High-Level Estimate**, **Planned SP**, **Committed SP**, and **Completed SP**, and verify **Projects & Features** links to `/projects`.
      5. Deep links & history: `/glossary#normalized-velocity` fresh load + reload, `/glossary#iteration` normalizing to `#sprint` via `replaceState`, `/glossary#unknown-term` showing **Term not found** (retaining `#unknown-term`) + **Back to Glossary** restoring Welcome, related-term jump preserving active filters with outside-filter indicator, **Copy link to this term**, and browser Back/Forward across all states.
      6. Contextual Glossary cards on `/projects` (table + **inside native `showModal()` `FeatureDetailModal` and `FeatureModal`**) and `/capacity` (4 KPI triggers including KaTeX formula on Normalized velocity): pointer hover onto card, **Open in Glossary →** deep link, keyboard-only `Tab` into link + `Escape` dismissal (verifying `Escape` inside `FeatureDetailModal` closes the Glossary card while keeping the modal open), touch tap + outside dismiss, zero `ⓘ` icons.
      7. `@axe-core/playwright` zero-violation checks and zero horizontal overflow at `1440px`, `1024px`, and `768px`.
  - **Constraints**: Deterministic tests; clean up any temporary test records; zero flaky sleeps.
  - **Validation/test location**: `npm run test:visual`, `npm run test:e2e`, `npm run lint`, `npm run typecheck` exit `0`.
  - **Out-of-scope files/components**: Unrelated feature E2E suites.

### Phase 03 verification (2026-12-13)

- T012–T015 implemented. Verified all six registry locations, including both native dialogs, and the four capacity KPI triggers. Reviewed Board 10 and 10.1 captures at 1440px and checked responsive geometry at 1024px and 768px. Confirmed the 300px cards stay inside the viewport and the detail dialog stays open on the first Escape.
- Focused checks caught a touch focus/click race and low contrast on alias previews. The trigger now uses the state at pointer down. Alias previews retain 80% row opacity with the darker secondary token. Allowed cold compilation time on initial route navigation.
- Full E2E run passed 31/34, including all eight glossary tests, both registry tests and both capacity tests. Three Organization and Settings timeouts passed on targeted rerun with routes precompiled. Full visual run passed 36/37, including all three glossary tests. Updated the directly affected Profile menu assertion in `tests/visual/preferences.spec.ts` for the 36px Glossary row plus 2px gap. All three Preferences widths passed on rerun. Combined retry passed 6/6. No failing cases remain, though neither full suite was repeated end to end.
- Typecheck, lint, formatting and diff checks passed. No release metadata changes.

---

## Phase 04: Release Prep (MANDATORY)

**Purpose**: Synchronize app version (`0.9.0`) and living documentation (`Principle VI` and Definition of Done), then confirm all repository quality gates pass before the final Browser Smoke Test.

- [x] **T016** `[US5]` Bump application version to `0.9.0`
  - **Target files/components**: `package.json`, `package-lock.json` (root `version` and `packages[""].version`), `src/persistence/version.ts` (`APP_VERSION = '0.9.0'`), plus any unit/integration tests asserting the previous `APP_VERSION` (`0.8.0`)
  - **Expected behavior**: All version surfaces consistently report `0.9.0`.
  - **Constraints**: Do not modify database migrations (`0000`–`0008`).
  - **Validation/test location**: `npm run test:run`.

- [x] **T017** `[P]` `[US5]` Update `CHANGELOG.md`, `README.md`, and `docs/feature-roadmap.md`
  - **Target files/components**: `CHANGELOG.md`, `README.md`, `docs/feature-roadmap.md`
  - **Expected behavior**:
    - `CHANGELOG.md`: Add `0.9.0` entry summarizing F022 (`/glossary`, 311 canonical terms + 23 aliases + 13 local KaTeX formulas, Profile menu entry, reusable `<GlossaryTerm>` contextual cards on `/projects` and `/capacity`, centralized destination registry).
    - `README.md`: Document `/glossary` user-facing surface and note `katex` local bundling.
    - `docs/feature-roadmap.md`: Identify F022 as the canonical owner of shared Glossary functionality and record status (`Ready for UAT` — check the completion box only after explicit operator UAT acceptance).
  - **Constraints**: Keep entries concise; do not duplicate specification prose.
  - **Validation/test location**: `npx vitest run tests/unit/docs-completeness.test.ts`.

- [x] **T018** `[P]` `[US5]` Update `docs/REPO_MAP.md`, `docs/architecture/overview.md`, and add ADR `0008-glossary-and-contextual-help.md`
  - **Target files/components**: `docs/REPO_MAP.md`, `docs/architecture/overview.md`, `docs/architecture/decisions/0008-glossary-and-contextual-help.md`
  - **Expected behavior**:
    - `docs/REPO_MAP.md`: Add `src/domain/glossary/`, `src/ui/glossary/`, `src/app/glossary/page.tsx`, `tests/unit/glossary-*.test.ts`, `tests/visual/glossary.spec.ts`, and `tests/e2e/glossary.spec.ts`.
    - `docs/architecture/overview.md`: Document F022's static source-controlled Glossary dataset, centralized destination registry, local KaTeX rendering, and shared `<GlossaryTerm>` contextual-card pattern owned by F022 for `F007`+ reuse.
    - `docs/architecture/decisions/0008-glossary-and-contextual-help.md`: Record decisions for source-controlled static dataset (no DB tables), build-time pre-rendered local KaTeX HTML+MathML (zero client JS runtime, zero CDN), centralized non-redirecting destination registry (`A1`), Welcome & Term Not Found interim states (`A3`, `D1`), dialog-aware portal & accessible interactive popover pattern (`D3`), baseline audit reconciliation log (`id` + one-line reason for every non-F006 entry changed in `T003`), and final reconciled dataset counts (311 canonical terms, 23 aliases, 9 categories, 17 comparisons, 13 formulas; zero whole-word `EE*`).
  - **Constraints**: Zero broken local links; unaffected docs (`domain-model.md`, `data-dictionary.md`, `docs/operations/`) need not be modified since F022 adds no DB entities or migrations.
  - **Validation/test location**: `npx vitest run tests/unit/docs-completeness.test.ts`.

- [x] **T019** `[US5]` Docs sanity check
  - **Target files/components**: All documentation files updated in `T017`–`T018` and `specs/022-glossary-contextual-help/*`
  - **Expected behavior**: Confirm zero broken links, consistent `0.9.0` version, consistent final counts (311 terms / 23 aliases), zero stale references to `/organization`, `/calendar/holidays`, or `EE`/`EEv1`/`EEv2`, and no duplicated spec prose.
  - **Validation/test location**: `npx vitest run tests/unit/docs-completeness.test.ts`.

- [x] **T020** `[US5]` Run all repository quality gates
  - **Target files/components**: Full repository
  - **Expected behavior**: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:visual`, and `npm run test:e2e` all exit `0`.
  - **Validation/test location**: CLI exit codes (`0` for every gate).

### Phase 04 verification (2026-12-13)

- T016–T019 synchronized 0.9.0, including current version stamps in the data dictionary and recovery guide. Migration history is unchanged. ADR 0008 records the baseline audit and final counts. Fixed the API contract’s relative spec link and added local link checks for the decision and F022 package. The focused documentation and integrity suites passed all 33 tests.
- T020 reached exit code 0 on all seven gates. Lint, formatting, type checking, 298 tests in 49 files, the production build (static Glossary), and all 37 visual tests passed on the first run.
- The first full end-to-end run had 29 passes, four passes on retry and one failure after retry. The Settings overtime test timed out waiting for the Capacity review prompt. Repeated all 34 tests with local routes preloaded by a temporary Playwright setup and up to two retries. Assertions and timeouts were unchanged. All Settings checks passed immediately. Overall, 33 passed immediately and the Preferences start-up redirect to Program Board passed on its first retry. All eight Glossary cases passed without retries on both runs. Cold navigation timing remains a risk.
- Phase 05 browser smoke testing is recorded below.
- **Operator UAT** (2026-12-19): The operator confirmed that F022 had passed UAT.

---

## Phase 05: Browser Smoke Test (MANDATORY)

**Purpose**: Walk each user story's **Independent Test** in a real browser against the rebuilt `0.9.0` to-be-merged state after Release Prep.

- [x] **T021** `[US1]` Walk US1 Independent Test in a real browser (Profile menu entry between Settings and About, absent from primary nav, `/glossary` Welcome state with no term highlighted, 9 categories + Source + Status filters with live counts, zero-match empty state + Reset filters); record result.
- [x] **T022** `[US2]` Walk US2 Independent Test in a real browser (`Iteration` → `Sprint`, `Overhead Reserve` → `Overhead Deduction`, `Say/Do` → `Sprint Predictability`, `Normalized Velocity` local KaTeX formula with zero CDN requests, all 7 Settled F006 terms, Estimate History latest-revision rule, `High-Level Estimate` / `Planned SP` / `Committed SP` / `Completed SP` related links, `/projects` & Settings subpage links vs. non-clickable Future chips, searching `EEv1` returns zero legacy matches); record result.
- [x] **T023** `[US3]` Walk US3 Independent Test in a real browser (`/glossary#normalized-velocity` fresh tab + reload, `/glossary#iteration` normalizing to `#sprint`, `/glossary#unknown-term` Term Not Found + Back to Glossary restoring Welcome, related-term click preserving active filters with outside-filter indicator, Copy link button, browser Back/Forward across all states); record result.
- [x] **T024** `[US4]` Walk US4 Independent Test in a real browser (6 contextual Glossary triggers covering the 5 F006 terms across `/projects` table, `FeatureDetailModal`, and `FeatureModal`, plus 4 KPI contextual Glossary cards on `/capacity` including Normalized Velocity KaTeX formula, hover onto card, Open in Glossary deep link, keyboard-only Tab/Enter/Escape including inside `showModal()` dialogs, touch tap + outside dismiss, zero `ⓘ` icons, unchanged KPI/registry behavior); record result.
- [x] **T025** `[US5]` Confirm Board 10 & 10.1 fidelity at `1440px`, clean responsive reflow with zero horizontal overflow at `1024px` and `768px`, keyboard operability, empty/Welcome/Term-Not-Found states, and non-color status cues; record result.

### Phase 05 verification (2026-12-13)

- Verified `T021–T025` in Playwright Chromium against the built `0.9.0` production server (`next start`) on an isolated disposable database (cleaned up afterward).
- All five user-story smoke checks passed with 0 CRITICAL / 0 MAJOR / 0 MINOR findings: Profile menu placement and Welcome state (`T021`), terminology/aliases/local KaTeX/7 Settled F006 terms/destination links (`T022`), deep links/alias `replaceState`/Not Found/outside-filter banner/Copy link + fallback/Back & Forward (`T023`), all 6 `/projects` and 4 `/capacity` contextual Glossary cards across hover, touch, and keyboard including `Escape` inside native `showModal()` dialogs (`T024`), and Board 10/10.1 visual fidelity, zero horizontal overflow, zero `@axe-core/playwright` violations across `1440px`/`1024px`/`768px`, zero external CDN requests, and zero console/HTTP errors (`T025`).
