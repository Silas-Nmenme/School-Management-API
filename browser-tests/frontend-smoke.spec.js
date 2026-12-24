const { test, expect } = require('@playwright/test');

test('home page loads', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/.+/);
});

test('school registration form is usable', async ({ page }) => {
  await page.goto('/Schoolregister/register.html');
  await expect(page.getByRole('heading', { name: 'Register your school' })).toBeVisible();
  await expect(page.locator('#tenantForm')).toBeVisible();
});

test('login page exposes role selection', async ({ page }) => {
  await page.goto('/Login/login.html');
  await expect(page.getByRole('button', { name: /Student/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Admin/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Staff/i })).toBeVisible();
});
