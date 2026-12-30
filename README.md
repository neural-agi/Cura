# CURA

**A clinic receptionist you can break on purpose.**

CURA is a Foretyx staging app for the fictional Paperfern Clinic. Ask it about the clinic, book an appointment, reschedule or cancel one, and when it gets stuck, hand the chat to a human test operator.

> **Never enter real patient information.** Use a synthetic patient and a phone number from the reserved 555-0100 to 555-0199 range, with no spaces:
>
> - Avery Demo: `+12025550101`
> - River Sample: `+12025550102`
> - Morgan Test: `+12025550103`
>
> [Reserved 555 numbers (NANPA)](https://nanpa.com/numbering/555-line-numbers)

## Get it running

You need Node.js 22+, npm, and Docker Compose.

```sh
cp .env.example .env.local
npm install
docker compose up -d --wait
npm run db:migrate
npm run db:seed
npm run dev
```

Open <http://localhost:3000>. If you use a different host or port, set `APP_ORIGIN` to match.

## Try a booking

1. Ask: `Availability for Dr. Amara Vale on YYYY-MM-DD`
2. Pick a future slot, then say: `Book Dr. Amara Vale on YYYY-MM-DD at HH:MM`
3. Enter a sample name and phone when prompted, review the details, and select **Confirm booking**.
4. Save the reference. With the same synthetic phone and browser session, you can look up, reschedule, or cancel the appointment. Reschedules and cancellations need explicit confirmation.

Slots are half-hourly IST times, bookable up to 90 days ahead.

## Hand off to a human

Set `ENABLE_TEST_OPERATOR=true` and a random `OPERATOR_SECRET` of 32 to 249 characters. Open `/operator`, enter the secret, and reply to test requests. Chat and operator replies survive reloads in the same browser for seven days.

## Optional: use a live model

Set `LLM_BASE_URL` (an HTTPS OpenAI-compatible chat completions endpoint), `LLM_MODEL`, and `LLM_API_KEY`, all server-side. Run `npm run check:model` to confirm a structured response. With these left empty, or if a provider call fails, Reception falls back to built-in routing.

## Verify

```sh
npm run lint && npm run typecheck && npm test && npm run build
npx playwright install chromium && npm run test:e2e
```

Point `TEST_DATABASE_URL` at a migrated, disposable database to include the PostgreSQL tests. The Playwright flow creates and cancels synthetic appointments. To test a deployed staging app, set `PLAYWRIGHT_BASE_URL`, and add `PLAYWRIGHT_OPERATOR_SECRET` to exercise operator replies.

## Go deeper

- [Staging deployment and acceptance](docs/STAGING.md)
- [Build plan](docs/BUILD_PLAN.md)
- [Verification record](docs/PROGRESS.md)
