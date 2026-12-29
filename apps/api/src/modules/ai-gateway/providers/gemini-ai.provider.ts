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
import { AppError } from '../../../common/app.error';

export interface GeminiProviderOptions {
  enabled: boolean;
  apiKey?: string;
  visionModel: string;
  imageModel: string;
  timeoutMs: number;
}

/**
 * Gemini adapter skeleton for Phase 2.
 * Live outbound calls are strictly gated behind explicit authorization
 * (AI_DEFAULT_PROVIDER=gemini AND GEMINI_API_KEY configured) and will be
 * implemented & verified in Phase 5.
 */
@Injectable()
export class GeminiAIProvider implements AIProvider {
  readonly name = 'gemini';
  readonly isMock = false;

  constructor(private readonly options: GeminiProviderOptions) {}

  private assertEnabled(): void {
    if (!this.options.enabled || !this.options.apiKey) {
      throw new AppError(
        ERROR_CODES.AI_PROVIDER_DISABLED,
        'Gemini provider is disabled. Keep AI_DEFAULT_PROVIDER=mock until paid API access is authorized.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  async analyzeImage(_input: ImageInput): Promise<AnalysisResult> {
    this.assertEnabled();
    throw new AppError(
      ERROR_CODES.SERVICE_UNAVAILABLE,
      'Gemini live integration is scheduled for Phase 5.',
      HttpStatus.NOT_IMPLEMENTED,
    );
  }

  async generateImage(_input: GenerationInput): Promise<GenerationResult> {
    this.assertEnabled();
    throw new AppError(
      ERROR_CODES.SERVICE_UNAVAILABLE,
      'Gemini live integration is scheduled for Phase 5.',
      HttpStatus.NOT_IMPLEMENTED,
    );
  }

  async editImage(_input: ImageEditInput): Promise<GenerationResult> {
    this.assertEnabled();
    throw new AppError(
      ERROR_CODES.SERVICE_UNAVAILABLE,
      'Gemini live integration is scheduled for Phase 5.',
      HttpStatus.NOT_IMPLEMENTED,
    );
  }
}
