import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

export interface DependencyStatus {
  database: 'up' | 'down';
  redis: 'up' | 'down';
}

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async check() {
    const [database, redis] = await Promise.all([
      this.checkDependency(() => this.prisma.$queryRaw`SELECT 1`),
      this.checkDependency(() => this.redis.ping()),
    ]);
    const checks: DependencyStatus = { database, redis };
    if (database === 'down' || redis === 'down') {
      throw new ServiceUnavailableException({
        status: 'error',
        checks,
      });
    }
    return { status: 'ok', checks };
  }

  private async checkDependency(ping: () => Promise<unknown>): Promise<'up' | 'down'> {
    try {
      await ping();
      return 'up';
    } catch {
      return 'down';
    }
  }
}
