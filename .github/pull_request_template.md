Closes #<issue>.

## Summary

What changes and why, in a few lines. A diagram or the file layout when it helps.

## Evidence

- **Before:** the test that failed without the change, or how the old behavior was seen.
- **After:** the commands run and their results (`format:check`, `lint`, `check`, `test`, test-first guard, and the stack, integration or e2e tests that cover it).

### Visuals

Required when the PR changes what people see (panel, site, public pages, generated documents); write "no visual change" otherwise. Make them with `bun run midia` on the seeded stack (never production) and publish with `bun run midia:publicar -- --pr <number>` (add `--etapa antes` or `--etapa depois`); paste the Markdown it prints. Screenshots at 1280 and 390 px, before and after; a GIF of at most 15 s for an interaction.

| Tela | Antes (1280 px) | Depois (1280 px) | Antes (390 px) | Depois (390 px) |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |

GIF of the main path:

## Merge Danger

**Door:** one-way or two-way, and why (schema, data, public contract).

**Blast Radius:** who and what is affected if it goes wrong.
