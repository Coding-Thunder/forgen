import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const requireFromApi = createRequire(new URL('../../api/package.json', import.meta.url));
const mongoose = requireFromApi('mongoose');

const MONGO_PORT = 27098;
const API_PORT = 4093;
const PY_PORT = 8012;
const WEB_PORT = 3099;
const API_BASE = `http://localhost:${API_PORT}/api/v1`;
const WEB_BASE = `http://localhost:${WEB_PORT}`;
const MONGO_URI = `mongodb://127.0.0.1:${MONGO_PORT}/forge_test?replicaSet=rs0`;

const INTERNAL_TOKEN = crypto.randomBytes(24).toString('base64url');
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

async function runCmd(cmd, args, cwd, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: 'inherit',
    });
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(' ')} exited ${code}`)),
    );
  });
}

async function main() {
  const repoRoot = path.resolve(process.cwd(), '../..');
  const apiDir = path.join(repoRoot, 'apps/api');
  const webDir = path.join(repoRoot, 'apps/web');
  const pyDir = path.join(repoRoot, 'services/image-processor');

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forge-e2e-'));
  const dbDir = path.join(tmpDir, 'db');
  const storageDir = path.join(tmpDir, 'storage');
  await fs.mkdir(dbDir, { recursive: true });
  await fs.mkdir(storageDir, { recursive: true });

  const screenshotDir = process.env.E2E_SCREENSHOT_DIR ?? path.join(webDir, 'test-results/screenshots');
  await fs.mkdir(screenshotDir, { recursive: true });

  let mongod, py, api, web;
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
    }, 'mongod');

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
    }, 'forge_test primary');

    await runCmd('node', ['dist/scripts/seed-categories.js'], apiDir, { MONGODB_URI: MONGO_URI });
    await runCmd('node', ['dist/scripts/bootstrap-admin.js'], apiDir, {
      MONGODB_URI: MONGO_URI,
      ADMIN_BOOTSTRAP_EMAIL: ADMIN_EMAIL,
      ADMIN_BOOTSTRAP_PASSWORD: ADMIN_PASS,
    });

    py = spawn('.venv/bin/uvicorn', ['app.main:app', '--host', '127.0.0.1', '--port', String(PY_PORT)], {
      cwd: pyDir,
      env: { ...process.env, IMAGE_PROCESSOR_INTERNAL_TOKEN: INTERNAL_TOKEN },
      stdio: 'ignore',
    });

    api = spawn('node', ['dist/main.js'], {
      cwd: apiDir,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        API_PORT: String(API_PORT),
        APP_URL: WEB_BASE,
        API_PUBLIC_URL: `http://localhost:${API_PORT}`,
        CORS_ALLOWED_ORIGINS: WEB_BASE,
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
        RATE_LIMIT_MAX: '500',
      },
      stdio: 'ignore',
    });

    await waitFor(async () => {
      const r = await fetch(`${API_BASE}/health/ready`);
      if (!r.ok) return false;
      const b = await r.json();
      return b.data?.status === 'ready';
    }, 'API readiness');

    // Rebuild Next.js with E2E API base URL so client fetches target isolated port 4093.
    await runCmd('pnpm', ['build'], webDir, {
      NEXT_PUBLIC_API_BASE_URL: API_BASE,
    });

    web = spawn('pnpm', ['exec', 'next', 'start', '-p', String(WEB_PORT)], {
      cwd: webDir,
      env: { ...process.env, NEXT_PUBLIC_API_BASE_URL: API_BASE },
      stdio: 'ignore',
    });

    await waitFor(async () => {
      const r = await fetch(WEB_BASE);
      return r.ok;
    }, 'Next.js web server');

    await runCmd('pnpm', ['exec', 'playwright', 'test'], webDir, {
      E2E_WEB_URL: WEB_BASE,
      E2E_SCREENSHOT_DIR: screenshotDir,
      E2E_ADMIN_EMAIL: ADMIN_EMAIL,
      E2E_ADMIN_PASS: ADMIN_PASS,
    });
  } finally {
    web?.kill('SIGTERM');
    api?.kill('SIGTERM');
    py?.kill('SIGTERM');
    mongod?.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 500));
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

main().catch((err) => {
  console.error('E2E_FAILED:', err);
  process.exit(1);
});
