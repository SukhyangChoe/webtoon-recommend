# Confirmed paired character identities

Approved by the user on 2026-12-15: each of the nine taste genres has the existing base character and the two approved A/B identities. Result portraits and relationship SDs must always use the same style key.

- Existing base artwork remains in `original-v1` and `sd-v1`.
- New optimized artwork lives in `public/match/personas/approved-v2` (36 transparent WebP files).
- Initial style is derived from the profile's randomly generated UUID and genre; it never changes on refresh, devices, or retests. No writes occur in public GET requests.
- Explicit per-genre choices are saved in `snapshot_data.characterChoices`, updated across the profile's pinned results under the profile row lock, and inherited by subsequent tests. No schema migration is required.
- The profile editor atomically saves the nickname and character choice. Canceling does not save. The choice affects presentation only, never taste vectors, scores, rankings, or recommendation caches.
- Profile identities are displayed consistently in personal results, relationship maps/lists/summaries, pair results, and share cards.

Artwork was generated with the built-in image generation tool. Original references and exact prompt sets are retained in the session's `character-variants-dec15/manifest.json` and `result-character-variants-dec15/jobs.json` preview folders. WebP preparation extracts the approved pair-sheet figures and resizes/compresses them without changing their drawing.
