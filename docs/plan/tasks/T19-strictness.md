# T19 — Strict compiler and no escape hatches

Size M · Depends on: T18 · Workstream W7

## Goal

Every workspace compiles under the strictest settings, every lint rule that was turned off without a lasting reason is back on, and no cast or disable comment remains.

## Steps

1. `tsconfig.base.json` at the root, extended by every workspace: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `noPropertyAccessFromIndexSignature`, `useUnknownInCatchVariables`, `verbatimModuleSyntax`. Workspaces keep only their own `include`, `types`, `lib`, `jsx`, `plugins`.
2. Lint: remove these overrides wherever they are `"off"`: `@typescript-eslint/no-unnecessary-condition`, `no-non-null-assertion`, `no-unnecessary-type-conversion`, `no-base-to-string`, `require-await` in tests, any remaining `no-unsafe-*`. Keep only: base `no-unused-vars: "off"` (replaced by the TypeScript rule) and the JSDoc rules being off in test files (repository convention). Fix every finding.
3. Remove every disable comment and cast. Inventory at plan time:
   - `eslint-disable-next-line no-control-regex` in the OLX XML sanitizer → replace the regex with a function that filters code points (allowed XML 1.0 ranges) explicitly.
   - `eslint-disable-next-line @next/next/no-location-assign-relative-destination` in `apps/web/lib/api-client.ts` → use an absolute URL built with `new URL(path, window.location.origin)` or the router.
   - `apps/web/app/components/ImovelForm.tsx` casts `payload.dados_complementares as Record<string, unknown>` before filtering its entries: type the payload with `PropertyDetails` instead.
   - `as unknown as` and other `as` casts in tests and source: `grep -rnE "\bas (unknown|any|[A-Z][A-Za-z<>]*)" --include=*.ts --include=*.tsx . | grep -v node_modules | grep -v "as const" | grep -v generated` must print nothing. Replace with Zod parsing, type guards, `satisfies`, typed mocks (`vi.fn<typeof fetch>()`), or narrowing.
4. Boundaries:
   - `apps/web`: enable `typedRoutes: true` in `next.config.ts`; fix every link/redirect.
   - `apps/web`: `no-restricted-imports` forbids `@crm/core` in `components/**` and in files with `"use client"` (lint rule on the directory plus the `server-only` guard in `lib/server/*`).
   - `packages/shared`: rules from T01 stay.
5. `bun run check` and `bun run lint` across all workspaces.

## Done when

- No `"off"` in any `eslint.config.mjs` except the two allowed cases; no disable comments: `grep -rn "eslint-disable\|@ts-ignore\|@ts-expect-error" --include=*.ts --include=*.tsx --include=*.mjs . | grep -v node_modules` prints nothing.
- Full gate passes; lint error count does not increase anywhere (JSDoc backlog is T27).

## Commits

1. `build: share a strict TypeScript base config`
2. `chore(lint): re-enable disabled rules and remove casts`
3. `feat(web): enable typed routes`
