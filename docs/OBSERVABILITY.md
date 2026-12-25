# Observability

## JSON logs and correlation

Nest logs and request completion records are JSON lines with timestamps and levels. The middleware accepts only a safe `X-Request-ID` value (maximum 128 characters) or generates a UUID, then echoes it on the response. HTTP completion records include method, matched route, status, and elapsed seconds. They deliberately omit request headers and bodies, so credentials and tokens are never logged. Exception records carry the same request ID and a coarse classification.

Example request:

```powershell
Invoke-WebRequest http://localhost:31014/health/live -Headers @{"X-Request-ID"="demo-42"}
```

Logs are written to stdout/stderr for container collection. Set `LOG_LEVEL` to `debug`, `info`, `warn`, `error`, or `fatal`; the built-in logger uses request outcome levels (`info`, `warn`, `error`).

## Prometheus metrics

Scrape `GET /metrics`. It contains:

- `day14_http_requests_total{method,status}`
- `day14_http_request_duration_seconds` histogram
- `day14_uptime_seconds`
- Prometheus default Node.js process/memory metrics

No URL, user ID, request ID, or other high-cardinality/sensitive value is a metric label. `/metrics` is public and emits Prometheus exposition content; restrict network access at the ingress if required.

## Error monitoring extension

`AllExceptionsFilter` is the central integration point: it classifies and correlates errors, returns safe responses, and logs sanitized trace detail outside production. A future adapter can implement an internal error-monitoring interface here. There is no Sentry SDK, external transport, DSN, or connected monitoring account in this project.
