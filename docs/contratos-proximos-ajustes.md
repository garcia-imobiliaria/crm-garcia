# Contract follow-up — 2026-10-17

## Implemented in this iteration

- Detail actions moved into the photo/title card, stacked on its right; pencil follows the Edit label.
- Hero photo width reduced from 38% to 28.5%.
- Rental editor accepts a payment day (1–31). The API validates and preserves the chosen day independently of the initial due date. Generated rental clauses use that day; the overview displays it in the current month, clamping only the displayed date to the last valid day.
- Remaining term displayed in calendar days; warning threshold is 45 days, including the contractual end date even for imported indefinite rentals.
- Outside-month filter uses the existing switch style.
- Sale detail uses closing/finalization labels and hides remaining time, guarantors, administration documents, inspections and insurance. Existing generated sale commission is shown under Commission.

## Completed follow-up

- Management can configure owners and individual properties under Administration > Own properties. Defaults recognize Nivaldo Garcia Neto and Garcia agency by their registered names. Explicit selections override defaults and saves use optimistic version checking.
- Own rents remain included in total rents, appear separately below Administration, and do not contribute to administration fees. Classification is read from current ownership links without rewriting contract history.
- Generated and external sales use editable commission amount and percentage (default 5%), payment date and optional finalization date. The server validates amounts, consistency and date order, preserving each saved version.
- Sellers cannot include both members of a registered couple. Generated forms load the spouse automatically; imported duplicate couples are presented once without altering old versions.
- Sale details expose property documents through existing protected download routes and permissions.
- External rental forms also accept a payment day from 1 to 31.

## Deferred by request

The complete redesign of the sale form remains a later task. This iteration changes its functional fields and validation only.
