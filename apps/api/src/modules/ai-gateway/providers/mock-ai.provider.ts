import { Injectable } from '@nestjs/common';
import type {
  AIProvider,
  AnalysisResult,
  GenerationInput,
  GenerationResult,
  ImageEditInput,
  ImageInput,
} from '@forge/shared';

// 1x1 transparent PNG bytes so mock generation returns a valid PNG payload without external calls.
const MOCK_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

@Injectable()
export class MockAIProvider implements AIProvider {
  readonly name = 'mock';
  readonly isMock = true;

  async analyzeImage(input: ImageInput): Promise<AnalysisResult> {
    const start = Date.now();
    return {
      provider: this.name,
      model: 'mock-vision-v1',
      roomType: 'living_room',
      lightingSummary: 'Mocked ambient daylight analysis (no external AI call performed).',
      surfaces: [
        {
          surfaceType: 'floor',
          confidence: 0.92,
          description: 'Primary flat floor plane suitable for surface compositing',
          estimatedAreaRatio: 0.36,
        },
        {
          surfaceType: 'wall',
          confidence: 0.88,
          description: 'Primary vertical background wall',
          estimatedAreaRatio: 0.42,
        },
      ],
      rawMetadata: {
        mocked: true,
        inputMimeType: input.mimeType,
        inputBytes: input.bytes.byteLength,
      },
      usage: {
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: Date.now() - start,
        estimatedCostMicros: 0,
        mocked: true,
      },
    };
  }

  async generateImage(input: GenerationInput): Promise<GenerationResult> {
    const start = Date.now();
    return {
      provider: this.name,
      model: 'mock-image-v1',
      imageBytes: new Uint8Array(MOCK_PNG_BYTES),
      mimeType: 'image/png',
      disclaimerKey: 'common.disclaimers.aiApproximate',
      rawMetadata: {
        mocked: true,
        pipelineType: input.pipelineType,
        categorySlug: input.categorySlug,
        idempotencyKey: input.idempotencyKey,
      },
      usage: {
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: Date.now() - start,
        estimatedCostMicros: 0,
        mocked: true,
      },
    };
  }

  async editImage(input: ImageEditInput): Promise<GenerationResult> {
    const start = Date.now();
    return {
      provider: this.name,
      model: 'mock-edit-v1',
      imageBytes: new Uint8Array(MOCK_PNG_BYTES),
      mimeType: 'image/png',
      disclaimerKey: 'common.disclaimers.aiApproximate',
      rawMetadata: {
        mocked: true,
        pipelineType: input.pipelineType,
        categorySlug: input.categorySlug,
        idempotencyKey: input.idempotencyKey,
        hasMask: Boolean(input.maskImage),
        referenceCount: input.productReferenceImages?.length ?? 0,
      },
      usage: {
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: Date.now() - start,
        estimatedCostMicros: 0,
        mocked: true,
      },
    };
  }
}
