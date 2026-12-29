import { Module } from '@nestjs/common';
import { EnvService } from '../../config/env.service';
import { AiGatewayService } from './ai-gateway.service';
import { GeminiAIProvider } from './providers/gemini-ai.provider';
import { MockAIProvider } from './providers/mock-ai.provider';

@Module({
  providers: [
    MockAIProvider,
    {
      provide: GeminiAIProvider,
      inject: [EnvService],
      useFactory: (env: EnvService) =>
        new GeminiAIProvider({
          enabled: env.all.AI_ENABLED && env.all.AI_DEFAULT_PROVIDER === 'gemini',
          apiKey: env.all.GEMINI_API_KEY,
          visionModel: env.all.GEMINI_MODEL_VISION,
          imageModel: env.all.GEMINI_MODEL_IMAGE,
          timeoutMs: env.all.AI_REQUEST_TIMEOUT_MS,
        }),
    },
    {
      provide: AiGatewayService,
      inject: [EnvService, MockAIProvider, GeminiAIProvider],
      useFactory: (
        env: EnvService,
        mockProvider: MockAIProvider,
        geminiProvider: GeminiAIProvider,
      ) =>
        new AiGatewayService(
          [mockProvider, geminiProvider],
          env.all.AI_DEFAULT_PROVIDER,
          env.all.AI_ENABLED,
        ),
    },
  ],
  exports: [AiGatewayService],
})
export class AiGatewayModule {}
