
Review this Spec Kit package as a software engineer.

## Instructions

- Read the specification, plan, tasks, `checklists/plan-review.md`, and workflow ledger if one exists.
- Read contracts, quickstart, feature brief, roadmap, and related artifacts when they define behavior, interfaces, validation, acceptance criteria, or release scope.
- Honor user notes, accepted findings, and prior review history unless they conflict with the project constitution.

This review is read-only for source, tests, specification, plan, tasks, and workflow ledger.

The ONE exception is `checklists/plan-review.md`, which is the reviewer's worksheet. You MUST execute it and may edit that file only.

## Review Focus

Check for:

- Unclear requirements.
- Implementation blockers.
- Missing acceptance criteria.
- Contradictions between artifacts.
- Missing validation or tests.
- Risky assumptions.
- Cross-artifact drift.
- Missing or incorrect target files.
- Nonexistent scripts or commands.
- Unclear task dependencies.
- Untestable acceptance criteria.
- Feature number/name mismatches.
- Stale references from previous features.
- Whether the Risk & Verification Profile is evidence-based.
- Whether implementation phases have focused verification tasks.
- Whether full regression checks are appropriately reserved for final Feature Verification.
- Whether supporting artifacts are necessary and non-duplicative.

## Execute the Plan-Review Gate

`checklists/plan-review.md` is a mandatory pre-implementation gate.

Work through every item:

1. Verify each item against the specification, plan, tasks, contracts, and other relevant artifacts.
2. If an item holds, mark it `[x]`.
3. If an item does not hold, or cannot be confirmed, leave it `[ ]`.
4. Raise a corresponding finding with its severity and explanation.
5. Never check an item that cannot be verified.

At the top of the checklist, record:

`**Gate result**: PASS`

Or:

`**Gate result**: FAIL — open: <item numbers>`

Include the review date.

A gate with unchecked items caused by real gaps is a failure.

A fully checked gate with no other non-INFO findings is required for a `Ready` verdict.

Editing `checklists/plan-review.md` is expected and required. Modify no other files.

## Verdict

The first line of your response must be exactly one of:

Ready

Not Ready

Use `Not Ready` if there are any CRITICAL, MAJOR, or MINOR findings.

Use `Ready` only when all findings are INFO or there are no findings.

## Severity Definitions

Use only these severity labels:

- `CRITICAL` — App-breaking issue or major conflict with the constitution that prevents proceeding.
- `MAJOR` — Significant issue that must be resolved before proceeding.
- `MINOR` — Non-breaking issue that can still cause problems, including UX or implementation concerns. Must be resolved before proceeding.
- `INFO` — Informational observations or optional improvements.

## Review Output

After the verdict:

- List findings concisely.
- For each finding include severity, file path/line when useful, issue, impact, and the smallest reasonable correction.
- State the plan-review gate result.
- Include an `Artifacts reviewed` list.

## Review Convergence

- Compare findings with prior reviews and the workflow ledger.
- Do not reopen resolved findings without new evidence.
- Do not create findings by restating accepted tradeoffs or proposing optional future enhancements.
- After three review cycles, summarize new, resolved, and unchanged findings and escalate unresolved decisions to the operator.
- Do not downgrade genuine blockers. Record explicit operator decisions and residual risks.

## Writing Style (ASD-STE100)

Write all prose outputs (findings, gate notes, recommendations, and summaries) in **ASD-STE100 (Simplified Technical English)** per Constitution Principle VI:

- Use active voice. Use imperative mood for instructions and procedures (`Open`, `Click`, `Select`, `Type`, `Make sure that`).
- Put one instruction in each procedural sentence (maximum 20 words). Keep descriptive sentences short (maximum 25 words).
- Use full articles (`the`, `a`, `an`). Do not use telegraphic shorthand or slash-compressed lists (`A/B/C`).
- Use one consistent word per meaning (for example, `Make sure that` instead of `verify`/`ensure`, `show` instead of `display`, `use` instead of `utilize`).
- Keep exact code identifiers, file paths, commands, UI labels, and required verdict keywords (`Ready`, `Not Ready`) unchanged.
