import { Injectable } from '@nestjs/common';
import type { AppConfig } from './env.schema';

@Injectable()
export class EnvService {
  constructor(private readonly config: AppConfig) {}

  get all(): Readonly<AppConfig> {
    return this.config;
  }

  get nodeEnv() {
    return this.config.NODE_ENV;
  }

  get isProduction() {
    return this.config.NODE_ENV === 'production';
  }

  get port() {
    return this.config.API_PORT;
  }

  get corsAllowedOrigins(): string[] {
    return this.config.CORS_ALLOWED_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }
}
