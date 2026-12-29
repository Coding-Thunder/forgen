import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { EnvService } from '../config/env.service';
import { StructuredLogger } from '../common/logger.service';
import { DatabaseService } from './database.service';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [EnvService, StructuredLogger],
      useFactory: (env: EnvService, logger: StructuredLogger) => ({
        uri: env.all.MONGODB_URI,
        autoIndex: !env.isProduction,
        maxPoolSize: 20,
        serverSelectionTimeoutMS: 10000,
        connectionFactory: (connection) => {
          connection.on('connected', () => {
            logger.info('MongoDB connected');
          });
          connection.on('error', (err: Error) => {
            logger.error('MongoDB connection error', { errorName: err.name });
          });
          connection.on('disconnected', () => {
            logger.warn('MongoDB disconnected');
          });
          return connection;
        },
      }),
    }),
  ],
  providers: [DatabaseService],
  exports: [DatabaseService, MongooseModule],
})
export class DatabaseModule {}
