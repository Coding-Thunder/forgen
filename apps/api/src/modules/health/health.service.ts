import { Inject, Injectable } from '@nestjs/common';
import type {
  HealthLivePayload,
  HealthReadyPayload,
  StorageProvider,
} from '@forge/shared';
import { EnvService } from '../../config/env.service';
import { DatabaseService } from '../../database/database.service';
import { STORAGE_PROVIDER } from '../../storage/storage.tokens';
import { AiGatewayService } from '../ai-gateway/ai-gateway.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly env: EnvService,
    private readonly database: DatabaseService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly aiGateway: AiGatewayService,
  ) {}

  getLive(): HealthLivePayload {
    return {
      status: 'ok',
      service: 'forge-api',
      version: '0.1.0',
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }

  private async checkImageProcessor(): Promise<{
    ok: boolean;
    reachable: boolean;
    mode: string;
  }> {
    try {
      const response = await fetch(`${this.env.all.IMAGE_PROCESSOR_URL}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(1500),
      });
      return {
        ok: response.ok,
        reachable: response.ok,
        mode: 'loopback_http',
      };
    } catch {
      return {
        ok: false,
        reachable: false,
        mode: 'loopback_http',
      };
    }
  }

  async getReady(): Promise<HealthReadyPayload> {
    const [database, storage, imageProcessor] = await Promise.all([
      this.database.checkHealth(),
      this.storage.checkHealth(),
      this.checkImageProcessor(),
    ]);
    const aiProvider = this.aiGateway.checkHealth();

    const coreReady = database.ok && storage.ok && aiProvider.ok;
    const status: HealthReadyPayload['status'] = !coreReady
      ? 'not_ready'
      : imageProcessor.ok
        ? 'ready'
        : 'degraded';

    return {
      status,
      checks: {
        database,
        storage,
        aiProvider,
        imageProcessor,
      },
    };
  }
}
