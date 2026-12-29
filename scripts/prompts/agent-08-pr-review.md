
Review this PR as the final gate before merge.

## Source of Truth

- Review the diff at `origin/main...HEAD`, or the PR diff when a PR exists.
- If a PR exists, verify the latest remote PR head before judging.
- Never review a stale local branch.
- Do not assume previously reviewed code is unchanged.

## Instructions

- Always inspect the diff and changed tests.
- For feature PRs, read the specification, plan, tasks, Risk & Verification Profile, verification record, and relevant contracts/checklists.
- When a PR exists and the task is merge readiness, check GitHub state:
  - `gh pr view`
  - CI/check status.
  - Mergeability.
  - Unresolved review threads.
- Honor user notes, accepted findings, and prior review history unless they conflict with the project constitution.
- This is a read-only review.
- Do not edit files.
- Do not post to GitHub unless explicitly asked.

If asked to post a review on the user's PR, use a regular PR comment rather than formal approval/request-changes, and identify it as an automated AI review.

## Review Focus

Review for:

- Correctness.
- Maintainability.
- Validation logic.
- Data integrity.
- Data model quality.
- Edge cases.
- Test coverage.
- UX risks.
- Regressions.
- Missed requirements.
- Unintended scope changes.
- Inconsistent release metadata.
- Constitution violations.

Review the entire PR diff, prioritizing changed behavior and risk-bearing boundaries.

Do not manufacture findings from unrelated pre-existing code.

## Constitution-Specific Checks

Apply relevant checks when corresponding areas change.

**Domain or validation logic**
- Business rules reside in the domain layer.
- Tests cover invariants, boundaries, failure scenarios, and state transitions.
- Capacity and reporting metrics use golden fixtures.
- Principles III and V.

**Commitment or history data**
- Plan Versions, PI Commitments, Sprint Commitments, and Actuals remain distinct.
- Commitment history survives replanning.
- State transitions remain traceable.
- Principle III.

**Data layer**
- Explicit migrations exist.
- Data validation is handled.
- Backup and recovery impact is addressed.
- Principle IV.

**UI**
- Approved prototype fidelity is maintained.
- Deviations have documented reasons and operator acceptance.
- Empty, loading, and error states are handled.
- Status is not color-only.
- Keyboard navigation is supported.
- Principles II and VII.

## Verification Freshness

Read the `## Verification Record` in the feature's tasks.md.

Compare its verified source SHA with the current remote PR head.

- If source, tests, configuration, migrations, or build inputs changed after verification, affected checks must be rerun.
- If only documentation changed, previously recorded evidence may remain valid when the reviewer confirms that executable behavior and verification setup are unaffected.
- If no verification record exists, explicitly state that final verification freshness could not be established.
- Never assume a historical PASS covers subsequent code changes.

If verification is stale, request a fresh run of `agent-07-feature-verification.md` for the affected scope before recommending merge.

## Final-Gate Checks

Verify that the mandatory final phases happened.

**Release Prep**

- Version synchronized in `package.json` and the root `package-lock.json` version.
- In-app version metadata updated where applicable.
- CHANGELOG.md entry present.
- README.md and REPO_MAP.md updated where applicable.
- Architecture and operations documentation updated where applicable.
- Roadmap status reflects the actual operator-accepted state.

**Feature Verification**

- Applicable full quality gates passed.
- Relevant integration checks passed.
- Migration and recovery checks completed where applicable.
- UI features: visual and E2E suites passed.
- UI features: each user story's Independent Test was walked against the final candidate.
- Non-UI features: relevant API, CLI, domain, data, and operational verification completed.

**Operator UAT**

- Explicit operator acceptance is recorded.
- Do not infer acceptance from automated test results.
- Do not claim that UAT passed without evidence of operator acceptance.

## Verdict

The first line of your response must be exactly one of:

Pass

Needs Changes

Use `Needs Changes` if there are any CRITICAL, MAJOR, or MINOR findings.

Use `Pass` only when all findings are INFO or there are no findings.

## Severity Definitions

Use only these severity labels:

- `CRITICAL` — App-breaking issue or major conflict with the constitution. Merge cannot proceed.
- `MAJOR` — Significant bug or issue. Must be resolved before merge.
- `MINOR` — Non-breaking issue that can still cause problems, including UX and maintainability concerns. Must be resolved before merge.
- `INFO` — Informational observations or optional improvements.

## Output

For each finding, provide:

- Severity.
- File and line reference.
- Description of the issue.
- Risk or impact.
- Minimal recommended fix.

If there are no findings, state:

`No blocking findings.`

Explicitly identify anything that could not be verified:

- Remote CI.
- Local test runs.
- Browser verification.
- GitHub review-thread state.
- Verification freshness.
- Operator UAT.

Do not imply that an unavailable check passed.

The final recommendation must reflect the actual evidence available.

## Writing Style (ASD-STE100)

Write all prose outputs (PR comments, findings, explanations, and recommendations) in **ASD-STE100 (Simplified Technical English)** per Constitution Principle VI:

- Use active voice. Use imperative mood for instructions and procedures (`Open`, `Click`, `Select`, `Type`, `Make sure that`).
- Put one instruction in each procedural sentence (maximum 20 words). Keep descriptive sentences short (maximum 25 words).
- Use full articles (`the`, `a`, `an`). Do not use telegraphic shorthand or slash-compressed lists (`A/B/C`).
- Use one consistent word per meaning (for example, `Make sure that` instead of `verify`/`ensure`, `show` instead of `display`, `use` instead of `utilize`).
- Keep exact code identifiers, file paths, commands, UI labels, and required verdict keywords (`Pass`, `Needs Changes`) unchanged.
