# CURA build plan

Target staging verification is 30 December 2026 at 18:00 IST.

| Milestone | Deliverable and exit check |
| --- | --- |
| M0 | Initialize Next.js, local PostgreSQL, Drizzle migration, fictional fixtures, and test runners. Check dependency installation, migration, seeding, and fixture smoke tests. |
| M1 | Implement transactionally confirmed booking, rescheduling, cancellation, reference verification, and database slot enforcement. Exercise concurrent and unauthorized requests on PostgreSQL. |
| M2 | Add a server-side tool-calling model, deterministic fallback, conversation state, FAQ and handover. Verify with mocks and then with a configured live model. |
| M3 | Build the patient UI, confirmation cards, reload recovery, and accessible interactions. Verify desktop and mobile flows. |
| M4 | Add restricted operator access, support responses and log review. Exercise authorization, validation, redaction, and abuse controls. |
| M5 | Run checks and production build, apply migrations to managed PostgreSQL, deploy to Vercel, and repeat the acceptance suite against the staging URL. |

Appointment proposals have a short lifetime and a single active proposal per patient session. Only a separately authorized patient confirmation can write the appointment. Doctor schedules use half-hour slots in IST. A partial unique index enforces one active appointment per doctor and slot.
