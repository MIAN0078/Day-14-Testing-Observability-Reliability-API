# Day 14 Project Audit

## Scope and architecture

The API is a single NestJS process with feature modules for authentication, users, tasks, health, and metrics. PostgreSQL is the source of truth; Prisma owns schema access. Redis is included as a required readiness dependency, not as a cache or queue in this exercise. There are no background workers to drain.

## Security and correctness controls

- Passwords use bcryptjs with cost factor 12; registration assigns `STAFF` server-side.
- JWTs are verified on protected routes; the authorization guard enforces role metadata.
- Staff task queries are owner-scoped; cross-owner mutation and reads are rejected. Admins may access all tasks.
- Global validation transforms DTOs, strips no unexpected input silently, and rejects unknown fields.
- Error responses are correlated, stable, and do not expose internal 5xx detail. Logs never include request bodies or raw headers.
- Integration tests require a separately named `TEST_DATABASE_URL`, reject exact reuse of `DATABASE_URL`, and only remove IDs created by their unique fixtures.

## Reliability and observability

- `/health/live` checks only process liveness. `/health` and `/health/ready` verify PostgreSQL and Redis and return 503 when either check fails.
- `/metrics` exposes Prometheus text-format request counters, duration histograms, uptime, and default process/memory metrics. Labels are limited to method and status.
- Request IDs are validated or generated, echoed as `X-Request-ID`, and added to request and exception logs.
- Nest shutdown hooks handle SIGINT/SIGTERM. The HTTP server closes before provider teardown; Prisma and Redis close idempotently. No worker subsystem exists in this application.
- `ErrorMonitoring` remains an integration seam; no external monitoring service is configured or claimed.

## Verification checklist

Run the commands in [README.md](./README.md) with a healthy PostgreSQL and Redis Compose stack. CI runs Prisma validation, unit coverage, migrations plus real-PostgreSQL integration tests, ESLint, TypeScript, and a production build on `main` pushes and pull requests.

The audit records intended safeguards; actual command outcomes belong in the delivery summary and must not be inferred from this document.
