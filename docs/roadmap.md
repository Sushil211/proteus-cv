# Delivery Roadmap

## Foundation

- Harden auth from header-based local development to Supabase JWT verification.
- Replace local SQLite development with Postgres-backed migrations in shared environments.
- Add multipart ingestion pipelines for PDF, DOCX, and LinkedIn JSON.

## Tailoring engine

- Replace the heuristic provider with a true structured-output LLM adapter.
- Add prompt versioning, provider policy toggles, and prompt-eval regression gates.
- Expand JD extraction adapters and generic extraction provider integration.

## Export and monetization

- Add Stripe checkout, ledger top-ups, and webhook reconciliation.
- Version HTML templates and add template/theme selection.
- Store export artifacts in Supabase Storage with signed URLs.

## Hardening

- Add rate limiting, abuse controls, and job retry policies.
- Ship Sentry, PostHog, and OpenTelemetry integrations.
- Add data retention controls, delete/export flows, and admin tooling.

