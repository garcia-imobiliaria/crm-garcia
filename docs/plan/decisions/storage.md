# Decision: stored objects, deleted by reference (D9)

Status: accepted by the user on 2026-11-24. Slices: F-02 in [F.md](../F.md).

## Context

Uploaded files are on the API's disk and in `BYTEA` columns; Vercel keeps no disk and Neon's free plan holds 0.5 GB. A property photo can be used by a gallery, by archive events (immutable snapshots) and by a reopened property at once, and deleting it from one broke the others.

## Decision

- **Storage behind one module** with a disk driver (development, tests) and an S3-compatible one through Bun's `S3Client`. R2 for staging. Nothing depends on R2 itself, so production may use another provider.
- **One table of stored objects.** Galleries, archive events and documents refer to an object; a file is deleted when nothing refers to it, not when one user of it goes. The database answers whether a file is in use, and a cleanup catches crashes, rollbacks and cascades. Personal documents therefore really disappear.
- **Environment prefixes in one development bucket.** Previews copy staging's rows, so an environment deletes only under its own prefix. R2 keys cannot be limited to a prefix, so this rests on our code; accepted because staging holds no real personal files and can be refilled. Production gets its own bucket and key.
- **Photos are JPEG, at most 2560 px, quality 82, encoded once**, without metadata; the original is not kept. The OLX check only accepts JPEG links.
- **Documents are stored byte for byte.** Rewriting a signed PDF invalidates its signature, and scans must stay legible.
- **Uploads stop at a configured total** (8 GB), because R2 bills above 10 GB and the budget is zero.
- **Only property photos** of the agency's real data may reach the cloud before production.

## Why not the alternatives

- **Key columns on each table:** shared photos need a reference search through JSON, and lost files cannot be found.
- **A list of pending deletions:** misses rows deleted by cascade and crashes between storage and database.
- **ffmpeg for photos:** an extra binary to ship; `Bun.Image` is built in. ffmpeg stays available for one-off scripts.
- **WebP:** smaller, but refused by the OLX check; it can come with M3's variants.

## Open

Where production keeps clients' personal documents: R2 has no Brazilian region. Decided with the production host, with legal advice.
