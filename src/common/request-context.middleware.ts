import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { MetricsService } from '../metrics/metrics.service';
import { StructuredLogger } from './structured-logger';

export const REQUEST_ID_HEADER = 'X-Request-ID';
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  constructor(
    private readonly logger: StructuredLogger,
    private readonly metrics: MetricsService,
  ) {}

  use(request: Request, response: Response, next: NextFunction): void {
    const suppliedId = request.header(REQUEST_ID_HEADER);
    const requestId =
      suppliedId && REQUEST_ID_PATTERN.test(suppliedId) ? suppliedId : randomUUID();
    const start = process.hrtime.bigint();
    response.locals.requestId = requestId;
    response.setHeader(REQUEST_ID_HEADER, requestId);

    response.once('finish', () => {
      const durationSeconds = Number(process.hrtime.bigint() - start) / 1e9;
      const route = request.route?.path
        ? `${request.baseUrl}${request.route.path}`
        : request.path;
      const status = response.statusCode;
      this.metrics.recordHttpRequest(request.method, status, durationSeconds);
      this.logger.write(status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info', {
        event: 'http_request',
        requestId,
        method: request.method,
        route,
        status,
        durationSeconds,
      });
    });

    next();
  }
}
