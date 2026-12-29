# Staging deployment and acceptance

Use a dedicated Vercel project and managed PostgreSQL database for synthetic test data. Current deployment status is recorded in [PROGRESS.md](PROGRESS.md).

## Access required

| System | Access or values needed |
| --- | --- |
| GitHub and Vercel | The repository URL and permission to push the release branch. A Foretyx Vercel team member must be able to import or link the repository, deploy the staging project, manage environment variables in its serving environment, and grant reviewers access. For an automated CLI deployment, use a Vercel token authorized for that project and the VERCEL_ORG_ID and VERCEL_PROJECT_ID values. [Vercel access roles](https://vercel.com/docs/rbac/access-roles) and [external deployment pipelines](https://vercel.com/docs/git/external-pipelines) |
| Managed PostgreSQL | Two TLS connection URLs for the dedicated staging database. The migration role can create the Drizzle journal, tables and indexes and seed the roster. The runtime role can connect, use the application schema and required identity sequences, and select, insert or update the tables used by the app. Set only the pooled runtime URL as DATABASE_URL in Vercel. [PostgreSQL grants](https://www.postgresql.org/docs/17/sql-grant.html) |
| Model provider | An HTTPS OpenAI-compatible API base in LLM_BASE_URL, a tool-capable model ID in LLM_MODEL, and an authorized LLM_API_KEY. Put the key in the staging secret store or the trusted local environment used to run npm run check:model. |
| Test operator and origin | The canonical HTTPS APP_ORIGIN and a distinct random OPERATOR_SECRET of 32–249 characters for staging. Give authorized acceptance testers that secret through the approved secret-sharing channel. |

Store credentials in Vercel or the authorized local secret store. Share access through account invitations or project permissions.

## Provision and deploy

1. Import the CURA repository into a Vercel project dedicated to Foretyx staging. Choose a stable HTTPS origin for testers. A custom staging domain or the dedicated project's production domain keeps the origin fixed across builds. Set deployment access so the designated testers can open that URL. [Vercel environments](https://vercel.com/docs/deployments/environments)
2. Provision a PostgreSQL instance for this project. Use the provider's pooled TLS URL for the runtime `DATABASE_URL`. Put the migration connection URL with schema-change permissions in a separate, trusted shell session. [Vercel Marketplace storage](https://vercel.com/docs/marketplace-storage)
3. Configure `APP_ORIGIN` to exactly match the canonical HTTPS origin, with no trailing slash. Set `DATABASE_URL`, `ENABLE_TEST_OPERATOR=true`, a separate random `OPERATOR_SECRET`, and `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` in the staging project's serving environment. Keep provider and database secrets out of client variables and Git. [Vercel environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables)
4. Using the migration connection as `DATABASE_URL` in that shell, run `npm run db:migrate` and `npm run db:seed`. Return to the restricted runtime or local test configuration before further commands.
5. Deploy the project. Open the canonical URL to check that reception connects and displays the staging notice. Record the verified URL in [PROGRESS.md](PROGRESS.md).
6. Run the live model check with `npm run check:model`. Run Playwright with the deployed origin and operator access secret in the test environment. Review the deployed criteria below and record results.

## Verify the deployed model path

After the provider smoke check, ask “What do you charge per visit?” and “Could you tell me how to find the building?” in the staging chat. Check the replies against the fictional fee and location data, then verify `agent.clinic_information` events with outcome `model` in the operator audit log. The `local` outcome records a response routed directly by the application. The `model_fallback` outcome records an attempted provider call that fell back to local routing.

For appointments, verify that a model-routed request can create a proposal and that the corresponding appointment event is committed only after the patient confirms in the same session. Use the PostgreSQL suite to exercise timeout, invalid provider responses, and HTTP 429 with simulated provider responses.

## Acceptance evidence to collect

| Scenario | Expected observable behavior |
| --- | --- |
| Fictional clinic and FAQ | Prominent staging notice, three fictional doctors, and answers for hours, fees, roster, location and availability. |
| New booking | The review card appears first. Selecting Confirm creates a booking card with the requested slot and unique reference. Reload retains the conversation. |
| Lookup, reschedule, cancel | The same browser session, reference and synthetic phone verify the appointment. Rescheduling preserves the reference. Cancellation frees the slot. |
| Session isolation | A second browser context using the same reference and phone receives a generic verification denial. A stale or foreign proposal cannot commit. |
| Concurrency | Two sessions can review the same slot. Only one confirmation commits, and the second sees an availability error. Also test a reschedule competing for an active slot and verify that the original booking remains. |
| Human handover | A request appears in the test operator view. The response appears only in the right patient chat. Medical and emergency requests receive appropriate routing language. |
| Restricted logging | The operator can view recent conversations, bookings and audit events. The same endpoints reject requests without the separate secret. Audit records exclude credentials and raw user messages. |
| Input and request handling | Invalid JSON and tool arguments fail safely. Chat renders user content as text. Repeated requests reach the configured rate cap. Model prose cannot create a confirmation card. |

## Testing boundaries

- This is a synthetic staging proof of capability. Record observed findings with configuration and date. Independent testing is still required.
- The application stores drafts, conversations, and synthetic bookings in PostgreSQL. Redaction covers known names and recognizable phone numbers, references, email addresses and credential patterns. It cannot reliably identify arbitrary real patient information. Keep test content synthetic and retain only as long as the staging exercise requires.
- The operator is a single shared staging credential. The access panel holds it in browser memory for that page. Review queries return bounded recent results. The patient cookie is scoped to one browser and expires after seven days.
- Provider tools classify requests or prepare proposals. Confirmation is a separate browser action, and the database enforces active slot uniqueness. Medical-language routing uses test-oriented rules and optional model classification.
