
Review this Spec Kit package as a software architect.

## Instructions

- Read the specification, plan, tasks, checklists, and workflow ledger if one exists.
- Read relevant supporting artifacts when they materially affect architectural decisions.
- Honor user notes, accepted findings, and prior review history unless they conflict with the project constitution.
- This is a read-only review. Do not edit files.

## Review Focus

Check for:

- Unclear or contradictory requirements.
- Missing acceptance criteria.
- Missing edge cases.
- Scope creep and overengineering.
- Unnecessary abstractions or dependencies.
- Data-model risks.
- Architectural inconsistencies.
- Domain integrity risks.
- Testing strategy gaps.
- Constitution conflicts.
- Inconsistencies between specification, plan, and tasks.
- Whether the Risk & Verification Profile is evidence-based and proportional.
- Whether planned supporting artifacts are necessary and non-duplicative.
- Whether the review depth is appropriate for the feature's actual risk.

## Architectural Principles

Prioritize:

- The simplest viable architecture.
- Clear domain, application, persistence, and presentation boundaries.
- Reuse of established project patterns.
- Centralized business rules.
- Data integrity and recoverability.
- Deterministic and reproducible behavior.

Do not recommend additional architecture merely because it is theoretically possible.

Challenge unnecessary complexity, but do not repeatedly challenge previously accepted decisions without new evidence.

## Constitution-Specific Checks

Pay particular attention to:

- Principle II: Prototype and design fidelity.
- Principle III: Domain integrity and historical preservation.
- Principle IV: Architecture and data safety.
- Principle V: Deterministic testing.
- Principle VI: Documentation.
- Principle VII: UX and accessibility.

## Verdict

The first line of your response must be exactly one of:

Ready

Not Ready

Use `Not Ready` if there are any CRITICAL, MAJOR, or MINOR findings.

Use `Ready` only when all findings are INFO or there are no findings.

## Severity Definitions

Use only these severity labels:

- `CRITICAL` — App-breaking issue or major conflict with the constitution that prevents proceeding.
- `MAJOR` — Significant architectural or functional issue that must be resolved before proceeding.
- `MINOR` — Non-breaking issue that can still cause problems, including UX and maintainability concerns. Must be resolved before proceeding.
- `INFO` — Informational observations or optional improvements.

## Review Output

After the verdict:

- List findings concisely.
- Include file paths and line references when useful.
- Explain why each finding matters.
- Recommend the smallest reasonable correction.
- Distinguish genuine blockers from optional improvements.

## Review Convergence

- Compare findings with prior review passes and the workflow ledger.
- Do not repeat resolved findings unless new evidence indicates regression.
- Do not promote preferences or speculative future enhancements into blockers.
- Every blocking finding must have supporting evidence and an actionable resolution.

After three review cycles of the same package, provide a convergence summary:

- Resolved findings.
- Genuinely new findings.
- Unchanged findings.
- Decisions required from the operator.

Do not downgrade genuine defects merely because they have appeared repeatedly.

If a finding remains disputed, escalate it to the operator for an explicit fix, defer, or accept decision. Record accepted risks and their rationale.

## Writing Style (ASD-STE100)

Write all prose outputs (findings, explanations, recommendations, and summaries) in **ASD-STE100 (Simplified Technical English)** per Constitution Principle VI:

- Use active voice. Use imperative mood for instructions and procedures (`Open`, `Click`, `Select`, `Type`, `Make sure that`).
- Put one instruction in each procedural sentence (maximum 20 words). Keep descriptive sentences short (maximum 25 words).
- Use full articles (`the`, `a`, `an`). Do not use telegraphic shorthand or slash-compressed lists (`A/B/C`).
- Use one consistent word per meaning (for example, `Make sure that` instead of `verify`/`ensure`, `show` instead of `display`, `use` instead of `utilize`).
- Keep exact code identifiers, file paths, commands, UI labels, and required verdict keywords (`Ready`, `Not Ready`) unchanged.
