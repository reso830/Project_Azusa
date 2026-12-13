# Feature Specification: Glossary & Contextual Help

**Feature Branch**: `022-glossary-contextual-help`  
**Created**: 2026-12-13  
**Status**: Ready for Planning  
**Input**: `docs/features/022-glossary-contextual-help.md` (v0.2, 2026-12-12)  
**Design Reference**: `docs/handoffs/azusa-handoff-v4.0.zip` (`AZUSA_HANDOFF_v4.0.md` §§6, 7.4, 11, 13.5, 13.15, 14.5; `DESIGN.md`; `prototype/Glossary.dc.html` [Board 10]; `prototype/GlossaryAccess.dc.html` [Board 10.1]; `screenshots/10-glossary.png`, `screenshots/10b-glossary-sprint-predictability.png`, `screenshots/10.1-glossary-access.png`)

---

## Clarifications

### Session 2026-12-13

- **Q1 ("Where you'll see it" route reconciliation — Brief §6.4, §9 vs. Prototype v4.0)**: *How should "Where you'll see it" destinations reconcile the v4.0 prototype against currently shipped routes (F020 Settings, F021 Preferences, F006 Projects)?*  
  → **A1**: Replace outdated prototype destinations with canonical, currently implemented application routes:
  - Replace `/organization` with the appropriate F020 Settings section (e.g. `/settings/organization/arts-and-teams`, `/settings/organization/iterations`, etc.).
  - Replace `/calendar/holidays` with `/settings/organization/locations-and-holidays`.
  - Link to `/projects` for the F006 Project & Feature Registry.
  - Include implemented F021 Preferences subpages (`/preferences/profile`, `/preferences/time-and-calendar`, `/preferences/start-up`) and F020 Settings subpages (`/settings/organization/arts-and-teams`, `/settings/organization/iterations`, `/settings/organization/locations-and-holidays`, `/settings/art/work-categories`, `/settings/team/planning-and-capacity`, `/settings/app/backup-and-data`) where relevant — never linking to redirect-only routes (`/settings`, `/preferences`, `/organization`, `/calendar/holidays`).
  - Link directly to the most specific applicable destination rather than always linking to `/settings`.
  - Keep unimplemented screens and settings sections as non-clickable **Future** indicators, even when placeholder routes exist (e.g. `/backlog`, `/dashboard`, `/iteration`, `/pi-brief`, `/program-board`, `/sprint-planning`, and unbuilt Settings tabs such as Workflows, Sprint board, Work item templates, Tags).
  - Use stable destination identifiers mapped centrally to application routes, avoiding duplicated hardcoded URLs across glossary entries.
  - Validate that every clickable destination is implemented and usable.
  - Do not implement future screens or change existing navigation as part of F022.

- **Q2 (Contextual Glossary card scope on `/projects` and `/capacity` — Brief §4.5, §8.3)**: *How many contextual Glossary card triggers should F022 integrate on `/capacity` alongside the 5 required F006 terms on `/projects`?*  
  → **A2**: Integrate the 5 required F006 terms on `/projects` (**Feature Key**, **High-Level Estimate**, **Current High-Level Estimate**, **Estimate History**, and **Participating Teams** where displayed) and the 4 glossary-backed KPI headings on `/capacity` (**Planned SP**, **Development Capacity**, **Normalized Velocity**, and **Forecast SP**):
  - Reuse the same shared Glossary trigger and contextual-card components across both screens.
  - Resolve definitions, formulas, and deep links from the canonical dataset.
  - Support pointer, keyboard, and touch interaction consistently.
  - Preserve existing KPI calculations, layout, and behavior.
  - Only attach triggers to labels that actually exist in the implemented screens; do not invent additional UI fields solely to meet the count.
  - Defer broader Capacity Planner table-header integration (FTE, Dev days, Overhead) to a later improvement.

- **Q3 (Default selection, invalid/alias hashes & filtered-out related terms — Brief §9 vs. Prototype v4.0)**: *What behavior do you want for `/glossary` default selection, invalid/alias hashes, and clicking a related term hidden by active filters?*  
  → **A3**: Override the prototype's auto-selected default term with explicit Welcome and Term Not Found states:
  - **Welcome / blank state**: Opening `/glossary` without a hash MUST NOT automatically select or highlight a term. Display a dedicated Welcome state in the right-hand detail pane (interim heading: *"Welcome to the Glossary"*, description: *"Explore Azusa's terminology, planning concepts, and calculations. Search or select a term to get started."*) while keeping search, filters, and the term list available.
  - **Invalid term state**: Opening `/glossary#<invalid-id>` displays a dedicated **Term Not Found** state in the detail pane (interim heading: *"Term not found"*, description: *"The requested glossary term doesn't exist or is no longer available."*, action: *"Back to Glossary"*). Do NOT silently fall back to `normalized-velocity` or another term. Keep the invalid hash in the URL until the operator selects another term or clicks **Back to Glossary** (which returns to `/glossary` and restores the Welcome state). Keep search, filters, and the term list accessible.
  - **Valid and alias navigation**: Valid hashes select their corresponding canonical term. Alias hashes (e.g. `#iteration`, `#alias-iteration`) resolve to their canonical IDs (`#sprint`) and normalize the URL using `replaceState`. Clicking related terms or "Don't confuse with" links updates the selected term and supports browser Back/Forward navigation. Related terms MUST open even when excluded by active search/filters, preserving the active search and filters and displaying a subtle explanatory indicator that the selected term is outside the current filtered results.
  - **Interim UI**: Implement Welcome and Term Not Found states now using existing Azusa typography, spacing, colours, and component conventions; do not block F022 on updated Claude Design prototypes.

- **Q4 (Status of the 7 new F006 terms & legacy `EE`/`EEv1`/`EEv2` labels — Brief §4.1, §4.2)**: *What status should the 7 new F006 terms carry, and should superseded draft names (`EE`, `EEv1`, `EEv2`) appear as muted older-name references?*  
  → **A4**: Mark all seven new F006 terms (**Projects & Features**, **Feature Key**, **Owning Team**, **Participating Teams**, **High-Level Estimate**, **Current High-Level Estimate**, and **Estimate History**) as **Settled**, aligned with the accepted F006 implementation, and omit `EE`, `EEv1`, and `EEv2` entirely (not as canonical entries, aliases, older-name references, or searchable terms — they were abandoned draft labels, not shipped terminology). Use **High-Level Estimate** and **Estimate History** consistently, with **Revision 1**, **Revision 2**, etc. for revision labels, and clearly distinguish implemented High-Level Estimate functionality from future Story-derived Feature SP roll-ups.

---

## Problem Statement

Azusa blends established Scrum Guide and SAFe 6.0 terminology with application-specific planning, capacity, commitment, work-item, and reporting concepts. As Milestone 1 progresses from the Project & Feature Registry (`F006`) into Stories/Bugs (`F007`), Backlog (`F008`), PI Planning (`F009`–`F012`), Execution (`F013`–`F015`), and Reporting (`F016`–`F018`), operators need a single authoritative source of truth for what each term means, how formulas are calculated, how Azusa differs from Scrum/SAFe, and how closely related concepts (such as **High-Level Estimate**, **Planned SP**, **Committed SP**, and **Completed SP**) remain distinct.

F022 delivers the centralized, searchable **Glossary** at `/glossary`, reconciles and extends the v4.0 canonical terminology dataset with accepted F006 terminology and live application destinations, renders all formulas locally with KaTeX, and introduces reusable contextual **Glossary cards** integrated into representative F006 (`/projects`) and Capacity Planner (`/capacity`) screens so subsequent features (`F007`+) can attach contextual help using stable canonical IDs without duplicating definitions.

---

## Scope

### In Scope

1. **Canonical Glossary Dataset (Source-Controlled)**:
   - Import and reconcile the v4.0 baseline dataset (`304` canonical terms, `23` alias rows, `9` topic categories, `17` Scrum/SAFe comparisons, `13` LaTeX formulas) in typed, source-controlled TypeScript/JSON modules.
   - Preserve the exact 9 topic categories without adding a separate F006 category:
     1. Organization & Cadence (`org`)
     2. Capacity & Forecasting (`capacity`)
     3. Work Items & Categories (`work`)
     4. PI Planning & Commitments (`pi`)
     5. Sprint Execution (`sprint`)
     6. Dependencies & Workflows (`flow`)
     7. Metrics & Reporting (`metrics`)
     8. Calendar & Availability (`calendar`)
     9. Settings & Preferences (`settings`)
   - Add the **7 new Settled, Azusa-origin F006 canonical entries** under **Work Items & Categories** (`A4`), bringing the dataset to **311 canonical terms** (final reconciled counts documented in code/docs):
     - `projects-and-features` (**Projects & Features**)
     - `feature-key` (**Feature Key**)
     - `owning-team` (**Owning Team**)
     - `participating-teams` (**Participating Teams**)
     - `high-level-estimate` (**High-Level Estimate**)
     - `current-high-level-estimate` (**Current High-Level Estimate**)
     - `estimate-history` (**Estimate History**)
   - Update existing canonical entries without creating duplicates:
     - **Project** (`project`): ART ownership, multi-PI lifetime, multiple derived participating Teams, no dedicated Project-level capacity/workflow, 6-digit hex colour, and moving Features to another Project within the same ART before deleting an empty Project.
     - **Feature** (`feature`): exactly one Project, one owning Team, one PI; immutable internal ID separate from editable Feature Key; optional target date; High-Level Estimate & Estimate History; 16 predefined pastel colour tokens; planned span derived from associated work rather than manually entered dates.
     - **Planned SP** (`planned-sp`), **Committed SP** (`committed-sp`), and **Completed SP** (`completed-sp`, with **Actual SP** retained as its alias): clarify Feature-level roll-up semantics and make explicit that **High-Level Estimate ≠ Planned SP ≠ Committed SP ≠ Completed SP**.
   - Reconcile terminology accuracy against accepted decisions (F001–F005, F020, F021, F006): Sprint as UI term with Iteration as alias; Overhead Deduction distinct from Buffer and reflecting F003/F004's general `overhead`-kind categories rather than fixed sample categories; Sprint Predictability replacing Say/Do (with `"Say/Do"` searchable as an older name); no `EE`/`EEv1`/`EEv2` whole-word references anywhere; Scrum/SAFe comparisons accurate without implying Scrum mandates Story Points, velocity, or Azusa formulas; no feature IDs in displayed status labels.
   - Centralized destination registry mapping stable destination IDs to canonical, non-redirecting implemented routes (`/projects`, `/capacity`, `/calendar`, `/preferences/profile`, `/preferences/time-and-calendar`, `/preferences/start-up`, `/settings/organization/arts-and-teams`, `/settings/organization/iterations`, `/settings/organization/locations-and-holidays`, `/settings/art/work-categories`, `/settings/team/planning-and-capacity`, `/settings/app/backup-and-data`) or marking unimplemented screens/tabs as **Future** (`A1`).

2. **Glossary Page (`/glossary`) & Profile Menu Navigation**:
   - Add `/glossary` route (`<title>`: `Glossary · Azusa`) accessible from the **Profile menu** between **Settings** and **About** (following Board 10.1), with `aria-current="page"` when active. Do NOT add Glossary to the primary navigation menu (`PI` / `Capacity` / `Sprint` / `Insights`).
   - Three-area Board 10 layout at `1440px` (adapting cleanly at `1024px` and `768px` without horizontal overflow):
     - **Left — Discovery**: `Glossary` heading, search input (`Search, e.g. SP or Load`), topic categories with live counts, **Source** filters (`All sources`, `Azusa`, `Scrum Guide`, `SAFe`, `Agile practice`) with counts, and **Status** filters (`Any status`, `Settled`, `Provisional`, `Future`) with counts.
     - **Middle — Term list**: Grouped by category, alphabetically sorted within each group, showing canonical terms (with abbreviation badge, non-Azusa origin pill, Provisional/Future badge, short definition preview or `"Older name: …"` match hint, and selected `#FCEFE2` highlight) plus alias rows (`See [canonical term]`) that select the canonical entry. Clear empty state with a **Reset filters** action when no terms match.
     - **Right — Term details / Welcome / Term Not Found**:
       - When no hash is present: interim **Welcome to the Glossary** state (`A3`).
       - When an unknown hash is present: interim **Term not found** state with **Back to Glossary** action (`A3`).
       - When a valid canonical term is selected: category & origin label, optional Kumiko icon (`28px`), term title, abbreviation/origin/status badges, `"Also called …"` line, **Copy link to this term** icon button (copies full `/glossary#<term-id>` URL with brief confirmation feedback), definition, optional **Formula** (KaTeX), **How it's worked out** (rules), **Examples**, **Compared with Scrum and SAFe**, **Don't confuse with** (clickable links to target terms), **Where you'll see it** (working links for implemented routes; non-clickable dashed `· Future` chips for unbuilt screens), **Related** term chips, and muted older-name footer (`Older documents may call this "…"`). Omit empty sections. When the selected term is excluded by active filters, show a subtle explanatory indicator without clearing filters (`A3`).

3. **Local KaTeX Formula Rendering**:
   - Bundle `katex` (MIT) and its required CSS/fonts locally — zero CDN dependencies.
   - Render all 13 LaTeX formulas from the structured dataset with accessible MathML / plain-text descriptions and automated build/test syntax validation.

4. **Deep Linking & Browser History**:
   - Support `/glossary#<term-id>` direct loads, page refreshes, URL hash updates when selecting terms, alias hash resolution normalized via `history.replaceState`, and browser Back/Forward restoration across Welcome, valid-term, and Term Not Found states (`A3`).

5. **Reusable Contextual Glossary Trigger & Card + Initial Integrations**:
   - Build one shared, dataset-backed trigger + interactive popover card component (`GlossaryTerm` / `GlossaryCard`):
     - Dotted underline trigger (`#A39C93` on light surfaces, `#8A8D96` on dark surfaces, `1.5px` thickness, `4px` underline offset, `cursor: help`) — no `ⓘ` icons.
     - Opens on pointer hover (with safe hover bridge so moving the pointer onto the card keeps it open), keyboard focus/activation, and touch tap; dismisses on `Escape`, focus-out, pointer-leave, or outside tap.
     - Accessible interactive popover pattern (not a non-interactive `role="tooltip"` containing a link).
     - Displays canonical term (plus abbreviation if present), short definition, optional formula (local KaTeX) or example, and an **Open in Glossary →** link to `/glossary#<term-id>`.
     - Viewport-aware positioning so the card never clips off-screen.
   - Integrate into existing screens (`A2`):
     - **`/projects` (F006)**: **Feature Key**, **High-Level Estimate**, **Current High-Level Estimate**, **Estimate History**, and **Participating Teams** (where displayed on existing labels).
     - **`/capacity` (F004)**: **Planned SP**, **Development Capacity**, **Normalized Velocity**, and **Forecast SP** KPI headings.

6. **Automated Integrity Validation, Testing & Living Documentation**:
   - Automated dataset integrity checks (unique IDs, valid category/origin/status enums, alias targets resolve to canonical IDs, related and "don't confuse with" IDs resolve, Provisional entries include open-question notes, valid Kumiko icon names, valid KaTeX syntax for all formulas, all clickable destinations map to implemented routes, zero `EE`/`EEv1`/`EEv2` terms).
   - Unit tests, component/interaction tests, and Playwright E2E + `@axe-core/playwright` accessibility tests.
   - Update living documentation (`docs/feature-roadmap.md`, `docs/REPO_MAP.md`, `docs/architecture/overview.md`, `README.md`, `CHANGELOG.md`, and relevant ADR/doc entries identifying F022 as canonical owner of shared Glossary functionality).

### Non-Goals (Out of Scope)

1. **General Help Center / CMS / User-Editable Glossary**: No database tables, no Drizzle migrations, no admin editor, no user-created or editable glossary entries, and no external content synchronization.
2. **AI-Generated Definitions or Semantic/Vector Search**: Local deterministic in-memory filtering only; no external search index or LLM integration.
3. **Global Header Search Integration**: Board 10.1's *"Header search › Glossary results"* panel is explicitly deferred until global application search ships; do not modify `ExpandableSearch` behavior in F022.
4. **Application-Wide Tooltip Retrofit**: Do not retrofit every existing screen or Capacity Planner table headers (`FTE`, `Dev days`, `Overhead`); later features (`F007`–`F019`) own their own screen integrations using F022's shared components.
5. **Domain Calculation or Business-Rule Changes**: Do not alter capacity formulas, F006 registry behavior, or any other domain rule to match older prototype wording; do not implement Feature SP roll-up calculations (`Planned SP`, `Committed SP`, `Completed SP`) or any `Provisional`/`Future` functionality.
6. **Future Screens or Navigation Changes**: Do not build placeholder screens or add Glossary to the primary navigation menu or F021 `Open on launch` preferences.
7. **Legacy `EE`/`EEv1`/`EEv2` Compatibility**: Do not include abandoned draft labels anywhere in the dataset or UI (`A4`).

---

## Visual & Interaction Target (Constitution Principle II)

Approved visual and interaction targets in `docs/handoffs/azusa-handoff-v4.0.zip`:
- **Board 10 (`prototype/Glossary.dc.html`, `screenshots/10-glossary.png`, `10b-glossary-sprint-predictability.png`)**: Sticky floating header, three-area grid (`236px` left discovery sidebar with `Glossary` H1 + search + Topic/Source/Status filters; `380px` sticky white term-list panel grouped by category; flexible sticky white detail article with `28px 32px 32px` padding, top-right `40px` copy-link button, KaTeX formula box on `#F4F1EC`, numbered rules, examples box, Scrum/SAFe comparison info box, "Don't confuse with" rows, "Where you'll see it" chips, and related-term pills in `#F4F1EC` with `#A65307` text).
- **Board 10.1 (`prototype/GlossaryAccess.dc.html`, `screenshots/10.1-glossary-access.png`)**: Profile menu **Glossary** entry positioned between **Settings** and **About** with `#FCEFE2` active state; dotted-underline term triggers (`#A39C93`, `1.5px`, `4px` offset); `300px` white floating Glossary card (`14px` radius, `0 16px 40px rgba(26,27,34,.16)` shadow, `14px 16px` padding, `#A65307` **Open in Glossary →** link with `arrow-right` Kumiko icon).
- **`DESIGN.md`**: Surface, ink, persimmon, underline, typography, and no-`ⓘ`-icon rules.

Prototype fidelity is guaranteed at the `1440px` baseline width; `1024px` and `768px` adapt cleanly without horizontal overflow under Constitution Principle VII.

### Intentional, Justified Deviations from Prototype v4.0 in F022

| Area | Prototype v4.0 Reference | F022 Specified Behavior | Justification |
|---|---|---|---|
| **D1 — Welcome & Term Not Found states** | `Glossary.dc.html` auto-selects `normalized-velocity` when no term is chosen and falls back to `DATA.terms[0]` on unknown IDs. | `/glossary` without a hash displays an interim **Welcome to the Glossary** state with no term highlighted; `/glossary#<invalid>` displays an interim **Term not found** state with a **Back to Glossary** action while preserving the invalid hash until dismissed (`A3`). | Operator-approved clarification (`A3`) to avoid misleading auto-selection or silent fallback on broken deep links. Interim presentation uses Azusa tokens and may be refined later by Claude Design. |
| **D2 — Canonical destination routes** | `Glossary.dc.html` links `Organization` to `/organization` and `Holidays` to `/calendar/holidays`, while leaving `Projects and features`, `Preferences`, and `Settings › Planning and capacity` unlinked. | Centralized destination registry maps all implemented screens to their canonical routes (`/projects`, `/preferences*`, `/settings/organization/arts-and-teams`, `/settings/organization/locations-and-holidays`, `/settings/organization/iterations`, `/settings/art/work-categories`, `/settings/team/planning-and-capacity`, `/settings/app/backup-and-data`, `/capacity`, `/calendar`) and renders unbuilt screens/tabs as non-clickable `Future` chips (`A1`). | Reconciles with accepted F020, F021, and F006 implementations per Brief §2 & §9 (Requirement Precedence). |
| **D3 — Accessible interactive popover role** | `GlossaryAccess.dc.html` places `role="tooltip"` on cards containing an interactive `Open in Glossary` link. | Contextual Glossary cards use an accessible interactive popover/disclosure pattern (`aria-expanded`, `aria-controls`, dialog/region or non-tooltip popover) rather than `role="tooltip"`. | Required by Brief §8.2 and Constitution Principle VII (WCAG/ARIA forbids interactive links inside `role="tooltip"`). |
| **D4 — Header search Glossary results deferred** | `GlossaryAccess.dc.html` includes a 5th panel showing Glossary results inside the global header search dropdown. | Deferred out of scope; global header search (`ExpandableSearch`) is unchanged in F022. | Explicit non-goal in Brief §13 ("Global application search integration"). |
| **D5 — F006 terminology reconciliation** | Baseline dataset has 304 terms without F006 registry terms and with older `Project`/`Feature`/`Planned SP`/`Committed SP`/`Completed SP` text. | Adds 7 Settled F006 canonical entries (311 total), updates the 5 existing related entries, and omits abandoned `EE`/`EEv1`/`EEv2` labels (`A4`). | Required by Brief §4 and accepted F006 implementation. |

---

## User Behavior

### User Story 1 — Glossary Access, Welcome State & Browsing/Filtering (Priority: P1)

As a Scrum Master, I want to open the **Glossary** from the Profile menu, see a clear Welcome state before selecting a term, and search or filter all terms by category, source, and status, so I can quickly locate any Azusa, Scrum, SAFe, or Agile term.

**Why this priority**: Establishes the `/glossary` entry point, three-area layout, Welcome state, and core search/filter discovery (`AC05`, `A3`).

**Independent Test**: (1) From any screen (e.g. `/projects` or `/capacity`), open the Profile menu and verify **Glossary** appears between **Settings** and **About** (and NOT in the primary left navigation menu), then click **Glossary** to navigate to `/glossary`; (2) verify the page loads with no term highlighted in the middle list and displays the **Welcome to the Glossary** state in the right detail pane; (3) verify all 9 topic categories, Source filters, and Status filters display accurate counts matching the reconciled dataset (311 canonical terms); (4) type a partial query (e.g. `"load"` or `"SP"`) and combine it with a Topic category, Source, and Status filter—verify the list and counts update accurately; (5) enter a query matching zero terms (e.g. `"zzzznotaterm"`), verify the empty state renders with a **Reset filters** action, and click it to restore the full list.

**Acceptance Scenarios**:
1. **Given** any Azusa screen, **When** opening the Profile menu, **Then** **Glossary** appears between **Settings** and **About** and navigates to `/glossary` (with active styling when already on `/glossary`).
2. **Given** the operator opens `/glossary` without a URL hash, **When** the page renders, **Then** the right detail pane displays the **Welcome to the Glossary** state, no term row is selected, and search, filters, and the term list are immediately usable.
3. **Given** active search text and/or category, source, and status filters, **When** filtering terms, **Then** matching canonical terms and matching aliases display grouped by category; when no terms match, an empty state with a one-click filter reset appears.

---

### User Story 2 — Aliases, Older Names, Term Details, Formulas & Destinations (Priority: P1)

As a Scrum Master, I want to inspect any canonical term's full definition, local KaTeX formula, rules, examples, Scrum/SAFe comparison, related terms, older names, and clickable "Where you'll see it" destinations—and reach canonical terms by searching aliases or older names—so I understand both the terminology and where it applies in Azusa.

**Why this priority**: Delivers the core educational value of the Glossary, including reconciled F006 terminology, formulas, and accurate destination links (`AC01`, `AC02`, `AC03`, `AC04`, `AC06`, `AC07`, `AC11`, `A1`, `A4`).

**Independent Test**: (1) Search for **"Iteration"**, verify the alias row *"See Sprint"* appears, click it, and verify **Sprint** opens in the detail pane; (2) search for **"Overhead Reserve"**, verify **Overhead Deduction** appears with an *"Older name: Overhead Reserve"* match hint, click it, and verify the muted older-name reference appears at the bottom without Overhead Reserve existing as its own canonical entry; also search for **"Say/Do"** and verify **Sprint Predictability** matches via older name; (3) open **Normalized Velocity**, verify its KaTeX formula renders cleanly with zero external network/CDN requests, verify its Scrum/SAFe comparison and "Don't confuse with" (**Velocity**) render, and verify **Capacity planner** (`/capacity`) is a clickable link while unbuilt screens (`Sprint planning`, `Close sprint`, `Team dashboard`) render as non-clickable **Future** chips; (4) search for **"Feature Key"**, **"High-Level Estimate"**, **"Current High-Level Estimate"**, **"Estimate History"**, **"Projects & Features"**, **"Owning Team"**, and **"Participating Teams"**—verify all 7 exist as **Settled** Azusa terms, confirm Estimate History documents Revision 1/2/… and the latest-revision editing rule, confirm **Projects & Features** links to `/projects`, confirm searching `"EEv1"` returns zero legacy estimate matches, and follow related links across **High-Level Estimate**, **Planned SP**, **Committed SP**, and **Completed SP** to confirm their distinctions are documented without duplicates.

**Acceptance Scenarios**:
1. **Given** an alias such as `Iteration` or `Actual SP`, **When** searching or browsing the term list, **Then** the alias appears as `"See [canonical term]"` and clicking it opens the canonical entry (`Sprint` or `Completed SP`).
2. **Given** a superseded older name such as `Overhead Reserve`, **When** searching for it, **Then** the canonical entry (`Overhead Deduction`) matches with an older-name hint and displays the muted historical reference in its detail pane without creating a duplicate entry.
3. **Given** a term with a LaTeX formula (all 13 formula terms), **When** viewing its detail pane, **Then** the formula renders via locally bundled KaTeX assets with accessible MathML/text and no CDN requests.
4. **Given** a term's "Where you'll see it" section, **When** viewing destinations, **Then** implemented screens link directly to their canonical routes (e.g. `/projects`, `/capacity`, `/calendar`, `/preferences`, `/settings/organization/arts-and-teams`, `/settings/organization/locations-and-holidays`, `/settings/team/planning-and-capacity`) and unimplemented screens/tabs display non-clickable **Future** chips.

---

### User Story 3 — Deep Links, Invalid-Term State, Copy Link & Browser History (Priority: P1)

As an operator, I want direct links (`/glossary#<term-id>`), alias hashes, invalid hashes, copy-link, related-term jumps across active filters, and browser Back/Forward navigation to work predictably, so links from contextual cards and bookmarks always land in the right state.

**Why this priority**: Guarantees reliable navigation between contextual help cards and the Glossary page (`AC08`, `A3`).

**Independent Test**: (1) Open `/glossary#normalized-velocity` in a fresh browser tab—verify **Normalized Velocity** is selected and survives a full page reload; (2) open `/glossary#iteration`—verify it resolves to **Sprint** and normalizes the URL hash to `#sprint` via `replaceState`; (3) open `/glossary#unknown-term`—verify the detail pane shows **Term not found**, the URL retains `#unknown-term`, and clicking **Back to Glossary** returns to `/glossary` showing the Welcome state; (4) with a Category filter active (e.g. `Work Items & Categories`) showing **High-Level Estimate**, click the related link to **Planned SP** (which belongs to `Capacity & Forecasting`)—verify **Planned SP** opens in the detail pane, the active filter is preserved, and a subtle indicator explains that **Planned SP** is outside the current filtered results; (5) click the **Copy link to this term** button and verify it copies the canonical `/glossary#<term-id>` URL; (6) press browser **Back** and **Forward** across Welcome → valid term → related term → invalid term and verify each state restores accurately.

**Acceptance Scenarios**:
1. **Given** a direct URL `/glossary#<valid-id>`, **When** opened or refreshed, **Then** the matching canonical term is selected and displayed.
2. **Given** an alias URL `/glossary#iteration` (or `#alias-iteration`), **When** opened, **Then** the canonical term (`sprint`) is selected and the URL hash is normalized to `#sprint` via `replaceState`.
3. **Given** an invalid URL `/glossary#unknown-term`, **When** opened, **Then** the detail pane shows **Term not found** with a **Back to Glossary** action while preserving `#unknown-term` in the URL and keeping search/filters usable.
4. **Given** active filters excluding a related term, **When** clicking that related term in the detail pane, **Then** the related term opens, active filters remain intact, a subtle outside-filter indicator is shown, and browser Back/Forward restores prior selections.

---

### User Story 4 — Reusable Contextual Glossary Cards on `/projects` & `/capacity` (Priority: P1)

As a Scrum Master working on `/projects` or `/capacity`, I want to hover, focus, or tap dotted-underline terminology labels to read concise explanations (and formulas where applicable) directly in context and jump to the full Glossary entry, without cluttering screens with `ⓘ` icons.

**Why this priority**: Proves the shared contextual-help infrastructure on real screens so F007+ can adopt it directly (`AC09`, `AC10`, `A2`).

**Independent Test**: (1) Open `/projects` and verify dotted-underline triggers exist (with zero `ⓘ` icons) for **Feature Key**, **High-Level Estimate**, **Current High-Level Estimate**, **Estimate History**, and **Participating Teams** (when a Project with participating teams is selected / in the Feature detail modal); (2) hover a trigger, move the pointer onto the open Glossary card, verify it stays open, and click **Open in Glossary →**—verify it navigates to `/glossary#<term-id>` and opens that exact term; (3) open `/capacity` and verify dotted-underline triggers exist on the 4 KPI headings (**Planned SP**, **Development capacity**, **Normalized velocity**, **Forecast SP**) while all KPI values and inline velocity edit controls remain unchanged; (4) open the **Normalized velocity** card on `/capacity` and verify its short definition, locally rendered KaTeX formula, and **Open in Glossary →** (`/glossary#normalized-velocity`) link appear; (5) using keyboard only (`Tab` to trigger, `Enter`/`Space` or focus to open, `Tab` into **Open in Glossary**, `Escape` to dismiss), verify visible focus indicators and clean dismissal; (6) on a touch-sized viewport, tap a trigger to open the card and tap outside to dismiss without clipping off-screen.

**Acceptance Scenarios**:
1. **Given** `/projects` or `/capacity`, **When** hovering or focusing a dotted-underline Glossary term, **Then** a floating white Glossary card appears displaying the canonical term, short definition, optional formula/example, and an interactive **Open in Glossary →** link to `/glossary#<term-id>`.
2. **Given** an open Glossary card, **When** moving the pointer from the trigger onto the card, **Then** the card remains open so the operator can click **Open in Glossary →**.
3. **Given** an open Glossary card, **When** pressing `Escape`, tabbing away, leaving the trigger+card area, or tapping outside on touch devices, **Then** the card closes cleanly without interfering with underlying screen controls.

---

### User Story 5 — Dataset Integrity Validation, Accessibility & Living Documentation (Priority: P2)

As an operator, I want automated validation of the Glossary dataset, zero accessibility violations across desktop and tablet viewports, and updated living documentation identifying F022 as the canonical owner of shared Glossary functionality, so future features can safely extend the dataset without regressions.

**Why this priority**: Enforces Constitution Principles V, VI, and VII (`AC12`, `AC13`, `AC14`).

**Independent Test**: (1) Run the automated Glossary integrity test suite and verify it asserts unique canonical/alias IDs, valid enums, valid alias/related/confuse targets, Provisional open-question notes, valid Kumiko icon names, valid KaTeX compilation for every formula, valid implemented destination routes, and zero `EE`/`EEv1`/`EEv2` terms; (2) run Playwright + `@axe-core/playwright` checks on `/glossary` (Welcome, selected term with formula, Term Not Found) and on `/projects` and `/capacity` with a Glossary card open at `1440px`, `1024px`, and `768px`, confirming zero WCAG violations and zero horizontal overflow; (3) run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, and `npm run test:e2e` and confirm all exit `0`, and confirm living documentation (`AC13`) is updated.

**Acceptance Scenarios**:
1. **Given** the source-controlled Glossary dataset, **When** running the automated validation suite, **Then** any duplicate ID, dangling alias/related/confuse reference, invalid enum, malformed LaTeX formula, unknown icon, or unimplemented clickable destination causes a test failure.
2. **Given** `/glossary`, `/projects`, and `/capacity` at `1440px`, `1024px`, and `768px`, **When** navigating by keyboard and running `@axe-core/playwright`, **Then** zero accessibility violations and zero horizontal overflow occur.

---

## Acceptance Criteria

### Functional Requirements

- **FR-001** *(AC01, AC02, AC03, A4)*: Store the reconciled canonical Glossary dataset in source-controlled TypeScript/JSON (no database tables or CMS). Import and reconcile the v4.0 baseline (`304` terms, `23` aliases, `9` topic categories, `17` Scrum/SAFe comparisons, `13` LaTeX formulas), add the **7 new Settled Azusa-origin F006 canonical entries** (`projects-and-features`, `feature-key`, `owning-team`, `participating-teams`, `high-level-estimate`, `current-high-level-estimate`, `estimate-history`) under **Work Items & Categories** (`311` canonical terms total), update existing `project`, `feature`, `planned-sp`, `committed-sp`, and `completed-sp` entries without duplication, and omit `EE`, `EEv1`, and `EEv2` completely.
- **FR-002** *(AC04, A4)*: Ensure `high-level-estimate`, `current-high-level-estimate`, and `estimate-history` accurately document accepted F006 rules: optional estimate on a Feature, positive numeric value up to 2 decimal places, units (`days`, `weeks`, `SP`) with no automatic conversion, sequential revisions (`Revision 1`, `Revision 2`, …), latest-revision-only editing until another revision is added, read-only earlier revisions, no deletion of individual historical revisions, and explicit separation (`High-Level Estimate ≠ Planned SP ≠ Committed SP ≠ Completed SP`) with no automatic effect on Sprint capacity, planned SP, commitment, or velocity.
- **FR-003** *(AC05)*: Add `/glossary` (`Glossary · Azusa`) accessible from the **Profile menu** between **Settings** and **About** (not in primary navigation), implementing Board 10's three-area layout (Discovery sidebar, grouped Term list, Detail pane) at `1440px` and adapting cleanly without horizontal overflow at `1024px` and `768px`.
- **FR-004** *(AC05, AC06)*: Provide case-insensitive partial in-memory search across canonical names, abbreviations, aliases, older names, and definitions, composable with Topic category, Source (`Azusa`, `Scrum Guide`, `SAFe`, `Agile practice`), and Status (`Settled`, `Provisional`, `Future`) filters, with live counts, alias rows (`See [canonical term]`) resolving to canonical entries, older-name match hints without duplicate entries, and an empty state with a **Reset filters** action. Keep feature IDs out of displayed status labels; ensure every `Provisional` entry explains what remains open and `Future` entries do not imply availability.
- **FR-005** *(AC07)*: Render all LaTeX formulas from the structured dataset using locally bundled `katex` and fonts (zero CDN requests), preferring build-time/server-side or deterministic pre-rendering where practical, with accessible MathML/text and automated formula syntax validation.
- **FR-006** *(AC08, A3)*: Implement hash-based deep linking (`/glossary#<term-id>`) and browser history:
  - No hash → **Welcome to the Glossary** state in the detail pane, no term highlighted.
  - Valid canonical hash → select and display the term; survives page refresh; selecting a term updates the URL hash and pushes history.
  - Alias hash (e.g. `#iteration` or `#alias-iteration`) → resolve to canonical ID (`#sprint`) and normalize the URL via `history.replaceState`.
  - Invalid hash → **Term not found** state with **Back to Glossary** action returning to `/glossary`, preserving the invalid hash until dismissed and keeping search/filters accessible.
  - Clicking a related or "Don't confuse with" term opens it even when excluded by active filters, preserving filters and showing a subtle outside-filter indicator.
  - Provide a **Copy link to this term** button in the detail pane header.
- **FR-007** *(AC09, AC10, A2)*: Implement one reusable, dataset-backed `GlossaryTerm` trigger (dotted underline `#A39C93` / `#8A8D96`, no `ⓘ` icon) and accessible interactive popover `GlossaryCard` (canonical term, short definition, optional formula/example, **Open in Glossary →** link to `/glossary#<term-id>`) supporting pointer hover (staying open when moving onto the card), keyboard focus/activation, touch tap, `Escape`/outside dismissal, and viewport edge clamping. Integrate it on `/projects` (the 5 required F006 terms where displayed) and `/capacity` (the 4 KPI headings: **Planned SP**, **Development capacity**, **Normalized velocity**, **Forecast SP**) without altering existing calculations or layout.
- **FR-008** *(AC11, A1)*: Maintain a centralized destination registry mapping stable destination IDs to canonical implemented routes (`/projects`, `/capacity`, `/calendar`, `/preferences*`, `/settings/...`, replacing obsolete `/organization` and `/calendar/holidays` with F020 Settings subpages) or marking unimplemented screens/tabs as non-clickable **Future** chips (even where placeholder routes exist).
- **FR-009** *(AC12)*: Provide automated integrity validation covering duplicate IDs, alias/related/confuse target resolution, valid category/origin/status metadata, Provisional notes, valid Kumiko icon names, valid KaTeX formula compilation, valid implemented clickable destinations, F006 term completeness, and absence of `EE`/`EEv1`/`EEv2`.
- **FR-010** *(AC13, AC14)*: Update living documentation (`docs/feature-roadmap.md`, `docs/REPO_MAP.md`, `docs/architecture/overview.md`, `README.md`, `CHANGELOG.md`, and ADR/architecture docs as applicable) identifying F022 as the canonical owner of shared Glossary functionality and recording final reconciled dataset counts.

### Measurable Success Criteria

- **SC-001**: 100% of Vitest dataset integrity, resolution, search/filter, formula rendering, and destination-mapping tests pass, verifying all 311 canonical terms, 23 aliases, 13 formulas, 17 Scrum/SAFe comparisons, and 7 new Settled F006 entries.
- **SC-002**: Zero external CDN network requests occur when loading `/glossary` or opening a formula-bearing contextual Glossary card (all KaTeX CSS/fonts served locally).
- **SC-003**: Playwright E2E tests pass for all 9 UAT scenarios in Brief §12 plus all 7 deep-link/Welcome/Term-Not-Found/filter-preservation assertions in `A3` (Profile menu entry, Welcome state, invalid hash, alias hash normalization, Back/Forward history, related-term jump preserving filters, Copy link, `/projects` and `/capacity` contextual cards).
- **SC-004**: `/glossary` (Welcome, term detail with formula, Term Not Found) and contextual cards on `/projects` and `/capacity` pass `@axe-core/playwright` zero-violation checks and render without horizontal overflow at `1440px`, `1024px`, and `768px`.
- **SC-005**: All repository quality gates (`npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:run`, `npm run build`, `npm run test:e2e`) exit `0`, and living documentation (`AC13`) is updated.

---

## Edge Cases

- **Opening `/glossary` with no hash**: Displays the **Welcome to the Glossary** state; no list item has `aria-current="true"` or selected styling.
- **Opening `/glossary#unknown-term` (or empty/whitespace hash `/glossary#`)**: `/glossary#` treats empty hash as Welcome; `/glossary#unknown-term` displays **Term not found**, keeps `#unknown-term` in the URL until the user selects a term or clicks **Back to Glossary**, and leaves search/filters fully interactive.
- **Opening an alias hash (`/glossary#iteration`, `/glossary#alias-iteration`, `/glossary#actual-sp`)**: Resolves case-insensitively to the canonical entry (`sprint`, `completed-sp`) and normalizes the URL hash via `history.replaceState` without adding a duplicate history entry.
- **Clicking a related or "Don't confuse with" term excluded by active filters**: Opens the target term in the detail pane, keeps active search/category/source/status filters unchanged, and displays a subtle explanatory indicator noting that the selected term is outside the current filtered results.
- **Search query matches an older name only**: Displays the canonical term with `"Older name: <matched legacy name>"` in its list preview; clicking opens the canonical entry.
- **Search + composed filters match zero terms**: Middle list displays an accessible empty state with a **Reset filters** button that clears query, category, source, and status filters.
- **Copy link fallback**: If `navigator.clipboard.writeText` is unavailable in a restricted context, degrade gracefully without unhandled rejections and announce copy status via an accessible status message.
- **Contextual card hover & keyboard/touch transitions**: Moving the pointer from the dotted-underline trigger into the open card MUST NOT close the card prematurely; pressing `Escape` closes the card and returns focus to the trigger; tapping outside closes the card on touch devices; cards near viewport edges flip or clamp so they never overflow horizontally or vertically.
- **Contextual trigger inside interactive/tight containers**: On `/capacity` KPI headings (such as **Normalized velocity** beside its inline edit pencil button) and `/projects` table headers/modal headings, the dotted-underline trigger MUST NOT break heading semantics, button click targets, or table sorting interactions.
- **Malformed LaTeX or dangling references during future edits**: Caught deterministically by the automated integrity test suite before merge.
- **Narrow viewports (`1024px`, `768px`)**: The three-area `/glossary` layout stacks or reflows cleanly with zero horizontal overflow, while keeping search, filters, list, and detail pane usable and keyboard-accessible.

---

## Data Considerations

### 1. Storage & Architecture (No Database / No Migration)

- F022 requires **no database tables, no Drizzle migrations, and no external APIs** (Brief §3.3, §10).
- All terminology data, alias mappings, and destination mappings live in version-controlled TypeScript/JSON modules under `src/domain/glossary/` (exact file layout decided in Planning).
- **Constitution Principle III**: F022 introduces no mutations to Plan Versions, PI Commitments, Sprint Commitments, or Actuals. It documents the authoritative separation between **High-Level Estimate**, **Planned SP**, **Committed SP**, and **Completed SP** without altering any calculation engine.

### 2. Conceptual Data Shapes

| Model | Key Fields | Invariants |
|---|---|---|
| **GlossaryCategory** | `id` (`org` \| `capacity` \| `work` \| `pi` \| `sprint` \| `flow` \| `metrics` \| `calendar` \| `settings`), `label` | Fixed 9 categories in canonical display order. |
| **GlossaryTerm** | `id` (unique kebab-case slug), `name`, `abbr?`, `category`, `origin` (`azusa` \| `scrum` \| `safe` \| `practice`), `status` (`settled` \| `provisional` \| `future`), `def`, `shortDef?` (for contextual card if distinct), `icon?` (`KumikoIconName`), `tex?` (LaTeX formula), `formula?` (optional plain-text formula description), `rules` (`string[]`), `examples` (`string[]`), `differs?` (Scrum/SAFe comparison), `note?` (required when `status === 'provisional'`), `also` (`string[]` aliases), `legacy` (`string[]` older names), `confuse` (`Array<{ targetId?: string; name: string; text: string }>`), `where` (`DestinationId[]`), `related` (`string[]` canonical term IDs) | Unique `id`; all `related` and `confuse[].targetId` resolve to valid `GlossaryTerm.id`; all `where` entries resolve to valid `DestinationId`; valid `icon` in `kumikoIcons`; valid KaTeX compilation for `tex`; zero whole-word case-sensitive `/\bEE(v\d+)?\b/` matches; no feature IDs in displayed status labels. |
| **GlossaryAlias** | `id` (unique slug, e.g. `alias-iteration`), `name`, `to`, `category` | `to` MUST resolve to a valid `GlossaryTerm.id`; `name` MUST NOT collide with an existing canonical term name. |
| **GlossaryDestination** | `id` (stable `DestinationId`), `label`, `route` (`string \| null`), `implemented` (`boolean`) | When `implemented === true`, `route` MUST be a non-empty, real implemented App Router path (never an obsolete redirect or placeholder route). When `implemented === false`, rendered as a non-clickable **Future** chip. |

### 3. Reconciled Dataset Baseline

- **Baseline (Handoff v4.0)**: 304 canonical terms, 23 alias rows, 9 topic categories, 17 Scrum/SAFe comparisons, 13 LaTeX formulas.
- **F022 Reconciliation**: +7 Settled F006 canonical entries (`311` canonical terms), 5 existing entries updated (`project`, `feature`, `planned-sp`, `committed-sp`, `completed-sp`), destination registry reconciled against shipped F004/F005/F006/F020/F021 routes, 0 `EE`/`EEv1`/`EEv2` entries. Final verified counts will be asserted in automated tests and recorded in living docs.
