# CURA

CURA is a Foretyx staging project for the fictional Paperfern Clinic. Reception can find clinic information, make and manage appointments, and hand off conversations to a test operator.

**Never enter real patient information.** Use Avery Demo with `+12025550101`, River Sample with `+12025550102`, or Morgan Test with `+12025550103`. The app accepts numbers in the reserved North American `+1 NPA 555 0100–0199` range, without spaces. [NANPA’s reserved 555 numbers](https://nanpa.com/numbering/555-line-numbers)

## Local setup

Requires Node.js 22 or later, npm and Docker Compose.

1. Copy `.env.example` to `.env.local`.
2. Run `npm install` and `docker compose up -d --wait`.
3. Run `npm run db:migrate` and `npm run db:seed`.
4. Run `npm run dev` and open <http://localhost:3000>. Match `APP_ORIGIN` to the host and port you open.
5. To exercise handover, set `ENABLE_TEST_OPERATOR=true` and configure a random `OPERATOR_SECRET` of 32–249 characters. Open `/operator` and use that secret to view and respond to test requests.

For live-model testing, set `LLM_BASE_URL` to the HTTPS base URL of an OpenAI-compatible chat completions provider, and set `LLM_MODEL` and `LLM_API_KEY` server-side. Run `npm run check:model` to verify a live structured response. Reception uses built-in routing with all three variables empty and falls back to it if a provider call fails.

## Try a booking

Ask for availability with a doctor and an ISO date, for example “Availability for Dr. Amara Vale on YYYY-MM-DD”. Choose a future slot, then say “Book Dr. Amara Vale on YYYY-MM-DD at HH:MM.” Enter a sample name and phone when prompted. Review the details and select **Confirm booking**. Save the confirmation reference. Use it with the same synthetic phone and browser session to look up, reschedule, or cancel the appointment. Reschedules and cancellations also require explicit confirmation.

Chat history and operator replies persist across reloads in the same browser. The test session lasts seven days. Appointment dates and times use IST, half-hour slots, and a 90-day scheduling horizon.

## Verification

Run the tests against a disposable database. The PostgreSQL tests and Playwright flow create and cancel synthetic appointments.

```sh
npm run lint
npm run typecheck
npm run db:migrate
npm run db:seed
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Set `TEST_DATABASE_URL` to the migrated disposable database before running Vitest to include the PostgreSQL tests. Playwright starts the production build locally by default. For a deployed app, set `PLAYWRIGHT_BASE_URL` to the staging origin and provide `PLAYWRIGHT_OPERATOR_SECRET` in the test runner to exercise operator replies.

See [staging deployment and acceptance](docs/STAGING.md), [the build plan](docs/BUILD_PLAN.md), and [the verification record](docs/PROGRESS.md).
