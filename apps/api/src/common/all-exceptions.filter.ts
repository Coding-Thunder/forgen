import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ERROR_CODES, type ApiErrorResponse, type ErrorCode } from '@forge/shared';
import { getDictionary } from '@forge/content';
import { AppError } from './app.error';
import { StructuredLogger } from './logger.service';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly errorsCopy = getDictionary('en').errors;

  constructor(private readonly logger: StructuredLogger) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const requestId = req.requestId ?? 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ErrorCode = ERROR_CODES.INTERNAL_ERROR;
    let message: string = this.errorsCopy.generic;
    let details: Record<string, unknown> | undefined;

    if (exception instanceof AppError) {
      status = exception.getStatus();
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const response = exception.getResponse();
      if (status === HttpStatus.UNAUTHORIZED) {
        code = ERROR_CODES.UNAUTHORIZED;
        message = this.errorsCopy.unauthorized;
      } else if (status === HttpStatus.FORBIDDEN) {
        code = ERROR_CODES.FORBIDDEN;
        message = this.errorsCopy.forbidden;
      } else if (status === HttpStatus.NOT_FOUND) {
        code = ERROR_CODES.NOT_FOUND;
        message = this.errorsCopy.notFound;
      } else if (status === HttpStatus.TOO_MANY_REQUESTS) {
        code = ERROR_CODES.RATE_LIMITED;
        message = this.errorsCopy.rateLimited;
      } else if (status === HttpStatus.BAD_REQUEST) {
        code = ERROR_CODES.VALIDATION_ERROR;
        message = 'Invalid request input';
        if (typeof response === 'object' && response !== null && 'message' in response) {
          const rawMsg = (response as { message: unknown }).message;
          if (Array.isArray(rawMsg)) {
            details = { issues: rawMsg };
          }
        }
      } else {
        code = ERROR_CODES.BAD_REQUEST;
        message = this.errorsCopy.generic;
      }
    }

    if (status >= 500) {
      const errName = exception instanceof Error ? exception.name : 'UnknownError';
      const errMessage = exception instanceof Error ? exception.message : String(exception);
      this.logger.error('Unhandled server exception', {
        requestId,
        method: req.method,
        path: req.path,
        status,
        errorName: errName,
        errorMessage: errMessage,
      });
    } else {
      this.logger.warn('Request rejected', {
        requestId,
        method: req.method,
        path: req.path,
        status,
        code,
      });
    }

    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
      meta: {
        requestId,
        timestamp: new Date().toISOString(),
      },
    };

    res.status(status).json(payload);
  }
}
