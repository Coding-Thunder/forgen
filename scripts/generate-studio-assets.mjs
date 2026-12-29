import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const OUT_DIR = path.resolve('public/images');

// Deterministic PRNG + smooth 2D value noise / fBM for realistic architectural textures.
function makeNoise(seed) {
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const grid = new Float32Array(256 * 256);
  for (let i = 0; i < grid.length; i += 1) grid[i] = rand();
  const sample = (x, y) => {
    const xi = ((Math.floor(x) % 256) + 256) % 256;
    const yi = ((Math.floor(y) % 256) + 256) % 256;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x1 = (xi + 1) & 255;
    const y1 = (yi + 1) & 255;
    const a = grid[yi * 256 + xi];
    const b = grid[yi * 256 + x1];
    const c = grid[y1 * 256 + xi];
    const d = grid[y1 * 256 + x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y, octaves = 5) => {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i += 1) {
      val += sample(x * freq, y * freq) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.02;
    }
    return val / norm;
  };
  return { fbm, rand };
}

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));

async function savePng(buf, w, h, filename) {
  await sharp(buf, { raw: { width: w, height: h, channels: 3 } })
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(path.join(OUT_DIR, filename));
}

async function generateCalacatta(size = 512) {
  const { fbm } = makeNoise(101);
  const buf = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const nx = x / size;
      const ny = y / size;
      const warp = fbm(nx * 4.5, ny * 4.5, 5);
      const fine = fbm(nx * 16 + 7, ny * 16 + 3, 4);
      const vein1 = Math.pow(1 - Math.abs(Math.sin((nx * 3.1 + ny * 1.9 + warp * 2.1) * Math.PI)), 10);
      const vein2 = Math.pow(1 - Math.abs(Math.sin((nx * 1.7 - ny * 2.6 + warp * 2.8 + 0.9) * Math.PI)), 14);
      const base = 240 - fine * 14 - vein1 * 68 - vein2 * 40;
      const warm = vein1 * 18 + vein2 * 10;
      const i = (y * size + x) * 3;
      buf[i] = clamp(base + 3 + warm * 0.25);
      buf[i + 1] = clamp(base - warm * 0.35);
      buf[i + 2] = clamp(base - 4 - warm * 0.55);
    }
  }
  await savePng(buf, size, size, 'swatch-calacatta.jpg');
}

async function generateTerracotta(size = 512) {
  const { fbm, rand } = makeNoise(202);
  const buf = new Uint8Array(size * size * 3);
  const cells = 4;
  const tilePx = size / cells;
  const tileShift = Array.from({ length: cells * cells }, () => (rand() - 0.5) * 20);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const cx = Math.floor(x / tilePx);
      const cy = Math.floor(y / tilePx);
      const lx = x % tilePx;
      const ly = y % tilePx;
      const grout = lx < 3 || ly < 3 || lx >= tilePx - 2 || ly >= tilePx - 2;
      const i = (y * size + x) * 3;
      if (grout) {
        const gn = fbm(x * 0.08, y * 0.08, 3);
        const g = 188 + (gn - 0.5) * 26;
        buf[i] = clamp(g + 4);
        buf[i + 1] = clamp(g);
        buf[i + 2] = clamp(g - 8);
      } else {
        const edge = Math.min(lx - 3, ly - 3, tilePx - 3 - lx, tilePx - 3 - ly);
        const bevel = Math.min(1, edge / 6) * 0.08 + 0.92;
        const grain = fbm(x * 0.035 + cx * 13, y * 0.035 + cy * 19, 5);
        const shift = tileShift[cy * cells + cx];
        buf[i] = clamp((176 + shift + (grain - 0.5) * 32) * bevel);
        buf[i + 1] = clamp((104 + shift * 0.65 + (grain - 0.5) * 24) * bevel);
        buf[i + 2] = clamp((76 + shift * 0.45 + (grain - 0.5) * 18) * bevel);
      }
    }
  }
  await savePng(buf, size, size, 'swatch-terracotta.jpg');
}

async function generateOak(size = 512) {
  const { fbm, rand } = makeNoise(303);
  const buf = new Uint8Array(size * size * 3);
  const plankRows = 8;
  const plankH = size / plankRows;
  const rowShift = Array.from({ length: plankRows }, () => (rand() - 0.5) * 22);
  const rowOffset = Array.from({ length: plankRows }, () => Math.floor(rand() * size));
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const rIdx = Math.floor(y / plankH);
      const ly = y % plankH;
      const ox = (x + rowOffset[rIdx]) % size;
      const seam = ly < 1.5 || ox < 1.5;
      const i = (y * size + x) * 3;
      if (seam) {
        buf[i] = 74;
        buf[i + 1] = 56;
        buf[i + 2] = 40;
      } else {
        const w = fbm(ox * 0.012 + rIdx * 11, ly * 0.14 + rIdx * 5, 5);
        const rings = Math.sin(ly * 0.38 + w * 14) * 0.5 + 0.5;
        const streak = fbm(ox * 0.06, ly * 0.8 + rIdx * 3, 3);
        const tone = rowShift[rIdx] + (rings - 0.5) * 26 + (streak - 0.5) * 16;
        buf[i] = clamp(166 + tone);
        buf[i + 1] = clamp(132 + tone * 0.82);
        buf[i + 2] = clamp(96 + tone * 0.62);
      }
    }
  }
  await savePng(buf, size, size, 'swatch-oak.jpg');
}

async function generateTravertine(size = 512) {
  const { fbm } = makeNoise(404);
  const buf = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const strata = fbm(x * 0.008, y * 0.055, 5);
      const pores = fbm(x * 0.16, y * 0.25, 3);
      const pit = pores < 0.26 ? (0.26 - pores) * 110 : 0;
      const v = 218 + (strata - 0.5) * 38 - pit;
      const i = (y * size + x) * 3;
      buf[i] = clamp(v + 8);
      buf[i + 1] = clamp(v);
      buf[i + 2] = clamp(v - 16);
    }
  }
  await savePng(buf, size, size, 'swatch-travertine.jpg');
}

async function generateLimewash(size = 512) {
  const { fbm } = makeNoise(505);
  const buf = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const wash = fbm(x * 0.01, y * 0.012, 6);
      const brush = fbm(x * 0.045, y * 0.02, 4);
      const v = (wash * 0.72 + brush * 0.28 - 0.5) * 44;
      const i = (y * size + x) * 3;
      buf[i] = clamp(150 + v * 0.9);
      buf[i + 1] = clamp(157 + v * 0.95);
      buf[i + 2] = clamp(142 + v * 0.85);
    }
  }
  await savePng(buf, size, size, 'swatch-limewash.jpg');
}

async function generateGranite(size = 512) {
  const { fbm, rand } = makeNoise(606);
  const buf = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const base = fbm(x * 0.04, y * 0.04, 4);
      const fleck = rand();
      let r = 68 + (base - 0.5) * 30;
      let g = 68 + (base - 0.5) * 28;
      let b = 72 + (base - 0.5) * 26;
      if (fleck > 0.94) { r = 198; g = 194; b = 186; }
      else if (fleck > 0.86) { r = 132; g = 126; b = 118; }
      else if (fleck < 0.14) { r = 34; g = 34; b = 38; }
      const i = (y * size + x) * 3;
      buf[i] = clamp(r);
      buf[i + 1] = clamp(g);
      buf[i + 2] = clamp(b);
    }
  }
  await savePng(buf, size, size, 'swatch-granite.jpg');
}

async function generateArchitecturalRoom() {
  const w = 1280;
  const h = 800;
  // Architectural minimalist gallery room whose floor/wall seams align with the
  // default surface-composite quads (floor: 0.16..0.84 at y=0.56 to -0.04..1.04 at y=1.0;
  // wall: 0.08..0.92, y=0.08..0.62) so perspective demos read cleanly.
  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <linearGradient id="wallGrad" x1="0" y1="0" x2="1" y2="0.8">
        <stop offset="0%" stop-color="#f2ede4"/>
        <stop offset="55%" stop-color="#e7dfd3"/>
        <stop offset="100%" stop-color="#d6ccbe"/>
      </linearGradient>
      <linearGradient id="leftWall" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#d8cfc1"/>
        <stop offset="100%" stop-color="#eae2d6"/>
      </linearGradient>
      <linearGradient id="rightWall" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#dad0c2"/>
        <stop offset="100%" stop-color="#bfb3a1"/>
      </linearGradient>
      <linearGradient id="ceilGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f8f5ef"/>
        <stop offset="100%" stop-color="#ece5da"/>
      </linearGradient>
      <linearGradient id="floorGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#cec3b3"/>
        <stop offset="45%" stop-color="#ddd3c4"/>
        <stop offset="100%" stop-color="#c3b6a4"/>
      </linearGradient>
      <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#dbe4ea"/>
        <stop offset="70%" stop-color="#f2ede3"/>
        <stop offset="100%" stop-color="#e1dacd"/>
      </linearGradient>
      <linearGradient id="sunFloor" x1="0" y1="0" x2="0.85" y2="0.65">
        <stop offset="0%" stop-color="#fff8e8" stop-opacity="0.5"/>
        <stop offset="100%" stop-color="#fff8e8" stop-opacity="0"/>
      </linearGradient>
    </defs>

    <!-- Ceiling & walls aligned to back corners x=204..1076, y=64..448 -->
    <polygon points="0,0 1280,0 1076,64 204,64" fill="url(#ceilGrad)"/>
    <rect x="204" y="64" width="872" height="384" fill="url(#wallGrad)"/>
    <polygon points="0,0 204,64 204,448 0,720" fill="url(#leftWall)"/>
    <polygon points="1280,0 1076,64 1076,448 1280,720" fill="url(#rightWall)"/>

    <!-- Recessed tall gallery window on left wall -->
    <polygon points="32,102 162,130 162,430 32,520" fill="url(#skyGrad)" stroke="#24201c" stroke-width="6"/>
    <line x1="97" y1="116" x2="97" y2="475" stroke="#24201c" stroke-width="4"/>
    <line x1="32" y1="276" x2="162" y2="268" stroke="#24201c" stroke-width="4"/>

    <!-- Minimal recessed wall niche / architectural artwork -->
    <rect x="498" y="138" width="284" height="224" fill="#23201c"/>
    <rect x="514" y="154" width="252" height="192" fill="#ece5d8"/>
    <path d="M514 282 C572 222, 668 258, 766 198 L766 346 L514 346 Z" fill="#b85a34" opacity="0.86"/>
    <circle cx="598" cy="212" r="24" fill="#2e3531" opacity="0.8"/>

    <!-- Architectural skirting / shadow gap -->
    <rect x="204" y="438" width="872" height="10" fill="#d9d0c3"/>
    <polygon points="0,708 204,438 204,448 0,720" fill="#c5b9a8"/>
    <polygon points="1280,708 1076,438 1076,448 1280,720" fill="#b8ab99"/>

    <!-- Expansive open showroom floor plane matching homography trapezoid -->
    <polygon points="204,448 1076,448 1280,720 1280,800 0,800 0,720" fill="url(#floorGrad)"/>
    <line x1="350" y1="448" x2="210" y2="800" stroke="#b6a997" stroke-opacity="0.32" stroke-width="1.2"/>
    <line x1="495" y1="448" x2="425" y2="800" stroke="#b6a997" stroke-opacity="0.32" stroke-width="1.2"/>
    <line x1="640" y1="448" x2="640" y2="800" stroke="#b6a997" stroke-opacity="0.32" stroke-width="1.2"/>
    <line x1="785" y1="448" x2="855" y2="800" stroke="#b6a997" stroke-opacity="0.32" stroke-width="1.2"/>
    <line x1="930" y1="448" x2="1070" y2="800" stroke="#b6a997" stroke-opacity="0.32" stroke-width="1.2"/>
    <line x1="150" y1="520" x2="1130" y2="520" stroke="#b6a997" stroke-opacity="0.28" stroke-width="1.2"/>
    <line x1="80" y1="620" x2="1200" y2="620" stroke="#b6a997" stroke-opacity="0.28" stroke-width="1.2"/>
    <line x1="12" y1="735" x2="1268" y2="735" stroke="#b6a997" stroke-opacity="0.24" stroke-width="1.2"/>

    <!-- Natural soft sunlight wash across left wall and floor -->
    <polygon points="162,130 460,280 460,448 162,430" fill="url(#sunFloor)"/>
    <polygon points="162,448 610,498 860,790 60,715" fill="url(#sunFloor)"/>
    <!-- Window mullion shadows cast across floor -->
    <polygon points="162,448 250,456 385,745 270,730" fill="#2e2720" opacity="0.06"/>
    <polygon points="290,460 390,470 570,765 445,752" fill="#2e2720" opacity="0.05"/>
  </svg>`;

  await sharp(Buffer.from(svg))
    .jpeg({ quality: 92, mozjpeg: true })
    .toFile(path.join(OUT_DIR, 'room-living.jpg'));
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  await Promise.all([
    generateCalacatta(),
    generateTerracotta(),
    generateOak(),
    generateTravertine(),
    generateLimewash(),
    generateGranite(),
    generateArchitecturalRoom(),
  ]);
  const files = await fs.readdir(OUT_DIR);
  console.log('Generated studio assets:', files.sort().join(', '));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
