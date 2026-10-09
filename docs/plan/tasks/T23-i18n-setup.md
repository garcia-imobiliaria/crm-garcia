# T23 — i18n setup with next-intl

Size M · Depends on: T22 · Workstream W9

## Goal

The UI is translatable: pt-BR is the default locale for every user, English is available on explicit choice. Server error messages become stable codes translated at the edge.

## Decisions (made here)

- Library: `next-intl` (latest version whose peer dependencies accept Next 16; if none does, stop and report).
- No locale segment in URLs (industry default for authenticated internal apps; next-intl "without i18n routing"). Resolution order, as in most production Next.js apps: (1) `locale` cookie set by the user switcher, (2) `Accept-Language` header matched against supported locales, (3) `pt-BR` as the default when nothing matches. Brazilian browsers therefore get pt-BR automatically; users who choose English keep it.
- Message files: `apps/web/messages/pt-BR.json` (source of truth) and `en.json`; keys typed from `pt-BR.json` via next-intl's `AppConfig` augmentation, so a missing key is a compile error.
- Key naming: `<area>.<component>.<element>` in camelCase segments, e.g. `properties.form.saveButton`, `errors.property.notFound`.
- Errors: `DomainError` gains `code` (e.g. `property.notFound`, `auth.invalidCredentials`) and optional `params`; `route()` responds `{ success: false, code, message }` where `message` is translated with the request locale. Field validation errors use `errors.validation.<rule>` with `{ field }` params and field names under `fields.<name>`.
- Formatting: currency stays BRL in both locales; dates and numbers use next-intl formatters with the active locale.

## Steps

1. Install and configure next-intl per its App Router "without i18n routing" guide (`i18n/request.ts`, plugin in `next.config.ts`, provider in the root layout, `<html lang>` from the locale).
2. Locale switcher in the user menu (sets the cookie, refreshes).
3. Add `code` to `DomainError` and to every throw in core (one code per distinct message; reuse when the meaning is the same). Map codes to pt-BR (current text) and en messages.
4. Translate the auth area end to end as the reference: login, forgot/reset password, logout, menu, layout chrome, error pages.
5. Enable `react/jsx-no-literals` (from `eslint-plugin-react`, already pulled by `eslint-config-next`) for `apps/web` with `noStrings: true` and an `allowedStrings` list limited to punctuation and symbols; files not yet converted are the T24 backlog — do not add disable comments, track the count.
6. Stack and e2e tests: run with the default locale; add one e2e that switches to English and checks the login page.

## Done when

- Full gate passes; auth area and menus contain no hardcoded user-facing strings; `en.json` and `pt-BR.json` have the same keys (add a unit test that compares key sets).

## Commits

1. `feat(web): add next-intl with pt-BR as the default locale`
2. `feat(core): add stable error codes`
3. `refactor(web): translate the auth area and layout`
