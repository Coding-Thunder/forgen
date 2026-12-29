import { Injectable } from '@nestjs/common';

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|apikey|api_key|authorization|cookie|mongodb_uri|gemini_key|gemini_api_key)/i;

const URI_SECRET_PATTERN = /(mongodb(?:\+srv)?:\/\/)([^@\s]+@)/gi;

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export function redactValue(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.replace(URI_SECRET_PATTERN, '$1[REDACTED]@');
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactValue(v);
      }
    }
    return out;
  }
  return value;
}

@Injectable()
export class StructuredLogger {
  private minLevel: LogLevel = 'info';

  setLevel(level: LogLevel) {
    this.minLevel = level;
  }

  private emit(level: LogLevel, message: string, context?: Record<string, unknown>) {
    if (LEVEL_RANK[level] < LEVEL_RANK[this.minLevel]) {
      return;
    }
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      message: redactValue(message),
      ...(context ? { context: redactValue(context) } : {}),
    };
    const serialized = JSON.stringify(entry);
    if (level === 'error') {
      process.stderr.write(`${serialized}\n`);
    } else {
      process.stdout.write(`${serialized}\n`);
    }
  }

  debug(message: string, context?: Record<string, unknown>) {
    this.emit('debug', message, context);
  }

  info(message: string, context?: Record<string, unknown>) {
    this.emit('info', message, context);
  }

  warn(message: string, context?: Record<string, unknown>) {
    this.emit('warn', message, context);
  }

  error(message: string, context?: Record<string, unknown>) {
    this.emit('error', message, context);
  }
}
