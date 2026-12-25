import { Injectable, LoggerService } from '@nestjs/common';

type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

@Injectable()
export class StructuredLogger implements LoggerService {
  private readonly minimumLevel = this.getMinimumLevel();

  log(message: unknown, context?: string): void {
    this.write('info', message, context);
  }

  error(message: unknown, trace?: string, context?: string): void {
    this.write('error', { message, trace }, context);
  }

  warn(message: unknown, context?: string): void {
    this.write('warn', message, context);
  }

  debug(message: unknown, context?: string): void {
    this.write('debug', message, context);
  }

  verbose(message: unknown, context?: string): void {
    this.write('debug', message, context);
  }

  fatal(message: unknown, context?: string): void {
    this.write('fatal', message, context);
  }

  write(level: LogLevel, message: unknown, context?: string): void {
    const weights: Record<LogLevel, number> = {
      debug: 10,
      info: 20,
      warn: 30,
      error: 40,
      fatal: 50,
    };
    if (weights[level] < weights[this.minimumLevel]) return;

    const record = {
      timestamp: new Date().toISOString(),
      level,
      ...(context ? { context } : {}),
      ...(typeof message === 'object' && message !== null
        ? (message as Record<string, unknown>)
        : { message: String(message) }),
    };
    const line = JSON.stringify(record);
    if (level === 'error' || level === 'fatal') {
      console.error(line);
    } else if (level === 'warn') {
      console.warn(line);
    } else {
      console.log(line);
    }
  }

  private getMinimumLevel(): LogLevel {
    const level = process.env.LOG_LEVEL?.toLowerCase();
    return level === 'debug' || level === 'warn' || level === 'error' || level === 'fatal'
      ? level
      : 'info';
  }
}
