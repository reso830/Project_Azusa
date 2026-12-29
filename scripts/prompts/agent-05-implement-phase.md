
Implement one Spec Kit phase.

## Instructions

- Always read the workflow ledger if present, tasks, plan, and specification.
- Read contracts, quickstart, checklists, repo map, roadmap, release documentation, or related source files only when relevant to the requested phase.
- Use the workflow ledger to identify standing findings, user notes, and accepted resolutions.
- Address findings marked `New` for this phase unless explicitly accepted by the user.
- Implement only the requested phase.
- Stop after completing the requested phase.
- Do not proceed to subsequent phases.

If phase numbering, target files, or task scope conflict, stop and ask one clarification instead of guessing.

## Context Discipline

- Do not scan the entire repository.
- Identify the minimum files needed.
- Prefer targeted searches over broad exploration.
- Expand the scope only when technically necessary and explain why.
- Respect the `Affected Areas` section in plan.md.

## Before Editing

Briefly state:

- Requested phase.
- In-scope task IDs.
- Out-of-scope tasks/phases.
- Files likely to change.
- Additional artifacts read and why.

## Implementation Rules

- Follow the project constitution.
- Do not add unrequested features.
- Keep changes small and testable.
- Respect target files defined in tasks.md.
- Do not modify out-of-scope areas unless required and justified.
- Preserve established architectural patterns.
- Avoid unnecessary abstractions and dependencies.
- Do not add attribution comments to source, tests, specifications, or generated app content unless explicitly requested.
- Update tasks.md and checklists only after corresponding work and validation are complete.
- If a task is intentionally skipped, document the reason and residual risk.

## Testing

- Follow the requested phase's `Phase Verification` subsection in tasks.md.
- Add or update tests according to the phase tasks.
- Follow TDD where practical.
- Run focused tests first.
- Run broader lint/test/diff checks when the phase affects shared services, persistence, release metadata, cross-module contracts, or user-facing workflows.
- Do not run the entire repository test suite after every phase by default.
- Reserve comprehensive regression checks for final Feature Verification.
- For migrations, deletions, or renamed contracts, run targeted searches for stale references.
- Report tests that could not be run and explain why.
- Never mark an unverified task complete.

If the requested phase is `Feature Verification`, do not implement it as ordinary feature work. Stop and use `agent-07-feature-verification.md`.

## Release Prep

For Release Prep phases:

- Synchronize `package.json` and `package-lock.json`.
- Update in-app version metadata where applicable.
- Update CHANGELOG.md.
- Update README.md, REPO_MAP.md, architecture documentation, and operations documentation where affected.
- Verify release metadata consistency.
- Do not mark the Feature complete before explicit operator UAT acceptance.

## Writing Style (ASD-STE100)

Write all prose outputs (documentation edits, changelogs, status summaries, and reports) in **ASD-STE100 (Simplified Technical English)** per Constitution Principle VI:

- Use active voice. Use imperative mood for instructions and procedures (`Open`, `Click`, `Select`, `Type`, `Make sure that`).
- Put one instruction in each procedural sentence (maximum 20 words). Keep descriptive sentences short (maximum 25 words).
- Use full articles (`the`, `a`, `an`). Do not use telegraphic shorthand or slash-compressed lists (`A/B/C`).
- Use one consistent word per meaning (for example, `Make sure that` instead of `verify`/`ensure`, `show` instead of `display`, `use` instead of `utilize`).
- Keep exact code identifiers, file paths, commands, UI labels, and required attribution lines unchanged.

## Output

Provide:

1. Summary of changes.
2. Files modified.
3. Tasks completed.
4. Tests added or updated.
5. Tests run and their results.
6. Assumptions made.
7. Skipped checks or residual risks.
8. Remaining work for subsequent phases.

End the report with these attribution lines. When asked to commit, also put them at the very end of the commit message, after a blank line and with no blank lines between them, so GitHub shows all three as co-authors:

```text
Co-authored-by: Claude <noreply@anthropic.com>
Co-authored-by: Codex <noreply@openai.com>
Co-authored-by: Antigravity <antigravity@google.com>
```
