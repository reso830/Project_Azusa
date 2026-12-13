# ADR 0008 — Glossary and contextual help

**Date** 2026-12-13

**Status** Accepted for implementation in 0.9.0. Operator acceptance is tracked separately in the [roadmap](../../feature-roadmap.md).

## Context

A definition used on a planning screen must agree with its searchable article. The [v4.0 handoff](../../handoffs/azusa-handoff-v4.0.zip) supplies 304 terms, some provisional definitions, and destinations that predate the current Settings routes. The [F022 brief](../../features/022-glossary-contextual-help.md) also requires the registry vocabulary and local formula display.

## Decision

- **Ownership.** F022 owns the [canonical dataset](../../../src/domain/glossary/data/glossary-data.json). Store terms, aliases, and cross-references under version control. F007 and later screens reference stable IDs through [GlossaryTerm](../../../src/ui/glossary/GlossaryTerm.tsx). Definition changes ship with the application. No Glossary tables, migrations, runtime file reads, or HTTP endpoints are required.
- **Formulas.** Run `npx tsx scripts/glossary/render-formulas.ts` before building after a formula or KaTeX change. Commit the [pre-rendered HTML and MathML](../../../src/domain/glossary/data/rendered-formulas.json) together with the source. The [integrity suite](../../../tests/unit/glossary-integrity.test.ts) checks strict rendering and exact output parity. The app bundles CSS and fonts locally, with no KaTeX JavaScript in the client and no CDN requests.
- **Destinations (A1).** Resolve destination IDs through the [registry](../../../src/domain/glossary/destinations.ts). The 12 allowed routes point directly to usable pages. The other 18 destinations have null routes and render as non-interactive Future chips. Verify a destination is usable before enabling it. A route file can also represent a redirect or placeholder.
- **Navigation (A3, D1).** The interim Welcome state leaves selection empty. Term not found retains the unknown fragment until the operator selects an entry or returns to Welcome. Resolve canonical IDs before alias slugs, replace alias history entries, and push deliberate selections. Keep filters intact and explain when a related term is outside the visible results.
- **Interaction (D3).** Use a dotted button and a named region with an interactive link. Mount the card inside its nearest native dialog, falling back to the document body, so modal inertness cannot disable the link. Clamp the fixed card to the viewport. Tab enters the link. Escape prevents the dialog’s native cancel action, dismisses the card, and returns focus to the trigger.

## Reconciliation

The final dataset has **311 canonical terms, 23 aliases, 9 categories, 17 Scrum/SAFe comparisons, and 13 formulas**. The integrity check rejects abandoned estimate labels as whole words. The seven new settled registry terms cover Projects & Features, Feature Key, Owning Team, Participating Teams, High-Level Estimate, Current High-Level Estimate, and Estimate History. Updated `project`, `feature`, `planned-sp`, `committed-sp`, and `completed-sp` distinguish manual estimates from future work-item totals. Actual SP remains an alias for Completed SP.

All handoff destination tuples were converted to registry IDs. The table records the remaining content and destination changes outside F006.

| Term IDs | Reason |
| --- | --- |
| `agile-release-train`, `team`, `member`, `team-sprint-offset`, `full-time-equivalent`, `settings` | Open ARTs and teams where membership and offsets are configured. |
| `program-increment`, `sprint`, `innovation-and-planning-sprint`, `scheduled-sprint-dates` | Open Iterations for cadence. |
| `location`, `holiday`, `holiday-calendar`, `library-holiday`, `company-holiday`, `unconfirmed-holiday`, `holiday-override`, `holiday-suppression` | Open Locations and holidays for calendar maintenance. |
| `work-category`, `art-allocation-default` | Open Work categories for ART defaults. |
| `team-allocation-default`, `category-allocation` | Open Planning and capacity for Team overrides. Category Allocation also links to ART defaults. |
| `app-settings`, `backup`, `restore`, `automatic-snapshot`, `manual-snapshot`, `database-integrity` | Open Backup and data for recovery and diagnostics. |
| `preferences`, `profile` | Open Profile directly. |
| `home-time-zone`, `additional-clock`, `week-starts-on` | Open Time and calendar for clock and calendar settings. |
| `start-up-screen`, `default-team` | Open Start-up for launch defaults. |
| `development-capacity`, `dev-hours` | Deduct all configured overhead hours in both formulas and align the capacity rules with the engine. |
| `overhead-deduction`, `overhead-ticket` | Treat Training and General Work as examples of configurable overhead categories. |
| `sprint-predictability` | Make Say/Do searchable as an older name. |
| `kumiko-icons` | Remove the obsolete v3 icon count. |
