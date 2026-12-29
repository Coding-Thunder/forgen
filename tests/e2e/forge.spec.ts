import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

const SCREENSHOT_DIR =
  process.env.E2E_SCREENSHOT_DIR ?? path.resolve(process.cwd(), 'test-results/screenshots');

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'superadmin@forge-test.local';
const ADMIN_PASS = process.env.E2E_ADMIN_PASS ?? 'SuperAdminTestPass!2026';

function attachMonitors(page: Page, allowExpectedStatuses: number[] = []) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const networkFailures: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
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

test('Landing page and sample studio render cleanly with no Mock AI Mode badge', async ({ page }) => {
  const mon = attachMonitors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /let buyers see your finishes/i })).toBeVisible();
  await expect(page.getByText(/mock ai mode/i)).toHaveCount(0);

  // Test interactive material swatch switching on hero showcase.
  await page.getByRole('button', { name: /smoked european oak/i }).click();
  await expect(page.getByRole('slider', { name: /before and after/i })).toBeVisible();
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'after-01-home-desktop.png'), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow, 'Landing page must not horizontally overflow on mobile').toBe(false);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'after-02-home-mobile.png'), fullPage: true });

  // Sample studio page loads cleanly with zero errors.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/studio');
  await expect(page.getByRole('heading', { name: /compare finishes in perspective/i })).toBeVisible();
  await expect(page.getByText(/mock ai mode/i)).toHaveCount(0);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'after-03-studio-desktop.png'), fullPage: true });
  mon.assertClean();
});

test('Full business, storefront, Sharp surface preview, lead, notification & isolation journey', async ({
  browser,
}) => {
  const swatchBytes = await fs.readFile(path.resolve('public/images/swatch-terracotta.jpg'));
  const roomBytes = await fs.readFile(path.resolve('public/images/room-living.jpg'));

  // --- Tenant A (Alice) ---
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pageA = await ctxA.newPage();
  const monA = attachMonitors(pageA);

  await pageA.goto('/auth/register');
  await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'after-04-register.png') });
  await pageA.fill('#name', 'Alice E2E');
  await pageA.fill('#email', 'alice.e2e@forge-test.local');
  await pageA.fill('#password', 'AliceE2EPassword!2026');
  await pageA.getByRole('button', { name: /create account/i }).click();
  await pageA.waitForURL('**/dashboard');

  // Create Tenant A workspace.
  await pageA.fill('#ws-name', 'Atelier Stone Co');
  await pageA.fill('#ws-slug', 'atelier-stone-co');
  await pageA.getByRole('button', { name: /create workspace/i }).click();
  await expect(pageA.getByRole('link', { name: /open public visualizer/i })).toBeVisible();
  await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'after-05-dashboard.png'), fullPage: true });

  // Catalogue CRUD + real terracotta texture upload + edit + publish.
  await pageA.getByRole('link', { name: 'Catalogue', exact: true }).click();
  await pageA.waitForURL('**/dashboard/catalogue');
  await pageA.fill('#prod-sku', 'AT-TER-600');
  await pageA.fill('#prod-name', 'Siena Terracotta');
  await pageA.fill('#prod-desc', '600x600 matte porcelain floor tile');
  await pageA.getByRole('button', { name: /add product/i }).click();
  await expect(pageA.getByText('Siena Terracotta')).toBeVisible();

  await pageA.locator('input[type="file"]').first().setInputFiles({
    name: 'terracotta.jpg',
    mimeType: 'image/jpeg',
    buffer: swatchBytes,
  });
  await expect(pageA.locator('img[alt="Siena Terracotta"]')).toBeVisible();

  await pageA.getByRole('button', { name: 'Edit' }).click();
  await pageA.locator('input[aria-label="Product name"]').fill('Siena Terracotta Matte');
  await pageA.getByRole('button', { name: /save product/i }).click();
  await expect(pageA.getByText('Siena Terracotta Matte')).toBeVisible();

  await pageA.getByRole('button', { name: 'Publish' }).click();
  await expect(pageA.getByRole('article').getByText('ACTIVE')).toBeVisible();
  await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'after-06-catalogue.png'), fullPage: true });

  // Remaining dashboard navigation items — confirm zero dead links & human-readable team table.
  await pageA.getByRole('link', { name: 'Categories' }).click();
  await pageA.waitForURL('**/dashboard/categories');
  await expect(pageA.getByText('Tiles', { exact: true })).toBeVisible();

  await pageA.getByRole('link', { name: 'Projects' }).click();
  await pageA.waitForURL('**/dashboard/projects');
  await pageA.getByPlaceholder('Project name').fill('Living Room Remodel');
  await pageA.getByRole('button', { name: /create project/i }).click();
  await expect(pageA.getByText('Living Room Remodel')).toBeVisible();

  await pageA.getByRole('link', { name: 'Team & Roles', exact: true }).click();
  await pageA.waitForURL('**/dashboard/team');
  await expect(pageA.getByText('Alice E2E')).toBeVisible();
  await expect(pageA.getByText('alice.e2e@forge-test.local')).toBeVisible();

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
  await expect(pageA.locator('#brand-name')).toHaveValue('Atelier Stone Co');
  await pageA.getByRole('button', { name: /save branding/i }).click();
  await expect(pageA.getByText(/branding settings updated/i)).toBeVisible();

  monA.assertClean();

  // --- Public Customer Storefront (/v/atelier-stone-co) ---
  const custCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const custPage = await custCtx.newPage();
  const monCust = attachMonitors(custPage);

  await custPage.goto('/v/atelier-stone-co');
  await expect(custPage.getByText('Siena Terracotta Matte').first()).toBeVisible();
  await expect(custPage.getByText(/mock ai mode/i)).toHaveCount(0);

  await custPage.locator('input[type="file"]').first().setInputFiles({
    name: 'room-living.jpg',
    mimeType: 'image/jpeg',
    buffer: roomBytes,
  });
  await custPage.getByRole('button', { name: /generate visualization/i }).click();
  await expect(custPage.getByText('COMPLETED')).toBeVisible({ timeout: 25_000 });
  const previewImg = custPage.locator('img[alt="Generated preview"]');
  await expect(previewImg).toBeVisible();
  const previewWidth = await previewImg.evaluate((el) => (el as HTMLImageElement).naturalWidth);
  expect(previewWidth, 'Generated preview image must load cleanly').toBeGreaterThan(0);

  await custPage.fill('#lead-name', 'Maya Buyer');
  await custPage.fill('#lead-email', 'maya.e2e@buyer.test');
  await custPage.fill('#lead-msg', 'Need 300 sq ft');
  await custPage.getByRole('button', { name: /submit enquiry/i }).click();
  await expect(custPage.getByText(/enquiry has been sent/i)).toBeVisible();
  await custPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'after-07-visualizer-desktop.png'), fullPage: true });

  await custPage.setViewportSize({ width: 390, height: 844 });
  const mobileOverflow = await custPage.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(mobileOverflow, 'Visualizer must not horizontally overflow on mobile').toBe(false);
  await custPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'after-08-visualizer-mobile.png'), fullPage: true });
  monCust.assertClean();
  await custCtx.close();

  // Verify Tenant A sees lead & notification, and marks read.
  await pageA.getByRole('link', { name: 'Leads & Enquiries', exact: true }).click();
  await pageA.waitForURL('**/dashboard/leads');
  await expect(pageA.getByText('Maya Buyer')).toBeVisible();
  await pageA.screenshot({ path: path.join(SCREENSHOT_DIR, 'after-09-leads.png'), fullPage: true });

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

  await pageB.getByRole('link', { name: 'Catalogue', exact: true }).click();
  await expect(pageB.getByText('No products added yet')).toBeVisible();
  await expect(pageB.getByText('Siena Terracotta Matte')).toHaveCount(0);

  await pageB.getByRole('link', { name: 'Leads & Enquiries', exact: true }).click();
  await expect(pageB.getByText('Maya Buyer')).toHaveCount(0);

  await pageB.getByRole('link', { name: 'Projects' }).click();
  await expect(pageB.getByText('Living Room Remodel')).toHaveCount(0);

  await pageB.getByRole('link', { name: 'Notifications' }).click();
  await expect(pageB.getByText(/Maya Buyer/)).toHaveCount(0);

  await pageB.goto('/v/beta-marble-e2e');
  await expect(pageB.getByText('Siena Terracotta Matte')).toHaveCount(0);
  monB.assertClean();
  await ctxB.close();

  await pageA.getByRole('button', { name: /sign out/i }).click();
  await pageA.waitForURL('**/auth/login');
  await ctxA.close();
});

test('Admin realm isolation, clean login shell, AI-disabled health check & logout', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const monUnauth = attachMonitors(page, [401]);
  await page.goto('/admin');
  await expect(page.getByText(/super-admin authentication required/i)).toBeVisible();
  monUnauth.assertClean();

  const monAdmin = attachMonitors(page);
  await page.goto('/admin/login');
  // Confirm sidebar/Sign out are NOT rendered on admin login!
  await expect(page.getByRole('button', { name: /sign out/i })).toHaveCount(0);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'after-10-admin-login.png') });

  await page.fill('#admin-email', ADMIN_EMAIL);
  await page.fill('#admin-password', ADMIN_PASS);
  await page.getByRole('button', { name: /verify & enter admin/i }).click();
  await page.waitForURL('**/admin');
  await expect(page.getByText('READY')).toBeVisible();

  await page.getByRole('link', { name: 'Tenants' }).click();
  await page.waitForURL('**/admin/tenants');
  await expect(page.getByText('Atelier Stone Co')).toBeVisible();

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

  await page.getByRole('button', { name: /sign out/i }).click();
  await page.waitForURL('**/admin/login');
  monAdmin.assertClean();
  await ctx.close();
});
