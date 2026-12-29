# CURA progress

The local release candidate passed verification on 29 December 2026. The staging target is 30 December 2026 at 18:00 IST. No staging URL has been deployed.

| Milestone | Implementation | Verification |
| --- | --- | --- |
| M0 · Foundation | Next.js scaffold, Docker Compose, PostgreSQL schema and migration, Drizzle, synthetic fixtures, Vitest and Playwright configuration. | npm registry reachable. PostgreSQL 17.12 healthy. One migration and three fictional doctors verified. |
| M1 · Booking engine | Availability, verified lookup, expiring proposals, atomic confirmations, rescheduling, cancellation, audit events and partial unique index on active slots. | PostgreSQL integration and browser workflows passed. A slot race produced one active booking, and a competing reschedule preserved the original booking. |
| M2 · Conversational agent | Deterministic dialogue, model tools, strict argument validation, FAQ, confirmation boundary, fallback and escalation. | Unit tests passed with a mocked model. The running app returned all five FAQ and availability replies using local routing. Live provider configuration remains outstanding. |
| M3 · Patient chat | Responsive reception chat, persistent timeline, pending actions, appointment cards and synthetic examples. | Chromium verified the staging notice, mobile booking workflow, reload, reschedule and cancellation. |
| M4 · Auditability | Secret-gated operator access, support replies, scoped logs, bounded requests, redaction and request validation. | Browser and PostgreSQL checks verified handover, operator logs, separate-session denial, escaped markup, malformed input and the rate limit. |
| M5 · Release | GitHub Actions checks, staging instructions and acceptance scenarios. | ESLint, full TypeScript, the production build, six Vitest tests and all four Playwright tests passed locally. Staging deployment and acceptance remain outstanding. |

## Verified local release, 29 December 2026

| Check | Observed result |
| --- | --- |
| Repository and dependencies | Verified the bundle and imported its six commits to `main`. Used an index-only read to preserve working files. Kept the existing npm lockfile and confirmed `npm ping` reached the registry. |
| PostgreSQL setup | Docker Compose brought up a healthy PostgreSQL 17.12 service. The first migration failed with PostgreSQL error `42601` on the reserved identifier `window`. The initial transaction left the application tables unapplied. Quoting the column in the migration and its `excluded` references in the rate-limit update fixed the defect. The retest applied one migration and seeded three doctors. PostgreSQL reported the partial unique index on `(doctor_id, starts_at)` for active bookings. |
| Static checks and production build | The configured lint and full type check exited 0. Next.js 16.4.6 compiled and prerendered the production build; `next start` served it locally. Retained Next.js's generated TypeScript setting and the prior PostCSS lint fix. |
| Vitest | Six tests passed across three files with `TEST_DATABASE_URL` set, including the PostgreSQL integration suite. It exercised invalid input, booking ownership, replay safety, two simultaneous confirmations for a slot, rollback after a conflicting reschedule and cancellation. |
| Playwright | All four cases passed in Chromium against the running production build. Operator access was configured and the handover assertions executed. The suite also covered the staging notice, booking and rescheduling from a mobile viewport, reload, cancellation, cross-origin rejection, literal markup, malformed bodies and rate limiting. Trace recording was disabled for this run. |
| Browser and SQL walkthrough | A separate run verified replies for clinic hours, fees, doctors, location and availability. Direct SQL reads found no active booking before confirmation, then the same appointment at revisions 1, 2 and 3 after booking, rescheduling and cancellation. Cancellation released the slot. A separate browser session could neither look up nor cancel that booking. The operator tools displayed the conversation, booking and audit logs; PostgreSQL recorded the support request becoming responded, its reply and the booking and operator audit events. Only the intended patient browser received the reply. |
| Live model and staging | The local app used deterministic routing. The model unit tests used mocks. No live model call or staging deployment ran. The project still needs provider credentials and Vercel, repository and managed PostgreSQL access. |

The verified production build was served at [localhost:3000](http://localhost:3000) with synthetic data. Vite reported a future config-loader compatibility warning. Next.js reported that it ignored the parent directory's lockfile. Both checks completed successfully.

## Earlier restricted-session verification, 29 December 2026

The restricted session could only run part of the suite. The results below record the conditions before recovery.

| Check | Observed result |
| --- | --- |
| Git history | The bundle verified. An isolated clone passed git fsck and contained all six milestone commits. All 53 tracked files matched the workspace before this pass's changes. Import into the existing repository failed when Git tried to create a pack file under the read-only .git directory. The import created no refs. |
| Dependency installation | npm registry ping and install failed with EACCES. A direct HTTPS connection to registry.npmjs.org:443 failed too. Offline install stopped on missing registry metadata. No project lockfile was present. |
| PostgreSQL | Compose configuration passed. Docker's default and Linux-engine named pipes were missing. Docker Desktop startup failed because this session could not locate its launcher or access its configuration. Compose could not start PostgreSQL, and the TCP probe to 127.0.0.1:5432 returned ECONNREFUSED. Migrations and seeding did not execute. |
| ESLint | The configured linter ran over the project in an isolated copy with cached packages. It reported one warning for the anonymous default export in postcss.config.mjs. Naming the export removed the warning. The retest exited 0 with --max-warnings 0. |
| TypeScript and build | The full TypeScript command ran with cached packages and exited 1 because drizzle-kit, drizzle-orm and postgres were unavailable. The Next.js 16.4.6 production build exited 1. Its retest still reported unresolved database and PostCSS imports in the isolated installation. |
| Vitest and concurrency | Five unit tests passed in the isolated cached install, including mocked tool calling and deterministic routing. The database suite, concurrent slot enforcement and failed-reschedule rollback remain unverified. |
| Playwright and manual acceptance | Playwright discovered all four cases. Chrome verified the fictional clinic heading and synthetic-data warning on the actual Next.js development server. The first invocation reported the case passed and stalled shutting down the server. The retest managed the server separately and exited 0 with one passing test. The three API-dependent cases and the manual patient workflow remain unverified. |
| Live model and staging | No model endpoint, model ID or API key was configured. No live provider request ran. Vercel project and database access remain outstanding. |

The only application change in this pass was the PostCSS export flagged by ESLint. Full dependency installation is still required before assessing runtime defects. Loopback server binding succeeded, so a local database remains usable once the host provides one.

## Earlier sandbox evidence

- `docker compose config --quiet` exited successfully. The Docker daemon pipe was missing, and Docker Desktop could not start from this sandbox. No local PostgreSQL instance was available.
- npm registry requests failed with EACCES. The offline install also failed because registry metadata was missing from the cache. This prevented a complete install and a generated lockfile.
- A locally available TypeScript compiler reported no transpilation diagnostics and found valid relative imports across all 36 TS and TSX files. The isolated strict check covered the chat UI, routing, model adapter and Playwright sources.
- Vitest 5.1.2 with cached Vite 6.4.6 passed both unit test files with the runner config loader. A separate Node harness exercised IST slot conversion, additional routing cases and the model response size limit. Playwright listed all four cases without launching a browser.
- No Git remote, Vercel CLI, deployment credentials, managed PostgreSQL connection, or model provider configuration was available in this session.
- Git initialized the workspace's metadata, but branch and index writes were denied. The focused milestone commits are preserved in the separate `cura-milestones.bundle` handoff.
- [STAGING.md](STAGING.md) records how to run deployment and acceptance after dependency installation, database access, and project credentials are available.
