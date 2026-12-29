# CURA engineering instructions

Follow the workspace's RTK command guidance when it is available.

- Keep this staging project synthetic. Never put real patient data or credentials in fixtures, logs, screenshots, or commits.
- Keep all appointment writes in the booking service. Validate authorization and confirmation on the server, inside the mutation transaction.
- Keep operator endpoints separate from agent tools. Exercise the PostgreSQL constraints with the integration suite before releasing.
- Update `docs/PROGRESS.md` with actual verification results and blockers at each milestone.
