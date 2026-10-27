# Extended Imobzi import

`apps/api/scripts/imobzi/importar-completo.ts` imports a private JSON export from the official read-only Imobzi endpoints. It requires an export folder, `--apply` and `--database=<actual database name>`; it creates a timestamped backup of affected tables before writing. Run with the API environment. Do not commit exports, backups, uploaded files or credentials.

Contacts include supported identification, qualification, phones, address, the primary bank/Pix account, photo, ownership and recognized personal relationships. Existing local values and privacy settings are preserved. Reserved identity collisions are omitted from the imported fields and recorded in the private report; people are not silently merged. Additional source accounts and unsupported fields remain in the original export. Person and organization codes have separate namespaces and must use different export filenames.

Leases and sales become external contracts linked to imported properties and participants. Operational metadata retains source identifiers, dates, purpose and actual administration fees. Re-running preserves existing contracts rather than creating a second active agreement or overwriting local edits. The agency administration template has its own fixed clauses; imported contracts do not automatically fabricate an administration document or attach a nonexistent signed file.

The October 2026 local import updated 86 properties, imported 312 contacts, three leases and one sale into the separate development database. The documents endpoint and the three leases returned no contract attachments. Duplicate phone/email fields are recorded for review. Private collection and reports are under `tmp/local-dev/imobzi-completo`; the original database was not used.
