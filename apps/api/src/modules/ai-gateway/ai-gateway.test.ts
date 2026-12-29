import assert from 'node:assert/strict';
import test from 'node:test';
import { PIPELINE_TYPES } from '@forge/shared';
import { AiGatewayService } from './ai-gateway.service';
import { GeminiAIProvider } from './providers/gemini-ai.provider';
import { MockAIProvider } from './providers/mock-ai.provider';

test('MockAIProvider returns deterministic zero-cost mocked analysis and generation', async () => {
  const mock = new MockAIProvider();
  const gemini = new GeminiAIProvider({
    enabled: false,
    visionModel: 'gemini-2.5-flash',
    imageModel: 'gemini-2.5-flash-image',
    timeoutMs: 10000,
  });
  const gateway = new AiGatewayService([mock, gemini], 'mock', true);

  assert.equal(gateway.getActiveProviderName(), 'mock');
  assert.equal(gateway.isActiveProviderMock(), true);

  const analysis = await gateway.analyzeImage({
    bytes: new Uint8Array([1, 2, 3]),
    mimeType: 'image/png',
  });
  assert.equal(analysis.provider, 'mock');
  assert.equal(analysis.usage.mocked, true);
  assert.equal(analysis.usage.estimatedCostMicros, 0);
  assert.ok(analysis.surfaces.length > 0);

  const generated = await gateway.generateImage({
    prompt: 'Apply matte tile to living room floor',
    pipelineType: PIPELINE_TYPES.SURFACE_COMPOSITE,
    categorySlug: 'tiles',
    idempotencyKey: 'idem-test-1',
  });
  assert.equal(generated.provider, 'mock');
  assert.equal(generated.usage.mocked, true);
  assert.ok(generated.imageBytes.byteLength > 0);
});

test('GeminiAIProvider refuses calls when disabled (prevents silent paid API usage)', async () => {
  const gemini = new GeminiAIProvider({
    enabled: false,
    apiKey: undefined,
    visionModel: 'gemini-2.5-flash',
    imageModel: 'gemini-2.5-flash-image',
    timeoutMs: 10000,
  });

  await assert.rejects(
    () =>
      gemini.generateImage({
        prompt: 'test',
        pipelineType: PIPELINE_TYPES.FULL_REDESIGN,
        categorySlug: 'complete-interior-redesign',
        idempotencyKey: 'idem-test-2',
      }),
    /Gemini provider is disabled/,
  );
});

test('AiGatewayService hard gate returns AI_FEATURE_DISABLED when AI_ENABLED=false', () => {
  const gateway = new AiGatewayService([new MockAIProvider()], 'mock', false);
  assert.equal(gateway.isAiEnabled(), false);
  assert.throws(
    () => gateway.getProvider(),
    (err: unknown) =>
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: string }).code === 'AI_FEATURE_DISABLED',
  );
  assert.throws(
    () => gateway.analyzeImage({ bytes: new Uint8Array([1]), mimeType: 'image/png' }),
    /AI features are currently disabled/,
  );
  assert.throws(
    () =>
      gateway.generateImage({
        prompt: 'test',
        pipelineType: PIPELINE_TYPES.FULL_REDESIGN,
        categorySlug: 'complete-interior-redesign',
        idempotencyKey: 'idem-disabled-1',
      }),
    /AI features are currently disabled/,
  );
});

test('AiGatewayService rejects unregistered providers', () => {
  const gateway = new AiGatewayService([new MockAIProvider()], 'mock', true);
  assert.throws(() => gateway.getProvider('unknown'), /not registered/);
});
