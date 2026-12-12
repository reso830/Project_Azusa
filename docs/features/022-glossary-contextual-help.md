# Azusa — Feature Brief F022: Glossary & Contextual Help

**Milestone:** M1 — Team PI Planning  
**Feature ID:** F022  
**Version:** 0.2 — Draft for SDD  
**Date:** December 12, 2026  
**Dependencies:** F001, F006, F020, F021  
**Implementation order:** F006 → F022 → F007  
**Status:** Ready for specification after F006 acceptance

---

## 1. Objective

Introduce a centralized, searchable Glossary of Azusa terminology and reusable contextual explanations throughout the application.

Azusa combines established Scrum and SAFe terminology with application-specific planning, capacity, commitment, work-item and reporting concepts. The Glossary must provide consistent definitions, explain relevant formulas and clarify distinctions between closely related terms.

F022 delivers:

1. A searchable Glossary page.
2. A structured canonical terminology dataset.
3. Reusable contextual Glossary cards for use in application screens.
4. Initial integration with completed features, particularly F006.

**User outcome:** I can look up unfamiliar terminology, understand how Azusa uses it, and view explanations directly in relevant application screens.

F022 is not a general documentation system or content-management feature.

## 2. Canonical References

Use:

1. Azusa Constitution.
2. `AZUSA_HANDOFF_v4.0.md`, particularly §§6, 7.4, 11, 13.5, 13.15 and 14.5.
3. `prototype/Glossary.dc.html` — Board 10.
4. `prototype/GlossaryAccess.dc.html` — Board 10.1.
5. `screenshots/10-glossary.png`.
6. `screenshots/10.1-glossary-access.png`.
7. `DESIGN.md`.
8. `docs/azusa-f006-registry-design.md`.
9. Accepted F006 implementation, specification and domain models.
10. Existing F001–F005, F020 and F021 implementations.

The v4.0 prototype is the design reference, not a runtime dependency.

When terminology or functionality differs between the prototype and a subsequently accepted implementation, reconcile the Glossary with the accepted implementation without silently changing application behavior.

## 3. Canonical Glossary Dataset

### 3.1 Baseline

Handoff v4.0 provides:

| Content | Baseline |
|---|---:|
| Canonical terms | 304 |
| Alias rows | 23 |
| Topic categories | 9 |
| Scrum/SAFe comparisons | 17 |
| LaTeX formulas | 13 |

F022 must preserve and reconcile this dataset, then extend it with the accepted F006 terminology described in §4.

The baseline counts are not hard limits. Record the final canonical and alias counts after reconciliation.

### 3.2 Topic categories

Preserve the nine existing categories:

1. Organization & Cadence
2. Capacity & Forecasting
3. Work Items & Categories
4. PI Planning & Commitments
5. Sprint Execution
6. Dependencies & Workflows
7. Metrics & Reporting
8. Calendar & Availability
9. Settings & Preferences

F006 terminology belongs primarily under **Work Items & Categories**.

Do not introduce a separate category solely for F006.

### 3.3 Entry structure

Canonical entries should support:

- Stable term ID.
- Canonical name.
- Optional abbreviation.
- Category.
- Definition.
- Origin: Scrum Guide, SAFe, Agile practice or Azusa.
- Status: Settled, Provisional or Future.
- Optional explanatory notes and examples.
- Optional formula and calculation rules.
- Aliases and older names.
- Optional Kumiko icon.
- Optional Scrum/SAFe comparison.
- Related terms.
- “Don't confuse with” references.
- “Where you'll see it” destinations.

Each canonical term has one authoritative definition.

Aliases and related-term references must resolve to valid canonical IDs.

Store the dataset in source-controlled TypeScript or JSON. No user-editable Glossary records or database tables are required.

## 4. F006 Terminology Additions

F022 must include the terms introduced or formalized by F006.

These additions should describe accepted F006 behavior, not revive superseded specification wording.

### 4.1 New canonical entries

| Term | Proposed ID | Definition |
|---|---|---|
| **Projects & Features** | `projects-and-features` | Azusa's ART-scoped registry for creating, finding and managing Projects and their Features. |
| **Feature Key** | `feature-key` | A human-readable identifier for a Feature, unique within its ART. Automatically generated keys follow `F-1`, `F-2`, etc.; manual overrides and later edits are supported. The key is distinct from the Feature's immutable internal ID. |
| **Owning Team** | `owning-team` | The single Team responsible for a Feature. Every Feature has exactly one owning Team belonging to the same ART as its Project and PI. |
| **Participating Teams** | `participating-teams` | Teams associated with a Project through ownership of its Features or other associated work. The list is derived from existing relationships rather than maintained separately on the Project. |
| **High-Level Estimate** | `high-level-estimate` | A manually entered, top-down estimate of a Feature's effort, expressed in days, weeks or Story Points. It is maintained through estimate revisions and is independent of Story-level planning and actuals. |
| **Current High-Level Estimate** | `current-high-level-estimate` | The latest revision of a Feature's High-Level Estimate, shown as its current estimate. The latest revision may be edited until a newer revision is created. |
| **Estimate History** | `estimate-history` | The ordered record of a Feature's High-Level Estimate revisions, including values, units, notes and audit information. Earlier revisions are read-only; only the latest may be edited until another is added. |

These entries are **Azusa-origin terms**.

Their status should reflect the accepted F006 implementation when F022 is specified.

### 4.2 F006 estimate rules

The High-Level Estimate entry and its related terms must explain that:

- A Feature can exist without a High-Level Estimate.
- Each estimate has a positive numeric value with up to two decimal places.
- Supported units are days, weeks and SP.
- Revisions are numbered **Revision 1**, **Revision 2**, etc.
- Different revisions may use different units.
- No automatic conversion is performed between days, weeks and SP.
- Adding a revision preserves earlier revisions.
- The **latest revision can be edited until another revision is added**.
- Earlier revisions are read-only.
- A single historical revision cannot be independently deleted.
- A High-Level Estimate does not automatically affect Sprint capacity, planned SP, commitment or velocity.

Do not use **EE**, **EEv1** or **EEv2** as current UI or canonical Glossary terminology.

Where necessary for recognition, superseded names may be retained as muted older-name references rather than independent entries.

### 4.3 Update existing Project and Feature entries

The existing canonical **Project** entry must reflect:

- ART ownership.
- Long-lived lifetime across multiple PIs.
- Multiple participating Teams.
- Derived Team membership.
- No dedicated Project-level capacity or workflow.
- Project colour as a hex value.
- The ability to move a Project's Features to another Project within the same ART before deleting the now-empty Project.

The existing **Feature** entry must reflect:

- Exactly one Project.
- Exactly one owning Team.
- Exactly one PI.
- Stable internal identity separate from its editable Feature Key.
- Optional target date.
- High-Level Estimate and Estimate History.
- One of sixteen predefined pastel colour tokens.
- A Feature's planned span being derived from associated work rather than manually entered dates.

Do not create duplicate canonical entries for Project or Feature.

### 4.4 Clarify Feature sizing and roll-ups

Update the explanations and related-term relationships for these existing entries:

| Existing canonical term | F006-related clarification |
|---|---|
| **Planned SP** | When displayed at Feature level, the value derives from the relevant planned work. It is not copied from the High-Level Estimate. |
| **Committed SP** | Feature-level committed points derive from the applicable historical commitments of associated work items. |
| **Completed SP** | Feature-level completed points derive from eligible completed work and finalized actuals, according to the applicable execution rules. |

**Actual SP** remains an alias of **Completed SP** unless a subsequent accepted specification establishes a distinct meaning.

Make these relationships explicit:

**High-Level Estimate ≠ Planned SP ≠ Committed SP ≠ Completed SP.**

They answer different questions:

- **High-Level Estimate:** What did we estimate at Feature level?
- **Planned SP:** What work is currently planned?
- **Committed SP:** What work was formally committed?
- **Completed SP:** What work was actually delivered?

F022 documents these distinctions. It does not implement Feature roll-up calculations.

The exact calculations remain owned by the applicable planning, commitment and execution features.

### 4.5 Contextual F006 integration

At minimum, integrate Glossary cards into existing F006 screens for:

- Feature Key.
- High-Level Estimate.
- Current High-Level Estimate.
- Estimate History.
- Participating Teams, where displayed.

Additional F006 triggers may be added when they materially improve comprehension, but a complete retrofit of every field is unnecessary.

All triggers must reference the centralized Glossary dataset.

### 4.6 F006 navigation references

The **Projects & Features** entry and relevant F006 terms should link to the implemented `/projects` route.

Use current v4.0 terminology and navigation:

- Page: **Projects & features**.
- Route: `/projects`.
- ART context: page-specific ART selector in the application header.
- Changing the browsed ART does not change the global selected Team, PI or Sprint.

Do not refer to obsolete prototype routes or an outdated page-level ART selector.

## 5. Glossary Page

### 5.1 Route and navigation

Create:

`/glossary`

Add **Glossary** to the existing Profile menu, between Settings and About, following Board 10.1.

Do not add it to the primary PI/Capacity/Sprint/Insights navigation.

### 5.2 Layout

Follow Board 10's three-area design:

**Left — Discovery**

- Search input.
- Topic categories and counts.
- Origin filters.
- Status filters.

**Middle — Term list**

- Canonical terms.
- Abbreviations where present.
- Short previews.
- Source and status indicators.
- Alias rows pointing to canonical entries.
- Selected-term styling.

**Right — Term details**

Display applicable sections:

- Term and icon.
- Category, origin and status.
- Definition.
- Formula and examples.
- Rules and explanatory notes.
- Scrum/SAFe comparison.
- Don't confuse with.
- Related terms.
- Older names.
- Where you'll see it.

Omit sections with no content.

Adapt the layout at smaller widths without horizontal overflow.

### 5.3 Search and filtering

Support case-insensitive partial search across:

- Canonical terms.
- Abbreviations.
- Aliases.
- Older names.
- Definitions.

Support category, origin and status filters, individually and in combination.

Search results must resolve aliases to their canonical entries.

Include clear empty states and a way to reset filters.

For the expected dataset size, local in-memory filtering is sufficient.

No dedicated search service, external index or vector-search infrastructure is required.

## 6. Content and Terminology Rules

### 6.1 Aliases

Aliases are accepted alternative names that resolve to canonical terms.

Examples:

- Iteration → Sprint.
- Train → Agile Release Train.
- Program Increment → Planning Interval.
- Actual SP → Completed SP.

Aliases may appear in search results as “See [canonical term].”

### 6.2 Older names

Superseded names remain searchable but must not appear as independent canonical entries.

Examples include:

- Overhead Reserve.
- Baseline.
- Freeze.
- Bug Budget.
- Split Story.

Use muted historical references where appropriate.

### 6.3 Source and status

Every term must distinguish its origin from its status.

**Origins:**

- Scrum Guide
- SAFe
- Agile practice
- Azusa

**Statuses:**

- Settled
- Provisional
- Future

A Provisional entry must explain what remains undecided.

A Future entry must not imply its functionality is already available.

Keep feature IDs out of the displayed status labels.

### 6.4 Content accuracy

Reconcile entries against current accepted decisions.

In particular:

- Sprint is the current UI term; Iteration is an alias.
- Overhead Deduction is distinct from Buffer.
- Sprint Predictability replaces Say/Do.
- High-Level Estimate is distinct from Feature SP roll-ups.
- Bug sizing and metric definitions must follow accepted v4.0 decisions.
- Framework comparisons must distinguish Scrum/SAFe concepts from Azusa conventions.
- “Where you'll see it” links must reflect real implemented routes.

Do not change underlying business rules merely to make them match older Glossary wording.

## 7. Formulas and Comparisons

Use KaTeX for the existing LaTeX formulas.

Requirements:

- Formulas remain part of the structured dataset.
- Bundle KaTeX and required fonts locally.
- Do not depend on CDN assets.
- Prefer server-side or build-time rendering where practical.
- Provide accessible explanations.
- Validate formula syntax.

Review the 17 existing Scrum/SAFe comparison notes for accuracy.

Do not imply Scrum mandates Story Points, velocity or Azusa-specific capacity and commitment calculations.

## 8. Contextual Glossary Cards

### 8.1 Trigger behavior

Relevant terms use a dotted underline, as specified in `DESIGN.md`.

Supported interactions:

- Pointer hover.
- Keyboard focus.
- Touch activation.

Do not introduce separate information icons beside terminology labels.

### 8.2 Card content

A contextual Glossary card displays:

- Canonical term.
- Short definition.
- Optional formula or example.
- **Open in Glossary** link.

The link opens:

`/glossary#<term-id>`

The card must remain interactive when the pointer moves onto it.

Provide visible focus, keyboard access and Escape dismissal.

Use an accessible interactive popover or hover-card pattern rather than a non-interactive tooltip role containing a link.

### 8.3 Reusable integration

Implement one shared mechanism that accepts a canonical term ID and resolves its content from the central dataset.

F022 must demonstrate this mechanism in existing screens, including F006 and at least one relevant Capacity Planner term.

Future features should adopt the same mechanism rather than define their own glossary tooltips.

## 9. Deep Links and Destinations

Support direct navigation to a specific term:

`/glossary#high-level-estimate`

Requirements:

1. A valid hash selects the matching canonical entry.
2. Refreshing preserves the selected term.
3. Selecting a term updates the URL.
4. Back and Forward navigation restore selection.
5. Related-term links resolve correctly.
6. Invalid term IDs use a safe fallback.

For “Where you'll see it”:

- Implemented screen: show a working route link.
- Future screen: display **Future** without a clickable placeholder.
- Obsolete route: replace it with the current route or remove it.

Initial destination mappings should include the current Settings paths and `/projects` from F006.

## 10. Architecture

Use Azusa's current Next.js/TypeScript architecture.

Prefer:

- Source-controlled terminology data.
- Typed entry and alias models.
- Pure search/filter functions.
- Centralized term-resolution helpers.
- A reusable Glossary term trigger.
- An accessible contextual-card component.
- Shared formula rendering.
- URL-based term selection.

Do not add database tables, external APIs or a CMS for F022.

The `.dc.html` prototype files are design references and data-extraction inputs only.

## 11. Acceptance Criteria

**AC01 — Dataset import and reconciliation**

The 304 canonical terms and 23 aliases from v4.0 are imported or explicitly reconciled, and the final counts are documented.

**AC02 — F006 terminology**

The seven new F006 canonical terms in §4.1 are present, accurately defined and linked to related concepts.

**AC03 — No duplicate concepts**

Existing Project, Feature, Planned SP, Committed SP and Completed SP entries are updated rather than duplicated.

**AC04 — Estimate accuracy**

High-Level Estimate, Current High-Level Estimate and Estimate History correctly describe value units, revision history and the latest-revision editing rule.

**AC05 — Browse and search**

The operator can search, filter, select and inspect Glossary entries from `/glossary`.

**AC06 — Aliases and older names**

Aliases resolve to canonical terms; superseded names remain searchable without appearing as duplicate entries.

**AC07 — Formulas**

All included formulas render correctly using locally bundled assets.

**AC08 — Deep links**

Direct links, page refresh, term navigation and browser history behave correctly.

**AC09 — Contextual integration**

Glossary cards operate on representative F006 and existing capacity screens.

**AC10 — Accessibility**

The Glossary page and contextual cards support keyboard, pointer and touch interaction, with visible focus states.

**AC11 — Destination validity**

Implemented destinations use actual routes; future destinations are visibly non-clickable.

**AC12 — Content integrity**

Automated validation detects duplicate IDs, invalid aliases, missing related terms, invalid metadata, malformed formulas and broken destination mappings.

**AC13 — Documentation**

The roadmap, repository map and relevant feature documentation identify F022 as the canonical owner of shared Glossary functionality.

**AC14 — Operator acceptance**

The operator can complete the main browsing, lookup, linking and contextual-help flows through UAT.

## 12. Testing Expectations

Provide automated coverage for:

- Dataset integrity.
- New F006 entry completeness.
- Canonical term and alias resolution.
- Legacy-name search.
- Search and composed filters.
- Formula rendering.
- Deep links and browser navigation.
- Contextual-card focus, pointer and dismissal behavior.
- Valid versus future destination handling.

Representative UAT scenarios:

1. Search for **Iteration** and open Sprint.
2. Search for **Overhead Reserve** and reach Overhead Deduction.
3. Open **Normalized Velocity** and inspect its formula.
4. Search for **Feature Key** and open its definition.
5. Open **High-Level Estimate** from `/projects`.
6. Inspect **Estimate History** and confirm its latest-revision rule.
7. Follow related links between High-Level Estimate, Planned SP, Committed SP and Completed SP.
8. Open a valid Glossary deep link in a fresh browser tab.
9. Navigate the Glossary using only the keyboard.

## 13. Out of Scope

F022 does not include:

- A general Help Center or documentation system.
- Editable or user-generated Glossary entries.
- A Glossary administration interface.
- A database-backed content-management system.
- AI-generated definitions or semantic search.
- External content synchronization.
- Global application search integration.
- Comprehensive retrofitting of all existing screens.
- Changes to domain calculations to match Glossary text.
- Implementation of Provisional or Future concepts.
- Feature sizing or commitment roll-up calculations.
- Reimplementation of F006 registry functionality.

## 14. Future Feature Integration

F022 owns the centralized definitions and reusable contextual-card infrastructure.

Later features own their specific screen integrations.

| Feature | Relevant terms |
|---|---|
| F007 | Story, Bug, Root Cause, DoR, DoD, Removed |
| F008 | Backlog Rank |
| F009 | Planned SP, Committed, Stretch, Buffer, Load |
| F010 | Dependency, External Dependency, Delivery Flow |
| F012 | Plan Version, PI Commitment |
| F013–F015 | Sprint Commitment, Actuals, Carry-over |
| F016–F018 | Metric definitions, calculations and thresholds |
| F019 | ART Program Board, Feature spans |

New terms introduced by these features must extend the canonical dataset rather than duplicate definitions.

## 15. Definition of Completion

F022 is complete when:

- The v4.0 terminology dataset is imported and reconciled.
- F006's new terms are included and existing related terms are updated.
- Search, filtering and details work.
- Aliases and older names resolve properly.
- Deep links work.
- Formula rendering is local and validated.
- Contextual Glossary cards work on representative application screens.
- Navigation and destination links are accurate.
- Automated validation and relevant UI tests pass.
- Documentation is updated.
- Operator UAT is accepted.

**Exit condition:** F007 and subsequent features can attach explanatory Glossary cards to their screens using stable IDs and shared components without redesigning the Glossary system.

---

**Design principle:** Maintain one source of truth for Azusa's terminology and make its explanations available wherever they are genuinely useful.
