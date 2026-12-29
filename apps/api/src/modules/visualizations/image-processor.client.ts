import { HttpStatus, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@forge/shared';
import { AppError } from '../../common/app.error';
import { EnvService } from '../../config/env.service';

export interface CompositeSurfaceInput {
  roomBytes: Uint8Array;
  productBytes: Uint8Array;
  targetSurface: 'floor' | 'wall';
  repeatScale?: number;
  blendStrength?: number;
}

export interface CompositeSurfaceOutput {
  imageBytes: Uint8Array;
  mimeType: 'image/png';
  metadata: Record<string, unknown>;
}

@Injectable()
export class ImageProcessorClient {
  constructor(private readonly env: EnvService) {}

  async compositeSurface(input: CompositeSurfaceInput): Promise<CompositeSurfaceOutput> {
    const url = `${this.env.all.IMAGE_PROCESSOR_URL}/internal/composite-surface`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.env.all.IMAGE_PROCESSOR_INTERNAL_TOKEN) {
      headers['x-internal-token'] = this.env.all.IMAGE_PROCESSOR_INTERNAL_TOKEN;
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(this.env.all.IMAGE_PROCESSOR_TIMEOUT_MS),
        body: JSON.stringify({
          roomImageBase64: Buffer.from(input.roomBytes).toString('base64'),
          productImageBase64: Buffer.from(input.productBytes).toString('base64'),
          targetSurface: input.targetSurface,
          repeatScale: input.repeatScale ?? 4,
          blendStrength: input.blendStrength ?? 0.88,
        }),
      });
    } catch {
      throw new AppError(
        ERROR_CODES.SERVICE_UNAVAILABLE,
        'Internal image processor is unreachable',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (!response.ok) {
      throw new AppError(
        ERROR_CODES.SERVICE_UNAVAILABLE,
        `Image processor failed with status ${response.status}`,
        HttpStatus.BAD_GATEWAY,
      );
    }

    const body = (await response.json()) as {
      imageBase64: string;
      mimeType: 'image/png';
      metadata?: Record<string, unknown>;
    };

    return {
      imageBytes: new Uint8Array(Buffer.from(body.imageBase64, 'base64')),
      mimeType: body.mimeType ?? 'image/png',
      metadata: body.metadata ?? {},
    };
  }
}
