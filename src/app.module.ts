import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { CommonModule } from './common/common.module';
import { RequestContextMiddleware } from './common/request-context.middleware';
import { HealthModule } from './health/health.module';
import { MetricsModule } from './metrics/metrics.module';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { TasksModule } from './tasks/tasks.module';
import { UsersModule } from './users/users.module';
import { RolesGuard } from './auth/roles.guard';

@Module({
  imports: [
    CommonModule,
    PrismaModule,
    RedisModule,
    JwtModule.registerAsync({
      global: true,
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret || secret.length < 32) {
          throw new Error('JWT_SECRET must contain at least 32 characters');
        }
        return {
          secret,
          signOptions: {
            expiresIn: getJwtExpirySeconds(process.env.JWT_EXPIRES_IN ?? '15m'),
          },
        };
      },
    }),
    AuthModule,
    UsersModule,
    TasksModule,
    HealthModule,
    MetricsModule,
  ],
  providers: [
    RequestContextMiddleware,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}

function getJwtExpirySeconds(value: string): number {
  const parsed = /^([1-9]\d*)(s|m|h|d)$/.exec(value);
  if (!parsed) {
    throw new Error('JWT_EXPIRES_IN must be a positive duration such as 15m');
  }
  const multipliers: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400,
  };
  const seconds = Number(parsed[1]) * multipliers[parsed[2]];
  if (!Number.isSafeInteger(seconds)) {
    throw new Error('JWT_EXPIRES_IN is outside the supported duration range');
  }
  return seconds;
}
