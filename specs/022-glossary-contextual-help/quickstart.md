# Quickstart & Verification Guide: Glossary & Contextual Help (F022)

**Feature**: F022 — Glossary & Contextual Help  
**Branch**: `022-glossary-contextual-help`

---

## 1. Local Setup (After Implementation)

```powershell
# Install dependencies (includes newly added local katex + @types/katex)
npm install

# Run the local development server
npm run dev
```

No database migrations or seed scripts are required for F022.

After changing a formula or upgrading KaTeX, run `npm run glossary:formulas` and commit the regenerated `src/domain/glossary/data/rendered-formulas.json` with the change.

---

## 2. Automated Verification Commands

```powershell
# Unit tests (dataset integrity, lookup/search/filter, hash resolution, local KaTeX)
npm run test:run

# Static checks
npm run lint
npm run format:check
npm run typecheck

# Production build (verifies local KaTeX CSS/font bundling)
npm run build

# Visual fidelity & E2E + accessibility tests
npm run test:visual
npm run test:e2e
```

---

## 3. Manual Smoke & UAT Walkthrough

1. **Profile Menu & Welcome State**:
   - Open `http://127.0.0.1:3000/projects`.
   - Open the Profile menu (top-right avatar) → verify **Glossary** sits between **Settings** and **About** (and is absent from the left navigation menu).
   - Click **Glossary** → verify `/glossary` opens with **Welcome to the Glossary** in the right pane and no term highlighted.
2. **Search, Aliases & Older Names**:
   - Search `Iteration` → click *See Sprint* → verify **Sprint** opens.
   - Search `Overhead Reserve` → verify **Overhead Deduction** matches with `"Older name: Overhead Reserve"` and shows the muted older-name reference.
   - Search `EEv1` → verify zero legacy estimate matches.
3. **Formulas & Destinations**:
   - Open **Normalized Velocity** → confirm KaTeX formula renders cleanly with zero external network requests in DevTools, **Capacity planner** links to `/capacity`, and unbuilt screens display non-clickable **Future** chips.
4. **F006 Terminology & Related Navigation**:
   - Open **Feature Key**, **High-Level Estimate**, **Current High-Level Estimate**, **Estimate History**, **Projects & Features**, **Owning Team**, and **Participating Teams** → verify all are **Settled** Azusa terms, **Estimate History** documents latest-revision editing, and **Projects & Features** links to `/projects`.
   - Filter by **Work Items & Categories**, open **High-Level Estimate**, click related link **Planned SP** → verify **Planned SP** opens while the active filter remains intact and a subtle outside-filter indicator appears.
5. **Deep Links, Invalid Hash & History**:
   - Open `/glossary#normalized-velocity` in a fresh tab → refresh → confirm selection persists.
   - Open `/glossary#iteration` → confirm it resolves to **Sprint** and URL normalizes to `#sprint`.
   - Open `/glossary#unknown-term` → confirm **Term not found** renders, URL stays `#unknown-term`, and **Back to Glossary** restores the Welcome state.
   - Exercise browser **Back** and **Forward** across all visited states.
6. **Contextual Glossary Cards**:
   - On `/projects`, hover/focus/tap **High-Level Estimate**, **Teams** (with a Project selected), and inside a Feature detail modal **Key**, **High-Level Estimate**, and **Estimate History** → verify card stays open on hover, **Open in Glossary →** deep-links to `/glossary#<term-id>`, and `Escape` dismisses.
   - On `/capacity`, hover/focus **Planned SP**, **Development capacity**, **Normalized velocity** (with local KaTeX formula), and **Forecast SP** → verify existing KPI values and inline velocity editing continue working normally.
