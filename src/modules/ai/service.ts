import {
  ERROR_CODES,
  type AIProvider,
  type AnalysisResult,
  type GenerationInput,
  type GenerationResult,
  type ImageEditInput,
  type ImageInput,
} from '@forge/shared';
import { getEnv } from '@/config/env';
import { AppError } from '@/server/security/app-error';

const MOCK_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

export class MockAIProvider implements AIProvider {
  readonly name = 'mock';
  readonly isMock = true;

  constructor(private readonly options: { simulateFailure?: boolean } = {}) {}

  private assertNotSimulatedFailure(): void {
    if (this.options.simulateFailure) {
      throw new AppError(
        ERROR_CODES.SERVICE_UNAVAILABLE,
        'Simulated mock AI failure (no external AI call performed).',
        503,
      );
    }
  }

  async analyzeImage(input: ImageInput): Promise<AnalysisResult> {
    this.assertNotSimulatedFailure();
    return {
      provider: this.name,
      model: 'mock-vision-v1',
      roomType: 'living_room',
      lightingSummary: 'Mocked ambient daylight analysis (no external AI call performed).',
      surfaces: [
        { surfaceType: 'floor', confidence: 0.92, description: 'Primary floor plane', estimatedAreaRatio: 0.36 },
        { surfaceType: 'wall', confidence: 0.88, description: 'Primary wall', estimatedAreaRatio: 0.42 },
      ],
      rawMetadata: { mocked: true, inputMimeType: input.mimeType, inputBytes: input.bytes.byteLength },
      usage: { inputTokens: 0, outputTokens: 0, latencyMs: 0, estimatedCostMicros: 0, mocked: true },
    };
  }

  async generateImage(input: GenerationInput): Promise<GenerationResult> {
    this.assertNotSimulatedFailure();
    return {
      provider: this.name,
      model: 'mock-image-v1',
      imageBytes: new Uint8Array(MOCK_PNG_BYTES),
      mimeType: 'image/png',
      disclaimerKey: 'common.disclaimers.aiApproximate',
      rawMetadata: { mocked: true, pipelineType: input.pipelineType, categorySlug: input.categorySlug },
      usage: { inputTokens: 0, outputTokens: 0, latencyMs: 0, estimatedCostMicros: 0, mocked: true },
    };
  }

  async editImage(input: ImageEditInput): Promise<GenerationResult> {
    this.assertNotSimulatedFailure();
    return {
      provider: this.name,
      model: 'mock-edit-v1',
      imageBytes: new Uint8Array(MOCK_PNG_BYTES),
      mimeType: 'image/png',
      disclaimerKey: 'common.disclaimers.aiApproximate',
      rawMetadata: { mocked: true, pipelineType: input.pipelineType, categorySlug: input.categorySlug },
      usage: { inputTokens: 0, outputTokens: 0, latencyMs: 0, estimatedCostMicros: 0, mocked: true },
    };
  }
}

export class GeminiAIProvider implements AIProvider {
  readonly name = 'gemini';
  readonly isMock = false;

  constructor(private readonly options: { enabled: boolean; apiKey?: string }) {}

  private assertEnabled(): void {
    if (!this.options.enabled || !this.options.apiKey) {
      throw new AppError(
        ERROR_CODES.AI_PROVIDER_DISABLED,
        'Gemini provider is disabled. Keep AI_DEFAULT_PROVIDER=mock until paid API access is authorized.',
        503,
      );
    }
  }

  async analyzeImage(_input: ImageInput): Promise<AnalysisResult> {
    this.assertEnabled();
    throw new AppError(ERROR_CODES.SERVICE_UNAVAILABLE, 'Gemini live integration is not enabled.', 501);
  }

  async generateImage(_input: GenerationInput): Promise<GenerationResult> {
    this.assertEnabled();
    throw new AppError(ERROR_CODES.SERVICE_UNAVAILABLE, 'Gemini live integration is not enabled.', 501);
  }

  async editImage(_input: ImageEditInput): Promise<GenerationResult> {
    this.assertEnabled();
    throw new AppError(ERROR_CODES.SERVICE_UNAVAILABLE, 'Gemini live integration is not enabled.', 501);
  }
}

export class AiGateway {
  private readonly providers = new Map<string, AIProvider>();

  constructor(
    providers: AIProvider[],
    private readonly defaultProviderName: string,
    private readonly aiEnabled: boolean,
  ) {
    for (const p of providers) this.providers.set(p.name, p);
  }

  isAiEnabled(): boolean {
    return this.aiEnabled;
  }

  private assertAiEnabled(): void {
    if (!this.aiEnabled) {
      throw new AppError(
        ERROR_CODES.AI_FEATURE_DISABLED,
        'AI features are currently disabled. Core non-AI workflows remain available.',
        503,
      );
    }
  }

  getProvider(name?: string): AIProvider {
    this.assertAiEnabled();
    const key = name ?? this.defaultProviderName;
    const provider = this.providers.get(key);
    if (!provider) {
      throw new AppError(ERROR_CODES.AI_PROVIDER_DISABLED, `AI provider "${key}" is not registered`, 503);
    }
    return provider;
  }

  analyzeImage(input: ImageInput, name?: string): Promise<AnalysisResult> {
    this.assertAiEnabled();
    return this.getProvider(name).analyzeImage(input);
  }

  generateImage(input: GenerationInput, name?: string): Promise<GenerationResult> {
    this.assertAiEnabled();
    return this.getProvider(name).generateImage(input);
  }

  editImage(input: ImageEditInput, name?: string): Promise<GenerationResult> {
    this.assertAiEnabled();
    return this.getProvider(name).editImage(input);
  }

  checkHealth() {
    const provider = this.providers.get(this.defaultProviderName);
    return {
      ok: Boolean(provider),
      provider: this.defaultProviderName,
      isMock: provider ? provider.isMock : true,
      enabled: this.aiEnabled,
    };
  }
}

export function getAiGateway(): AiGateway {
  const env = getEnv();
  return new AiGateway(
    [
      new MockAIProvider(),
      new GeminiAIProvider({
        enabled: env.AI_ENABLED && env.AI_DEFAULT_PROVIDER === 'gemini',
        apiKey: env.GEMINI_API_KEY,
      }),
    ],
    env.AI_DEFAULT_PROVIDER,
    env.AI_ENABLED,
  );
}
