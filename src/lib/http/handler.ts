import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { ZodError, type z } from 'zod';
import { ERROR_CODES, type ApiErrorResponse, type ApiSuccessResponse, type ErrorCode } from '@forge/shared';
import { getDictionary } from '@forge/content';
import { AppError } from '@/server/security/app-error';
import { logger } from '@/server/security/logger';
import { enforceRateLimit, getClientKey } from '@/server/security/rate-limit';

export interface HandlerContext {
  requestId: string;
}

export function getRequestId(request: Request): string {
  const incoming = request.headers.get('x-request-id');
  return incoming && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming)
    ? incoming
    : crypto.randomUUID();
}

export function jsonOk<T>(
  data: T,
  requestId: string,
  status = 200,
): NextResponse<ApiSuccessResponse<T>> {
  const res = NextResponse.json<ApiSuccessResponse<T>>(
    {
      success: true,
      data,
      meta: { requestId, timestamp: new Date().toISOString() },
    },
    { status },
  );
  res.headers.set('X-Request-Id', requestId);
  res.headers.set('X-Content-Type-Options', 'nosniff');
  return res;
}

export function jsonError(
  err: unknown,
  request: Request,
  requestId: string,
): NextResponse<ApiErrorResponse> {
  const errorsCopy = getDictionary('en').errors;
  let status = 500;
  let code: ErrorCode = ERROR_CODES.INTERNAL_ERROR;
  let message: string = errorsCopy.generic;
  let details: Record<string, unknown> | undefined;

  if (err instanceof AppError) {
    status = err.status;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err instanceof ZodError) {
    status = 400;
    code = ERROR_CODES.VALIDATION_ERROR;
    message = 'Invalid request input';
    details = {
      issues: err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`),
    };
  }

  if (status >= 500) {
    logger.error('Unhandled API route exception', {
      requestId,
      method: request.method,
      path: new URL(request.url).pathname,
      status,
      errorName: err instanceof Error ? err.name : 'UnknownError',
      errorMessage: err instanceof Error ? err.message : String(err),
    });
  } else {
    logger.warn('API request rejected', {
      requestId,
      method: request.method,
      path: new URL(request.url).pathname,
      status,
      code,
    });
  }

  const res = NextResponse.json<ApiErrorResponse>(
    {
      success: false,
      error: { code, message, ...(details ? { details } : {}) },
      meta: { requestId, timestamp: new Date().toISOString() },
    },
    { status },
  );
  res.headers.set('X-Request-Id', requestId);
  res.headers.set('X-Content-Type-Options', 'nosniff');
  return res;
}

export function binaryResponse(
  bytes: Uint8Array,
  mimeType: string,
  cacheControl: string,
  requestId: string,
): NextResponse {
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      'Content-Type': mimeType,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
      'X-Request-Id': requestId,
    },
  });
}

export async function parseJsonBody<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Invalid JSON payload', 400);
  }
  return schema.parse(raw);
}

export async function extractUploadedFile(
  request: Request,
  fieldName = 'file',
): Promise<{ buffer: Uint8Array; originalname: string } | undefined> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Multipart form data required', 400);
  }
  const entry = form.get(fieldName);
  if (!entry || !(entry instanceof File)) {
    return undefined;
  }
  const ab = await entry.arrayBuffer();
  return { buffer: new Uint8Array(ab), originalname: entry.name || 'upload' };
}

export function withApiHandler<P = Record<string, string>>(
  fn: (
    request: Request,
    ctx: HandlerContext,
    params: P,
  ) => Promise<NextResponse>,
  options?: { skipRateLimit?: boolean },
): (request: Request, segmentCtx: { params: Promise<P> }) => Promise<NextResponse> {
  return async (request: Request, segmentCtx: { params: Promise<P> }) => {
    const requestId = getRequestId(request);
    try {
      if (!options?.skipRateLimit) {
        enforceRateLimit(`${getClientKey(request)}:${new URL(request.url).pathname}`);
      }
      const params = segmentCtx ? await segmentCtx.params : ({} as P);
      return await fn(request, { requestId }, params);
    } catch (err) {
      return jsonError(err, request, requestId);
    }
  };
}
