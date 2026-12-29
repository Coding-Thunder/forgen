import type { ErrorCode, PipelineType } from './constants';

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: {
    requestId: string;
    timestamp: string;
    pagination?: CursorPaginationMeta;
  };
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
  meta: {
    requestId: string;
    timestamp: string;
  };
}

export interface CursorPaginationMeta {
  limit: number;
  nextCursor: string | null;
  hasMore: boolean;
}

export interface ImageInput {
  bytes: Uint8Array;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  width?: number;
  height?: number;
  label?: string;
}

export interface SurfaceDetection {
  surfaceType: string;
  confidence: number;
  description: string;
  estimatedAreaRatio?: number;
}

export interface AnalysisResult {
  provider: string;
  model: string;
  roomType: string;
  lightingSummary: string;
  surfaces: SurfaceDetection[];
  rawMetadata?: Record<string, unknown>;
  usage: AIUsageMetrics;
}

export interface GenerationInput {
  prompt: string;
  negativePrompt?: string;
  referenceImages?: ImageInput[];
  pipelineType: PipelineType;
  categorySlug: string;
  aspectRatio?: string;
  idempotencyKey: string;
}

export interface ImageEditInput {
  baseImage: ImageInput;
  maskImage?: ImageInput;
  productReferenceImages?: ImageInput[];
  prompt: string;
  pipelineType: PipelineType;
  categorySlug: string;
  idempotencyKey: string;
}

export interface AIUsageMetrics {
  inputTokens?: number;
  outputTokens?: number;
  latencyMs: number;
  estimatedCostMicros: number;
  mocked: boolean;
}

export interface GenerationResult {
  provider: string;
  model: string;
  imageBytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  disclaimerKey: string;
  usage: AIUsageMetrics;
  rawMetadata?: Record<string, unknown>;
}

export interface AIProvider {
  readonly name: string;
  readonly isMock: boolean;
  analyzeImage(input: ImageInput): Promise<AnalysisResult>;
  generateImage(input: GenerationInput): Promise<GenerationResult>;
  editImage(input: ImageEditInput): Promise<GenerationResult>;
}

export interface StoragePutInput {
  tenantId: string;
  category: 'products' | 'rooms' | 'visualizations' | 'branding';
  filenameHint: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  bytes: Uint8Array;
}

export interface StorageObjectMeta {
  key: string;
  tenantId: string;
  mimeType: string;
  bytes: number;
  checksumSha256: string;
}

export interface StorageReadResult {
  meta: StorageObjectMeta;
  bytes: Uint8Array;
}

export interface StorageProvider {
  readonly driver: 'local' | 'gridfs';
  putObject(input: StoragePutInput): Promise<StorageObjectMeta>;
  getObject(tenantId: string, key: string): Promise<StorageReadResult>;
  deleteObject(tenantId: string, key: string): Promise<void>;
  checkHealth(): Promise<{ ok: boolean; driver: string; details?: string }>;
}

export interface AuthUserSummary {
  id: string;
  email: string;
  name: string;
  isPlatformAdmin: boolean;
  scope: 'TENANT' | 'ADMIN';
  tenantId?: string | null;
}

export interface HealthLivePayload {
  status: 'ok';
  service: string;
  version: string;
  uptimeSeconds: number;
}

export interface HealthReadyPayload {
  status: 'ready' | 'degraded' | 'not_ready';
  checks: {
    database: { ok: boolean; state: string };
    storage: { ok: boolean; driver: string; details?: string };
    aiProvider: { ok: boolean; provider: string; isMock: boolean; enabled: boolean };
    imageProcessor: { ok: boolean; reachable: boolean; mode: string };
  };
}
