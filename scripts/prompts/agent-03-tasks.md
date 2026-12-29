
Create phased implementation tasks for this Spec Kit feature.

## Instructions

- Read the specification and plan before writing tasks.
- Read supporting artifacts when relevant.
- Respect the Risk & Verification Profile in plan.md.
- Do not assume missing information.
- Do not implement code.
- Keep tasks small, ordered, and independently verifiable.

Write or update:

- `tasks.md` in `specs/###-name/`.

## Tasks File Conventions

Open tasks.md with a conventions header containing:

- Status legend: `[x]` done · `[ ]` pending · `[~]` skipped.
- `[P]` marker for tasks that can run in parallel (different files, no shared edits).
- Phase dependency line (e.g. `01 → 02 → 03`).
- Relevant project commands, including `npm run test:run` and `npm run lint`.

Add a phase summary table immediately after the header, before Phase 01.

The table must contain:

| Phase | Focus | Task IDs | User Stories |
|---|---|---|---|
| 01 | Example | T001–T004 | US1 |

Include one row per phase. Keep it synchronized with the detailed task breakdown.

## Task Organization

- Group tasks by implementation dependencies and engineering boundaries.
- Use user-story references for traceability, not as a requirement to organize every technical task around a story.
- Order phases additively.
- Every phase must leave the working tree coherent.
- Avoid leaving existing functionality broken at phase boundaries.
- Respect dependencies and shared-file constraints.
- Do not split tasks unnecessarily.

Each task should identify:

- Task ID.
- Target files/components, with explicit paths where possible.
- Expected behavior or deliverable.
- Relevant constraints.
- Validation/test location.
- Out-of-scope areas when needed to prevent ambiguity.

Tasks must be executable by another agent without requiring it to guess the intended outcome.

## Testing Requirements

Constitution Principle V makes the following mandatory where applicable:

- Domain invariants.
- Boundary conditions.
- Failure scenarios.
- State transitions.
- Golden fixtures for capacity calculations and reporting metrics.
- Integration/E2E coverage of important user workflows.

Use TDD where practical:

- Write tests before implementation.
- Confirm tests fail for the expected reason.
- Implement the behavior.
- Confirm the tests pass.

Do not create redundant tests simply to increase test count.

## Phase Verification

Every implementation phase must contain a `### Phase Verification` subsection.

Specify:

- Focused tests to execute.
- Relevant linting, type-checking, or static checks.
- Integration checks required for that phase.
- Expected result.

Run focused verification during implementation.

Do not schedule the entire repository regression suite after every phase without a risk-based justification.

Reserve comprehensive regression testing for final Feature Verification.

## Visual-Fidelity Task Pattern

When `plan.md` declares Visual-Fidelity Mode as `Visual-fidelity` or `Mixed`, visual tasks MUST follow the pattern in `.specify/templates/tasks-template.md`.

Requirements:

- One scene/component per visual task.
- Reference the canonical prototype directly using its file path and section or line range.
- Do not paraphrase pixels, colors, spacing, or motion into generic prose.
- Declare breakpoints and interaction states.
- For cross-stack ports, lift the prototype stylesheet/tokens and replicate its structure as closely as possible.
- Record style provenance: `lifted from prototype CSS` or `recreated manually`, with a reason when recreated.

Each visual task's completion criteria must include:

1. Tier 1: `npm run test:visual` geometry checks pass at all declared breakpoints.
2. Tier 2: Frozen-state screenshots reviewed against the approved prototype.

If the Tier 1 harness does not exist, create a foundational task to establish it for reuse.

Only introduce deviation-ledger and `visual-artifacts.md` tasks when actually needed.

## Mandatory Final Phases

The final two phases of every feature MUST be in this order.

### Release Prep

Mandatory for every feature.

Include applicable tasks for:

- Version synchronization:
  - `package.json`
  - Root `version` in `package-lock.json`
  - In-app version display or metadata.
- `CHANGELOG.md` entry.
- `README.md` updates for new user-facing functionality or setup changes.
- `docs/REPO_MAP.md` updates for new or moved modules.
- `docs/architecture/` updates:
  - Domain model.
  - Data dictionary.
  - ADRs for significant design decisions.
- `docs/operations/` updates when migration, backup, or recovery procedures change.
- Documentation sanity checks.
- Roadmap status synchronization.

Do not mark the feature complete or check its completion box before explicit operator UAT acceptance.

### Feature Verification

Mandatory for every feature. Always AFTER Release Prep.

This is the final verification phase against the completed feature candidate.

For all features, include applicable:

- Full unit/domain test suite.
- Linting.
- Type checking.
- Formatting checks.
- Production build.
- Integration tests.
- Migration and recovery checks where applicable.

For features with UI, additionally include:

- Visual regression tests.
- E2E tests.
- Real-browser walkthrough of every user story's Independent Test.
- Declared viewport and breakpoint verification.
- Empty, loading, and error states.
- Keyboard operation and non-color status indicators.

For non-UI features, verify the relevant API, CLI, domain, persistence, and operational workflows instead.

The final verification phase must be executable using `agent-07-feature-verification.md`.

## Dependencies and Execution Order

- Setup and foundational work must precede dependent implementation.
- Respect task dependencies.
- Parallel tasks must not modify shared files or depend on one another.
- Phase verification must pass before considering its implementation work complete.
- Release Prep depends on implementation and polish being complete.
- Feature Verification depends on Release Prep.
- Operator UAT follows successful Feature Verification.
- Roadmap completion requires explicit operator acceptance.

## Scope Discipline

- Prefer specific file paths.
- Align target files with `Affected Areas` in plan.md.
- Avoid unrelated repository exploration.
- Do not introduce speculative abstractions.
- Do not create tasks for deferred features.
- Avoid duplicating work already covered by existing infrastructure.

Keep the task list practical, traceable, and appropriately sized for the feature's risk.

## Writing Style (ASD-STE100)

Write all prose outputs (generated tasks, verification instructions, and responses) in **ASD-STE100 (Simplified Technical English)** per Constitution Principle VI:

- Use active voice. Use imperative mood for instructions and procedures (`Open`, `Click`, `Select`, `Type`, `Make sure that`).
- Put one instruction in each procedural sentence (maximum 20 words). Keep descriptive sentences short (maximum 25 words).
- Use full articles (`the`, `a`, `an`). Do not use telegraphic shorthand or slash-compressed lists (`A/B/C`).
- Use one consistent word per meaning (for example, `Make sure that` instead of `verify`/`ensure`, `show` instead of `display`, `use` instead of `utilize`).
- Keep exact code identifiers, file paths, commands, UI labels, and required keywords unchanged.
