import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const optionalNonEmpty = z
  .string()
  .optional()
  .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined));

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    APP_URL: z.string().url().default('http://localhost:3000'),
    API_PUBLIC_URL: z.string().url().default('http://localhost:4000'),
    CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:3000'),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    TRUST_PROXY: booleanString.default(false),

    MONGODB_URI: z
      .string()
      .min(1, 'MONGODB_URI is required')
      .refine(
        (v) => v.startsWith('mongodb://') || v.startsWith('mongodb+srv://'),
        'MONGODB_URI must use mongodb:// or mongodb+srv:// scheme',
      ),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    JWT_ADMIN_ACCESS_SECRET: z
      .string()
      .min(32, 'JWT_ADMIN_ACCESS_SECRET must be at least 32 characters'),
    JWT_ADMIN_REFRESH_SECRET: z
      .string()
      .min(32, 'JWT_ADMIN_REFRESH_SECRET must be at least 32 characters'),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),
    JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().min(300).max(2592000).default(604800),
    ADMIN_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),
    ADMIN_REFRESH_TTL_SECONDS: z.coerce.number().int().min(300).max(604800).default(86400),
    COOKIE_SECURE: booleanString.default(false),
    COOKIE_DOMAIN: optionalNonEmpty,

    AI_ENABLED: booleanString.default(false),
    AI_DEFAULT_PROVIDER: z.enum(['mock', 'gemini']).default('mock'),
    AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(180000).default(60000),
    GEMINI_API_KEY: optionalNonEmpty,
    GEMINI_MODEL_VISION: z.string().default('gemini-2.5-flash'),
    GEMINI_MODEL_IMAGE: z.string().default('gemini-2.5-flash-image'),

    IMAGE_PROCESSOR_URL: z
      .string()
      .url()
      .default('http://127.0.0.1:8001')
      .refine((v) => {
        const parsed = new URL(v);
        return (
          parsed.hostname === '127.0.0.1' ||
          parsed.hostname === 'localhost' ||
          parsed.hostname === '::1'
        );
      }, 'IMAGE_PROCESSOR_URL must use a loopback host (127.0.0.1, localhost, or ::1)'),
    IMAGE_PROCESSOR_INTERNAL_TOKEN: optionalNonEmpty,
    IMAGE_PROCESSOR_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),

    STORAGE_DRIVER: z.enum(['local', 'gridfs']).default('local'),
    STORAGE_LOCAL_ROOT: z.string().min(1).default('./storage/local'),
    STORAGE_GRIDFS_BUCKET: z.string().min(1).default('forge_assets'),
    MAX_UPLOAD_BYTES: z.coerce.number().int().min(1024).max(52428800).default(10485760),
    MAX_IMAGE_PIXELS: z.coerce.number().int().min(10000).max(100000000).default(25000000),

    RATE_LIMIT_TTL_MS: z.coerce.number().int().min(1000).default(60000),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(100),
  })
  .superRefine((cfg, ctx) => {
    if (cfg.AI_DEFAULT_PROVIDER === 'gemini' && !cfg.GEMINI_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['GEMINI_API_KEY'],
        message: 'GEMINI_API_KEY is required when AI_DEFAULT_PROVIDER is set to "gemini"',
      });
    }

    if (cfg.NODE_ENV === 'production' && !cfg.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must be true in production',
      });
    }

    if (cfg.JWT_ACCESS_SECRET === cfg.JWT_ADMIN_ACCESS_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ADMIN_ACCESS_SECRET'],
        message: 'JWT_ADMIN_ACCESS_SECRET must differ from JWT_ACCESS_SECRET',
      });
    }

    if (cfg.JWT_REFRESH_SECRET === cfg.JWT_ADMIN_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ADMIN_REFRESH_SECRET'],
        message: 'JWT_ADMIN_REFRESH_SECRET must differ from JWT_REFRESH_SECRET',
      });
    }
  });

export type AppConfig = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, string | undefined>): AppConfig {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return result.data;
}
