import sharp from 'sharp';

const MAX_PROCESSING_DIM = 1600;
const MAX_DECODED_PIXELS = 25_000_000;

type Point = [number, number];
type Mat3 = [
  number, number, number,
  number, number, number,
  number, number, number,
];

function solveLinear8(A: number[][], b: number[]): number[] {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]!]);

  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(M[row]![col]!) > Math.abs(M[pivot]![col]!)) {
        pivot = row;
      }
    }
    const tmp = M[col]!;
    M[col] = M[pivot]!;
    M[pivot] = tmp;

    const diag = M[col]![col]!;
    if (Math.abs(diag) < 1e-12) {
      throw new Error('Degenerate perspective transform');
    }
    for (let j = col; j <= n; j += 1) {
      M[col]![j] = M[col]![j]! / diag;
    }
    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = M[row]![col]!;
      for (let j = col; j <= n; j += 1) {
        M[row]![j] = M[row]![j]! - factor * M[col]![j]!;
      }
    }
  }
  return M.map((row) => row[n]!);
}

/**
 * Computes exact inverse 3x3 homography mapping destination (room) pixels
 * back to source (tiled product) coordinates.
 */
function computeInverseHomography(src: [Point, Point, Point, Point], dst: [Point, Point, Point, Point]): Mat3 {
  // Map dst -> src directly so per-pixel sampling needs no extra matrix invert.
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const [dx, dy] = dst[i]!;
    const [sx, sy] = src[i]!;
    A.push([dx, dy, 1, 0, 0, 0, -dx * sx, -dy * sx]);
    b.push(sx);
    A.push([0, 0, 0, dx, dy, 1, -dx * sy, -dy * sy]);
    b.push(sy);
  }
  const h = solveLinear8(A, b);
  return [h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, h[6]!, h[7]!, 1];
}

function pointInConvexQuad(px: number, py: number, quad: [Point, Point, Point, Point]): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i += 1) {
    const [x1, y1] = quad[i]!;
    const [x2, y2] = quad[(i + 1) % 4]!;
    const cross = (x2 - x1) * (py - y1) - (y2 - y1) * (px - x1);
    if (Math.abs(cross) > 1e-6) {
      const s = cross > 0 ? 1 : -1;
      if (sign === 0) sign = s;
      else if (sign !== s) return false;
    }
  }
  return true;
}

function sampleBilinearRgb(
  buf: Uint8Array,
  w: number,
  h: number,
  fx: number,
  fy: number,
): [number, number, number] {
  // Mirror-reflect coordinates matching OpenCV BORDER_REFLECT_101.
  const reflect = (v: number, limit: number) => {
    if (limit <= 1) return 0;
    let m = v % (2 * (limit - 1));
    if (m < 0) m += 2 * (limit - 1);
    return m >= limit ? 2 * (limit - 1) - m : m;
  };
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const dx = fx - x0;
  const dy = fy - y0;

  const rx0 = reflect(x0, w);
  const rx1 = reflect(x0 + 1, w);
  const ry0 = reflect(y0, h);
  const ry1 = reflect(y0 + 1, h);

  const i00 = (ry0 * w + rx0) * 3;
  const i10 = (ry0 * w + rx1) * 3;
  const i01 = (ry1 * w + rx0) * 3;
  const i11 = (ry1 * w + rx1) * 3;

  const w00 = (1 - dx) * (1 - dy);
  const w10 = dx * (1 - dy);
  const w01 = (1 - dx) * dy;
  const w11 = dx * dy;

  return [
    buf[i00]! * w00 + buf[i10]! * w10 + buf[i01]! * w01 + buf[i11]! * w11,
    buf[i00 + 1]! * w00 + buf[i10 + 1]! * w10 + buf[i01 + 1]! * w01 + buf[i11 + 1]! * w11,
    buf[i00 + 2]! * w00 + buf[i10 + 2]! * w10 + buf[i01 + 2]! * w01 + buf[i11 + 2]! * w11,
  ];
}

async function decodeBoundedRgb(bytes: Uint8Array, maxDim: number) {
  const meta = await sharp(bytes, { limitInputPixels: MAX_DECODED_PIXELS }).metadata();
  const minEdge = Math.min(meta.width ?? 0, meta.height ?? 0);
  const pipeline = sharp(bytes, { limitInputPixels: MAX_DECODED_PIXELS }).rotate();
  if (minEdge > 0 && minEdge < 16) {
    // Prevent degenerate 0-area homography quads on tiny test/thumbnail uploads.
    pipeline.resize({ width: Math.max(meta.width ?? 64, 64), height: Math.max(meta.height ?? 64, 64), fit: 'fill' });
  } else {
    pipeline.resize({ width: maxDim, height: maxDim, fit: 'inside', withoutEnlargement: true });
  }
  const { data, info } = await pipeline
    .removeAlpha()
    .toColorspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });

  return { data: new Uint8Array(data), width: info.width, height: info.height };
}

export interface SurfaceCompositeInput {
  roomBytes: Uint8Array;
  productBytes: Uint8Array;
  targetSurface?: 'floor' | 'wall';
  repeatScale?: number;
  blendStrength?: number;
}

export interface SurfaceCompositeOutput {
  imageBytes: Uint8Array;
  mimeType: 'image/png';
  metadata: Record<string, unknown>;
}

/**
 * Pure Node.js surface-compositing pipeline using Sharp + exact 3x3 projective
 * homography warp, tiled texture mapping, feathered Gaussian mask, and
 * room-luminance lighting preservation. Replaces the separate FastAPI/OpenCV service.
 */
export async function compositeSurfaceSharp(
  input: SurfaceCompositeInput,
): Promise<SurfaceCompositeOutput> {
  const targetSurface = input.targetSurface === 'wall' ? 'wall' : 'floor';
  const repeats = Math.max(1, Math.min(Math.round(input.repeatScale ?? 4), 12));
  const strength = Math.max(0.1, Math.min(input.blendStrength ?? 0.88, 1.0));

  const room = await decodeBoundedRgb(input.roomBytes, MAX_PROCESSING_DIM);
  const w = room.width;
  const h = room.height;

  const tileW = Math.max(16, Math.floor(w / repeats));
  const tileH = Math.max(16, Math.floor(h / repeats));
  const productTile = await sharp(input.productBytes, { limitInputPixels: MAX_DECODED_PIXELS })
    .rotate()
    .resize(tileW, tileH, { fit: 'cover' })
    .removeAlpha()
    .toColorspace('srgb')
    .raw()
    .toBuffer();

  // Tile texture seamlessly across a plane matching room dimensions.
  const tiled = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y += 1) {
    const ty = y % tileH;
    for (let x = 0; x < w; x += 1) {
      const tx = x % tileW;
      const srcIdx = (ty * tileW + tx) * 3;
      const dstIdx = (y * w + x) * 3;
      tiled[dstIdx] = productTile[srcIdx]!;
      tiled[dstIdx + 1] = productTile[srcIdx + 1]!;
      tiled[dstIdx + 2] = productTile[srcIdx + 2]!;
    }
  }

  const srcQuad: [Point, Point, Point, Point] = [
    [0, 0],
    [w - 1, 0],
    [w - 1, h - 1],
    [0, h - 1],
  ];

  const dstQuad: [Point, Point, Point, Point] =
    targetSurface === 'wall'
      ? [
          [w * 0.08, h * 0.08],
          [w * 0.92, h * 0.08],
          [w * 0.92, h * 0.62],
          [w * 0.08, h * 0.62],
        ]
      : [
          [w * 0.16, h * 0.56],
          [w * 0.84, h * 0.56],
          [w * 1.04, h * 1.0],
          [-w * 0.04, h * 1.0],
        ];

  const invH = computeInverseHomography(srcQuad, dstQuad);

  // Build hard mask then feather via sharp Gaussian blur.
  const hardMask = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      hardMask[y * w + x] = pointInConvexQuad(x, y, dstQuad) ? 255 : 0;
    }
  }

  const sigma = Math.max(1.2, Math.min(w, h) / 140);
  const featheredMask = new Uint8Array(
    await sharp(hardMask, { raw: { width: w, height: h, channels: 1 } })
      .toColorspace('b-w')
      .blur(sigma)
      .raw()
      .toBuffer(),
  );

  // Compute mean room luminance inside mask to preserve shadows/highlights.
  let lumaSum = 0;
  let lumaCount = 0;
  const roomLuma = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    const r = room.data[i * 3]!;
    const g = room.data[i * 3 + 1]!;
    const b = room.data[i * 3 + 2]!;
    const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    roomLuma[i] = l;
    if (featheredMask[i]! > 51) {
      lumaSum += l;
      lumaCount += 1;
    }
  }
  const meanLuma = Math.max(lumaCount > 0 ? lumaSum / lumaCount : 0.5, 0.15);

  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = y * w + x;
      const pIdx = idx * 3;
      const maskVal = featheredMask[idx]! / 255;

      if (maskVal <= 0.004) {
        out[pIdx] = room.data[pIdx]!;
        out[pIdx + 1] = room.data[pIdx + 1]!;
        out[pIdx + 2] = room.data[pIdx + 2]!;
        continue;
      }

      const denom = invH[6] * x + invH[7] * y + invH[8];
      const sx = (invH[0] * x + invH[1] * y + invH[2]) / denom;
      const sy = (invH[3] * x + invH[4] * y + invH[5]) / denom;
      const [wr, wg, wb] = sampleBilinearRgb(tiled, w, h, sx, sy);

      const gain = Math.max(0.55, Math.min(1.28, roomLuma[idx]! / meanLuma));
      const alpha = maskVal * strength;
      const invAlpha = 1 - alpha;

      out[pIdx] = Math.max(0, Math.min(255, Math.round(wr * gain * alpha + room.data[pIdx]! * invAlpha)));
      out[pIdx + 1] = Math.max(0, Math.min(255, Math.round(wg * gain * alpha + room.data[pIdx + 1]! * invAlpha)));
      out[pIdx + 2] = Math.max(0, Math.min(255, Math.round(wb * gain * alpha + room.data[pIdx + 2]! * invAlpha)));
    }
  }

  const pngBytes = await sharp(out, { raw: { width: w, height: h, channels: 3 } })
    .png({ compressionLevel: 7 })
    .toBuffer();

  return {
    imageBytes: new Uint8Array(pngBytes),
    mimeType: 'image/png',
    metadata: {
      pipeline: 'surface_composite_sharp_v1',
      targetSurface,
      width: w,
      height: h,
      repeatScale: repeats,
      blendStrength: Number(strength.toFixed(2)),
      approximate: true,
    },
  };
}
