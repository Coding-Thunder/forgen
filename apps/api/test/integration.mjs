import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';

const MONGO_PORT = 27099;
const API_PORT = 4094;
const PY_PORT = 8011;
const API_BASE = `http://127.0.0.1:${API_PORT}/api/v1`;
const MONGO_URI = `mongodb://127.0.0.1:${MONGO_PORT}/forge_test?replicaSet=rs0`;

// Valid 64x64 solid PNG generated via zlib-free minimal PNG (1x1 valid PNG).
const VALID_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

const INTERNAL_TOKEN = crypto.randomBytes(24).toString('base64url');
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
    const list =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : [];
    for (const raw of list) {
      const [pair] = raw.split(';');
      if (!pair) continue;
      const eq = pair.indexOf('=');
      if (eq < 0) continue;
      const name = pair.slice(0, eq).trim();
      const val = pair.slice(eq + 1).trim();
      if (!val || /max-age=0/i.test(raw)) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, val);
      }
    }
  }

  async req(urlPath, { method = 'GET', body, headers = {}, tenantId, formData } = {}) {
    const h = { ...headers };
    const c = this.cookieHeader();
    if (c) h.Cookie = c;
    if (tenantId) h['X-Tenant-Id'] = tenantId;
    if (!formData && body !== undefined && !h['Content-Type']) {
      h['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${API_BASE}${urlPath}`, {
      method,
      headers: h,
      body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    this.captureSetCookies(res);
    const contentType = res.headers.get('content-type') || '';
    const json = contentType.includes('application/json') ? await res.json() : null;
    return { status: res.status, headers: res.headers, json, res };
  }
}

async function waitFor(fn, label, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await fn()) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function runTests() {
  const passed = [];
  const pass = (name) => {
    passed.push(name);
    console.log(`  PASS: ${name}`);
  };

  // 1. Health & Hard AI Gate Status
  const live = await fetch(`${API_BASE}/health/live`);
  assert.equal(live.status, 200);
  const ready = await (await fetch(`${API_BASE}/health/ready`)).json();
  assert.equal(ready.data.status, 'ready');
  assert.equal(ready.data.checks.database.ok, true);
  assert.equal(ready.data.checks.imageProcessor.ok, true);
  assert.equal(ready.data.checks.aiProvider.enabled, false);
  assert.equal(ready.data.checks.aiProvider.isMock, true);
  pass('Health readiness reports ready with AI_ENABLED=false & Mock provider');

  // 2. Auth lifecycle (register, duplicate conflict, wrong password, me, refresh rotation, logout)
  const userAClient = new CookieClient();
  const regA = await userAClient.req('/auth/register', {
    method: 'POST',
    body: { name: 'Alice Owner', email: 'alice@tenant-a.test', password: 'AliceStrongPassword!1' },
  });
  assert.equal(regA.status, 201);
  assert.equal(regA.json.success, true);

  const dupA = await userAClient.req('/auth/register', {
    method: 'POST',
    body: { name: 'Alice Dup', email: 'alice@tenant-a.test', password: 'AliceStrongPassword!1' },
  });
  assert.equal(dupA.status, 409);

  const meA = await userAClient.req('/auth/me');
  assert.equal(meA.status, 200);
  assert.equal(meA.json.data.user.email, 'alice@tenant-a.test');

  const oldRefresh = userAClient.cookies.get('forge_refresh');
  const refreshed = await userAClient.req('/auth/refresh', { method: 'POST' });
  assert.equal(refreshed.status, 200);
  const newRefresh = userAClient.cookies.get('forge_refresh');
  assert.notEqual(newRefresh, oldRefresh, 'Refresh token must rotate');

  // Reusing old rotated refresh token must fail 401.
  const reuseClient = new CookieClient();
  reuseClient.cookies.set('forge_refresh', oldRefresh);
  const reused = await reuseClient.req('/auth/refresh', { method: 'POST' });
  assert.equal(reused.status, 401);

  // Wrong password rejected.
  const badLogin = await new CookieClient().req('/auth/login', {
    method: 'POST',
    body: { email: 'alice@tenant-a.test', password: 'WrongPassword123!' },
  });
  assert.equal(badLogin.status, 401);

  // Input validation rejects unknown fields (forbidNonWhitelisted).
  const badDto = await new CookieClient().req('/auth/login', {
    method: 'POST',
    body: { email: 'alice@tenant-a.test', password: 'x', isPlatformAdmin: true },
  });
  assert.equal(badDto.status, 400);
  pass('Auth lifecycle, refresh rotation, reuse rejection, and strict DTO validation');

  // 3. Provision Tenant A (Alice) and Tenant B (Bob) + Viewer user (Carol)
  const tenantARes = await userAClient.req('/tenants', {
    method: 'POST',
    body: { name: 'Alpha Tiles', slug: 'alpha-tiles' },
  });
  assert.equal(tenantARes.status, 201);
  const tenantAId = tenantARes.json.data.id;

  const userBClient = new CookieClient();
  await userBClient.req('/auth/register', {
    method: 'POST',
    body: { name: 'Bob Owner', email: 'bob@tenant-b.test', password: 'BobStrongPassword!2' },
  });
  const tenantBRes = await userBClient.req('/tenants', {
    method: 'POST',
    body: { name: 'Beta Marble', slug: 'beta-marble' },
  });
  assert.equal(tenantBRes.status, 201);
  const tenantBId = tenantBRes.json.data.id;

  const viewerClient = new CookieClient();
  await viewerClient.req('/auth/register', {
    method: 'POST',
    body: { name: 'Carol Viewer', email: 'carol@tenant-a.test', password: 'CarolStrongPassword!3' },
  });

  // 4. Tenant A RBAC: add Carol as viewer, confirm she can read but NOT write products.
  const rolesA = await userAClient.req('/roles', { tenantId: tenantAId });
  assert.equal(rolesA.status, 200);
  const viewerRole = rolesA.json.data.find((r) => r.name === 'viewer');
  assert.ok(viewerRole);

  const addCarol = await userAClient.req('/members', {
    method: 'POST',
    tenantId: tenantAId,
    body: { email: 'carol@tenant-a.test', roleId: viewerRole._id },
  });
  assert.equal(addCarol.status, 201);

  const carolRead = await viewerClient.req('/products', { tenantId: tenantAId });
  assert.equal(carolRead.status, 200);

  const catsA = await userAClient.req('/categories', { tenantId: tenantAId });
  assert.ok(catsA.json.data.length >= 12);
  const tilesCat = catsA.json.data.find((c) => c.slug === 'tiles');
  const furnitureCat = catsA.json.data.find((c) => c.slug === 'furniture');

  const carolWrite = await viewerClient.req('/products', {
    method: 'POST',
    tenantId: tenantAId,
    body: { categoryId: tilesCat.id, sku: 'BLOCKED-1', name: 'Should Fail' },
  });
  assert.equal(carolWrite.status, 403);
  pass('Tenant creation, memberships, and RBAC viewer read-only enforcement');

  // 5. Cross-tenant isolation (Bob trying to access Tenant A via spoofed X-Tenant-Id)
  const spoofList = await userBClient.req('/products', { tenantId: tenantAId });
  assert.equal(spoofList.status, 403);
  assert.equal(spoofList.json.error.code, 'TENANT_ISOLATION_VIOLATION');

  // Cross-tenant role assignment blocked.
  const rolesB = await userBClient.req('/roles', { tenantId: tenantBId });
  const roleBId = rolesB.json.data[0]._id;
  const badRoleAssign = await userAClient.req('/members', {
    method: 'POST',
    tenantId: tenantAId,
    body: { email: 'bob@tenant-b.test', roleId: roleBId },
  });
  assert.equal(badRoleAssign.status, 403);

  // 6. Product CRUD + edit + magic-byte upload + disguised SVG rejection + asset download + cross-tenant IDOR
  const prodRes = await userAClient.req('/products', {
    method: 'POST',
    tenantId: tenantAId,
    body: { categoryId: tilesCat.id, sku: 'TILE-001', name: 'Porcelain Matte', description: '600x600' },
  });
  assert.equal(prodRes.status, 201);
  const productAId = prodRes.json.data.id;

  // Draft product must NOT appear in public storefront.
  const pubDraft = await fetch(`${API_BASE}/public/tenants/alpha-tiles/products`);
  assert.equal((await pubDraft.json()).data.length, 0);

  // Bob cannot read, update, or delete Alice's product even knowing exact ID.
  assert.equal((await userBClient.req(`/products/${productAId}`, { tenantId: tenantBId })).status, 404);
  assert.equal(
    (await userBClient.req(`/products/${productAId}`, { method: 'PATCH', tenantId: tenantBId, body: { name: 'Hacked' } })).status,
    404,
  );
  assert.equal((await userBClient.req(`/products/${productAId}`, { method: 'DELETE', tenantId: tenantBId })).status, 404);

  // Disguised SVG uploaded as PNG must be rejected.
  const svgForm = new FormData();
  svgForm.append('file', new Blob(['<svg><script>alert(1)</script></svg>'], { type: 'image/png' }), 'evil.png');
  const badUpload = await userAClient.req(`/products/${productAId}/assets`, {
    method: 'POST',
    tenantId: tenantAId,
    formData: svgForm,
  });
  assert.equal(badUpload.status, 400);
  assert.equal(badUpload.json.error.code, 'UPLOAD_INVALID_TYPE');

  // Valid PNG upload succeeds and attaches as primaryAssetId.
  const pngForm = new FormData();
  pngForm.append('file', new Blob([VALID_PNG], { type: 'image/png' }), 'tile.png');
  const okUpload = await userAClient.req(`/products/${productAId}/assets`, {
    method: 'POST',
    tenantId: tenantAId,
    formData: pngForm,
  });
  assert.equal(okUpload.status, 201);
  const assetAId = okUpload.json.data.id;

  // Tenant B cannot stream Tenant A's asset.
  assert.equal((await userBClient.req(`/assets/${assetAId}/content`, { tenantId: tenantBId })).status, 404);

  // Edit & publish product A.
  const edited = await userAClient.req(`/products/${productAId}`, {
    method: 'PATCH',
    tenantId: tenantAId,
    body: { name: 'Porcelain Matte Updated', status: 'ACTIVE' },
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.json.data.status, 'ACTIVE');

  // Now public storefront shows it AND streams its asset cleanly!
  const pubActive = await (await fetch(`${API_BASE}/public/tenants/alpha-tiles/products`)).json();
  assert.equal(pubActive.data.length, 1);
  const pubAssetRes = await fetch(`${API_BASE}/public/tenants/alpha-tiles/assets/${assetAId}/content`);
  assert.equal(pubAssetRes.status, 200);
  // Tenant B's public slug cannot stream Tenant A's active asset.
  assert.equal((await fetch(`${API_BASE}/public/tenants/beta-marble/assets/${assetAId}/content`)).status, 404);
  pass('Product CRUD, magic-byte upload security, public storefront isolation, and cross-tenant IDOR protection');

  // 7. Customer room upload, session isolation, hard AI_FEATURE_DISABLED gate, non-AI OpenCV visualization & share link
  const custSession = 'cs_integration_owner_session_123';
  const roomForm = new FormData();
  roomForm.append('file', new Blob([VALID_PNG], { type: 'image/png' }), 'room.png');
  const roomRes = await new CookieClient().req('/public/tenants/alpha-tiles/rooms', {
    method: 'POST',
    formData: roomForm,
    headers: { 'x-customer-session': custSession },
  });
  assert.equal(roomRes.status, 201);
  const roomId = roomRes.json.data.id;

  // Wrong customer session cannot read room.
  assert.equal(
    (
      await fetch(`${API_BASE}/public/tenants/alpha-tiles/rooms/${roomId}/content`, {
        headers: { 'x-customer-session': 'cs_attacker_session_99999999999' },
      })
    ).status,
    404,
  );

  // Create AI-dependent furniture product -> enqueue visualization must return AI_FEATURE_DISABLED (503)!
  const furnRes = await userAClient.req('/products', {
    method: 'POST',
    tenantId: tenantAId,
    body: { categoryId: furnitureCat.id, sku: 'SOFA-001', name: 'Modern Sofa', status: 'ACTIVE' },
  });
  const furnId = furnRes.json.data.id;

  const aiBlocked = await new CookieClient().req('/public/tenants/alpha-tiles/visualizations', {
    method: 'POST',
    headers: { 'x-customer-session': custSession },
    body: { roomId, productId: furnId, idempotencyKey: 'idem_ai_blocked_1' },
  });
  assert.equal(aiBlocked.status, 503);
  assert.equal(aiBlocked.json.error.code, 'AI_FEATURE_DISABLED');

  // Non-AI local OpenCV SURFACE_COMPOSITE visualization SUCCEEDS while AI_ENABLED=false!
  const vizJob = await new CookieClient().req('/public/tenants/alpha-tiles/visualizations', {
    method: 'POST',
    headers: { 'x-customer-session': custSession },
    body: { roomId, productId: productAId, idempotencyKey: 'idem_opencv_ok_1' },
  });
  assert.equal(vizJob.status, 202);
  let vizId = null;
  await waitFor(async () => {
    const polled = await new CookieClient().req(
      `/public/tenants/alpha-tiles/visualizations/jobs/${vizJob.json.data.id}`,
      { headers: { 'x-customer-session': custSession } },
    );
    if (polled.json?.data?.status === 'COMPLETED') {
      vizId = polled.json.data.visualizationId;
      return true;
    }
    return false;
  }, 'OpenCV surface composite job completion', 15000);
  assert.ok(vizId);

  const shareRes = await new CookieClient().req(
    `/public/tenants/alpha-tiles/visualizations/${vizId}/share`,
    { method: 'POST', headers: { 'x-customer-session': custSession } },
  );
  assert.equal(shareRes.status, 201);
  const shareImg = await fetch(`${API_BASE}/public/share/${shareRes.json.data.token}/content`);
  assert.equal(shareImg.status, 200);
  pass('Room session isolation, hard AI_FEATURE_DISABLED gate (503), non-AI OpenCV composite & share link');

  // 8. Projects, Leads, automatic Notification, API Keys, Audit Logs
  const projRes = await userAClient.req('/projects', {
    method: 'POST',
    tenantId: tenantAId,
    body: { name: 'Living Room Refresh', roomId, productIds: [productAId], notes: 'Matte finish' },
  });
  assert.equal(projRes.status, 201);
  const projId = projRes.json.data.id;
  assert.equal((await userBClient.req('/projects', { tenantId: tenantBId })).json.data.length, 0);
  assert.equal((await userAClient.req(`/projects/${projId}`, { method: 'DELETE', tenantId: tenantAId })).status, 200);

  // Lead submission creates automatic in-app notification for Tenant A only.
  const leadRes = await new CookieClient().req('/public/tenants/alpha-tiles/leads', {
    method: 'POST',
    headers: { 'x-customer-session': custSession },
    body: {
      customerName: 'Maya Customer',
      customerEmail: 'maya@buyer.test',
      roomId,
      productIds: [productAId],
      message: 'Need 400 sq ft quote',
    },
  });
  assert.equal(leadRes.status, 201);

  const notifsA = await userAClient.req('/notifications', { tenantId: tenantAId });
  assert.equal(notifsA.status, 200);
  assert.equal(notifsA.json.data.unreadCount, 1);
  const markRead = await userAClient.req(`/notifications/${notifsA.json.data.items[0].id}/read`, {
    method: 'PATCH',
    tenantId: tenantAId,
  });
  assert.equal(markRead.status, 200);
  assert.equal((await userBClient.req('/notifications', { tenantId: tenantBId })).json.data.unreadCount, 0);

  // Tenant API key lifecycle.
  const keyRes = await userAClient.req('/api-keys', {
    method: 'POST',
    tenantId: tenantAId,
    body: { name: 'Read Key', scopes: ['catalogue:read'] },
  });
  assert.equal(keyRes.status, 201);
  const apiKey = keyRes.json.data.key;
  const keyRead = await new CookieClient().req('/products', { headers: { 'x-api-key': apiKey } });
  assert.equal(keyRead.status, 200);
  assert.equal((await userAClient.req(`/api-keys/${keyRes.json.data.id}`, { method: 'DELETE', tenantId: tenantAId })).status, 200);
  assert.equal((await new CookieClient().req('/products', { headers: { 'x-api-key': apiKey } })).status, 401);
  pass('Projects, leads, auto notifications, tenant API keys, and cross-tenant isolation');

  // 9. Admin realm isolation, real super-admin login, users projection, credits ACID grant, CMS, settings, audit logs
  assert.equal((await userAClient.req('/admin/overview')).status, 401, 'Tenant cookie must fail on /admin');
  assert.equal((await userAClient.req('/admin/tenants')).status, 401);

  const adminClient = new CookieClient();
  const adminLogin = await adminClient.req('/admin/auth/login', {
    method: 'POST',
    body: { email: ADMIN_EMAIL, password: ADMIN_PASS },
  });
  assert.equal(adminLogin.status, 200);

  const adminUsers = await adminClient.req('/admin/users');
  assert.equal(adminUsers.status, 200);
  for (const u of adminUsers.json.data) {
    assert.equal('passwordHash' in u, false, 'Admin user list must never expose passwordHash');
  }

  // Idempotent credit grant (same idempotencyKey twice must grant ONLY once!).
  const g1 = await adminClient.req(`/admin/tenants/${tenantAId}/credits/grant`, {
    method: 'POST',
    body: { amount: 50, reason: 'Integration grant', idempotencyKey: 'int_grant_50' },
  });
  const g2 = await adminClient.req(`/admin/tenants/${tenantAId}/credits/grant`, {
    method: 'POST',
    body: { amount: 50, reason: 'Integration grant dup', idempotencyKey: 'int_grant_50' },
  });
  assert.equal(g1.status, 201);
  assert.equal(g2.json.data.balanceAfter, 50);

  const creditsA = await userAClient.req('/credits', { tenantId: tenantAId });
  assert.equal(creditsA.json.data.account.available, 50);
  assert.equal(creditsA.json.data.transactions.length, 1);

  // Suspend Tenant A -> blocks session & public visualizer!
  const suspend = await adminClient.req(`/admin/tenants/${tenantAId}/status`, {
    method: 'PATCH',
    body: { status: 'SUSPENDED' },
  });
  assert.equal(suspend.status, 200);
  assert.equal((await userAClient.req('/products', { tenantId: tenantAId })).status, 403);
  assert.equal((await fetch(`${API_BASE}/public/tenants/alpha-tiles`)).status, 404);

  // Re-activate, CMS, settings, plan, audit logs.
  await adminClient.req(`/admin/tenants/${tenantAId}/status`, {
    method: 'PATCH',
    body: { status: 'ACTIVE' },
  });
  assert.equal(
    (await adminClient.req('/admin/cms', { method: 'PUT', body: { namespace: 'common', key: 'notice', value: 'Welcome' } })).status,
    200,
  );
  assert.equal(
    (await adminClient.req('/admin/settings', { method: 'PUT', body: { key: 'maintenance', value: 'false' } })).status,
    200,
  );
  assert.equal(
    (
      await adminClient.req('/admin/plans', {
        method: 'POST',
        body: { code: 'pro', name: 'Pro', monthlyCredits: 500, maxUsers: 25, maxProducts: 1000, maxConcurrentJobs: 5, priceCents: 0 },
      })
    ).status,
    201,
  );
  const adminAudit = await adminClient.req('/admin/audit-logs');
  assert.equal(adminAudit.status, 200);
  assert.ok(adminAudit.json.data.length >= 4);

  // Tenant logout revokes session.
  await userAClient.req('/auth/logout', { method: 'POST' });
  assert.equal((await userAClient.req('/auth/me')).status, 401);
  pass('Admin auth isolation, no passwordHash leak, ACID idempotent credits, suspension, CMS/settings/plans/audit, and logout');

  console.log(`\nALL ${passed.length} LIVE INTEGRATION SUITES PASSED AGAINST forge_test!`);
}

async function main() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-int-'));
  const dbDir = path.join(tmpDir, 'db');
  const storageDir = path.join(tmpDir, 'storage');
  await fs.mkdir(dbDir, { recursive: true });
  await fs.mkdir(storageDir, { recursive: true });

  let mongod;
  let py;
  let api;

  try {
    mongod = spawn('mongod', [
      '--port', String(MONGO_PORT),
      '--dbpath', dbDir,
      '--replSet', 'rs0',
      '--bind_ip', '127.0.0.1',
      '--quiet',
    ], { stdio: 'ignore' });

    await waitFor(async () => {
      const conn = await mongoose.createConnection(`mongodb://127.0.0.1:${MONGO_PORT}/admin?directConnection=true`).asPromise();
      try {
        await conn.db.admin().command({ ping: 1 });
        return true;
      } finally {
        await conn.close();
      }
    }, 'local mongod');

    const initConn = await mongoose.createConnection(`mongodb://127.0.0.1:${MONGO_PORT}/admin?directConnection=true`).asPromise();
    try {
      await initConn.db.admin().command({
        replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: `127.0.0.1:${MONGO_PORT}` }] },
      });
    } finally {
      await initConn.close();
    }

    await waitFor(async () => {
      const conn = await mongoose.createConnection(MONGO_URI).asPromise();
      try {
        const hello = await conn.db.admin().command({ hello: 1 });
        return Boolean(hello.isWritablePrimary);
      } finally {
        await conn.close();
      }
    }, 'forge_test replica set primary');

    // Bootstrap super-admin & seed categories via real CLI scripts against forge_test.
    const runScript = (script, extraEnv = {}) =>
      new Promise((resolve, reject) => {
        const child = spawn('node', [script], {
          cwd: path.resolve(process.cwd()),
          env: { ...process.env, MONGODB_URI: MONGO_URI, ...extraEnv },
          stdio: 'pipe',
        });
        let err = '';
        child.stderr.on('data', (d) => { err += d.toString(); });
        child.on('exit', (code) =>
          code === 0 ? resolve() : reject(new Error(`${script} failed (${code}): ${err}`)),
        );
      });

    await runScript('dist/scripts/seed-categories.js');
    await runScript('dist/scripts/bootstrap-admin.js', {
      ADMIN_BOOTSTRAP_EMAIL: ADMIN_EMAIL,
      ADMIN_BOOTSTRAP_PASSWORD: ADMIN_PASS,
    });

    py = spawn(
      '.venv/bin/uvicorn',
      ['app.main:app', '--host', '127.0.0.1', '--port', String(PY_PORT)],
      {
        cwd: path.resolve(process.cwd(), '../../services/image-processor'),
        env: { ...process.env, IMAGE_PROCESSOR_INTERNAL_TOKEN: INTERNAL_TOKEN },
        stdio: 'ignore',
      },
    );

    api = spawn('node', ['dist/main.js'], {
      cwd: path.resolve(process.cwd()),
      env: {
        ...process.env,
        NODE_ENV: 'test',
        API_PORT: String(API_PORT),
        MONGODB_URI: MONGO_URI,
        JWT_ACCESS_SECRET: crypto.randomBytes(32).toString('hex'),
        JWT_REFRESH_SECRET: crypto.randomBytes(32).toString('hex'),
        JWT_ADMIN_ACCESS_SECRET: crypto.randomBytes(32).toString('hex'),
        JWT_ADMIN_REFRESH_SECRET: crypto.randomBytes(32).toString('hex'),
        AI_ENABLED: 'false',
        AI_DEFAULT_PROVIDER: 'mock',
        GEMINI_API_KEY: '',
        IMAGE_PROCESSOR_URL: `http://127.0.0.1:${PY_PORT}`,
        IMAGE_PROCESSOR_INTERNAL_TOKEN: INTERNAL_TOKEN,
        STORAGE_DRIVER: 'local',
        STORAGE_LOCAL_ROOT: storageDir,
        COOKIE_SECURE: 'false',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let apiErr = '';
    api.stderr.on('data', (d) => { apiErr += d.toString(); });

    await waitFor(async () => {
      const r = await fetch(`${API_BASE}/health/ready`);
      if (!r.ok) return false;
      const body = await r.json();
      return body.data?.status === 'ready';
    }, `API readiness (err=${apiErr.slice(-300)})`, 25000);

    await runTests();
  } finally {
    api?.kill('SIGTERM');
    py?.kill('SIGTERM');
    mongod?.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 400));
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

main().catch((err) => {
  console.error('INTEGRATION_FAILED:', err);
  process.exit(1);
});
