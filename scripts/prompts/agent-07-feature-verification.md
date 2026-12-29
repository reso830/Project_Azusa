
Execute the final Feature Verification phase for this Spec Kit feature.

This is a verification-only operation.

You are responsible for executing the verification tasks, collecting evidence, and recording the results.

You MUST NOT implement or modify application functionality to make tests pass.

## 1. Load Context

Read:

- Feature specification.
- plan.md.
- tasks.md.
- Workflow ledger, if present.
- quickstart.md, if present.
- Relevant contracts and checklists.
- Relevant test configuration and package scripts.
- Approved design references when visual verification is required.

Identify:

- Feature name and number.
- Current branch.
- Final Feature Verification phase and task IDs.
- User stories and their Independent Tests.
- Risk & Verification Profile.
- Required verification commands.
- Release Prep completion status.

Do not perform unrelated repository exploration.

## 2. Pre-Verification Checks

Before running tests:

1. Confirm that implementation and Release Prep are complete.
2. Confirm that all prerequisite tasks are complete or explicitly accepted as skipped.
3. Inspect the current Git branch and commit SHA.
4. Inspect `git status --short`.
5. Identify uncommitted changes.

Do not issue a clean verification verdict if uncommitted source, tests, configuration, migrations, or build inputs are present.

If executable changes are uncommitted, stop and request that they be committed before final verification.

Documentation-only changes may be handled separately, but must be recorded.

Capture the source commit SHA before executing verification.

## 3. Verification Strategy

Follow the Feature Verification tasks in tasks.md and the Risk & Verification Profile in plan.md.

Do not invent test commands or assume a test exists.

Use the actual package scripts and project configuration.

### Standard Quality Gates

Run the applicable project checks:

- `npm run test:run`
- `npm run lint`
- `npm run format:check`
- `npm run typecheck`
- `npm run build`

These are the standard final quality gates for Azusa.

If a command is unavailable, report it explicitly. Do not silently skip it.

### Integration and Domain Verification

Verify the relevant:

- Domain invariants.
- Boundary conditions.
- Failure scenarios.
- State transitions.
- Data integrity rules.
- Service and API contracts.
- Database migration behavior.
- Backup and recovery workflows.
- Integration workflows.

For capacity and reporting metrics, verify the established golden fixtures.

Do not substitute superficial happy-path testing for required domain verification.

### UI Verification

For features with user-facing UI, additionally execute:

- `npm run test:visual`
- `npm run test:e2e`

Verify every user story's Independent Test in a real browser.

For each workflow:

1. Follow the documented user journey.
2. Verify expected behavior.
3. Verify relevant validation and error handling.
4. Check empty, loading, and error states.
5. Check keyboard operation.
6. Verify status indicators do not rely on color alone.
7. Check the declared responsive breakpoints.

For Visual-Fidelity or Mixed features:

- Compare against the approved prototype.
- Review Tier 1 geometry checks.
- Review Tier 2 frozen-state screenshots.
- Confirm documented deviations have appropriate justification and acceptance.

Do not claim browser verification if only automated unit tests were executed.

If the required browser environment or tooling is unavailable, report the limitation and mark the verification as Blocked.

### Non-UI Verification

For features without user-facing UI, verify the relevant:

- Domain behavior.
- API or service contracts.
- CLI workflows.
- Persistence behavior.
- Migration and recovery operations.
- Integration scenarios.

Do not execute irrelevant browser tests merely to satisfy a generic checklist.

## 4. Failure Handling

If any mandatory check fails:

- Capture the exact command or workflow.
- Record the failure and relevant output.
- Identify whether the failure appears related to the feature or an existing baseline issue.
- Identify affected tasks.
- Explain the impact.
- Recommend the smallest reasonable correction.

Do not:

- Modify source code.
- Modify tests to make them pass.
- Suppress failing tests.
- Change configuration to bypass failures.
- Mark failed verification tasks as complete.
- Claim a test passed when it was not executed.

Stop when a failure prevents meaningful continuation of dependent checks.

Other independent checks may continue when safe and useful.

Return the findings to the implementation workflow.

## 5. Verification Record

Update tasks.md with a `## Verification Record` section.

Record:

- Verification date.
- Feature identifier.
- Branch.
- Verified source commit SHA.
- Working-tree status at verification.
- Commands executed.
- Results for each command.
- Integration workflows executed.
- Browser workflows executed, when applicable.
- Viewports and breakpoints checked.
- Visual artifacts reviewed, when applicable.
- Skipped checks and their reasons.
- Known failures and residual risks.

Use explicit results:

- PASS
- FAIL
- BLOCKED
- SKIPPED (with justification)

Only mark a verification task `[x]` when its required check has actually passed.

If verification fails, leave the corresponding tasks incomplete.

Do not claim that the verification record applies to code committed after the recorded SHA.

## 6. Operator UAT Handoff

If all mandatory automated and manual verification checks pass:

Write a step-by-step Operator UAT procedure in **ASD-STE100 (Simplified Technical English)** based on the feature's acceptance criteria and Independent Tests.

Include concrete setup steps, exact UI labels, exact expected results, and one imperative action per numbered step (no telegraphic shorthand).

UAT is an operator-owned acceptance activity.

Do not:

- Claim UAT passed.
- Mark the roadmap feature complete.
- Check the roadmap completion box.
- Treat successful automated verification as operator acceptance.

Wait for explicit operator acceptance.

## 7. Verdict

The first line of your response must be exactly one of:

Pass

Needs Changes

Blocked

Use:

- `Pass` when all mandatory verification requirements have passed.
- `Needs Changes` when one or more required checks fail.
- `Blocked` when verification cannot be completed because of missing prerequisites, environment limitations, or unavailable tooling.

A skipped mandatory check cannot result in Pass.

## 8. Output

After the verdict, provide:

### Verification Summary

- Feature identifier.
- Verified commit SHA.
- Overall result.

### Quality Gates

A table containing:

| Check | Result | Notes |
|---|---|---|
| Unit tests | PASS/FAIL/BLOCKED | |
| Lint | PASS/FAIL/BLOCKED | |
| Formatting | PASS/FAIL/BLOCKED | |
| Type checking | PASS/FAIL/BLOCKED | |
| Build | PASS/FAIL/BLOCKED | |
| Integration | PASS/FAIL/BLOCKED | |
| Visual | PASS/FAIL/BLOCKED/N/A | |
| E2E | PASS/FAIL/BLOCKED/N/A | |

### Findings

List failures, blockers, and residual risks.

### Verification Record

Confirm the record was updated in tasks.md.

### UAT Handoff

Provide the step-by-step ASD-STE100 Operator UAT procedure if verification passed.

## Writing Style (ASD-STE100)

Write all prose outputs (verification records, findings, summaries, and Operator UAT procedures) in **ASD-STE100 (Simplified Technical English)** per Constitution Principle VI:

- Use active voice. Use imperative mood for instructions and procedures (`Open`, `Click`, `Select`, `Type`, `Make sure that`).
- Put one instruction in each procedural sentence (maximum 20 words). Keep descriptive sentences short (maximum 25 words).
- Use full articles (`the`, `a`, `an`). Do not use telegraphic shorthand or slash-compressed lists (`A/B/C`).
- Use one consistent word per meaning (for example, `Make sure that` instead of `verify`/`ensure`, `show` instead of `display`, `use` instead of `utilize`).
- Keep exact code identifiers, file paths, commands, UI labels, and required verdict keywords (`Pass`, `Needs Changes`, `Blocked`) unchanged.

Do not modify application functionality.
