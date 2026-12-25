# Day 14 — Testing, Observability and Reliability API

A production-minded NestJS reference API built around testability, safe database access, structured telemetry, and graceful process lifecycle handling.

## Stack and ports

- NestJS 11 / TypeScript 5.9
- PostgreSQL 16 / Prisma 6
- Redis 7 (readiness dependency)
- Jest, Supertest, Docker Compose, GitHub Actions
- Swagger at `GET /docs`
- API `31014`; PostgreSQL host `55444`; Redis host `56384`

## Run locally

Requirements: Node.js 20+, npm, and Docker Compose.

```powershell
Copy-Item .env.example .env
# Set JWT_SECRET to a private random value of at least 32 characters in .env.
docker compose up -d postgres redis
```

`docker compose up` for the whole stack also builds and starts the API. For local development outside the container:

```powershell
npm ci
npx prisma generate
$env:DATABASE_URL = "postgresql://day14:change-me-for-local-development@localhost:55444/day14_dev?schema=public"
npx prisma migrate deploy
npm run start:dev
```

The Compose PostgreSQL database is for development only. Create the separate integration database once before running local integration tests:

```powershell
docker compose exec postgres createdb -U day14 day14_test
$env:TEST_DATABASE_URL = "postgresql://day14:change-me-for-local-development@localhost:55444/day14_test?schema=public"
$env:REDIS_URL = "redis://localhost:56384"
npm run test:integration
```

The test runner refuses a missing `TEST_DATABASE_URL`, requires a database name with a distinct `test` segment, rejects production-like endpoints, and rejects an exact match to `DATABASE_URL`. Integration cleanup deletes only records created by its unique test factories. Never point `TEST_DATABASE_URL` at a development or production database.

## API examples

Register a staff account; public registration cannot set an `ADMIN` role:

```http
POST /auth/register
Content-Type: application/json

{"email":"staff@example.test","password":"a-long-unique-password"}
```

Login with `POST /auth/login` using the same body to receive `accessToken`. Send it as `Authorization: Bearer <accessToken>`.

- `POST /tasks`, `GET /tasks`, `GET /tasks/:id`, `PATCH /tasks/:id`, `DELETE /tasks/:id`
- Staff can view and mutate their own tasks only; admins can manage all tasks.
- `GET /users` requires `ADMIN`; `GET /users/:id` is admin-only or self.
- Request DTOs reject unknown properties and malformed values.

All responses use request correlation via `X-Request-ID`. Errors include the ID in the response body. Password hashes are never returned.

## Verification commands

```powershell
npm run prisma:validate
npm run test                 # isolated unit tests
npm run test:cov             # unit tests + coverage
npm run test:integration     # real PostgreSQL, dedicated test DB, Redis for readiness
npm run lint
npm run typecheck
npm run build
npm audit
```

More detail: [testing strategy](docs/TESTING_STRATEGY.md), [observability](docs/OBSERVABILITY.md), [health checks](docs/HEALTH_CHECKS.md), [graceful shutdown](docs/GRACEFUL_SHUTDOWN.md), [CI pipeline](docs/CI_PIPELINE.md), and [project audit](DAY14_PROJECT_AUDIT.md).

## Security notes

`.env` and all environment-specific files are ignored by Git. Values in `.env.example` are examples only. Use a unique random JWT secret and strong database credentials outside a local exercise. The project implements an error-monitoring adapter seam only; it does not connect to Sentry or another external monitoring provider.
