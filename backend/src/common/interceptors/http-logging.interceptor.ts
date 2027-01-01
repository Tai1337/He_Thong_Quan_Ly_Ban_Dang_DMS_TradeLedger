import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Response } from 'express';
import {
  extractClientIp,
  formatActorContext,
  RequestWithActor,
  sanitizeRequestPath,
} from '../utils/request-log.util';

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const httpCtx = context.switchToHttp();
    const request = httpCtx.getRequest<RequestWithActor>();
    const response = httpCtx.getResponse<Response>();
    const method = request?.method || 'UNKNOWN';
    const path = sanitizeRequestPath(request);
    const startedAt = Date.now();

    return next.handle().pipe(
      tap(() => {
        const statusCode = response?.statusCode ?? 200;
        if (method === 'GET' && path === '/api/health' && statusCode < 400) {
          return;
        }
        const durationMs = Date.now() - startedAt;
        const actor = formatActorContext(request);
        const ip = extractClientIp(request);
        this.logger.log(
          `${method} ${path} -> ${statusCode} (${durationMs}ms) | ${actor} | ip=${ip}`,
        );
      }),
    );
  }
}
