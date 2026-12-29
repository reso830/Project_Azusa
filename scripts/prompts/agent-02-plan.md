
Create a technical plan for this Spec Kit feature.

## Instructions

- Read the specification before writing the plan.
- Read the project constitution and relevant architecture documentation.
- Use approved design references when provided.
- Inspect existing implementation patterns when necessary.
- Do not assume missing information.
- Do not implement code.
- Keep the plan practical and scoped to the feature.

Write or update:

- `plan.md` in `specs/###-name/`
- Supporting artifacts when justified by the feature's actual technical needs.

## Supporting Artifacts

Create artifacts based on actual requirements, not phase count.

- `data-model.md`: Required when introducing or changing persistent entities, significant domain structures, or lifecycle/state-transition rules.
- `contracts/`: Required when introducing or changing API, service-boundary, or public integration contracts.
- `research.md`: Create when meaningful technical uncertainty or alternatives require investigation.
- `quickstart.md`: Create when new setup, migration, operational, or manual verification instructions are needed.
- `checklists/plan-review.md`: Always create. This is the mandatory pre-implementation review gate.

Do not create duplicate documentation or artifacts without a clear purpose.

## Required Plan Content

Include:

- Summary
- Technical context
- Architecture
- Data flow
- Affected components
- Affected areas
- Risks and tradeoffs
- Validation approach
- Constitution compliance

If the feature touches the data layer, address:

- Explicit migrations
- Data validation
- Backup and recovery impact
- Recoverable error handling

If the feature introduces dependencies, justify why they are necessary. Prefer established, maintained, open-source dependencies that support local operation. No paid APIs.

## Risk & Verification Profile

Classify the feature as Low, Medium, or High risk.

Risk must be based on technical impact, coupling, and recoverability, not feature size or number of implementation tasks.

**Low risk**
- Isolated presentation or content changes.
- No persistence changes.
- No shared domain logic.
- No significant integration impact.

**Medium risk**
- New workflows spanning multiple modules.
- Changes to shared components.
- Non-trivial domain behavior.
- Cross-feature integration.

**High risk**
- Database migrations or persistence changes.
- Backup and recovery.
- Core planning calculations.
- Commitment and historical data integrity.
- Concurrency.
- Destructive operations.
- Changes with significant data-loss implications.

Record:

1. Risk classification and rationale.
2. Affected high-risk components and integration boundaries.
3. Recommended review depth.
4. Required verification by implementation phase.
5. Final verification requirements.
6. Checks that are intentionally unnecessary and why.

### Review Depth

Use risk to determine the appropriate scrutiny:

- Low: Focused scope and overengineering review.
- Medium: Architecture and implementation-perspective reviews, with attention to integration boundaries.
- High: Independent architecture and implementation reviews, including explicit examination of high-risk domain, persistence, migration, and concurrency concerns.

Do not prescribe arbitrary review rounds or weaken acceptance criteria for lower-risk features.

The operator retains authority over which reviews to invoke.

## Prototype and Visual Fidelity

If an approved prototype exists:

- Declare Visual-Fidelity Mode: `Visual-fidelity`, `Mixed`, or `Functional-only`.
- Reference the prototype path.
- Identify planned deviations and their specific reasons.
- Respect constitution Principle II.

## Affected Areas

Include:

- Files/components likely to be inspected.
- Files/components likely to be modified.
- Tests likely to be added or updated.
- Areas explicitly out of scope.

Prefer precise file paths. If uncertain, mark an area as inspect-only rather than assuming it needs modification.

## Plan Review Checklist

Create `checklists/plan-review.md`.

This is a pre-implementation gate. Its items must be verifiable from the specification, plan, contracts, and other planning artifacts.

Include checks for:

- Scope alignment.
- Architecture soundness.
- Data-model risks.
- Contract correctness.
- Test strategy.
- Constitution compliance.
- Risk classification and proportionality.

Do not include post-implementation checks such as completed Release Prep, passing full test suites, or successful browser verification.

## Constitution Compliance

Explicitly address:

- Principle II: Prototype fidelity.
- Principle III: Domain integrity and historical preservation.
- Principle IV: Architecture and data safety.
- Principle V: Deterministic testing.
- Principle VI: Documentation.
- Principle VII: UX and accessibility.

## Writing Style (ASD-STE100)

Write all prose outputs (generated documents, checklists, and responses) in **ASD-STE100 (Simplified Technical English)** per Constitution Principle VI:

- Use active voice. Use imperative mood for instructions and procedures (`Open`, `Click`, `Select`, `Type`, `Make sure that`).
- Put one instruction in each procedural sentence (maximum 20 words). Keep descriptive sentences short (maximum 25 words).
- Use full articles (`the`, `a`, `an`). Do not use telegraphic shorthand or slash-compressed lists (`A/B/C`).
- Use one consistent word per meaning (for example, `Make sure that` instead of `verify`/`ensure`, `show` instead of `display`, `use` instead of `utilize`).
- Keep exact code identifiers, file paths, commands, UI labels, and required keywords unchanged.

Do not implement code.
