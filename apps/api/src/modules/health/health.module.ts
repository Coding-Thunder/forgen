import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { AiGatewayModule } from '../ai-gateway/ai-gateway.module';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

@Module({
  imports: [DatabaseModule, AiGatewayModule],
  controllers: [HealthController],
  providers: [HealthService],
  exports: [HealthService],
})
export class HealthModule {}
