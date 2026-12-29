
---
description: "Task list template for feature implementation"
---

# Tasks: [FEATURE NAME]

**Input**: Design documents from `/specs/[###-feature-name]/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/` where applicable.

**Tests**: Tests required by constitution Principle V are MANDATORY whether or not the specification explicitly requests them. These include domain invariants, boundary conditions, failure scenarios, state transitions, golden fixtures for capacity and reporting metrics, and integration/E2E coverage of important user workflows.

**Organization**: Tasks are grouped into implementation phases according to technical dependencies and engineering boundaries. User stories provide requirements traceability but do not dictate the organization of every implementation task.

---

## Task File Conventions

The generated tasks file MUST begin with:

### Status Legend

- `[x]` Done.
- `[ ]` Pending.
- `[~]` Skipped (must include justification).

### Task Markers

- `[P]`: Can run in parallel without modifying shared files or depending on another parallel task.
- `[US1]`, `[US2]`, etc.: Optional user-story reference when a task directly supports a particular user outcome.
- Tasks without a user-story marker are valid for infrastructure, domain, persistence, integration, and other technical work.

### Phase Dependencies

Include an explicit dependency line showing the implementation order.

Example:

`01 → 02 → 03 → 04 → Release Prep → Feature Verification`

### Project Commands

Document the actual project commands relevant to implementation and verification.

For Azusa, check `package.json` for the available scripts, including:

- `npm run test:run`
- `npm run lint`
- `npm run format:check`
- `npm run typecheck`
- `npm run build`
- `npm run test:visual`
- `npm run test:e2e`

Do not invent commands or assume scripts exist.

### Phase Summary

Add a phase summary table immediately after the conventions header.

| Phase | Focus | Task IDs | User Stories |
|---|---|---|---|
| 01 | Example: Domain foundation | T001–T005 | US1, US2 |
| 02 | Example: Application services | T006–T010 | US1 |
| 03 | Example: UI integration | T011–T015 | US1, US2 |
| N+1 | Release Prep | TXXX–TXXX | — |
| N+2 | Feature Verification | TXXX–TXXX | US1, US2 |

Include one row per phase.

Keep this table synchronized with the detailed task breakdown.

---

## Task Format

Use the following format:

`[ID] [P?] [US?] Description`

Examples:

- `[ ] T001 Inspect existing domain model in src/domain/`
- `[ ] T002 [P] Create validation tests in tests/unit/domain/`
- `[ ] T003 [US1] Implement feature calculation in src/domain/feature.ts`
- `[ ] T004 Integrate feature service with the application API`

Requirements:

- Assign unique, sequential task IDs (T001, T002, etc.).
- Include exact file paths whenever reasonably known.
- State the expected behavior or deliverable.
- Identify relevant constraints and dependencies.
- Identify the appropriate validation or test location.
- Keep each task independently understandable.
- Avoid combining unrelated changes into one task.
- Avoid splitting trivial changes into unnecessary micro-tasks.

---

## Task Organization

### General Principles

- Group tasks by implementation dependencies and engineering boundaries.
- Organize work around the actual architecture of the feature.
- User stories are traceability references, not mandatory task-group boundaries.
- Do not create tasks for every technical component simply to mirror the specification.
- Order phases additively.
- Every phase must leave the working tree coherent.
- Existing functionality must remain intact at phase boundaries.
- Respect dependencies and shared-file constraints.

### Phase Selection

Determine the number of implementation phases based on:

- Technical dependencies.
- Architectural boundaries.
- Integration requirements.
- Risk classification.
- Verification requirements.

Do not prescribe an arbitrary number of phases.

A small feature may require only a few implementation phases. A more complex feature may require additional phases.

### Setup Phase (Conditional)

Create a Setup phase only when new project infrastructure, dependencies, or foundational configuration is required.

Examples:

- New dependencies.
- New project directories or module structure.
- Build or test configuration.
- Development tooling.

Do not create an empty Setup phase when the existing infrastructure is sufficient.

### Foundational Phase (Conditional)

Create a Foundational phase when shared infrastructure or domain foundations must be completed before dependent implementation can proceed.

Examples:

- Shared domain models.
- Common services.
- Persistence foundations.
- Shared application context.
- Common validation infrastructure.

Do not create a Foundational phase merely to satisfy a conventional task structure.

### Implementation Phases

Group implementation tasks according to actual technical boundaries.

Examples:

- Domain logic and validation.
- Persistence and migrations.
- Application services.
- API and integration.
- UI components and workflows.
- Cross-feature integration.

These are examples, not mandatory phase names.

Every implementation phase must include:

1. Purpose.
2. Implementation tasks.
3. Dependencies.
4. Phase Verification subsection.
5. Completion checkpoint.

### Polish & Cross-Cutting Concerns (Conditional)

Create a separate Polish phase only when meaningful work remains after the main implementation.

Examples:

- Cross-feature refinements.
- Performance improvements.
- Accessibility refinements.
- Additional integration coverage.
- Cleanup of implementation-specific technical debt.

Do not use this phase as a catch-all for work that should have been included in the original implementation phases.

---

## Testing Requirements

Constitution Principle V makes the following mandatory where applicable:

- Domain invariants.
- Boundary conditions.
- Failure scenarios.
- State transitions.
- Golden fixtures for capacity and reporting calculations.
- Integration/E2E coverage of important user workflows.

Use TDD where practical:

1. Write tests before implementation.
2. Confirm that tests fail for the expected reason.
3. Implement the required behavior.
4. Confirm that tests pass.

Do not create redundant tests simply to increase test count.

### Test Organization

- Place tests in the established project test structure.
- Keep unit, integration, contract, visual, and E2E tests appropriately separated.
- Reuse existing test utilities and fixtures.
- Avoid duplicating test infrastructure.
- Ensure tests are deterministic and reproducible.

---

## Phase Verification

Every implementation phase MUST include a `### Phase Verification` subsection.

This subsection defines the verification required before considering the phase complete.

Example:

### Phase Verification

- [ ] TXXX Run focused domain unit tests.
- [ ] TXXX Run relevant integration tests.
- [ ] TXXX Run applicable lint and type checks.

**Expected result**: All required checks pass. No unintended regression is introduced.

**Deferred verification**: Full repository regression testing is reserved for Feature Verification unless an earlier full regression gate is justified by the Risk & Verification Profile.

### Verification Guidelines

- Run focused tests during implementation.
- Run relevant integration tests when crossing module boundaries.
- Expand verification when changes affect shared services, persistence, migrations, concurrency, public contracts, or cross-feature workflows.
- Do not run the entire repository test suite after every implementation phase without a specific technical justification.
- Do not mark a task complete if its required verification has not been executed.
- Document failed, skipped, and unavailable checks.

The required verification depth must follow the Risk & Verification Profile defined in `plan.md`.

---

## Visual-Fidelity Task Pattern

Use this pattern for visual implementation tasks when `plan.md` declares Visual-Fidelity Mode as `Visual-fidelity` or `Mixed`.

The approved prototype is the visual and interaction source of truth, consistent with constitution Principle II.

### Task Definition

- One coherent visual component, scene, or interaction slice per task.
- Split tasks when components have independent implementation or verification requirements.
- Do not create separate tasks for trivial styling changes belonging to the same coherent component.
- Reference the canonical prototype directly:

  `<prototype file>#<section or Lnn-Lnn>`

- Identify affected breakpoints and interaction states.
- Do not replace prototype references with generic descriptions of colors, spacing, geometry, or appearance.

### Implementation Guidance

- Reuse prototype CSS, design tokens, and established visual patterns wherever practical.
- Preserve the prototype's intended layout, geometry, and interaction behavior.
- Adapt implementation structure when required by the application's architecture.
- Record material visual deviations with their specific reasons and operator acceptance.
- Record style provenance:

  - `lifted from prototype CSS`
  - `recreated manually`

  Include a reason when styles are recreated manually.

### Acceptance Criteria

A visual task is complete when:

1. Relevant Tier 1 geometry checks pass at affected declared breakpoints.
2. Tier 2 frozen-state screenshots have been reviewed against the approved prototype.
3. Documented deviations have appropriate justification and acceptance.

Final Feature Verification must execute the applicable full visual regression suite.

### Example

- [ ] TXXX [US1] Implement Sprint board column header in src/[location]/[file]
  - Match: `prototypes/board.html#L120-L188`
  - Breakpoints: 1440, 1024, 768
  - States: default, hover, drag-over
  - Provenance: lifted from prototype CSS
  - Done when: Relevant Tier 1 geometry checks pass and Tier 2 screenshots are reviewed.

### Supporting Tasks

- Establish the reusable Tier 1 visual test harness only if it does not already exist.
- Create a deviation ledger only when a real deviation is proposed.
- Record what differs, the specific reason, and operator acceptance.
- Create `visual-artifacts.md` only when Tier 2 review requires a separate handoff between agents.

Do not introduce unnecessary visual-testing infrastructure or documentation for isolated changes.

---

## Mandatory Final Phases

The final two phases of EVERY feature MUST be the following, in this order.

## Phase N+1: Release Prep (MANDATORY)

**Purpose**: Synchronize release metadata and affected documentation in accordance with constitution Principle VI and the Definition of Done.

Only documents affected by the feature need to be updated.

### Version and Release Metadata

- [ ] TXXX Synchronize the application version in `package.json` and the root version in `package-lock.json`.
- [ ] TXXX Update in-app version display or metadata where applicable.
- [ ] TXXX Add a `CHANGELOG.md` entry covering additions, changes, fixes, and breaking changes.

### Documentation

- [ ] TXXX Update `README.md` for new user-facing functionality, setup, or operational changes.
- [ ] TXXX Update `docs/REPO_MAP.md` for new or moved modules, directories, and entry points.
- [ ] TXXX Update `docs/architecture/domain-model.md` and `data-dictionary.md` for relevant entity, invariant, or field changes.
- [ ] TXXX Add an ADR under `docs/architecture/decisions/` for significant architectural decisions.
- [ ] TXXX Update `docs/operations/` when migrations, backup, or recovery procedures change.
- [ ] TXXX Update `docs/feature-roadmap.md` to reflect the actual feature status.

### Sanity Checks

- [ ] TXXX Verify version consistency.
- [ ] TXXX Check documentation for stale references and duplicated specification content.
- [ ] TXXX Confirm all affected documentation is synchronized.

**Checkpoint**: Release metadata and affected documentation are synchronized.

**Important**:

- Do not mark the feature complete before explicit operator UAT acceptance.
- Do not check the roadmap completion box before operator acceptance.
- Full repository regression testing belongs in the next phase.

---

## Phase N+2: Feature Verification (MANDATORY)

**Purpose**: Execute final verification against the completed feature candidate AFTER Release Prep.

This phase is executed using:

`agent-07-feature-verification.md`

### Standard Quality Gates

- [ ] TXXX Run the full unit/domain test suite using `npm run test:run`.
- [ ] TXXX Run lint using `npm run lint`.
- [ ] TXXX Run formatting checks using `npm run format:check`.
- [ ] TXXX Run type checking using `npm run typecheck`.
- [ ] TXXX Run the production build using `npm run build`.

Confirm the actual scripts exist before execution. If a required check is unavailable, record the limitation rather than inventing an alternative or silently skipping it.

### Integration and Domain Verification

- [ ] TXXX Verify applicable domain invariants and boundary conditions.
- [ ] TXXX Verify failure scenarios and state transitions.
- [ ] TXXX Run relevant integration and contract tests.
- [ ] TXXX Verify persistence and migration behavior where applicable.
- [ ] TXXX Verify backup and recovery workflows where applicable.
- [ ] TXXX Verify capacity and reporting calculations against established golden fixtures where applicable.

### UI Verification (Conditional)

For features with user-facing UI:

- [ ] TXXX Run visual regression tests using `npm run test:visual`.
- [ ] TXXX Run E2E tests using `npm run test:e2e`.
- [ ] TXXX Walk every user story's Independent Test in a real browser.
- [ ] TXXX Verify declared viewport widths and responsive breakpoints.
- [ ] TXXX Verify empty, loading, and error states.
- [ ] TXXX Verify keyboard operation and non-color status indicators.
- [ ] TXXX Review Tier 2 screenshots against the approved prototype when applicable.

For non-UI features, replace browser-specific checks with relevant API, CLI, domain, data, persistence, or operational verification.

### Verification Record

- [ ] TXXX Record verification date, branch, and source commit SHA.
- [ ] TXXX Record working-tree status at verification.
- [ ] TXXX Record executed commands and their results.
- [ ] TXXX Record integration and browser workflows executed.
- [ ] TXXX Record skipped checks, failures, and residual risks.

Update the `## Verification Record` section in tasks.md.

Use explicit results:

- `PASS`
- `FAIL`
- `BLOCKED`
- `SKIPPED` (with justification)

**Checkpoint**:

All mandatory verification requirements must pass before proceeding to operator UAT.

A skipped mandatory check cannot result in a successful verification verdict.

### Operator UAT Handoff

After successful Feature Verification:

- Write a step-by-step Operator UAT procedure in **ASD-STE100 (Simplified Technical English)** based on the feature's acceptance criteria and Independent Tests.
- Include concrete setup instructions, exact UI labels, exact expected results, and one imperative action per numbered step (no telegraphic shorthand).
- Present the UAT procedure to the operator.
- Wait for explicit operator acceptance.

UAT is a human-owned acceptance activity. It is NOT automatically completed by passing automated tests.

The roadmap completion checkbox must remain unchecked until operator acceptance.

---

## Verification Record

Initialize the following section when generating tasks.md.

Update it only after actual verification has been executed.

### Verification Summary

- Status: NOT RUN
- Feature:
- Branch:
- Verified source SHA:
- Verification date:
- Working-tree status:

### Quality Gates

| Check | Result | Notes |
|---|---|---|
| Unit/domain tests | NOT RUN | |
| Lint | NOT RUN | |
| Formatting | NOT RUN | |
| Type checking | NOT RUN | |
| Production build | NOT RUN | |
| Integration | NOT RUN | |
| Visual | NOT RUN / N/A | |
| E2E | NOT RUN / N/A | |
| Browser walkthrough | NOT RUN / N/A | |

### Additional Verification

| Workflow | Result | Evidence / Notes |
|---|---|---|
| Migration | NOT RUN / N/A | |
| Backup and recovery | NOT RUN / N/A | |
| Golden fixtures | NOT RUN / N/A | |
| Other | NOT RUN / N/A | |

### Known Failures and Residual Risks

- None recorded.

### Skipped Checks

- None recorded.

---

## Dependencies & Execution Order

### Phase Dependencies

The actual phase dependencies must reflect the implementation plan.

General rules:

- Setup: No dependencies when required.
- Foundational: Depends on Setup when required.
- Implementation phases: Depend on their actual technical prerequisites.
- Polish: Depends on all relevant implementation work.
- Release Prep: Depends on implementation and polish.
- Feature Verification: Depends on Release Prep.
- Operator UAT: Depends on successful Feature Verification.
- PR Review: Depends on the completed verification and acceptance evidence.

Release Prep and Feature Verification MUST remain the final two implementation phases.

### Task Dependencies

- Identify explicit dependencies between tasks.
- Do not mark tasks as parallel when they modify shared files.
- Respect the architecture and contracts defined in plan.md.
- Avoid unnecessary dependencies between unrelated tasks.
- Ensure tests and implementation work are ordered appropriately.

### Parallel Opportunities

Tasks may be marked `[P]` when:

- They modify different files or isolated areas.
- They have no unmet dependencies.
- Their implementation can proceed independently.
- Their integration points are clearly defined.

Do not assume different user stories can be implemented in parallel when they share domain logic, services, state, or files.

Parallelism is determined by technical independence, not user-story numbering.

---

## Implementation Strategy

### Incremental Phase Delivery

1. Complete any required Setup and Foundational phases.
2. Implement the first technical phase.
3. Execute its Phase Verification.
4. Review and resolve applicable findings.
5. Proceed to the next implementation phase.
6. Repeat until implementation and polish are complete.
7. Execute Release Prep.
8. Execute Feature Verification.
9. Hand off to the operator for UAT.
10. Proceed to final PR review and merge readiness.

Each phase should leave the working tree coherent and its required verification complete.

### Parallel Execution Strategy

When multiple agents or developers are available:

1. Identify tasks that can safely run in parallel.
2. Assign distinct files or isolated areas.
3. Establish clear ownership of shared contracts and integration points.
4. Integrate completed work at defined phase boundaries.
5. Execute Phase Verification before proceeding.

Do not introduce parallel execution merely to increase throughput when coordination overhead exceeds the benefit.

---

## Notes

- Task IDs must be unique and sequential.
- `[P]` means technically independent, not merely convenient to execute simultaneously.
- `[US#]` is optional and exists for user-story traceability.
- Every implementation phase must have a Phase Verification subsection.
- Tests required by constitution Principle V are mandatory.
- Follow the Risk & Verification Profile in plan.md.
- Do not repeat full repository regression testing after every phase without justification.
- Do not create unnecessary phases, abstractions, or supporting documents.
- Release Prep and Feature Verification are mandatory final phases.
- Feature Verification must record the actual source commit SHA.
- Operator UAT is separate from automated verification.
- Roadmap completion requires explicit operator acceptance.
- Keep tasks specific, executable, and traceable to the specification and plan.
