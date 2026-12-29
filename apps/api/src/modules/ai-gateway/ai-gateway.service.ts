import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  type AIProvider,
  type AnalysisResult,
  type GenerationInput,
  type GenerationResult,
  type ImageEditInput,
  type ImageInput,
} from '@forge/shared';
import { AppError } from '../../common/app.error';

@Injectable()
export class AiGatewayService {
  private readonly providers = new Map<string, AIProvider>();

  constructor(
    providers: AIProvider[],
    private readonly defaultProviderName: string,
    private readonly aiEnabled = false,
  ) {
    for (const provider of providers) {
      this.providers.set(provider.name, provider);
    }
  }

  private assertAiEnabled(): void {
    if (!this.aiEnabled) {
      throw new AppError(
        ERROR_CODES.AI_FEATURE_DISABLED,
        'AI features are currently disabled. Core non-AI workflows remain available.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  isAiEnabled(): boolean {
    return this.aiEnabled;
  }

  getActiveProviderName(): string {
    return this.defaultProviderName;
  }

  isActiveProviderMock(): boolean {
    const provider = this.providers.get(this.defaultProviderName);
    return provider ? provider.isMock : true;
  }

  getProvider(name?: string): AIProvider {
    this.assertAiEnabled();
    const key = name ?? this.defaultProviderName;
    const provider = this.providers.get(key);
    if (!provider) {
      throw new AppError(
        ERROR_CODES.AI_PROVIDER_DISABLED,
        `Requested AI provider "${key}" is not registered`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return provider;
  }

  analyzeImage(input: ImageInput, providerName?: string): Promise<AnalysisResult> {
    this.assertAiEnabled();
    return this.getProvider(providerName).analyzeImage(input);
  }

  generateImage(input: GenerationInput, providerName?: string): Promise<GenerationResult> {
    this.assertAiEnabled();
    return this.getProvider(providerName).generateImage(input);
  }

  editImage(input: ImageEditInput, providerName?: string): Promise<GenerationResult> {
    this.assertAiEnabled();
    return this.getProvider(providerName).editImage(input);
  }

  checkHealth(): { ok: boolean; provider: string; isMock: boolean; enabled: boolean } {
    const provider = this.providers.get(this.defaultProviderName);
    return {
      ok: Boolean(provider),
      provider: this.defaultProviderName,
      isMock: provider ? provider.isMock : true,
      enabled: this.aiEnabled,
    };
  }
}
