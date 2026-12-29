import { ERROR_CODES, type AllowedImageMimeType } from '@forge/shared';
import { AppError } from './app-error';

export function detectImageMimeType(bytes: Uint8Array): AllowedImageMimeType | null {
  if (bytes.byteLength < 12) {
    return null;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateUploadedImage(
  buffer: Uint8Array | undefined,
  maxBytes: number,
): { bytes: Uint8Array; mimeType: AllowedImageMimeType } {
  if (!buffer || buffer.byteLength === 0) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, 'Image file is required', 400);
  }
  if (buffer.byteLength > maxBytes) {
    throw new AppError(
      ERROR_CODES.UPLOAD_TOO_LARGE,
      'Uploaded image exceeds maximum allowed size',
      413,
    );
  }
  const detectedMime = detectImageMimeType(buffer);
  if (!detectedMime) {
    throw new AppError(
      ERROR_CODES.UPLOAD_INVALID_TYPE,
      'Only valid JPEG, PNG, and WebP image files are accepted',
      400,
    );
  }
  return { bytes: buffer, mimeType: detectedMime };
}
