# Graceful shutdown

`main.ts` enables Nest shutdown hooks for SIGTERM and SIGINT. Nest stops accepting new HTTP requests and drains the HTTP server before invoking provider lifecycle hooks. Prisma disconnects and Redis quits/disconnects from their respective `onModuleDestroy` hooks, each guarded against duplicate invocation.

There are no background workers in this API. If a worker is introduced, it must register its own idempotent close/drain hook before deployment and be included in shutdown tests.

For a local container smoke test:

```powershell
docker compose stop api
docker compose ps
```

The unit suite verifies idempotent Prisma teardown; app close in integration tests exercises the full Nest lifecycle. Signal behavior is delegated to Nest's tested shutdown-hook mechanism.
