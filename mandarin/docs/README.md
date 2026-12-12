# myCello Mandarin documentation

Start with the assigned specification and the relevant files below. For development sessions, read the [known issues register](KNOWN_ISSUES.md).

## Permanent references

| Reference | Use |
| --- | --- |
| [Product requirements](PRODUCT_REQUIREMENTS.md) | Product scope, privacy, and contribution requirements |
| [Architecture and operations](ARCHITECTURE.md) | Setup, current runtime behavior, storage, and synchronization |
| [Production schema](schema.md), [diagram](schema.png) and [SQL snapshot](schema.sql) | Verified Supabase structures, access boundaries, and local data contracts |
| [Schema audit](schema-audit.md), [schema cleanup plan](schema-cleanup-plan.md), and [ACL rehearsal report](schema-acl-rehearsal-report.md) | Dated production evidence, current legacy dependencies, recovery requirements, and approval gates |
| [Hosted dictionary rollout record](HOSTED_DICTIONARY_ROLLOUT_RECORD.md) | Verified release, membership cutover, and single-account phone-pilot history |
| [Authentication recovery results](AUTHENTICATION_RECOVERY_RESULTS.md) | P0 diagnosis, local acceptance, and remaining real-email verification |
| [Quiz and dictionary results](QUIZ_STATS_AND_DICTIONARY_RESULTS.md) | Local implementation and test evidence |
| [Business rules](FUNCTIONAL_SPEC.md) and [decisions](DECISIONS.md) | Detailed behavior and recorded product decisions |
| [Design system](DESIGN_SYSTEM.md) | Canonical Mandarin branding, shared interface rules, and verification workflow |
| [Screen index](SCREENS.md) and [design specifications](design/) | Screen and visual approval status |
| [Validation](TEST_PLAN.md) | Automated and manual acceptance checks |

The [historical schema proposal](archive/Mandarin_myLexiGo_Revised_Schema.md), [historical diagram](design/storageSchema.md), and [dated database observations](DATABASE_SCHEMA.md) preserve context; they do not override the current architecture or verified schema. Consult the [lesson practice and SRS rules](myCello-my-words-and-srs-rules.md) and [lesson design](design/lessons.md) for work in those areas. Screen drafts retain their recorded status and outstanding visual references.

## Work and history

- [Active specifications](active/README.md) track the unfinished hosted dictionary pilot and legacy retirement work.
- [Future development](FUTURE_PROGRESS.md) lists proposals that are not active implementation tasks. The [known issues register](KNOWN_ISSUES.md) tracks open verification and defects.
- [Implementation progress](IMPLEMENTATION_PROGRESS.md) and [screen progress](PROGRESS.md) retain dated evidence. Read dated records as snapshots; later deployment evidence may supersede them.
- [Archived specifications](archive/README.md) record completed, superseded, or abandoned assignments. Consult them for history, not as current implementation instructions.
