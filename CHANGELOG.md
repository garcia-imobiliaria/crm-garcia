# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions stay below 1.0.0 while the system is unfinished; how to release: [docs/plan/decisions/releases.md](docs/plan/decisions/releases.md).

## [Unreleased]

### Fixed

- After saving a contact, sections opened on its page no longer close by themselves, and a contact opened for editing from the list no longer goes back to the editor.

### Removed

- The manual Imobzi import workflow of 0.1.0, which never ran successfully: Imobzi's API no longer answers. The anonymizer stays, for another source of the data.

### Security

- Next.js 16.4.6, which fixes the moderate advisories of 16.4.1.

## [0.1.0] - 2026-11-24

First versioned release: everything built so far.

### Added

- Properties: listing, photos, features, documents, history, closings and archive, with edit and deletion requests.
- Contacts: qualification, spouse and relations, documents with retention, photo, privacy and links to properties.
- Contracts: rental, sale and administration agreements filled in Word, PDF through LibreOffice, vistoria checklists.
- Area mapping: drawing, KML import and export, Street View with a monthly cap, area files and area sales.
- Public showcase with catalog and map, and the OLX feed.
- Users with five profiles, password reset and login limits.
- Cloud preview per pull request into `dev` and staging from `dev`, on Vercel and Neon.
- Anonymized Imobzi import into staging, started by hand: properties stay real with photos and full address, people are replaced.
- `db:seed --no-photos` for environments that keep no files.
- Changelog, versions and GitHub Releases.

### Changed

- The database schema is in Drizzle with generated migrations. Databases created by the old SQL migrations are refused: create an empty one and run `db:migrate`.
- Business rules live in `@crm/domain`; the API only handles HTTP.
- Only the root `package.json` has a version.

### Fixed

- `SEED_BASE_URL` with a trailing slash no longer fails the seed's login.
- Reopening an archived property, and deleting a property that has contracts, no longer fail.
- Dependabot's pull requests no longer fail on the cloud preview.

### Removed

- The VM deployment (Compose, Caddy, systemd backups).

[0.1.0]: https://github.com/NivaldoFarias/crm-garcia/releases/tag/v0.1.0
