# Security Audit Report

## Implemented Controls
- **Authentication:** Admin passwords hashed with `bcryptjs` (10 rounds). Sessions use signed JWTs stored in `HttpOnly`, `SameSite=Lax` cookies (`Secure` in production).
- **Participant PINs:** 6-digit PINs generated via `crypto.randomInt(100000, 1000000)`. Stored as `bcrypt` hash for verification and `AES-256-GCM` encrypted for admin WhatsApp invitation preparation. Never exposed on public endpoints.
- **Brute-Force Protection:** Rate limiting on `/api/admin/login` and `/api/public/events/:slug/verify`, plus per-participant 5-attempt lockout for 15 minutes.
- **IDOR Prevention:** Participant routes (`/api/public/my-assignment`, `/api/public/my-assignment/reveal`, `/api/public/my-gift/submit`) read identity strictly from the verified `ss_participant_token` cookie.
- **Storage Safety:** Atomic writes (`.tmp` + `rename`), serialized per-collection write queue, path traversal whitelist, and automatic backups before destructive operations.
- **HTTP Hardening:** `helmet` security headers, strict `cors` origin, and `zod` input validation on all endpoints.
