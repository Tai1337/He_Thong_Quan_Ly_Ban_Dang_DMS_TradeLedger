import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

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
