# myCello Mandarin documentation

Start with the assigned specification and the relevant files below. For development sessions, read the [known issues register](KNOWN_ISSUES.md).

## Permanent references

| Reference | Use |
| --- | --- |
| [Product requirements](PRODUCT_REQUIREMENTS.md) | Product scope, privacy, and contribution requirements |
| [Architecture and operations](ARCHITECTURE.md) | Setup, current runtime behavior, storage, and synchronization |
| [Production schema](schema.md), [diagram](schema.png) and [SQL snapshot](schema.sql) | Verified Supabase structures, access boundaries, and local data contracts |
| [Database contracts and dated baselines](DATABASE_SCHEMA.md) and [schema audit](schema-audit.md) | Auth, learner intake, storage and legacy dependencies. The audit preserves findings that still inform dependency and approval checks. |
| [Hosted dictionary rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md) | Verified release, membership cutover, and single-account phone-pilot history |
| [Authentication recovery results](AUTHENTICATION_RECOVERY_RESULTS.md) | Recovery diagnosis, local tests and December 12 owner acceptance on production Android |
| [Quiz and dictionary results](QUIZ_STATS_AND_DICTIONARY_RESULTS.md) | Local implementation and test evidence |
| [Business rules](FUNCTIONAL_SPEC.md) and [decisions](DECISIONS.md) | Detailed behavior and recorded product decisions |
| [Design system](DESIGN_SYSTEM.md) | Canonical Mandarin branding, shared interface rules, and verification workflow |
| [Screen index](SCREENS.md) and [design specifications](design/) | Screen and visual approval status |
| [Validation](TEST_PLAN.md) | Automated and manual acceptance checks |

The [historical schema proposal](archive/Mandarin_myLexiGo_Revised_Schema.md), [historical diagram](design/storageSchema.md), and [dated database observations](DATABASE_SCHEMA.md) preserve context; they do not override the current architecture or verified schema. Consult the [lesson practice and SRS rules](myCello-my-words-and-srs-rules.md) and [lesson design](design/lessons.md) for work in those areas. Screen drafts retain their recorded status and outstanding visual references.

## Documentation lifecycle

- Put new approved, temporary task specifications in [active](active/README.md). Record local verification, deployment and owner acceptance separately. Keep any pending acceptance visible.
- Keep permanent guidance, implementation evidence and operational procedures in this directory. Use the [known issues register](KNOWN_ISSUES.md) for open verification and defects and [implementation progress](IMPLEMENTATION_PROGRESS.md) for dated results.
- Move completed tasks to the [archive](archive/README.md) after owner acceptance, or when they are explicitly superseded. Preserve their evidence and recorded limits. The archive also holds dated snapshots, including [screen progress](archive/2026-11-26-PROGRESS.md), the [schema cleanup plan](archive/schema-cleanup-plan.md) and the [ACL rehearsal and production verification](archive/schema-acl-rehearsal-report.md).
- Keep proposals in [Future progress](FUTURE_PROGRESS.md) until the work is approved.
