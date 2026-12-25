# CI pipeline

`.github/workflows/ci.yml` runs for pushes to `main` and pull requests. It uses GitHub-hosted PostgreSQL and Redis service containers and test-only credentials. No production secret or external monitoring credential is required.

The job runs `npm ci`, Prisma schema validation, unit tests with coverage, migrations and HTTP integration tests against `TEST_DATABASE_URL`, ESLint, TypeScript checking, and the production build. Unit coverage is uploaded as a workflow artifact even if a later step fails.

The integration runner applies migrations to the separately named CI test database and enforces the same safety guard as a local run.
