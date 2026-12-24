const { test, expect } = require('@playwright/test');

test('home page loads', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/.+/);
});

test('school registration form is usable', async ({ page }) => {
  await page.goto('/#/school-register');
  await expect(page.getByRole('heading', { name: 'Register a school' })).toBeVisible();
  await expect(page.locator('#school-register-form')).toBeVisible();
});

test('login page exposes role selection', async ({ page }) => {
  await page.goto('/#/login');
  await expect(page.getByRole('button', { name: /Student/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Admin/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Staff/i })).toBeVisible();
});

test('mobile landing layout has no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('body')).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
});
