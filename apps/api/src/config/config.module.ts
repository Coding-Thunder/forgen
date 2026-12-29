import { Global, Module } from '@nestjs/common';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { validateEnv } from './env.schema';
import { EnvService } from './env.service';

// Load root .env once without overriding explicit process environment variables.
dotenv.config({ path: path.resolve(process.cwd(), '../../.env'), override: false });
dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: false });

@Global()
@Module({
  providers: [
    {
      provide: EnvService,
      useFactory: () => new EnvService(validateEnv(process.env)),
    },
  ],
  exports: [EnvService],
})
export class AppConfigModule {}
