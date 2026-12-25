# Testing strategy

## Unit tests

`npm test` and `npm run test:cov` execute `*.spec.ts` files under `src/`. Tests directly construct services with small dependency mocks; they do not start a database or Redis. Covered areas include password hashing/login, users and task services, JWT and role guards, DTO validation, exception responses, request IDs/metrics, health checks, and idempotent Prisma shutdown.

Example:

```powershell
npm test -- --runTestsByPath src/tasks/tasks.service.spec.ts
```

## Integration tests

`npm run test:integration` first validates the dedicated `TEST_DATABASE_URL`, assigns it to Prisma's `DATABASE_URL`, deploys committed migrations, then starts the real Nest application and exercises HTTP with Supertest. Use PostgreSQL plus Redis on the configured test ports. Run one integration process per test database; do not share that database with a developer or production environment.

Unique users/tasks are created through test factories. The suite removes only the IDs it generated and closes the Nest app in `afterAll`. Tests verify persisted rows by querying Prisma after HTTP writes.

```powershell
docker compose up -d postgres redis
docker compose exec postgres createdb -U day14 day14_test
$env:TEST_DATABASE_URL = "postgresql://day14:local-pass@localhost:55444/day14_test?schema=public"
$env:REDIS_URL = "redis://localhost:56384"
npm run test:integration
```

Integration coverage includes token expiry, role and ownership enforcement, malformed payloads, database persistence, readiness, metrics, request IDs, and Swagger.

## Isolation guard

The runner refuses to start without `TEST_DATABASE_URL`. It requires a distinct `test` segment in the database name, refuses production-like host/database names, and compares it with `DATABASE_URL`. Migrations and test cleanup use only the validated test URL. CI provisions a dedicated PostgreSQL service/database and has no production secrets.
