# Phase 1 — Audit (2026-12-31)
Baseline: 8b4cfa628a7739a5fb7a577d86c52625d312e9f7. Render reports live.
Repository inventory: server.js, package.json, db/schema.sql, public/index.html, public/css/app.css, public/js/app.js, public/js/ui.js.
Static checks: all three JS files parsed successfully; schema text contains six expected tables and 35 seeded rooms. No integration/browser tests executed. Health endpoint retrieval unavailable.
## Findings
- P0: tokens in localStorage, permissive Socket.IO CORS, no server-side age/consent enforcement, no password login rate limit, synchronous scrypt blocks event loop. Replace with async Argon2id and migrate existing hashes on login; cookie sessions, origin checks, CSRF, strict validation.
- P0: DB TLS certificate verification disabled by default; require verified TLS for remote DB. Production must not silently fall back to memory.
- P1: fixed rooms; private history keyed by socket IDs; reconnect loses peer selection; no message idempotency or delivery acknowledgements; potential join race. Use stable IDs, transactional persistence and ACKs.
- P1: friend/block/report endpoints exist; moderation workflow, account deletion and recovery incomplete. Guest blocking not durable. Enforce roles and permissions server-side.
- P1: WebRTC and Metered integration exist; actual relay and call-disconnect issue not verified.
- P2: inline entry design and responsive CSS exist; consolidate CSS/JS wrappers; local profile styling and music player need persistence across navigation. PWA absent. Legal pages are alerts.
- Build reproducibility: no lockfile, CI workflow or end-to-end suite in baseline.
## Release gates
No DB mutation before verified backup and restore rehearsal. No deletion or paid services without approval. Use isolated branch and test DB. Add unit, HTTP, Socket.IO and two-browser tests, viewport 360/1440, keyboard and reduced motion checks. Keep main unchanged until acceptance.
