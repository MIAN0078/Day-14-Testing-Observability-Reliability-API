import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApplication } from './app.setup';
import { StructuredLogger } from './common/structured-logger';

async function bootstrap(): Promise<void> {
  const logger = new StructuredLogger();
  const app = await NestFactory.create(AppModule, { logger, bufferLogs: true });

  app.enableShutdownHooks(['SIGTERM', 'SIGINT']);
  configureApplication(app, logger);

  await app.listen(Number(process.env.PORT ?? 31014), '0.0.0.0');
}

void bootstrap();
