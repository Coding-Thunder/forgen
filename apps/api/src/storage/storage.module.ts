import { Global, Module } from '@nestjs/common';
import { EnvService } from '../config/env.service';
import { DatabaseModule } from '../database/database.module';
import { DatabaseService } from '../database/database.service';
import { GridFsStorageProvider } from './gridfs-storage.provider';
import { LocalFsStorageProvider } from './local-fs-storage.provider';
import { STORAGE_PROVIDER } from './storage.tokens';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [
    {
      provide: STORAGE_PROVIDER,
      inject: [EnvService, DatabaseService],
      useFactory: (env: EnvService, db: DatabaseService) => {
        if (env.all.STORAGE_DRIVER === 'gridfs') {
          return new GridFsStorageProvider(
            db.getConnection(),
            env.all.STORAGE_GRIDFS_BUCKET,
          );
        }
        return new LocalFsStorageProvider(env.all.STORAGE_LOCAL_ROOT);
      },
    },
  ],
  exports: [STORAGE_PROVIDER],
})
export class StorageModule {}
