import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
  Optional,
} from '@nestjs/common';
import { Response } from 'express';
import { AlertService } from '../../modules/monitoring/alert.service';
import {
  extractClientIp,
  formatActorContext,
  RequestWithActor,
  sanitizeRequestPath,
} from '../utils/request-log.util';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  constructor(@Optional() private readonly alertService?: AlertService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithActor>();

    if (response.headersSent) {
      return;
    }

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Lỗi server nội bộ';
    let fieldErrors: Record<string, string> | undefined;
    let errorStep: number | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null) {
        const obj = res as any;
        message = obj.message || obj.error || message;
        if (Array.isArray(message)) {
          message = message.join(', ');
        }
        if (obj.fieldErrors && typeof obj.fieldErrors === 'object') {
          fieldErrors = obj.fieldErrors;
        }
        if (typeof obj.errorStep === 'number') {
          errorStep = obj.errorStep;
        }
      }
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    const method = request?.method || 'UNKNOWN';
    const cleanPath = sanitizeRequestPath(request);
    const actor = formatActorContext(request);
    const ip = extractClientIp(request);

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      const rawUrl = request?.originalUrl || request?.url || 'UNKNOWN';
      const stack = exception instanceof Error ? exception.stack : undefined;

      this.logger.error(
        `[${status}] ${method} ${cleanPath} | ${actor} | ip=${ip} — ${message}`,
        stack,
      );

      void this.alertService?.sendAlert({
        severity: 'CRITICAL',
        category: 'SERVER_ERROR',
        title: `Lỗi HTTP ${status} tại ${method} ${cleanPath}`,
        message,
        dedupeKey: `5xx:${method}:${cleanPath}`,
        metadata: {
          statusCode: status,
          method,
          url: rawUrl,
          userId: request?.user?.id ?? 'anonymous',
          username: request?.user?.username ?? 'anonymous',
          distributorId: request?.user?.distributorId ?? null,
          stack: stack ? stack.slice(0, 2000) : undefined,
        },
      });
    } else if (status >= HttpStatus.BAD_REQUEST) {
      this.logger.warn(
        `[${status}] ${method} ${cleanPath} | ${actor} | ip=${ip} — ${message}`,
      );
    }

    response.status(status).json({
      error: message,
      message,
      ...(fieldErrors ? { fieldErrors } : {}),
      ...(errorStep ? { errorStep } : {}),
      statusCode: status,
      timestamp: new Date().toISOString(),
    });
  }
}
