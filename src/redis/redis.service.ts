import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { StructuredLogger } from '../common/structured-logger';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;
  private closed = false;
  private connecting?: Promise<void>;

  constructor(private readonly logger: StructuredLogger) {
    this.client = new Redis(process.env.REDIS_URL ?? 'redis://localhost:56384', {
      lazyConnect: true,
      connectTimeout: 1000,
      commandTimeout: 1500,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: (attempt) => (attempt > 1 ? null : 250),
    });
    this.client.on('error', (error: Error) => {
      this.logger.warn({
        event: 'redis_connection_error',
        error: error.name,
      });
    });
  }

  async ping(): Promise<void> {
    if (this.client.status !== 'ready') {
      this.connecting ??= this.client
        .connect()
        .then(() => undefined)
        .finally(() => {
          this.connecting = undefined;
        });
      await this.connecting;
    }
    const result = await this.client.ping();
    if (result !== 'PONG') throw new Error('Redis returned an unexpected health response');
  }

  async onModuleDestroy(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    if (this.client.status === 'ready') {
      await this.client.quit();
    } else {
      this.client.disconnect();
    }
  }
}
