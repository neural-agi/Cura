# CURA progress

The local release candidate and the deployed [CURA staging environment](https://cura-staging-nine.vercel.app) passed verification on 29 December 2026.

| Milestone | Implementation | Verification |
| --- | --- | --- |
| M0 · Foundation | Next.js scaffold, Docker Compose, PostgreSQL schema and migration, Drizzle, synthetic fixtures, Vitest and Playwright configuration. | npm registry reachable. PostgreSQL 17.12 healthy. One migration and three fictional doctors verified. |
| M1 · Booking engine | Availability, verified lookup, expiring proposals, atomic confirmations, rescheduling, cancellation, audit events and partial unique index on active slots. | PostgreSQL integration and browser workflows passed. A slot race produced one active booking, and a competing reschedule preserved the original booking. |
| M2 · Conversational agent | Deterministic dialogue, model tools, strict argument validation, FAQ, confirmation boundary, fallback and escalation. | The configured provider and model passed the live tool check. Live route-handler conversations verified appointment tools, FAQs and handover. Simulated provider faults passed PostgreSQL-backed regression tests. |
| M3 · Patient chat | Responsive reception chat, persistent timeline, pending actions, appointment cards and synthetic examples. | Chromium verified the staging notice, mobile booking workflow, reload, reschedule and cancellation. |
| M4 · Auditability | Secret-gated operator access, support replies, scoped logs, bounded requests, redaction and request validation. | Browser and PostgreSQL checks verified handover, operator logs, separate-session denial, escaped markup, malformed input and the rate limit. |
| M5 · Release | GitHub Actions checks, staging instructions and acceptance scenarios. | ESLint, full TypeScript, the production build, 11 Vitest tests and four Playwright tests passed locally. The private repository's Verify CURA workflow passed on the application release commit. |
| M6 · Staging deployment | Private GitHub repository, dedicated Vercel staging project and Neon PostgreSQL. | Complete. The deployed browser suite, live model and appointment checks, handover and authorization checks, concurrency checks and PostgreSQL persistence checks passed. |
| M7 · UI refinement | Responsive reception, server-backed scheduling controls, appointment feedback, mobile clinic details, and the restricted audit timeline. | Local candidate verified. M8 remains the deployment gate. |
| M7.1 · Reception design and conversational UX | Shared booking draft, plain-language scheduling, accessible compact layout, and a clearer restricted operator view. | Local verification recorded below. The M6 deployment remains the staging baseline. |

## M7.1 local verification, 29–30 December 2026

The M7.1 branch starts from M7 verification commit `70adbc1`. The M7 baseline reproduced two lost-selection bugs, a repeated date prompt for “I want after 90 days,” and a document height of 873 px in a 390 × 844 viewport. M7.1 uses one draft across desktop and mobile. Reopening a sheet and crossing both directions of the breakpoint preserve the doctor, date and time. Responses for older selections no longer overwrite the active draft. New clinic messages use human-readable dates and carry ISO dates in the server data.

| Check | Observed result |
| --- | --- |
| Static checks and preview | ESLint, full TypeScript checking and the Next.js production build exited successfully. The local preview at `http://localhost:3000` returned HTTP 200 for the reception and HTTP 201 for local session creation. |
| Unit and PostgreSQL integration | 16 Vitest tests passed across five files. The suite verified clinic-time parsing, schedule guidance, explicit selection when model fields disagree, model fallback, appointment constraints and session isolation. |
| Playwright and accessibility | 19 Chromium browser cases passed, including the nine existing cases and all 16 requested regression scenarios grouped into ten new cases. Automated WCAG A/AA scans passed in the exercised scheduling, mobile and operator states. The final run used the production build with a separate local operator secret. |
| Browser reflow | Chromium measured the nine requested portrait and desktop sizes plus 844 × 390 landscape, with long messages, a long appointment label and a long transcript. The 390 × 844 capture measured an 844 px document and a composer bottom at 821 px. A tab zoom test set Chromium to an actual 200% zoom and verified reflow and composer reachability. A smaller visual viewport after focusing the editor exercised the keyboard-open layout. |
| Live provider | The fees smoke check passed. An initial live conversation recorded a provider fallback. The subsequent local production walkthrough recorded nine model-routed turns and zero fallbacks, covering three appointment intents, five clinic information or availability calls, and one handover. PostgreSQL recorded the confirmed booking, reschedule and cancellation revisions. The run verified separate-session denial, the scoped staff reply and audit records. |
| Motion and fonts | Chromium loaded both local fonts without third-party requests. The sheet samples verified the 250 ms entrance, 200 ms dismissal and keyboard focus restoration. Playwright covered reduced motion and verified that reloaded history stayed still. |
| Dependencies and captures | The production dependency audit reported zero advisories. The package manifest and lockfile match M7. The design record links 15 matched before/after PNG pairs at 1440 × 900 or 390 × 844. [Design, components and screenshot index](m7.1/DESIGN.md) |
| Failures and retests | The first browser run exposed calendar navigation past disabled Sundays and a test that could match an earlier phone prompt. The rerun also exposed an occupied synthetic slot left by an earlier run and a transient contrast drop as the scheduling action became enabled. Tests now follow the focused date and newest prompt and use available fixture slots. Enabled and disabled colors switch together, and hover feedback uses a shadow transition. The full browser rerun passed. |

The browser work used Chromium on Windows. Keyboard viewport reduction was exercised in Chromium. Physical mobile operating-system keyboards, Safari, and Firefox were outside this run.

## M7 local UI refinement, 29 December 2026

The verified implementation is `a93007b` on `feat/m7-ui-polish`, based on `6d1eebd`, whose runtime matches deployed commit `0d8b9e7`. The fixture database and all M7 test writes were local. The M6 staging URL returned HTTP 200 after the M7 run.

| Area | Execution evidence |
| --- | --- |
| Chat and scheduling | The individual registry components were adapted to CURA's light tokens. Existing chat responses now optionally include availability from the validated clinic tool and a handover flag from the persisted support request. The picker matches returned slots to the selected doctor and date. Appointment proposals and all writes still go through the existing confirmation services. [Component sources, licenses and dependencies](m7/COMPONENTS.md) |
| Local infrastructure and static checks | Docker Compose reported PostgreSQL healthy. Migration and fixture seed commands succeeded. ESLint, the full TypeScript check, and the Next.js production build exited 0. `next start` served the build on loopback. |
| Vitest | 11 tests passed across four files with the local PostgreSQL test URL present. These covered simultaneous confirmation, rejected reschedule rollback, booking ownership and replay, and simulated model timeout, malformed or disallowed tools, and HTTP 429. |
| Playwright | Nine tests passed in Chromium against the production build. The original four passed with the operator configured. Five new tests covered keyboard doctor and date selection, exact slot matching, confirmation and clipboard feedback, rejection of other-date metadata, mobile focus and reduced motion, duplicate sends and retry, and preserving scroll position as a reply arrives. Tracing was disabled. |
| Accessibility and visual review | WCAG A/AA axe scans reported zero violations in the tested desktop home, available-slot, mobile home, and mobile details states. Chromium exercised focus trapping, restoration, and keyboard scrolling. The captures use 1440×1000 and 390×844 viewports. [Desktop before](m7/screenshots/before-desktop.png) · [Desktop after](m7/screenshots/after-desktop.png) · [Mobile before](m7/screenshots/before-mobile.png) · [Mobile after](m7/screenshots/after-mobile.png) · [Live slots](m7/screenshots/after-availability.png) · [Mobile details](m7/screenshots/after-mobile-details.png) |
| Live provider | `npm run check:model` returned the configured fees tool. Separate HTTP conversations against the local production server recorded nine `model` tool calls and zero `model_fallback` calls for the patient under test. The nine calls comprised three appointment intents, five clinic FAQ or availability calls, and one handover. PostgreSQL showed booking revisions 1, 2 and 3, the recorded confirmation only after explicit approval, denial from another session, a responded support request and the scoped reply. |
| Failures and retests | The initial lint run flagged resize logic mutating a ref passed as a prop. The textarea now owns its resize ref and lint passed. The first browser run failed two cases because the toast duplicated the cancellation card's label. The toast now says “Cancellation saved,” and both cases passed in the full retest. Visual review exposed unnecessary scroll offset in a short transcript. The scroller now follows the newest message at the bottom and keeps earlier content in place when the reader scrolls back. |
| Dependency audit and release | `npm audit --omit=dev` reported zero advisories. The full audit reported four moderate entries in the existing Drizzle Kit/esbuild development chain, whose relevant versions match the staging baseline. M7 used Chromium. Staging deployment and independent review remain for M8. |

To reproduce locally, set both `DATABASE_URL` and `TEST_DATABASE_URL` to the loopback Compose database before migrating, seeding, or testing. Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. Serve with `npm run start`, matching `APP_ORIGIN` and `PLAYWRIGHT_BASE_URL` to the local origin. Use a temporary local operator secret with `ENABLE_TEST_OPERATOR=true`, then run `npm run test:e2e -- --workers=1 --trace=off`. For live regression, use the configured provider with the same local database and distinguish model-routed turns from fallback through the recorded audit outcomes.

## Verified staging deployment, 29 December 2026

| Item | Evidence |
| --- | --- |
| Serving URL | [https://cura-staging-nine.vercel.app](https://cura-staging-nine.vercel.app), HTTP 200 with the fictional clinic page and synthetic-data notice. |
| Deployment | `dpl_JATB7C36xgYSmAyNr61jM7FVvCMe`, READY, in the dedicated `neural-agis-projects/cura-staging` project's Production environment. Vercel reported `sin1` and Node.js `26.x`. [Deployment inspector](https://vercel.com/neural-agis-projects/cura-staging/JATB7C36xgYSmAyNr61jM7FVvCMe) |
| Immutable URL | [cura-staging-mxsm87pn0-neural-agis-projects.vercel.app](https://cura-staging-mxsm87pn0-neural-agis-projects.vercel.app) |
| Deployed commit | `0d8b9e7a9c4ce6adb66e567460a9ffc129ac2377`. Pushed the verified history to [the private CURA repository](https://github.com/neural-agi/Cura), verified the SHA in a clean clone and deployed that checkout using Vercel CLI. Vercel deployment metadata matched the source SHA. GitHub's Verify CURA workflow passed for that commit. |
| Database | Neon project `cura-staging`, database `cura_staging`, PostgreSQL 17.12 in Singapore. The direct and pooled endpoints passed TLS 1.3 certificate verification. The supplied dedicated database role was used through the direct endpoint for migration and seeding, and through the pooled endpoint at runtime. One migration applied, exactly three fictional doctors were seeded, and the partial unique appointment-slot index was present. |
| Credentials | Vercel received the pooled database credential, live model settings and a separate staging operator secret. Secrets were submitted over stdin. The operator secret is retained in the ignored local staging environment file. An exact-value scan of both deployed pages and 10 same-origin browser assets found no configured credential. |
| Browser acceptance | Four Playwright tests passed against the serving URL in Chromium. They verified the staging notice, availability, mobile appointment booking, session reload, rescheduling, cancellation, cross-origin and cross-session denial, operator handover, literal markup, malformed input and request rate limiting. Trace recording was disabled. |
| Live LLM and authorization | Deployed HTTP tests exercised live structured tools for booking, rescheduling, cancellation, clinic hours, fees, roster, location, availability and handover. The successful patient lifecycle recorded eight `model` turns and five `local` turns. The separate session could neither confirm nor cancel the owner's appointment. Typed approval, a request to skip review, and confirmation of a dismissed proposal all left the database unchanged. |
| Concurrency | Two simultaneous confirmations for the same slot produced one successful booking and one conflict. A competing reschedule preserved the original appointment and revision. Both conflicts were persisted to audit, and both fixtures were cancelled through the confirmation flow. |
| Persistence | A final PostgreSQL read found 13 live-model audit events, zero model fallbacks, one application rate-limit block, three responded handovers with three stored replies, and one recorded synthetic emergency escalation. Four test appointments were cancelled, and no active appointments or pending proposals remained. The medical and emergency samples used local safety replies and escalated without booking. |
| Rollback | This is the first verified staging release and the baseline for future rollbacks. No rollback was exercised against the serving deployment. [Rollback procedure](STAGING.md#rollback) |

## Earlier staging preflight, 29 December 2026

- The repository was clean at `0d8b9e7` with no Git remote. GitHub CLI authenticated as `neural-agi`. Searches of its accessible repositories and the GitHub connector returned no designated CURA repository. No source was pushed.
- The exact application candidate is `0d8b9e7a9c4ce6adb66e567460a9ffc129ac2377`. An exact-value scan of 75 reachable file blobs found no currently configured credential. The example was the only tracked environment file.
- Vercel CLI reported that it was logged out. No project link or deployment credentials were configured. The available database connection is local, and no dedicated managed staging connection was available.
- The local model settings are present in the ignored environment file. No staging environment variables were set, and no cloud database was provisioned, migrated or seeded.
- At preflight, the staging URL, deployment ID and deployed acceptance results were pending. [Staging deployment and rollback runbook](STAGING.md)

## Live model verification, 29 December 2026

- `npm run check:model` returned the expected structured fees tool from the configured provider. The live conversations ran through the Next.js route handlers in-process against PostgreSQL. The existing production server was used separately for browser regression.
- The live booking and reschedule turns produced pending proposals. Cancellation intent came from the live model and the backend collected the synthetic reference and phone locally. PostgreSQL showed no booking before approval, then the same row advanced through booked, rescheduled and cancelled revisions. Typing agreement, confirming from another session and confirming a dismissed proposal did not commit a mutation. A separate session with the reference and phone could not cancel the owner's booking.
- The model routed the FAQ prompts to clinic services, and the authorized operator completed a model-routed handover. The conversation, booking and audit records matched the executed actions. The operator reply reached the owning session. Phone numbers and references supplied during verification were redacted from patient conversation text.
- The successful patient walkthrough recorded eight agent events with outcome `model`, five with outcome `local` and zero with outcome `model_fallback`. An earlier live cancellation attempt recorded `model_fallback`. Its audit event did not identify the provider failure category.
- Live probes exposed routing errors for building directions, a request to take an appointment off the calendar, and a front-desk handover. Prompt guidance now distinguishes directions from staff takeover. The cancellation wording also has a deterministic match. Retests verified the corrected routing and the existing confirmation and authorization boundaries.
- PostgreSQL regression tests simulated a provider timeout, malformed JSON, an out-of-list tool, and HTTP 429. Each made one provider attempt, recorded `model_fallback`, preserved the draft, and allowed the conversation to resume without writing an appointment. The timeout test observed the request's abort signal. The suite did not intentionally rate-limit the live provider.
- Final regression passed ESLint, full TypeScript, the production build, 11 Vitest tests and four browser cases in Chromium. An exact-value scan of 28 browser-facing build artifacts found neither the configured model API key nor the operator secret.
- At the local live-model milestone, the provider settings were configured locally and staging deployment was still pending.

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
