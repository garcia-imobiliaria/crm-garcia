# T05 — E2E coverage per domain

Size L · Depends on: T04 · Workstream W3

## Goal

Every user-facing flow has at least one Playwright spec, so the UI is proven to work before and after the server merge, the English rename and i18n. Specs select elements by role and accessible name, which survive refactors.

## Read first

- `e2e/fixtures.ts`, `e2e/specs/*.spec.ts`, `e2e/playwright.config.ts`
- The page and component files for each flow below (`apps/web/app/**`)
- `packages/testing/src/seed.ts` manifest (T04)

## Steps

1. Add `@axe-core/playwright` to `e2e`. Add a fixture `expectAccessible(page)` that fails on `serious` and `critical` violations.
2. Specs (one file per domain under `e2e/specs/`), each using seeded data or creating its own unique data:
   - `contacts.spec.ts`: create a contact, edit it, add a history note, link it to a property, find it in search.
   - `photos.spec.ts`: upload two generated PNGs (`setInputFiles` with buffers from `png()`), reorder, set cover, rename, delete one.
   - `documents.spec.ts`: upload a PDF, list it, download it (assert response type), delete it; a non-manager cannot download a contract.
   - `archive.spec.ts`: register an archive event, open it, reopen it as a new property.
   - `closing.spec.ts`: register a sale on an available property; status changes and it leaves the public site.
   - `edit-requests.spec.ts`: an agent edits a property created by another user → pending notice; a manager approves it; the change is visible.
   - `deletion-requests.spec.ts`: agent requests deletion; manager rejects one and approves another.
   - `password-reset.spec.ts`: request reset, read the link from Mailpit (`packages/testing/src/mailpit.ts`), set a new password, log in with it.
   - `users.spec.ts`: admin creates a user; the new user logs in and sees the menu for their role.
   - `listing.spec.ts`: filters (status, purpose, type, search) and pagination over the seed manifest counts.
   - `site.spec.ts` (extend): a published property appears with photos; internal fields (internal notes, exact address) are absent.
   - `olx.spec.ts`: the OLX page lists the properties marked for portals with their validation status.
3. Run `expectAccessible` on: login, property list, property form, property details, contacts list, public site home and property page. Fix violations in the UI when the fix is local (missing label, alt text, button name, contrast token). If more than 10 distinct violations need fixing, stop and report the list.

## Constraints

- No `page.waitForTimeout`; rely on web-first assertions.
- No test depends on another test's data; each creates or reads seeded data.

## Done when

- `bun run test:e2e` passes twice in a row; total runtime under 4 minutes locally.
- `e2e` lint and check are clean.

## Commits

1. `test(e2e): cover every panel flow and check accessibility`
2. `fix(web): <describe accessibility fixes>` (only if step 3 changed UI code)
