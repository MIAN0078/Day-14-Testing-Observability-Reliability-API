# Health and readiness

- `GET /health/live`: process liveness only; it does not depend on downstream availability.
- `GET /health/ready` and `GET /health`: PostgreSQL query and Redis `PING`. Both return `200` with dependency status when healthy; either failure returns `503`.

The readiness response reports only `up`/`down` states and never includes URLs, credentials, or raw dependency errors. Docker's API health check uses liveness so a downstream outage does not cause the orchestrator to repeatedly restart a live process.

```powershell
Invoke-RestMethod http://localhost:31014/health/live
Invoke-WebRequest http://localhost:31014/health/ready
```

Unit tests mock each dependency's healthy/unhealthy response. The PostgreSQL integration suite uses a real database; the healthy readiness HTTP assertion also requires the Compose Redis service.
