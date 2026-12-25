import { Controller, Get, Header, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../auth/jwt-auth.guard';
import { MetricsService } from './metrics.service';

@ApiTags('observability')
@Controller('metrics')
@Public()
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Prometheus text-format metrics' })
  async getMetrics(@Res() response: Response): Promise<void> {
    response
      .type(this.metrics.contentType)
      .send(await this.metrics.getMetrics());
  }
}
