const { test, expect } = require('@playwright/test');

test('home page loads', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/.+/);
  await expect(page.getByRole('heading', { name: /Run your school with clarity/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Every school function/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Build a better digital campus/i })).toBeVisible();
  await expect(page.locator('.landing-footer')).toBeVisible();
});

test('school registration form is usable', async ({ page }) => {
  await page.goto('/#/school-register');
  await expect(page.getByRole('heading', { name: 'Register a school' })).toBeVisible();
  await expect(page.locator('#school-register-form')).toBeVisible();
  const slug = page.locator('#requestedSlug');
  await slug.fill('greenfield-college');
  expect(await slug.evaluate(input => input.validity.patternMismatch)).toBe(false);
  await slug.fill('Greenfield College');
  expect(await slug.evaluate(input => input.validity.patternMismatch)).toBe(true);
});

test('login page exposes role selection', async ({ page }) => {
  await page.goto('/#/login');
  await expect(page.getByRole('button', { name: /Student/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Admin/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Staff/i })).toBeVisible();
});

test('student academic and exam registrations send backend payloads', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'student');
    localStorage.setItem('token', 'test-token');
    localStorage.setItem('tenantSlug', 'greenfield');
  });

  const requests = [];
  let registeredCourses = [];
  let examRegistrations = [];
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api', '');
    let data = {};

    if (path === '/tenants/greenfield') {
      data = { tenant: { name: 'Greenfield College', settings: {} } };
    } else if (path === '/academics/sessions') {
      data = { sessions: [] };
    } else if (path === '/academics/semesters') {
      data = { semesters: [] };
    } else if (path === '/academics/programmes') {
      data = { programmes: [] };
    } else if (path === '/academics/offerings') {
      data = { offerings: [] };
    } else if (path === '/faculties') {
      data = [];
    } else if (path === '/departments') {
      data = { departments: [] };
    } else if (path === '/students/courses') {
      data = { courses: registeredCourses };
    } else if (path === '/students/courses/register') {
      const body = request.postDataJSON();
      requests.push({ method: request.method(), path, body });
      registeredCourses = [{ courseId: body.courseId, name: 'Introduction to Computing' }];
      data = { message: 'Course registered' };
    } else if (path === '/students/courses/unregister') {
      const body = request.postDataJSON();
      requests.push({ method: request.method(), path, body });
      registeredCourses = [];
      data = { message: 'Course unregistered' };
    } else if (path === '/exams') {
      data = { exams: [{ _id: 'exam1', title: 'Midterm', status: 'published', maxScore: 100 }] };
    } else if (path === '/exams/results/published') {
      data = { results: [] };
    } else if (path === '/exams/exam1/attempts') {
      requests.push({ method: request.method(), path, body: request.postDataJSON() });
      data = { attempt: { _id: 'attempt1' }, durationMinutes: 60 };
    } else if (path === '/exams/attempts/attempt1/submit') {
      requests.push({ method: request.method(), path, body: request.postDataJSON() });
      data = { message: 'Attempt submitted' };
    } else if (path === '/students/exams') {
      data = { exams: examRegistrations };
    } else if (path === '/students/exams/register') {
      const body = request.postDataJSON();
      requests.push({ method: request.method(), path, body });
      examRegistrations = body.courseIds.map(courseId => ({ courseId, name: 'Introduction to Computing' }));
      data = { message: 'Exam registration submitted' };
    } else if (path === '/students/exams/clear') {
      const body = request.postDataJSON();
      requests.push({ method: request.method(), path, body });
      examRegistrations = [];
      data = { message: 'Exam registrations cleared' };
    } else if (path === '/students/library') {
      data = { resources: [{ id: 'material1', title: 'Course notes', courseName: 'Introduction to Computing', type: 'application/pdf', fileName: 'notes.pdf', visibility: 'enrolled', available: true, assetId: 'asset1' }] };
    } else if (path === '/files/asset1/download') {
      requests.push({ method: request.method(), path });
      data = { downloadUrl: 'https://downloads.example.test/course-notes.pdf' };
    }

    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });
  await page.route('https://downloads.example.test/course-notes.pdf', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<h1>Download ready</h1>'
  }));

  await page.goto('/?school=greenfield#/academics');
  await page.locator('#legacy-course-form [name="courseId"]').fill('CS101');
  await page.getByRole('button', { name: 'Register by course ID' }).click();
  await expect(page.getByText('Introduction to Computing')).toBeVisible();

  await page.goto('/?school=greenfield#/exams');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.locator('#exam-submit-form [name="answers"]').fill('{"q1":"a"}');
  await page.getByRole('button', { name: 'Submit attempt' }).click();
  await expect(page.locator('#exam-submit-form')).toHaveCount(0);
  await page.locator('#legacy-exam-courses').selectOption('CS101');
  await page.getByRole('button', { name: 'Register for exams' }).click();
  await expect(page.locator('#legacy-exams-to-clear option')).toHaveCount(1);
  await page.locator('#legacy-exams-to-clear').selectOption('CS101');
  await page.getByRole('button', { name: 'Clear selected registrations' }).click();
  await page.goto('/?school=greenfield#/academics');
  await page.locator('[data-unregister-legacy-course="CS101"]').click();
  await page.goto('/?school=greenfield#/library');
  await expect(page.getByText('Course notes')).toBeVisible();
  await page.getByRole('button', { name: 'Download' }).click();
  await expect(page.getByRole('heading', { name: 'Download ready' })).toBeVisible();

  expect(requests).toEqual([
    { method: 'POST', path: '/students/courses/register', body: { courseId: 'CS101' } },
    { method: 'POST', path: '/exams/exam1/attempts', body: {} },
    { method: 'POST', path: '/exams/attempts/attempt1/submit', body: { answers: { q1: 'a' } } },
    { method: 'POST', path: '/students/exams/register', body: { courseIds: ['CS101'] } },
    { method: 'DELETE', path: '/students/exams/clear', body: { courseIds: ['CS101'] } },
    { method: 'DELETE', path: '/students/courses/unregister', body: { courseId: 'CS101' } },
    { method: 'GET', path: '/files/asset1/download' }
  ]);
});

test('staff can inspect exam attempts and publish a result', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'staff');
    localStorage.setItem('token', 'staff-test-token');
    localStorage.setItem('tenantSlug', 'greenfield');
  });

  const requests = [];
  const attempt = {
    _id: 'attempt1',
    status: 'submitted',
    submittedAt: '2026-12-24T12:00:00.000Z',
    exam: { _id: 'exam1', title: 'Midterm', maxScore: 100 },
    student: { _id: 'student1', Firstname: 'Jane', Lastname: 'Doe', studentId: 'S-1' }
  };
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api', '');
    let data = {};
    if (path === '/tenants/greenfield') data = { tenant: { name: 'Greenfield College', settings: {} } };
    else if (path === '/exams') data = { exams: [] };
    else if (path === '/exams/results/published') data = { results: [] };
    else if (path === '/academics/offerings') data = { offerings: [] };
    else if (path === '/exams/attempts') data = { attempts: [attempt] };
    else if (path === '/exams/attempts/attempt1') data = { attempt: { ...attempt, answers: { q1: 'answer' } } };
    else if (path === '/exams/results') {
      requests.push({ method: request.method(), path, body: request.postDataJSON() });
      data = { result: { score: 75 } };
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });

  await page.goto('/?school=greenfield#/exams');
  await expect(page.getByText('Jane Doe')).toBeVisible();
  await page.getByRole('button', { name: 'View answers' }).click();
  await expect(page.locator('.code-block')).toContainText('"q1": "answer"');
  await page.locator('[data-close-workspace-modal]').click();
  await page.locator('[data-use-exam-attempt="attempt1"]').click();
  await page.locator('#exam-result-form [name="score"]').fill('75');
  await page.locator('#exam-result-form button[type="submit"]').click();
  expect(requests).toEqual([{
    method: 'POST',
    path: '/exams/results',
    body: { exam: 'exam1', attempt: 'attempt1', student: 'student1', score: 75 }
  }]);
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
