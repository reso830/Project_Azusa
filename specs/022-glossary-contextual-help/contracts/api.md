# Module & Component Contracts: Glossary & Contextual Help (F022)

**Feature**: F022 — Glossary & Contextual Help  
**Date**: 2026-12-13  
**Spec**: [spec.md](../spec.md)

> **Note**: F022 introduces **zero HTTP API endpoints** (Brief §10). This document specifies the public TypeScript domain contracts (`src/domain/glossary/`) and reusable UI component contracts (`src/ui/glossary/`) that F022 delivers and that `F007`–`F019` will consume.

---

## 1. Domain Module Contracts (`src/domain/glossary/`)

### 1.1 Term & Hash Resolution (`lookup.ts`)

```ts
export type GlossaryHashResolution =
  | { kind: 'welcome' }
  | { kind: 'term'; term: GlossaryTerm; normalizedHash: string }
  | { kind: 'alias'; term: GlossaryTerm; alias: GlossaryAlias; normalizedHash: string }
  | { kind: 'not-found'; rawId: string };

/**
 * Returns the canonical term for a stable term ID, or undefined if not found.
 */
export function getTermById(id: string): GlossaryTerm | undefined;

/**
 * Resolves a URL fragment (with or without leading '#') into Welcome, canonical term,
 * alias-resolved canonical term (with canonical normalizedHash for replaceState),
 * or Term Not Found.
 *
 * - Empty / whitespace hash → { kind: 'welcome' }
 * - Canonical ID (case-insensitive) → { kind: 'term', term, normalizedHash: `#${term.id}` }
 * - Alias ID ('alias-iteration') or slugified alias name ('iteration', 'actual-sp')
 *   → { kind: 'alias', term, alias, normalizedHash: `#${term.id}` }
 * - Any other value → { kind: 'not-found', rawId }
 */
export function resolveHashTarget(rawHash: string): GlossaryHashResolution;
```

### 1.2 Search, Composed Filtering & Facet Counts (`lookup.ts`)

```ts
export interface GlossaryFilterState {
  query: string;
  category: GlossaryCategoryId | 'all';
  origin: GlossaryOrigin | 'all';
  status: GlossaryStatus | 'all';
}

export type GlossaryListRow =
  | {
      kind: 'term';
      id: string;
      term: GlossaryTerm;
      preview: string; // term.def or "Older name: <matchedLegacy>"
      matchedLegacy: boolean;
    }
  | {
      kind: 'alias';
      id: string;
      alias: GlossaryAlias;
      targetTerm: GlossaryTerm;
      preview: string; // "See <targetTerm.name>"
    };

export interface GlossaryCategoryGroup {
  category: GlossaryCategory;
  rows: GlossaryListRow[];
}

export interface GlossaryFacetCounts {
  categories: Record<GlossaryCategoryId | 'all', number>;
  origins: Record<GlossaryOrigin | 'all', number>;
  statuses: Record<GlossaryStatus | 'all', number>;
}

export function filterGlossary(state: GlossaryFilterState): GlossaryCategoryGroup[];
export function computeFacetCounts(state: GlossaryFilterState): GlossaryFacetCounts;
export function isTermInFilteredGroups(
  termId: string,
  groups: GlossaryCategoryGroup[],
): boolean;
```

### 1.3 Destination Registry (`destinations.ts`)

```ts
export const GLOSSARY_DESTINATIONS: Record<DestinationId, GlossaryDestination>;

export function getDestination(id: DestinationId): GlossaryDestination;
```

### 1.4 Pre-Rendered Local KaTeX Formula Accessor (`formula.ts`)

```ts
/**
 * Returns build/script-pre-rendered KaTeX HTML + MathML for a canonical term ID
 * from src/domain/glossary/data/rendered-formulas.json (zero KaTeX JS runtime in client bundles).
 */
export function getRenderedFormulaHtml(termId: string): string | undefined;
```

*(Live compilation via `katex.renderToString(tex, { displayMode: true, throwOnError: true, strict: 'error', output: 'htmlAndMathml' })` runs in `scripts/glossary/render-formulas.ts` and `tests/unit/glossary-integrity.test.ts`.)*

---

## 2. Reusable Contextual Help Component Contract (`src/ui/glossary/GlossaryTerm.tsx`)

This is the canonical shared component that F022 integrates into `/projects` and `/capacity`, and that `F007`–`F019` will reuse on all future screens:

```ts
export interface GlossaryTermProps {
  /** Canonical term ID from src/domain/glossary/ (e.g. 'normalized-velocity', 'high-level-estimate'). */
  termId: string;
  /** Visible trigger text; defaults to the canonical term's name if omitted. */
  children?: React.ReactNode;
  /** Visual surface variant for dotted underline contrast ('light' uses #A39C93; 'dark' uses #8A8D96). */
  surface?: 'light' | 'dark';
  /** Optional contextual snippet (e.g. current screen metric breakdown) shown in the card above the link. */
  contextNote?: string;
  /** Optional className applied to the inline trigger button. */
  className?: string;
}

export function GlossaryTerm(props: GlossaryTermProps): React.ReactElement;
```

### Behavioral Guarantees of `<GlossaryTerm>`
1. **Trigger**: Inline `<button type="button">` with dotted underline (`1.5px`, `4px` offset, `#A39C93` on light / `#8A8D96` on dark, `cursor: help`), `aria-expanded`, and `aria-controls`. Zero `ⓘ` icons. If an unknown `termId` is passed, throws in development/test (`process.env.NODE_ENV !== 'production'`) and degrades cleanly to rendering `children` as plain text (no underline, no popover) in production.
2. **Card Content**:
   - Canonical term name (plus ` · <abbr>` when abbreviated).
   - Concise definition (`shortDef ?? def`).
   - Optional detail block: pre-rendered KaTeX formula (`getRenderedFormulaHtml(term.id)`), or `contextNote` (screen-specific guidance), or the term's first illustrative example (`term.examples[0]`, when no formula/contextNote is shown) — matching Brief §8.2 & Handoff §14.5.
   - Interactive `<Link href={`/glossary#${term.id}`}>Open in Glossary →</Link>` (`#A65307`, `arrow-right` Kumiko icon).
3. **Interactions**:
   - **Pointer**: Opens on hover (~120ms delay); moving pointer from trigger onto the card keeps the card open (~150ms leave grace period).
   - **Keyboard**: Focusable via `Tab`; opens on focus or `Enter`/`Space`; `Tab` moves into **Open in Glossary →**; `Escape` closes and returns focus to the trigger via a capture-phase `keydown` listener calling both `event.preventDefault()` and `event.stopPropagation()` so native `<dialog>` `cancel` (`MutationDialog.onCancel`) is not triggered when inside a modal.
   - **Touch**: Tap toggles card open; tapping outside dismisses.
4. **Positioning & Accessibility**:
   - Rendered in a **dialog-aware portal** (`triggerRef.current?.closest('dialog') ?? document.body`, `position: fixed`) with viewport edge clamping (`>= 8px` margin) so it stays interactive inside native `showModal()` dialogs (`FeatureDetailModal`, `FeatureModal`), escapes `.dialog`'s `overflow: auto`, and never clips inside cards or tables. Trigger styles explicitly reset button chrome so `.dialog button` rules do not bleed onto inline triggers.
   - Uses an interactive popover container (`role="region"` with `aria-label`), never `role="tooltip"` around an interactive link (`D3`).

---

## 3. URL & History Contract (`/glossary`)

| URL | Detail Pane State | Highlighted Term Row | History Action |
|---|---|---|---|
| `/glossary` or `/glossary#` | **Welcome to the Glossary** | None | Initial / `pushState` on "Back to Glossary" |
| `/glossary#<canonical-id>` | Full term detail article | Matching canonical row (if in current filter; otherwise subtle outside-filter banner) | `pushState` on user selection |
| `/glossary#<alias-id-or-slug>` | Full canonical term detail article | Canonical row | `replaceState` to `/glossary#<canonical-id>` |
| `/glossary#<unknown-id>` | **Term not found** + **Back to Glossary** button | None | Preserves `#<unknown-id>` until user selects a term or clicks **Back to Glossary** |
