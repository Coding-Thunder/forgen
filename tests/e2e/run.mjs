import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';

const MONGO_PORT = 27095;
const WEB_PORT = 3101;
const WEB_BASE = `http://localhost:${WEB_PORT}`;
const API_BASE = `${WEB_BASE}/api/v1`;
const MONGO_URI = `mongodb://127.0.0.1:${MONGO_PORT}/forge_test?replicaSet=rs0`;

const ADMIN_EMAIL = 'superadmin@forge-test.local';
const ADMIN_PASS = 'SuperAdminTestPass!2026';

async function waitFor(fn, label, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await fn()) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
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

async function main() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-uni-e2e-'));
  const dbDir = path.join(tmpDir, 'db');
  const storageDir = path.join(tmpDir, 'storage');
  await fs.mkdir(dbDir, { recursive: true });
  await fs.mkdir(storageDir, { recursive: true });

  const screenshotDir = process.env.E2E_SCREENSHOT_DIR ?? path.resolve('test-results/screenshots');
  await fs.mkdir(screenshotDir, { recursive: true });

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

    await runCmd('pnpm', ['exec', 'playwright', 'test'], {
      E2E_WEB_URL: WEB_BASE,
      E2E_SCREENSHOT_DIR: screenshotDir,
      E2E_ADMIN_EMAIL: ADMIN_EMAIL,
      E2E_ADMIN_PASS: ADMIN_PASS,
    });
  } finally {
    server?.kill('SIGTERM');
    mongod?.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 500));
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

main().catch((err) => {
  console.error('UNIFIED_E2E_FAILED:', err);
  process.exit(1);
});
