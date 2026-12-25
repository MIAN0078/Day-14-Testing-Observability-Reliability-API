import { EventEmitter } from 'node:events';
import { ValidationPipe } from '@nestjs/common';
import { ArgumentsHost } from '@nestjs/common';
import { CreateTaskDto } from '../tasks/dto/create-task.dto';
import { HealthService } from '../health/health.service';
import { MetricsService } from '../metrics/metrics.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { RequestContextMiddleware } from './request-context.middleware';
import { StructuredLogger } from './structured-logger';
import { REQUEST_ID_HEADER } from './request-context.middleware';

describe('validation and error responses', () => {
  it('rejects invalid and unrecognized payload properties', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });
    await expect(
      pipe.transform(
        { title: '', ownerId: 'attacker' },
        { type: 'body', metatype: CreateTaskDto },
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('returns correlated safe errors and logs detailed exceptions', () => {
    const logger = { write: jest.fn() };
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const response = { locals: { requestId: 'request-123' }, status };
    const request = { method: 'GET', path: '/private', route: { path: '/private' } };
    const host = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    } as unknown as ArgumentsHost;
    new AllExceptionsFilter(logger as unknown as StructuredLogger).catch(
      new Error('Bearer sensitive-token postgres://user:secret@db.example'),
      host,
    );
    expect(status).toHaveBeenCalledWith(500);
    expect(json.mock.calls[0][0]).toMatchObject({
      message: 'Internal server error',
      requestId: 'request-123',
    });
    const logged = JSON.stringify(logger.write.mock.calls[0]);
    expect(logged).not.toContain('sensitive-token');
    expect(logged).not.toContain('user:secret');
    expect(logged).toContain('[REDACTED]');
  });
});

describe('request IDs and HTTP metrics', () => {
  it('echoes valid request IDs, generates safe IDs, and records completion', () => {
    const logger = { write: jest.fn() };
    const metrics = { recordHttpRequest: jest.fn() };
    const middleware = new RequestContextMiddleware(
      logger as unknown as StructuredLogger,
      metrics as unknown as MetricsService,
    );
    const response = Object.assign(new EventEmitter(), {
      locals: {} as Record<string, unknown>,
      statusCode: 200,
      setHeader: jest.fn(),
    });
    let nextCalls = 0;
    middleware.use(
      {
        header: () => 'client-request:42',
        method: 'GET',
        path: '/health',
        route: { path: '/live' },
        baseUrl: '/health',
      } as never,
      response as never,
      () => nextCalls++,
    );
    expect(response.locals.requestId).toBe('client-request:42');
    expect(response.setHeader).toHaveBeenCalledWith(REQUEST_ID_HEADER, 'client-request:42');
    expect(nextCalls).toBe(1);
    response.emit('finish');
    expect(metrics.recordHttpRequest).toHaveBeenCalledWith(
      'GET',
      200,
      expect.any(Number),
    );
    expect(logger.write).toHaveBeenCalledWith(
      'info',
      expect.objectContaining({ requestId: 'client-request:42', route: '/health/live' }),
    );
  });

  it('exports bounded-label Prometheus metrics, uptime, and process memory series', async () => {
    const metrics = new MetricsService();
    metrics.recordHttpRequest('GET', 200, 0.02);
    const text = await metrics.getMetrics();
    expect(text).toContain(
      'day14_http_requests_total{method="GET",status="200",app="day14-api"} 1',
    );
    expect(text).toContain('day14_http_request_duration_seconds');
    expect(text).toContain('day14_uptime_seconds');
    expect(text).toContain('day14_process_resident_memory_bytes');
  });
});

describe('health and shutdown lifecycle', () => {
  it('returns healthy status only when PostgreSQL and Redis respond', async () => {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
    const redis = { ping: jest.fn().mockResolvedValue(undefined) };
    const health = new HealthService(
      prisma as unknown as PrismaService,
      redis as unknown as RedisService,
    );
    await expect(health.check()).resolves.toEqual({
      status: 'ok',
      checks: { database: 'up', redis: 'up' },
    });
    redis.ping.mockRejectedValue(new Error('offline'));
    await expect(health.check()).rejects.toMatchObject({ status: 503 });
    redis.ping.mockResolvedValue(undefined);
    prisma.$queryRaw.mockRejectedValue(new Error('database offline'));
    await expect(health.check()).rejects.toMatchObject({ status: 503 });
  });

  it('disconnects Prisma only once during duplicate shutdown callbacks', async () => {
    const prisma = new PrismaService();
    const disconnect = jest
      .spyOn(prisma, '$disconnect')
      .mockResolvedValue(prisma as never);
    await prisma.onModuleDestroy();
    await prisma.onModuleDestroy();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('closes the Redis client safely when shutdown is signaled more than once', async () => {
    const logger = { warn: jest.fn() };
    const redis = new RedisService(logger as unknown as StructuredLogger);
    await redis.onModuleDestroy();
    await redis.onModuleDestroy();
  });
});
