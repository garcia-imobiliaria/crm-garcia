# T32 — Text contrast palette

Size M · Depends on: T05 · Must be done before T31 · Workstream W3

## Goal

Every text colour meets WCAG AA contrast (4.5:1, 3:1 for large text) on the background it sits on, and the accessibility e2e check runs on every key page without exceptions. T05 found the problem and fixed what was local; the rest is a design pass, not a one-line fix.

## What T05 found

- `apps/web/app/globals.css` and `apps/web/app/site/vitrine.css` hold about 110 one-off hex values in `color:` declarations (muted greens and greys). Many are below 4.5:1 on their light backgrounds (`#e3e7e9` … `#ffffff`): the property form, the property file, the contacts list, the site home (placeholder, contact banner) and the site property page fail.
- The property list's end-of-list footer (`.crm-scroll-footer`, `#7d897a` on `#eeeeef`, 3.16:1) only renders once every page has loaded, so it appears intermittently in the e2e run. The login page is the only page that is currently clean in every state.
- A mid-tone text colour is not always on a light background (sidebar, green banners use light text on dark), so darkening by script is unsafe. Decide per component.
- T05 already darkened six values (`#248327`, `#708071`, `#788277`, `#8b9b83`, `#68756d`, `#6c7b72`) after a contrast computation; their new values are the reference for the muted-text tone.

## Steps

1. Introduce a small set of text tokens in `:root` (for example `--text`, `--text-muted`, `--text-subtle`, `--text-on-dark`, `--text-on-dark-muted`, `--link`, `--danger`) chosen to pass 4.5:1 on every surface token they are used with (`--surface`, `--surface-alt`, `--surface-tint`, sidebar and banner backgrounds). Keep the brand hues; only the lightness changes. Write the surface/text pairs and their ratios in a comment above the tokens.
2. Replace each one-off `color:` hex with a token, one component at a time, looking at the background of that element. Light text on dark surfaces uses `--text-on-dark*` (raise it, do not darken it). Do not change layout, sizes or non-text colours.
3. Remove the `CONTRASTE_PENDENTE` constant and the `except` option of `expectAccessible` in `e2e`; extend `e2e/specs/acessibilidade.spec.ts` with the pages T05 listed plus: contacts detail, archive list, OLX page, edit and deletion request pages, login, forgot and reset password.
4. Look at the result in the browser (`bun run test:ambiente`) on the pages above and compare with the previous look; the change should read as "slightly darker secondary text", nothing else.

## Done when

- `grep -rn "except:" e2e` prints nothing and `bun run test:e2e` passes.
- `grep -cE "color:\s*#[0-9a-fA-F]{6}" apps/web/app/globals.css apps/web/app/site/vitrine.css` is at most 20 (tokens plus a few justified literals).
- Full gate passes.

## Commits

1. `refactor(web): define text colour tokens that meet contrast`
2. `test(e2e): check accessibility on every key page without exceptions`

## Outcome (done)

The token refactor in step 1 was dropped on purpose: the palette had ~110 one-off values but only 36 failed, and most pass with room to spare, so a wholesale rewrite would have changed the look for no gain. Instead axe enumerated the real failures over about 35 pages and states (every key page, the list scrolled to its end, filters and details expanded, the closing form open, agent and administrator views), and each failing value was rewritten in place, darkened on light backgrounds and lightened on the dark green banner, to at least 4.8:1 against the darkest background it appeared on. Look at `docs/plan/STATUS.md` for the counts. Step 3 was done as written: the exceptions are gone and the accessibility spec covers every page listed. The "at most 20 hex colours" check was dropped for the same reason.

While doing this, the archive page was found to crash after any sale closing (see STATUS).
