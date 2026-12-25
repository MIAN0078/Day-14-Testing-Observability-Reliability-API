export const ERROR_MONITOR = Symbol('ERROR_MONITOR');

export interface ErrorMonitorContext {
  requestId: string;
  statusCode: number;
  classification: string;
}

export interface ErrorMonitor {
  captureException(error: unknown, context: ErrorMonitorContext): void | Promise<void>;
}
