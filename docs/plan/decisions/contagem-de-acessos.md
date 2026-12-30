# Decision: count visits without identifying anyone

Status: accepted by the user on 2026-12-30. Slice: #282.

## Context

The goal is more contacts from the public site, and nothing measured it. The site is public, the budget is zero and the privacy policy promised no audience analysis.

## Decision

- **Two daily totals in our own database:** `imovel_acessos_diarios` (removed with the property) and `site_acessos_diarios` (kept). Each has views of property pages and contact clicks. Days follow João Pessoa time.
- **Nobody is identified.** No cookie, no stored address, no browser details. The address is used only in memory, by the limit of 300 events in 15 minutes.
- **The page sends the event** (`navigator.sendBeacon` to `/site/acessos`), so a preloaded page or a program that only reads the HTML does not count. Known robots are left out by `User-Agent`.
- **A property that is not on the site does not count,** and the answer does not say so.

## What it costs

- It counts openings, not people: a reload counts again, and so does the team opening a listing.
- It does not say where a visitor came from, nor whether the conversation happened.
- A robot that passes for a browser counts, up to the limit.

The numbers are for comparing properties and periods, such as before and after the redesign (#285), not for reporting an audience.

## Contact rate

Contact clicks on the whole site per 100 views of property pages:

```sql
SELECT round(100.0 * sum(contatos) / NULLIF(sum(visualizacoes), 0), 1) AS taxa_de_contato
FROM site_acessos_diarios
WHERE dia > (now() AT TIME ZONE 'America/Fortaleza')::date - 28;
```

## Why not the alternatives

- **Google Analytics:** cookies, a consent banner and visitors' data at a third party.
- **A hosted counter without cookies:** another service to pay for or keep running, and its numbers would not be in the property's file.
- **One row per visit:** more questions could be answered, but it would be a record of people's behaviour to protect and expire.
