# Terraform Notes

Recommended production deployment targets:

- `Vercel` for `apps/web`
- `Cloud Run` for the FastAPI API and Dramatiq worker
- `Upstash Redis` for job queueing
- `Supabase` for Postgres, auth, and storage
- `Sentry`, `PostHog`, and OpenTelemetry exporters for observability

Keep infrastructure split by environment (`dev`, `staging`, `prod`) and manage shared secrets through the platform-native secret managers rather than committing env files.

