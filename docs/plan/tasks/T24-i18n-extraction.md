# T24 — i18n extraction of all UI text

Size L · Depends on: T23 · Workstream W9

## Goal

No user-facing string is hardcoded anywhere in the web app; feature names come from the catalogs; English translations exist for everything.

## Steps

1. Convert, one area per commit: properties (list, filters, form, details, gallery, documents, map), contacts, archive and closing, requests and admin, users, OLX, public site (pages, legal texts `about` and `privacy`, metadata/SEO strings), shared components.
2. Feature names: `features.<code>` keys for all 85 codes (glossary) and `featureGroups.<group>`; the UI reads names from messages. Migration `016_drop_feature_names.sql` drops `features.name` once nothing reads it (archive snapshots keep their stored names; they are historical).
3. Enum labels (roles, statuses, purposes, person types, contact roles, document kinds, origins, details enums) become `enums.<enum>.<code>` keys; delete the hardcoded label maps.
4. Validation messages from core (`errors.validation.*` with params) for every field rule.
5. `react/jsx-no-literals` reports zero findings in `apps/web`.
6. English translations: natural English, not word-for-word. Legal pages (terms, privacy) are translated faithfully; do not add, remove or reinterpret legal content.

## Done when

- Lint clean for `react/jsx-no-literals`; key-set parity test passes; e2e passes in pt-BR, and a smoke e2e in English visits every main page without missing-message warnings (configure next-intl `onError` to throw in tests).

## Commits

One per area: `refactor(web): translate <area>`; `feat(database): drop feature names in favor of message catalogs`.
