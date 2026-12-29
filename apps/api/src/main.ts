import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { API_PREFIX } from '@forge/shared';
import { AppModule } from './app.module';
import { StructuredLogger } from './common/logger.service';
import { EnvService } from './config/env.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const env = app.get(EnvService);
  const logger = app.get(StructuredLogger);

  logger.setLevel(env.all.LOG_LEVEL);

  const expressInstance = app.getHttpAdapter().getInstance();
  expressInstance.disable('x-powered-by');
  if (env.all.TRUST_PROXY) {
    expressInstance.set('trust proxy', 1);
  }

  app.setGlobalPrefix(API_PREFIX);
  app.use(helmet());
  app.use(cookieParser());

  const allowedOrigins = env.corsAllowedOrigins;
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Request-Id',
      'X-Tenant-Id',
      'X-Customer-Session',
      'X-Api-Key',
    ],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  app.enableShutdownHooks();

  await app.listen(env.port);
  logger.info('FORGE API started', {
    port: env.port,
    nodeEnv: env.nodeEnv,
    apiPrefix: API_PREFIX,
    aiProvider: env.all.AI_DEFAULT_PROVIDER,
    storageDriver: env.all.STORAGE_DRIVER,
  });
}

bootstrap().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : 'Unknown startup failure';
  process.stderr.write(`${JSON.stringify({ level: 'error', message })}\n`);
  process.exit(1);
});
