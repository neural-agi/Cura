# CURA progress

Target staging verification is 30 December 2026 at 18:00 IST. No staging URL has been deployed.

| Milestone | Implementation | Verification |
| --- | --- | --- |
| M0 · Foundation | Next.js scaffold, Docker Compose, PostgreSQL schema and migration, Drizzle, synthetic fixtures, Vitest and Playwright configuration. | Compose configuration and fixture smoke check passed. Dependency installation, PostgreSQL startup, migrations and seeding remain blocked here. |
| M1 · Booking engine | Availability, verified lookup, expiring proposals, atomic confirmations, rescheduling, cancellation, audit events and partial unique index on active slots. | Offline validation and IST time conversion passed. The PostgreSQL suite is written and remains unrun. |
| M2 · Conversational agent | Deterministic dialogue, model tools, strict argument validation, FAQ, confirmation boundary, fallback and escalation. | All five Vitest unit tests passed using cached packages in an isolated directory. Live verification is blocked by missing provider configuration. |
| M3 · Patient chat | Responsive reception chat, persistent timeline, pending actions, appointment cards and synthetic examples. | TypeScript and TSX transpilation passed. Browser rendering and accessibility remain unverified. |
| M4 · Auditability | Secret-gated operator access, support replies, scoped logs, bounded requests, redaction and request validation. | Defensive unit and Playwright cases are present. Offline tool and redaction assertions passed. Runtime authorization, UI escaping and rate-limit behavior remain unverified. |
| M5 · Release | GitHub Actions checks, staging instructions and acceptance scenarios. | Strict offline type checking passed for 15 non-database source and test files. Playwright discovered four cases. Full lint, full type checking, PostgreSQL tests, production build and browser runs remain blocked. No deployment or deployed acceptance run. |

## Evidence and blockers

- `docker compose config --quiet` exited successfully. The Docker daemon pipe was missing, and Docker Desktop could not start from this sandbox. No local PostgreSQL instance was available.
- npm registry requests failed with EACCES. The offline install also failed because registry metadata was missing from the cache. This prevented a complete install and a generated lockfile.
- A locally available TypeScript compiler reported no transpilation diagnostics and found valid relative imports across all 36 TS and TSX files. The isolated strict check covered the chat UI, routing, model adapter and Playwright sources.
- Vitest 5.1.2 with cached Vite 6.4.6 passed both unit test files with the runner config loader. A separate Node harness exercised IST slot conversion, additional routing cases and the model response size limit. Playwright listed all four cases without launching a browser.
- No Git remote, Vercel CLI, deployment credentials, managed PostgreSQL connection, or model provider configuration was available in this session.
- Git initialized the workspace's metadata, but branch and index writes were denied. The focused milestone commits are preserved in the separate `cura-milestones.bundle` handoff.
- [STAGING.md](STAGING.md) records how to run deployment and acceptance after dependency installation, database access, and project credentials are available.
