# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root.
- **`docs/plan/decisions/`**: read the decisions that touch the area you're about to work in. Each file is one decision (`<topic>.md`, titled `Decision: ... (D<n>)`); this repo uses them in place of numbered ADRs.

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved. New decisions go in `docs/plan/decisions/<topic>.md`, following the format of the existing ones.

## File structure

Single-context repo:

```
/
├── GLOSSARY.md
├── docs/plan/decisions/
│   ├── branches.md
│   └── database-access.md
├── apps/
└── packages/
```

## Use the glossary's vocabulary

Domain terms are in Brazilian Portuguese, matching the code (`contrato`, `vistoria`, `imóvel`, `contato`). When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag decision conflicts

If your output contradicts an existing decision, surface it explicitly rather than silently overriding:

> _Contradicts D5 (branches), but worth reopening because…_
