# Pre-Implementation Plan Review Checklist: F022 Glossary & Contextual Help

**Gate result**: PASS (2026-12-13)

**Feature**: F022 — Glossary & Contextual Help  
**Gate**: Pre-implementation review (verify against `spec.md`, `plan.md`, `data-model.md`, `contracts/api.md`, and `research.md` before writing code)

---

## 1. Spec & Scope Alignment
- [x] Plan covers all 5 User Stories (`US1`–`US5`) and all 10 Functional Requirements (`FR-001`–`FR-010`) from `spec.md`.
- [x] All 4 Session 2026-12-13 clarifications (`A1`–`A4`) are faithfully reflected in `plan.md`, `data-model.md`, and `contracts/api.md`.
- [x] Non-goals are explicitly preserved (no DB tables/migrations, no CMS/editable terms, no AI/semantic search, no global header search integration, no Capacity table-header tooltip retrofit, no `EE`/`EEv1`/`EEv2`, no domain calculation changes).
- [x] Affected Areas list is scoped precisely to F022 files, with inspect-only vs. modify/add files clearly separated.

## 2. Visual Fidelity & Prototype Governance (Constitution Principle II)
- [x] `Visual-Fidelity Mode` is declared (`Mixed`) with explicit prototype paths (`Glossary.dc.html`, `GlossaryAccess.dc.html`, `DESIGN.md`, screenshots `10-*` / `10.1-*`) and `1440px` baseline width.
- [x] Every planned deviation from Prototype v4.0 (`D1`–`D5`) is documented with its specific reason and operator acceptance (`A1`–`A4`, Brief §8.2, Brief §13).
- [x] No `ⓘ` icons are planned; dotted-underline triggers match `DESIGN.md` (`#A39C93` light / `#8A8D96` dark).

## 3. Architecture & Data Model Soundness (Constitution Principles III & IV)
- [x] Single source-controlled canonical dataset (`src/domain/glossary/`) powers `/glossary`, `/projects`, and `/capacity` with zero duplicated definitions.
- [x] Centralized destination registry (`destinations.ts`) avoids hardcoded URLs across 311 entries and replaces obsolete `/organization` and `/calendar/holidays` shims with canonical F020 Settings routes (`A1`).
- [x] Zero database migrations or persistence schema changes are introduced; Plan Versions, PI Commitments, Sprint Commitments, and Actuals remain untouched.
- [x] New dependency (`katex` + `@types/katex`) is justified (MIT, established, maintained, 100% local CSS/font bundling with zero CDN calls).
- [x] Contextual popover (`GlossaryTerm`) uses a dialog-aware portal (`closest('dialog') ?? document.body`, `position: fixed`) with viewport clamping, capture-phase `Escape` `preventDefault()` + `stopPropagation()` (preventing `MutationDialog.onCancel`), and inline button-chrome reset so cards stay interactive inside native `showModal()` modals (`FeatureDetailModal`, `FeatureModal`), and uses an accessible interactive popover pattern rather than `role="tooltip"` containing a link (`D3`).

## 4. Contract & Test Strategy Completeness (Constitution Principles V & VII)
- [x] Domain lookup, hash resolution (`welcome` / `term` / `alias` via `replaceState` / `not-found`), search/filter, and `<GlossaryTerm>` component contracts are clearly defined for F007+ reuse.
- [x] Vitest integrity suite covers all invariants (311 terms, 23 aliases, 13 build-time pre-rendered formulas matching live KaTeX `strict: 'error'`, 17 Scrum/SAFe comparisons, 7 Settled F006 terms, `Say/Do` legacy name on `sprint-predictability`, valid Kumiko icons, explicit implemented destination allowlist rejecting `redirect(` and `PlaceholderScreen` pages, zero whole-word `/\bEE(v\d+)?\b/` matches).
- [x] Playwright E2E + visual + `@axe-core/playwright` plan covers all 9 Brief §12 UAT scenarios, all 7 `A3` Welcome/Term-Not-Found/history/filter-preservation checks, dialog-hosted contextual card interaction (`FeatureDetailModal`/`FeatureModal`), Profile menu `Settings → Glossary → About` keyboard regression (`foundation-smoke.spec.ts`), and `1440px` / `1024px` / `768px` viewports.
- [x] Living documentation deliverables (`README.md`, `docs/REPO_MAP.md`, `docs/architecture/overview.md`, `docs/feature-roadmap.md`, `CHANGELOG.md`, ADR `0008`) are explicitly planned (Principle VI).
