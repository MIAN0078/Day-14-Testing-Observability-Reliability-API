import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { StructuredLogger } from './structured-logger';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: StructuredLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const requestId = String(response.locals.requestId ?? 'unknown');
    const responseBody =
      exception instanceof HttpException ? exception.getResponse() : undefined;
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const classification =
      status === 503
        ? 'dependency_unavailable'
        : status >= 500
          ? 'internal_error'
          : status === 401 || status === 403
            ? 'access_error'
            : 'request_error';

    this.logger.write(status >= 500 ? 'error' : 'warn', {
      event: 'http_exception',
      requestId,
      classification,
      status,
      exception: exception instanceof Error ? exception.name : 'UnknownException',
      trace: redact(exception instanceof Error ? exception.stack ?? '' : ''),
    });

    let message: string | string[] =
      status === 503
        ? 'Service unavailable'
        : status >= 500
          ? 'Internal server error'
          : 'Request failed';
    if (exception instanceof HttpException && status < 500) {
      const body = responseBody;
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null && 'message' in body) {
        const detail = (body as { message: unknown }).message;
        if (typeof detail === 'string' || Array.isArray(detail)) {
          message = detail as string | string[];
        }
      }
    }

    response.status(status).json({
      statusCode: status,
      error: classification,
      message,
      ...(typeof responseBody === 'object' &&
      responseBody !== null &&
      'checks' in responseBody
        ? { details: responseBody.checks }
        : {}),
      requestId,
    });
  }
}

function redact(value: string): string {
  return value
    .replace(/Bearer\s+[A-Za-z0-9._~-]+/gi, 'Bearer [REDACTED]')
    .replace(/(password|token|authorization)\s*[:=]\s*[^,\s]+/gi, '$1=[REDACTED]')
    .replace(/(postgres(?:ql)?:\/\/)[^:@/\s]+:[^@/\s]+@/gi, '$1[REDACTED]@');
}
