import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/jwt-auth.guard';
import { HealthService } from './health.service';

@ApiTags('health')
@Controller('health')
@Public()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Check application readiness and dependencies' })
  check() {
    return this.health.check();
  }

  @Get('ready')
  @ApiOperation({ summary: 'Check PostgreSQL and Redis readiness' })
  ready() {
    return this.health.check();
  }

  @Get('live')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check that the API process is alive' })
  live() {
    return { status: 'ok' };
  }
}
