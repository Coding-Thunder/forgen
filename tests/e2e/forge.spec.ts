import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

const SCREENSHOT_DIR =
  process.env.E2E_SCREENSHOT_DIR ?? path.resolve(process.cwd(), 'test-results/screenshots');

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'superadmin@forge-test.local';
const ADMIN_PASS = process.env.E2E_ADMIN_PASS ?? 'SuperAdminTestPass!2026';

// Valid 1x1 PNG buffer for real browser multipart uploads.
const VALID_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

function attachMonitors(page: Page, allowExpectedStatuses: number[] = []) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const networkFailures: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Browser logs expected 401/403 network messages when verifying guards.
      if (allowExpectedStatuses.some((s) => text.includes(String(s)))) {
        return;
      }
      consoleErrors.push(text);
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('response', (res) => {
    const status = res.status();
    if (status >= 400 && !allowExpectedStatuses.includes(status)) {
      networkFailures.push(`${status} ${res.request().method()} ${res.url()}`);
    }
  });

  return {
    assertClean() {
      expect(pageErrors, `Page errors: ${pageErrors.join(' | ')}`).toEqual([]);
      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(networkFailures, `Network failures: ${networkFailures.join(' | ')}`).toEqual([]);
    },
  };
}

test('Landing page renders cleanly on desktop and mobile', async ({ page }) => {
  const mon = attachMonitors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /see your products in their own rooms/i })).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-landing.png'), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow, 'Landing page must not horizontally overflow on mobile').toBe(false);
  mon.assertClean();
});

test('Full business, storefront, non-AI visualization, lead, notification & isolation journey', async ({
  browser,
}) => {
  // --- Tenant A (Alice) ---
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pageA = await ctxA.newPage();
  const monA = attachMonitors(pageA);

  await pageA.goto('/auth/register');
  await pageA.fill('#name', 'Alice E2E');
  await pageA.fill('#email', 'alice.e2e@forge-test.local');
  await pageA.fill('#password', 'AliceE2EPassword!2026');
  await pageA.getByRole('button', { name: /create account/i }).click();
  await pageA.waitForURL('**/dashboard');

  // Create Tenant A workspace.
  await pageA.fill('#ws-name', 'Alpha Tiles E2E');
  await pageA.fill('#ws-slug', 'alpha-tiles-e2e');
  await pageA.getByRole('button', { name: /create workspace/i }).click();
  await expect(pageA.getByRole('link', { name: /open public visualizer/i })).toBeVisible();

  // Catalogue CRUD + image upload + edit + publish.
  await pageA.getByRole('link', { name: 'Catalogue' }).click();
  await pageA.waitForURL('**/dashboard/catalogue');
  await pageA.fill('#prod-sku', 'E2E-TILE-1');
  await pageA.fill('#prod-name', 'Carrara Satin Tile');
  await pageA.fill('#prod-desc', '600x600 porcelain');
  await pageA.getByRole('button', { name: /add product/i }).click();
  await expect(pageA.getByText('Carrara Satin Tile')).toBeVisible();

  // Upload real PNG asset.
  const fileInput = pageA.locator('input[type="file"]').first();
  await fileInput.setInputFiles({
    name: 'carrara.png',
    mimeType: 'image/png',
    buffer: VALID_PNG_BYTES,
  });
  await expect(pageA.locator('img[alt="Carrara Satin Tile"]')).toBeVisible();

  // Edit product.
  await pageA.getByRole('button', { name: 'Edit' }).click();
  await pageA.locator('input[aria-label="Product name"]').fill('Carrara Satin Pro');
  await pageA.getByRole('button', { name: /save product/i }).click();
  await expect(pageA.getByText('Carrara Satin Pro')).toBeVisible();

  // Publish product.
  await pageA.getByRole('button', { name: 'Publish' }).click();
  await expect(pageA.getByText('ACTIVE')).toBeVisible();
  await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-catalogue.png'), fullPage: true });

  // Visit remaining dashboard navigation items to prove zero dead links / errors.
  await pageA.getByRole('link', { name: 'Categories' }).click();
  await pageA.waitForURL('**/dashboard/categories');
  await expect(pageA.getByText('Tiles', { exact: true })).toBeVisible();

  await pageA.getByRole('link', { name: 'Projects' }).click();
  await pageA.waitForURL('**/dashboard/projects');
  await pageA.getByPlaceholder('Project name').fill('Living Room Remodel');
  await pageA.getByRole('button', { name: /create project/i }).click();
  await expect(pageA.getByText('Living Room Remodel')).toBeVisible();

  await pageA.getByRole('link', { name: 'Team & Roles' }).click();
  await pageA.waitForURL('**/dashboard/team');
  await expect(pageA.locator('span', { hasText: 'owner' }).first()).toBeVisible();

  await pageA.getByRole('link', { name: 'API Keys' }).click();
  await pageA.waitForURL('**/dashboard/api-keys');
  await pageA.getByPlaceholder('Key name').fill('Storefront Read');
  await pageA.getByRole('button', { name: /create api key/i }).click();
  await expect(pageA.getByText(/copy this key now/i)).toBeVisible();
  await pageA.getByRole('button', { name: 'Revoke' }).click();
  await expect(pageA.getByText('revoked')).toBeVisible();

  await pageA.getByRole('link', { name: 'Activity Logs' }).click();
  await pageA.waitForURL('**/dashboard/activity');
  await expect(pageA.getByText('product.created')).toBeVisible();

  await pageA.getByRole('link', { name: 'Credits & Usage' }).click();
  await pageA.waitForURL('**/dashboard/credits');
  await expect(pageA.getByText('Available credits')).toBeVisible();

  await pageA.getByRole('link', { name: 'Branding' }).click();
  await pageA.waitForURL('**/dashboard/branding');
  await expect(pageA.locator('#brand-name')).toHaveValue('Alpha Tiles E2E');
  await pageA.getByRole('button', { name: /save branding/i }).click();
  await expect(pageA.getByText(/branding settings updated/i)).toBeVisible();

  monA.assertClean();

  // --- Public Customer Storefront (/v/alpha-tiles-e2e) ---
  const custCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const custPage = await custCtx.newPage();
  const monCust = attachMonitors(custPage);

  await custPage.goto('/v/alpha-tiles-e2e');
  await expect(custPage.getByText('Carrara Satin Pro')).toBeVisible();

  // Upload room photo & select product & run NON-AI in-process Sharp homography composite!
  await custPage.locator('input[type="file"]').setInputFiles({
    name: 'room.png',
    mimeType: 'image/png',
    buffer: VALID_PNG_BYTES,
  });
  await custPage.getByRole('button', { name: /select a product/i }).click();
  await custPage.getByRole('button', { name: /generate visualization/i }).click();
  await expect(custPage.getByText('COMPLETED')).toBeVisible({ timeout: 25_000 });
  const previewImg = custPage.locator('img[alt="Generated preview"]');
  await expect(previewImg).toBeVisible();
  const previewWidth = await previewImg.evaluate((el) => (el as HTMLImageElement).naturalWidth);
  expect(previewWidth, 'Generated preview image must load cleanly').toBeGreaterThan(0);

  // Submit enquiry -> creates lead + notification for Tenant A.
  await custPage.fill('#lead-name', 'Maya Buyer');
  await custPage.fill('#lead-email', 'maya.e2e@buyer.test');
  await custPage.fill('#lead-msg', 'Need 300 sq ft');
  await custPage.getByRole('button', { name: /submit enquiry/i }).click();
  await expect(custPage.getByText(/enquiry has been sent/i)).toBeVisible();
  await custPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-visualizer.png'), fullPage: true });

  // Mobile responsive check on visualizer.
  await custPage.setViewportSize({ width: 390, height: 844 });
  const mobileOverflow = await custPage.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(mobileOverflow, 'Visualizer must not horizontally overflow on mobile').toBe(false);
  await custPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-visualizer.png'), fullPage: true });
  monCust.assertClean();
  await custCtx.close();

  // Verify Tenant A sees the lead & auto-created notification and marks read.
  await pageA.getByRole('link', { name: 'Leads & Enquiries' }).click();
  await pageA.waitForURL('**/dashboard/leads');
  await expect(pageA.getByText('Maya Buyer')).toBeVisible();

  await pageA.getByRole('link', { name: 'Notifications' }).click();
  await pageA.waitForURL('**/dashboard/notifications');
  await expect(pageA.getByText(/Maya Buyer/)).toBeVisible();
  await pageA.getByRole('button', { name: /mark read/i }).click();
  await expect(pageA.getByText('Unread: 0')).toBeVisible();

  // --- Tenant B (Bob) Browser Isolation Check ---
  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pageB = await ctxB.newPage();
  const monB = attachMonitors(pageB);

  await pageB.goto('/auth/register');
  await pageB.fill('#name', 'Bob E2E');
  await pageB.fill('#email', 'bob.e2e@forge-test.local');
  await pageB.fill('#password', 'BobE2EPassword!2026');
  await pageB.getByRole('button', { name: /create account/i }).click();
  await pageB.waitForURL('**/dashboard');

  await pageB.fill('#ws-name', 'Beta Marble E2E');
  await pageB.fill('#ws-slug', 'beta-marble-e2e');
  await pageB.getByRole('button', { name: /create workspace/i }).click();
  await expect(pageB.getByRole('link', { name: /open public visualizer/i })).toBeVisible();

  await pageB.getByRole('link', { name: 'Catalogue' }).click();
  await expect(pageB.getByText('No products added yet')).toBeVisible();
  await expect(pageB.getByText('Carrara Satin Pro')).toHaveCount(0);

  await pageB.getByRole('link', { name: 'Leads & Enquiries' }).click();
  await expect(pageB.getByText('Maya Buyer')).toHaveCount(0);

  await pageB.getByRole('link', { name: 'Projects' }).click();
  await expect(pageB.getByText('Living Room Remodel')).toHaveCount(0);

  await pageB.getByRole('link', { name: 'Notifications' }).click();
  await expect(pageB.getByText(/Maya Buyer/)).toHaveCount(0);

  await pageB.goto('/v/beta-marble-e2e');
  await expect(pageB.getByText('Carrara Satin Pro')).toHaveCount(0);
  monB.assertClean();
  await ctxB.close();

  // Tenant A logout revokes session cleanly.
  await pageA.getByRole('button', { name: /sign out/i }).click();
  await pageA.waitForURL('**/auth/login');
  await ctxA.close();
});

test('Admin realm isolation, login, navigation, AI-disabled health check & logout', async ({
  browser,
}) => {
  // Confirm unauthenticated /admin displays rejection error (expected 401).
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const monUnauth = attachMonitors(page, [401]);
  await page.goto('/admin');
  await expect(page.getByText(/super-admin authentication required/i)).toBeVisible();
  monUnauth.assertClean();

  // Sign in via dedicated admin login.
  const monAdmin = attachMonitors(page);
  await page.goto('/admin/login');
  await page.fill('#admin-email', ADMIN_EMAIL);
  await page.fill('#admin-password', ADMIN_PASS);
  await page.getByRole('button', { name: /verify & enter admin/i }).click();
  await page.waitForURL('**/admin');
  await expect(page.getByText('READY')).toBeVisible();

  await page.getByRole('link', { name: 'Tenants' }).click();
  await page.waitForURL('**/admin/tenants');
  await expect(page.getByText('Alpha Tiles E2E')).toBeVisible();

  await page.getByRole('link', { name: 'Users' }).click();
  await page.waitForURL('**/admin/users');
  await expect(page.getByText('alice.e2e@forge-test.local')).toBeVisible();

  await page.getByRole('link', { name: 'Plans & Subscriptions' }).click();
  await page.waitForURL('**/admin/plans');
  await page.getByPlaceholder('starter', { exact: true }).fill('e2e-starter');
  await page.getByPlaceholder('Starter Plan', { exact: true }).fill('E2E Starter');
  await page.getByRole('button', { name: /save changes/i }).click();
  await expect(page.getByText('E2E Starter')).toBeVisible();

  await page.getByRole('link', { name: 'Content Management' }).click();
  await page.waitForURL('**/admin/cms');
  await page.getByPlaceholder('key').fill('banner');
  await page.getByPlaceholder('value').fill('Staging Validation');
  await page.getByRole('button', { name: /save changes/i }).click();
  await expect(page.getByText('Staging Validation')).toBeVisible();

  await page.getByRole('link', { name: 'Platform Settings' }).click();
  await page.waitForURL('**/admin/settings');
  await page.getByPlaceholder('setting_key').fill('staging_mode');
  await page.getByPlaceholder('value').fill('true');
  await page.getByRole('button', { name: /save changes/i }).click();
  await expect(page.getByText('staging_mode')).toBeVisible();

  await page.getByRole('link', { name: 'Audit Logs' }).click();
  await page.waitForURL('**/admin/audit-logs');
  await expect(page.getByText('admin.plan_created')).toBeVisible();

  await page.getByRole('link', { name: 'System Health' }).click();
  await page.waitForURL('**/admin/health');
  await expect(page.getByText('"enabled": false')).toBeVisible();
  await expect(page.getByText('"mode": "in_process_sharp"')).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-admin-health.png'), fullPage: true });

  await page.getByRole('button', { name: /sign out/i }).click();
  await page.waitForURL('**/admin/login');
  monAdmin.assertClean();
  await ctx.close();
});
