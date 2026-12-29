import { Controller, Get } from '@nestjs/common';
import type { HealthLivePayload, HealthReadyPayload } from '@forge/shared';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('live')
  getLive(): HealthLivePayload {
    return this.healthService.getLive();
  }

  @Get('ready')
  getReady(): Promise<HealthReadyPayload> {
    return this.healthService.getReady();
  }
}
