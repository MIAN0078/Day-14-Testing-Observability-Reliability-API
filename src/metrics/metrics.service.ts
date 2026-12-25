import { Injectable } from '@nestjs/common';
import {
  collectDefaultMetrics,
  Counter,
  Gauge,
  Histogram,
  Registry,
} from 'prom-client';

@Injectable()
export class MetricsService {
  private readonly registry = new Registry();
  private readonly requests: Counter<'method' | 'status'>;
  private readonly duration: Histogram<'method'>;

  constructor() {
    this.registry.setDefaultLabels({ app: 'day14-api' });
    collectDefaultMetrics({ register: this.registry, prefix: 'day14_' });
    new Gauge({
      name: 'day14_uptime_seconds',
      help: 'Application process uptime in seconds',
      registers: [this.registry],
      collect() {
        this.set(process.uptime());
      },
    });
    this.requests = new Counter({
      name: 'day14_http_requests_total',
      help: 'Total completed HTTP requests',
      labelNames: ['method', 'status'],
      registers: [this.registry],
    });
    this.duration = new Histogram({
      name: 'day14_http_request_duration_seconds',
      help: 'HTTP request duration in seconds',
      labelNames: ['method'],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
      registers: [this.registry],
    });
  }

  get contentType(): string {
    return this.registry.contentType;
  }

  recordHttpRequest(method: string, status: number, durationSeconds: number): void {
    this.requests.inc({ method, status: String(status) });
    this.duration.observe({ method }, durationSeconds);
  }

  getMetrics(): Promise<string> {
    return this.registry.metrics();
  }
}
