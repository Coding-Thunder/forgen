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
      out[k] = SENSITIVE_KEY_PATTERN.test(k) ? '[REDACTED]' : redactValue(v);
    }
    return out;
  }
  return value;
}

function emit(level: LogLevel, message: string, context?: Record<string, unknown>) {
  const configured = (process.env.LOG_LEVEL ?? 'info') as LogLevel;
  const minLevel = LEVEL_RANK[configured] !== undefined ? configured : 'info';
  if (LEVEL_RANK[level] < LEVEL_RANK[minLevel]) {
    return;
  }
  const serialized = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message: redactValue(message),
    ...(context ? { context: redactValue(context) } : {}),
  });
  if (level === 'error') {
    process.stderr.write(`${serialized}\n`);
  } else {
    process.stdout.write(`${serialized}\n`);
  }
}

export const logger = {
  debug: (message: string, context?: Record<string, unknown>) => emit('debug', message, context),
  info: (message: string, context?: Record<string, unknown>) => emit('info', message, context),
  warn: (message: string, context?: Record<string, unknown>) => emit('warn', message, context),
  error: (message: string, context?: Record<string, unknown>) => emit('error', message, context),
};
