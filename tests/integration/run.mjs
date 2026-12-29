import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import sharp from 'sharp';

const MONGO_PORT = 27096;
const WEB_PORT = 3100;
const WEB_BASE = `http://localhost:${WEB_PORT}`;
const API_BASE = `${WEB_BASE}/api/v1`;
const MONGO_URI = `mongodb://127.0.0.1:${MONGO_PORT}/forge_test?replicaSet=rs0`;

const ADMIN_EMAIL = 'superadmin@forge-test.local';
const ADMIN_PASS = 'SuperAdminTestPass!2026';

class CookieClient {
  constructor() {
    this.cookies = new Map();
  }
  cookieHeader() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  captureSetCookies(res) {
    const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const raw of list) {
      const [pair] = raw.split(';');
      if (!pair) continue;
      const eq = pair.indexOf('=');
      if (eq < 0) continue;
      const name = pair.slice(0, eq).trim();
      const val = pair.slice(eq + 1).trim();
      if (!val || /max-age=0/i.test(raw)) this.cookies.delete(name);
      else this.cookies.set(name, val);
    }
  }
  async req(urlPath, { method = 'GET', body, headers = {}, tenantId, formData } = {}) {
    const h = { ...headers };
    const c = this.cookieHeader();
    if (c) h.Cookie = c;
    if (tenantId) h['X-Tenant-Id'] = tenantId;
    if (!formData && body !== undefined && !h['Content-Type']) h['Content-Type'] = 'application/json';
    const res = await fetch(`${API_BASE}${urlPath}`, {
      method,
      headers: h,
      body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    this.captureSetCookies(res);
    const ct = res.headers.get('content-type') || '';
    const json = ct.includes('application/json') ? await res.json() : null;
    return { status: res.status, headers: res.headers, json, res };
  }
}

async function waitFor(fn, label, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await fn()) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function runCmd(cmd, args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env: { ...process.env, ...env }, stdio: 'inherit' });
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(' ')} exited ${code}`)),
    );
  });
}

async function runSuites() {
  const pass = (name) => console.log(`  PASS: ${name}`);

  const roomPng = await sharp({
    create: { width: 240, height: 180, channels: 3, background: { r: 215, g: 215, b: 205 } },
  }).png().toBuffer();
  const tilePng = await sharp({
    create: { width: 64, height: 64, channels: 3, background: { r: 165, g: 80, b: 45 } },
  }).png().toBuffer();

  // 1. Single-server health check (in_process_sharp, AI_ENABLED=false, mock)
  const live = await fetch(`${API_BASE}/health/live`);
  assert.equal(live.status, 200);
  const ready = await (await fetch(`${API_BASE}/health/ready`)).json();
  assert.equal(ready.data.status, 'ready');
  assert.equal(ready.data.checks.database.ok, true);
  assert.equal(ready.data.checks.aiProvider.enabled, false);
  assert.equal(ready.data.checks.imageProcessor.mode, 'in_process_sharp');
  pass('Single Next.js server readiness (MongoDB + Sharp in-process + AI_ENABLED=false)');

  // 2. Auth lifecycle, refresh rotation, reuse rejection & strict Zod DTOs
  const userA = new CookieClient();
  const regA = await userA.req('/auth/register', {
    method: 'POST',
    body: { name: 'Alice Owner', email: 'alice@tenant-a.test', password: 'AliceStrongPassword!1' },
  });
  assert.equal(regA.status, 201);
  assert.equal(
    (await userA.req('/auth/register', { method: 'POST', body: { name: 'Dup', email: 'alice@tenant-a.test', password: 'AliceStrongPassword!1' } })).status,
    409,
  );
  assert.equal((await userA.req('/auth/me')).status, 200);

  const oldRefresh = userA.cookies.get('forge_refresh');
  assert.equal((await userA.req('/auth/refresh', { method: 'POST' })).status, 200);
  assert.notEqual(userA.cookies.get('forge_refresh'), oldRefresh);

  const reuseClient = new CookieClient();
  reuseClient.cookies.set('forge_refresh', oldRefresh);
  assert.equal((await reuseClient.req('/auth/refresh', { method: 'POST' })).status, 401);
  assert.equal(
    (await new CookieClient().req('/auth/login', { method: 'POST', body: { email: 'alice@tenant-a.test', password: 'WrongPassword!' } })).status,
    401,
  );
  assert.equal(
    (await new CookieClient().req('/auth/login', { method: 'POST', body: { email: 'alice@tenant-a.test', password: 'x', isPlatformAdmin: true } })).status,
    400,
  );
  pass('Auth lifecycle, jose JWT, refresh rotation, reuse rejection, and strict Zod DTOs');

  // 3. Tenant creation, memberships & RBAC viewer read-only
  const tenantARes = await userA.req('/tenants', { method: 'POST', body: { name: 'Alpha Tiles', slug: 'alpha-tiles' } });
  const tenantAId = tenantARes.json.data.id;

  const userB = new CookieClient();
  await userB.req('/auth/register', { method: 'POST', body: { name: 'Bob', email: 'bob@tenant-b.test', password: 'BobStrongPassword!2' } });
  const tenantBRes = await userB.req('/tenants', { method: 'POST', body: { name: 'Beta Marble', slug: 'beta-marble' } });
  const tenantBId = tenantBRes.json.data.id;

  const carol = new CookieClient();
  await carol.req('/auth/register', { method: 'POST', body: { name: 'Carol', email: 'carol@tenant-a.test', password: 'CarolStrongPassword!3' } });
  const rolesA = await userA.req('/roles', { tenantId: tenantAId });
  const viewerRole = rolesA.json.data.find((r) => r.name === 'viewer');
  assert.equal((await userA.req('/members', { method: 'POST', tenantId: tenantAId, body: { email: 'carol@tenant-a.test', roleId: viewerRole._id } })).status, 201);

  const cats = await userA.req('/categories', { tenantId: tenantAId });
  const tilesCat = cats.json.data.find((c) => c.slug === 'tiles');
  const furnitureCat = cats.json.data.find((c) => c.slug === 'furniture');

  assert.equal((await carol.req('/products', { tenantId: tenantAId })).status, 200);
  assert.equal((await carol.req('/products', { method: 'POST', tenantId: tenantAId, body: { categoryId: tilesCat.id, sku: 'BLOCK', name: 'Denied' } })).status, 403);
  pass('Tenants, memberships, and RBAC viewer enforcement');

  // 4. Cross-tenant isolation, magic-byte upload, storefront & IDOR protection
  const spoof = await userB.req('/products', { tenantId: tenantAId });
  assert.equal(spoof.status, 403);
  assert.equal(spoof.json.error.code, 'TENANT_ISOLATION_VIOLATION');

  const prodA = await userA.req('/products', {
    method: 'POST',
    tenantId: tenantAId,
    body: { categoryId: tilesCat.id, sku: 'TILE-001', name: 'Terracotta Tile' },
  });
  const productAId = prodA.json.data.id;
  assert.equal((await (await fetch(`${API_BASE}/public/tenants/alpha-tiles/products`)).json()).data.length, 0);
  assert.equal((await userB.req(`/products/${productAId}`, { tenantId: tenantBId })).status, 404);
  assert.equal((await userB.req(`/products/${productAId}`, { method: 'DELETE', tenantId: tenantBId })).status, 404);

  const svgForm = new FormData();
  svgForm.append('file', new Blob(['<svg><script/></svg>'], { type: 'image/png' }), 'evil.png');
  assert.equal(
    (await userA.req(`/products/${productAId}/assets`, { method: 'POST', tenantId: tenantAId, formData: svgForm })).status,
    400,
  );

  const pngForm = new FormData();
  pngForm.append('file', new Blob([tilePng], { type: 'image/png' }), 'tile.png');
  const upA = await userA.req(`/products/${productAId}/assets`, { method: 'POST', tenantId: tenantAId, formData: pngForm });
  assert.equal(upA.status, 201);
  const assetAId = upA.json.data.id;

  assert.equal((await userB.req(`/assets/${assetAId}/content`, { tenantId: tenantBId })).status, 404);
  assert.equal((await userA.req(`/products/${productAId}`, { method: 'PATCH', tenantId: tenantAId, body: { status: 'ACTIVE' } })).status, 200);
  assert.equal((await fetch(`${API_BASE}/public/tenants/alpha-tiles/assets/${assetAId}/content`)).status, 200);
  assert.equal((await fetch(`${API_BASE}/public/tenants/beta-marble/assets/${assetAId}/content`)).status, 404);
  pass('Product CRUD, magic-byte upload, storefront isolation, and IDOR checks');

  // 5. Room upload, hard AI_FEATURE_DISABLED (503), synchronous Sharp composite (202 COMPLETED) & share link
  const custSession = 'cs_unified_owner_session_12345';
  const roomForm = new FormData();
  roomForm.append('file', new Blob([roomPng], { type: 'image/png' }), 'room.png');
  const roomRes = await new CookieClient().req('/public/tenants/alpha-tiles/rooms', {
    method: 'POST',
    formData: roomForm,
    headers: { 'x-customer-session': custSession },
  });
  const roomId = roomRes.json.data.id;
  assert.equal(
    (await fetch(`${API_BASE}/public/tenants/alpha-tiles/rooms/${roomId}/content`, { headers: { 'x-customer-session': 'cs_attacker_session_999999' } })).status,
    404,
  );

  const furn = await userA.req('/products', {
    method: 'POST',
    tenantId: tenantAId,
    body: { categoryId: furnitureCat.id, sku: 'SOFA-1', name: 'Sofa', status: 'ACTIVE' },
  });
  const aiBlocked = await new CookieClient().req('/public/tenants/alpha-tiles/visualizations', {
    method: 'POST',
    headers: { 'x-customer-session': custSession },
    body: { roomId, productId: furn.json.data.id, idempotencyKey: 'idem_ai_block_1' },
  });
  assert.equal(aiBlocked.status, 503);
  assert.equal(aiBlocked.json.error.code, 'AI_FEATURE_DISABLED');

  const viz = await new CookieClient().req('/public/tenants/alpha-tiles/visualizations', {
    method: 'POST',
    headers: { 'x-customer-session': custSession },
    body: { roomId, productId: productAId, idempotencyKey: 'idem_sharp_ok_1' },
  });
  assert.equal(viz.status, 202);
  assert.equal(viz.json.data.status, 'COMPLETED', 'Sharp composite must finish deterministically before response');
  const vizId = viz.json.data.visualizationId;

  const vizImgRes = await fetch(`${API_BASE}/public/tenants/alpha-tiles/visualizations/${vizId}/content`, {
    headers: { 'x-customer-session': custSession },
  });
  assert.equal(vizImgRes.status, 200);
  const vizBytes = Buffer.from(await vizImgRes.arrayBuffer());
  const vizRaw = await sharp(vizBytes).raw().toBuffer({ resolveWithObject: true });
  const floorIdx = (150 * vizRaw.info.width + Math.floor(vizRaw.info.width / 2)) * vizRaw.info.channels;
  assert.ok(vizRaw.data[floorIdx] > vizRaw.data[floorIdx + 2] + 40, 'Sharp homography composite must tint floor warm');

  const share = await new CookieClient().req(`/public/tenants/alpha-tiles/visualizations/${vizId}/share`, {
    method: 'POST',
    headers: { 'x-customer-session': custSession },
  });
  assert.equal(share.status, 201);
  assert.equal((await fetch(`${API_BASE}/public/share/${share.json.data.token}/content`)).status, 200);
  pass('Room isolation, AI_FEATURE_DISABLED (503), synchronous Sharp composite pixel check & share link');

  // 6. Projects, leads, auto notifications, tenant API keys
  const proj = await userA.req('/projects', { method: 'POST', tenantId: tenantAId, body: { name: 'Room Plan', roomId, productIds: [productAId] } });
  assert.equal(proj.status, 201);
  assert.equal((await userB.req('/projects', { tenantId: tenantBId })).json.data.length, 0);
  assert.equal((await userA.req(`/projects/${proj.json.data.id}`, { method: 'DELETE', tenantId: tenantAId })).status, 200);

  assert.equal(
    (await new CookieClient().req('/public/tenants/alpha-tiles/leads', {
      method: 'POST',
      headers: { 'x-customer-session': custSession },
      body: { customerName: 'Maya', customerEmail: 'maya@buyer.test', roomId, productIds: [productAId], message: 'Quote' },
    })).status,
    201,
  );
  const notifsA = await userA.req('/notifications', { tenantId: tenantAId });
  assert.equal(notifsA.json.data.unreadCount, 1);
  assert.equal((await userA.req(`/notifications/${notifsA.json.data.items[0].id}/read`, { method: 'PATCH', tenantId: tenantAId })).status, 200);
  assert.equal((await userB.req('/notifications', { tenantId: tenantBId })).json.data.unreadCount, 0);

  const keyRes = await userA.req('/api-keys', { method: 'POST', tenantId: tenantAId, body: { name: 'Read Key', scopes: ['catalogue:read'] } });
  const apiKey = keyRes.json.data.key;
  assert.equal((await new CookieClient().req('/products', { headers: { 'x-api-key': apiKey } })).status, 200);
  assert.equal((await userA.req(`/api-keys/${keyRes.json.data.id}`, { method: 'DELETE', tenantId: tenantAId })).status, 200);
  assert.equal((await new CookieClient().req('/products', { headers: { 'x-api-key': apiKey } })).status, 401);
  pass('Projects, leads, auto notifications, and API key auth/revocation');

  // 7. Admin realm isolation, zero passwordHash leak, ACID idempotent credits, suspend/activate, CMS/settings/plans/audit, logout
  assert.equal((await userA.req('/admin/overview')).status, 401);
  const admin = new CookieClient();
  assert.equal((await admin.req('/admin/auth/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASS } })).status, 200);
  const users = await admin.req('/admin/users');
  for (const u of users.json.data) assert.equal('passwordHash' in u, false);

  const g1 = await admin.req(`/admin/tenants/${tenantAId}/credits/grant`, {
    method: 'POST',
    body: { amount: 50, reason: 'Unified test grant', idempotencyKey: 'uni_grant_50' },
  });
  const g2 = await admin.req(`/admin/tenants/${tenantAId}/credits/grant`, {
    method: 'POST',
    body: { amount: 50, reason: 'Unified test grant dup', idempotencyKey: 'uni_grant_50' },
  });
  assert.equal(g1.status, 201);
  assert.equal(g2.json.data.balanceAfter, 50);
  assert.equal((await userA.req('/credits', { tenantId: tenantAId })).json.data.account.available, 50);

  await admin.req(`/admin/tenants/${tenantAId}/status`, { method: 'PATCH', body: { status: 'SUSPENDED' } });
  assert.equal((await userA.req('/products', { tenantId: tenantAId })).status, 403);
  await admin.req(`/admin/tenants/${tenantAId}/status`, { method: 'PATCH', body: { status: 'ACTIVE' } });

  assert.equal((await admin.req('/admin/cms', { method: 'PUT', body: { namespace: 'common', key: 'banner', value: 'v' } })).status, 200);
  assert.equal((await admin.req('/admin/settings', { method: 'PUT', body: { key: 'staging_flag', value: '1' } })).status, 200);
  assert.equal((await admin.req('/admin/plans', { method: 'POST', body: { code: 'pro', name: 'Pro', monthlyCredits: 500, maxUsers: 25, maxProducts: 1000, maxConcurrentJobs: 5, priceCents: 0 } })).status, 201);
  assert.ok((await admin.req('/admin/audit-logs')).json.data.length >= 4);

  await userA.req('/auth/logout', { method: 'POST' });
  assert.equal((await userA.req('/auth/me')).status, 401);
  pass('Admin isolation, no passwordHash leak, ACID idempotent credits, CMS/settings/plans/audit & logout');

  console.log('\nALL 7 UNIFIED SINGLE-NEXT.JS INTEGRATION SUITES PASSED AGAINST forge_test!');
}

async function main() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-uni-int-'));
  const dbDir = path.join(tmpDir, 'db');
  const storageDir = path.join(tmpDir, 'storage');
  await fs.mkdir(dbDir, { recursive: true });
  await fs.mkdir(storageDir, { recursive: true });

  let mongod, server;
  try {
    mongod = spawn('mongod', [
      '--port', String(MONGO_PORT), '--dbpath', dbDir, '--replSet', 'rs0', '--bind_ip', '127.0.0.1', '--quiet',
    ], { stdio: 'ignore' });

    await waitFor(async () => {
      const c = await mongoose.createConnection(`mongodb://127.0.0.1:${MONGO_PORT}/admin?directConnection=true`).asPromise();
      try { await c.db.admin().command({ ping: 1 }); return true; } finally { await c.close(); }
    }, 'mongod');

    const init = await mongoose.createConnection(`mongodb://127.0.0.1:${MONGO_PORT}/admin?directConnection=true`).asPromise();
    try {
      await init.db.admin().command({ replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: `127.0.0.1:${MONGO_PORT}` }] } });
    } finally { await init.close(); }

    await waitFor(async () => {
      const c = await mongoose.createConnection(MONGO_URI).asPromise();
      try { return Boolean((await c.db.admin().command({ hello: 1 })).isWritablePrimary); } finally { await c.close(); }
    }, 'forge_test primary');

    const envVars = {
      NODE_ENV: 'test',
      APP_URL: WEB_BASE,
      MONGODB_URI: MONGO_URI,
      JWT_ACCESS_SECRET: crypto.randomBytes(32).toString('hex'),
      JWT_REFRESH_SECRET: crypto.randomBytes(32).toString('hex'),
      JWT_ADMIN_ACCESS_SECRET: crypto.randomBytes(32).toString('hex'),
      JWT_ADMIN_REFRESH_SECRET: crypto.randomBytes(32).toString('hex'),
      AI_ENABLED: 'false',
      AI_DEFAULT_PROVIDER: 'mock',
      GEMINI_API_KEY: '',
      STORAGE_DRIVER: 'local',
      STORAGE_LOCAL_ROOT: storageDir,
      COOKIE_SECURE: 'false',
      RATE_LIMIT_MAX: '500',
      NEXT_PUBLIC_API_BASE_URL: '/api/v1',
    };

    await runCmd('pnpm', ['exec', 'tsx', 'scripts/sync-indexes.ts'], envVars);
    await runCmd('pnpm', ['exec', 'tsx', 'scripts/seed-categories.ts'], envVars);
    await runCmd('pnpm', ['exec', 'tsx', 'scripts/bootstrap-admin.ts'], {
      ...envVars,
      ADMIN_BOOTSTRAP_EMAIL: ADMIN_EMAIL,
      ADMIN_BOOTSTRAP_PASSWORD: ADMIN_PASS,
    });

    server = spawn('pnpm', ['exec', 'next', 'start', '-p', String(WEB_PORT)], {
      env: { ...process.env, ...envVars },
      stdio: 'ignore',
    });

    await waitFor(async () => {
      const r = await fetch(`${API_BASE}/health/ready`);
      if (!r.ok) return false;
      const b = await r.json();
      return b.data?.status === 'ready';
    }, 'single Next.js server readiness');

    await runSuites();
  } finally {
    server?.kill('SIGTERM');
    mongod?.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 400));
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

main().catch((err) => {
  console.error('UNIFIED_INTEGRATION_FAILED:', err);
  process.exit(1);
});
