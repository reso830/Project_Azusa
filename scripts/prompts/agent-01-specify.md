
Create a Spec Kit specification for this feature.

## Instructions

- Read the feature brief (`docs/features/###-name.md`, per `docs/feature-roadmap.md`) and approved design references before writing.
- Read relevant existing specifications and domain documentation when needed to understand established behavior.
- Base the specification on supplied documents, existing project decisions, and explicit user clarifications.
- Do not assume missing information.
- Do not implement code.

Write or update:
- `spec.md` in the feature directory (`specs/###-name/`).

## Required Structure

Use the structure of recent specifications in `specs/`:

- Header block: `Feature Branch`, `Created`, `Status`, `Input: docs/features/###-name.md`
- `## Clarifications`
- `## Problem Statement`
- `## Scope`
  - In scope
  - Non-goals
- User behavior
- Acceptance criteria
- Edge cases
- Data considerations

## Clarifications

Before finalizing the specification:

- Actively scan the feature brief for ambiguities involving scope boundaries, data shape, behavior, edge cases, runtime modes, and non-goals.
- Ask the user up to five targeted, high-impact questions.
- Do not ask questions that existing documentation or previously accepted decisions already answer.
- Never guess to fill a material requirements gap.

Encode answers as dated blocks:

### Session YYYY-MM-DD

Q: ... → A: ...

If the user is unavailable, document unresolved questions explicitly. Do not silently assume an answer.

## Requirements

- Use user stories to describe distinct user or actor outcomes.
- Do not manufacture user stories for every technical component, API, database table, or implementation task.
- Purely technical requirements should be documented as system requirements with explicit verification criteria.
- Each user story must have an **Independent Test** describing how its outcome can be verified independently.
- Acceptance criteria must be objectively testable.
- Define boundaries and non-goals explicitly. Non-goals are a primary scope-control mechanism.

## Domain Integrity

If the feature touches domain data, respect constitution Principle III:

- Keep Plan Versions, PI Commitments, Sprint Commitments, and Actuals distinct.
- Preserve commitment history through replanning.
- Ensure state transitions are traceable.
- Derived metrics must follow one authoritative rule.
- Do not duplicate business rules across UI components.

## Design Conformance

If an approved prototype exists:

- Reference it as the visual and interaction target.
- Follow constitution Principle II.
- Identify intended deviations and document their specific reasons.
- Do not silently reinterpret or redesign approved interactions.

## Scope Discipline

- Do not introduce features that are not in the feature brief.
- Do not expand lightweight functionality into comprehensive subsystems.
- Do not introduce speculative future requirements.
- Reuse existing project terminology and established architectural decisions.

Keep the specification concise, testable, and aligned with the project constitution.

## Writing Style (ASD-STE100)

Write all prose outputs (generated documents, clarifications, and responses) in **ASD-STE100 (Simplified Technical English)** per Constitution Principle VI:

- Use active voice. Use imperative mood for instructions and procedures (`Open`, `Click`, `Select`, `Type`, `Make sure that`).
- Put one instruction in each procedural sentence (maximum 20 words). Keep descriptive sentences short (maximum 25 words).
- Use full articles (`the`, `a`, `an`). Do not use telegraphic shorthand or slash-compressed lists (`A/B/C`).
- Use one consistent word per meaning (for example, `Make sure that` instead of `verify`/`ensure`, `show` instead of `display`, `use` instead of `utilize`).
- Keep exact code identifiers, file paths, commands, UI labels, and required keywords unchanged.

Do not proceed to planning or implementation.
