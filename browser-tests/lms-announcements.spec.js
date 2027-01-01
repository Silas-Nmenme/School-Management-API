const { test, expect } = require('@playwright/test');

test('students can open assignment details, submit work, and view notifications', async ({ page }) => {
  const token = `header.${Buffer.from(JSON.stringify({
    id: 'student-1',
    role: 'student',
    exp: 4102444800
  })).toString('base64url')}.signature`;
  let unread = 2;
  let submitted = false;

  await page.addInitScript(({ studentToken }) => {
    window.SCHOOL_API_BASE_URL = 'https://lms-test.example/api';
    localStorage.setItem('tenantSlug', 'greenfield');
    localStorage.setItem('userRole', 'student');
    localStorage.setItem('token', studentToken);
    localStorage.setItem('userEmail', 'student@greenfield.edu');
  }, { studentToken: token });

  await page.route('https://lms-test.example/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api', '');
    if (path === '/tools/notifications/read') unread = 0;

    const data = path === '/tenants/greenfield'
      ? { tenant: { name: 'Greenfield College', settings: {} } }
      : path === '/lms/assignments'
        ? { assignments: [{
          _id: 'assignment-1',
          title: 'Write more about it',
          instructions: 'Explain the topic, cite two sources, and submit a concise response.',
          dueAt: '2026-12-31T15:10:00.000Z',
          maxScore: 20,
          status: 'published',
          offering: { course: { name: 'English Studies' } }
        }] }
        : path === '/tools/notifications'
          ? {
            unread,
            items: unread ? [{ title: 'School update', body: 'The library will close early today.', createdAt: '2026-01-01T12:00:00.000Z' }] : []
          }
          : path === '/lms/submissions' && request.method() === 'POST'
            ? (submitted = true, { submission: { _id: 'submission-1' } })
            : path === '/lms/materials'
              ? { materials: [] }
              : path === '/lms/attendance'
                ? { attendance: [] }
                : path === '/lms/attendance/courses'
                  ? { courses: [] }
                  : {};

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(data)
    });
  });

  await page.goto('/?school=greenfield#/lms');
  await expect(page.getByRole('button', { name: 'View and submit' })).toBeVisible();
  await expect(page.locator('[data-notification-badge]')).toHaveText('2');

  await page.getByRole('button', { name: 'View and submit' }).click();
  await expect(page.getByText('Explain the topic, cite two sources, and submit a concise response.')).toBeVisible();
  await page.locator('#assignment-text').fill('My completed response.');
  await page.getByRole('button', { name: 'Submit assignment' }).click();
  await expect.poll(() => submitted).toBe(true);
  await expect(page.getByText('Assignment submitted')).toBeVisible();

  await page.getByRole('button', { name: /Announcements/ }).click();
  await expect(page.getByRole('heading', { name: 'Announcements and notifications' })).toBeVisible();
  await expect(page.getByText('The library will close early today.')).toBeVisible();
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.locator('[data-notification-badge]')).toBeHidden();
  await expect(page.getByText('No announcements or notifications yet.')).toBeVisible();
});
