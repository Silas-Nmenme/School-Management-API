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
  const schoolType = page.locator('#school-register-form [name="schoolType"]');
  await expect(schoolType).toContainText('Primary school');
  await expect(schoolType).toContainText('Secondary school');
  await expect(schoolType).toContainText('University');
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

test('accepted student first sign-in requires a password change before the dashboard', async ({ page }) => {
  await page.addInitScript(() => {
    window.SCHOOL_API_BASE_URL = 'https://onboarding-test.example/api';
    localStorage.setItem('tenantSlug', 'greenfield');
  });
  const temporaryToken = `header.${Buffer.from(JSON.stringify({
    id: 'student-1',
    role: 'student',
    mustChangePassword: true,
    exp: 4102444800
  })).toString('base64url')}.signature`;
  const activeToken = `header.${Buffer.from(JSON.stringify({
    id: 'student-1',
    role: 'student',
    exp: 4102444800
  })).toString('base64url')}.signature`;

  await page.route('https://onboarding-test.example/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api', '');
    if (path === '/students/login') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: temporaryToken, mustChangePassword: true })
      });
      return;
    }
    if (path === '/students/change-password') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: activeToken, mustChangePassword: false })
      });
      return;
    }
    const data = path === '/tenants/greenfield'
      ? { tenant: { name: 'Greenfield College', settings: {} } }
      : path === '/students/profile'
        ? { profile: { Firstname: 'Test', Lastname: 'Student' } }
        : {};
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });

  await page.goto('/?school=greenfield#/login');
  await page.locator('#login-form input[name="email"]').fill('student@greenfield.edu');
  await page.locator('#login-form input[name="password"]').fill('Temporary1');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/#\/change-password$/);
  await page.locator('#student-password-change-form input[name="currentPassword"]').fill('Temporary1');
  await page.locator('#student-password-change-form input[name="newPassword"]').fill('NewSecurePassword1');
  await page.locator('#student-password-change-form input[name="confirmPassword"]').fill('NewSecurePassword1');
  await page.getByRole('button', { name: 'Set password and continue' }).click();
  await expect(page).toHaveURL(/#\/student$/);
  await expect(page.getByRole('heading', { name: /Student workspace/i })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('token'))).toBe(activeToken);
});

test('student self-registration directs applicants to school admissions', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tenantSlug', 'greenfield'));
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api', '');
    const data = path === '/tenants/greenfield'
      ? { tenant: { name: 'Greenfield College', settings: {} } }
      : {};
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });
  await page.goto('/?school=greenfield#/register');
  await expect(page.getByRole('heading', { name: 'Apply to your school' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start admission application' })).toBeVisible();
  await expect(page.locator('#student-register-form')).toHaveCount(0);
});

test('signed-in users return to their role dashboard and keep sessions through refresh and back', async ({ page }) => {
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api', '');
    let data = {};
    if (path === '/tenants/greenfield') data = { tenant: { name: 'Greenfield College', settings: {} } };
    if (path === '/tenants/platform/stats') {
      data = { schools: {}, plans: {}, totals: {}, pending: [], endingTrials: [], revenue: [] };
    }
    if (path === '/students/profile') data = { profile: { Firstname: 'Test', Lastname: 'Student' } };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });
  await page.goto('/?school=greenfield#/login');

  for (const { role, dashboard } of [
    { role: 'admin', dashboard: 'admin' },
    { role: 'staff', dashboard: 'staff' },
    { role: 'student', dashboard: 'student' },
    { role: 'superadmin', dashboard: 'platform' }
  ]) {
    await page.evaluate(({ role, dashboard }) => {
      const token = `header.${btoa(JSON.stringify({ role, exp: 4102444800 }))}.signature`;
      localStorage.setItem('token', token);
      localStorage.setItem('userRole', role);
      localStorage.setItem('tenantSlug', 'greenfield');
      if (role === 'admin' || role === 'superadmin') localStorage.setItem('adminToken', token);
      if (role === 'staff') localStorage.setItem('staffToken', token);
      location.hash = `#/${dashboard}`;
    }, { role, dashboard });
    await expect(page).toHaveURL(new RegExp(`#/${dashboard}$`));
    await expect(page.locator('.sidebar .brand')).toHaveAttribute('href', `#/${dashboard}`);
    await page.locator('.sidebar .brand').click();
    await expect(page).not.toHaveURL(/#\/login$/);
    await expect(page.locator('.sidebar .brand')).toHaveAttribute('href', `#/${dashboard}`);
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeTruthy();

    await page.evaluate(() => { location.hash = '#/login'; });
    await expect(page).toHaveURL(new RegExp(`#/${dashboard}$`));
    await expect(page.locator('#login-form')).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`#/${dashboard}$`));
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeTruthy();
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`#/${dashboard}$`));
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeTruthy();
  }

  await page.evaluate(() => {
    const expired = `header.${btoa(JSON.stringify({ role: 'student', exp: 1 }))}.signature`;
    localStorage.setItem('userRole', 'student');
    localStorage.setItem('token', expired);
    location.hash = '#/student';
  });
  await expect(page.locator('#login-form')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
});

test('school administrator dashboard shows real operations metrics', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'admin');
    localStorage.setItem('token', 'admin-test-token');
    localStorage.setItem('tenantSlug', 'greenfield');
  });
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api', '');
    const data = path === '/tenants/greenfield'
      ? { tenant: { name: 'Greenfield College', settings: {} } }
      : path === '/admin/dashboard/overview'
        ? {
            totalStudents: 120,
            activeCourses: 24,
            staffMembers: 18,
            pendingApplications: 6,
            totalApplications: 40,
            recentApplications: [],
            pendingCourseRegistrations: 3,
            openInvoices: 9,
            upcomingExams: 2
          }
        : path === '/desk/results/pending'
          ? { results: [{ _id: 'result-1' }, { _id: 'result-2' }] }
        : {};
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });

  await page.goto('/?school=greenfield#/admin');
  await expect(page.getByText('Course requests to review')).toBeVisible();
  await expect(page.getByText('Upcoming examinations')).toBeVisible();
  await expect(page.locator('.metric-card').filter({ hasText: 'Results awaiting approval' })).toContainText('2');
  await expect(page.locator('.metric-card').filter({ hasText: 'Course requests to review' })).toContainText('3');
  await expect(page.locator('.metric-card').filter({ hasText: 'Open fee invoices' })).toContainText('9');
});

test('superadmin can search and filter school tenants', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'superadmin');
    localStorage.setItem('token', 'platform-test-token');
  });
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace('/api', '');
    const allTenants = [
      { _id: 'school1', name: 'Greenfield College', slug: 'greenfield', status: 'active', contactEmail: 'office@greenfield.test' },
      { _id: 'school2', name: 'Lakeside Institute', slug: 'lakeside', status: 'pending', contactEmail: 'office@lakeside.test' }
    ];
    let data = {};
    if (path === '/tenants/platform') {
      const status = url.searchParams.get('status');
      const search = (url.searchParams.get('search') || '').toLowerCase();
      const tenants = allTenants.filter(tenant =>
        (status === 'all' || tenant.status === status) &&
        `${tenant.name} ${tenant.slug} ${tenant.contactEmail}`.toLowerCase().includes(search)
      );
      data = {
        tenants,
        pagination: { page: 1, limit: 25, total: tenants.length, pages: tenants.length ? 1 : 0 }
      };
    } else if (path === '/tenants/platform/stats') {
      data = {
        schools: { active: 1, pending: 1 },
        plans: { trial: 1 },
        subscriptionStatuses: { active: 1, trial: 1 },
        totals: { students: 10, staff: 2, admins: 2 },
        pending: [],
        endingTrials: [],
        expiredTrials: [],
        revenue: []
      };
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });

  await page.goto('/#/platform');
  await expect(page.getByText('Active subscriptions')).toBeVisible();
  await expect(page.getByText('Greenfield College')).toBeVisible();
  await expect(page.getByText('Lakeside Institute')).toBeVisible();
  await page.getByLabel('Filter schools by status').selectOption('pending');
  await expect(page.getByText('Lakeside Institute')).toBeVisible();
  await expect(page.getByText('Greenfield College')).toHaveCount(0);
  await page.getByLabel('Search schools').fill('unknown-school');
  await expect(page.getByText('No schools match these filters.')).toBeVisible();
});

test('superadmin can inspect schools, manage subscriptions, list members, and provision an admin', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'superadmin');
    localStorage.setItem('token', 'platform-test-token');
  });
  const requests = [];
  const platformPaths = [];
  const school = {
    _id: '507f1f77bcf86cd799439011',
    name: 'Greenfield College',
    slug: 'greenfield',
    status: 'active',
    contactEmail: 'office@greenfield.test',
    contactPhone: '+2348000000000',
    createdAt: '2026-01-01T00:00:00.000Z',
    address: { city: 'Enugu', country: 'Nigeria' },
    profile: { website: 'https://greenfield.test', schoolType: 'University' }
  };
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api', '');
    platformPaths.push(`${request.method()} ${path}`);
    let data = {};
    if (path === '/tenants/platform') {
      data = { tenants: [school], pagination: { page: 1, limit: 25, total: 1, pages: 1 } };
    } else if (path === '/tenants/platform/stats') {
      data = { schools: { active: 1 }, plans: {}, subscriptionStatuses: {}, totals: {}, pending: [], endingTrials: [], expiredTrials: [], revenue: [] };
    } else if (path === `/tenants/platform/${school._id}`) {
      data = { tenant: school, subscription: { plan: 'basic', status: 'active' }, totals: { students: 12, staff: 3, admins: 1, memberships: 1 } };
    } else if (path === `/tenants/platform/${school._id}/subscription` && request.method() === 'GET') {
      data = { subscription: { plan: 'basic', status: 'active', limits: { students: 100, staff: 10, courses: 50, storageMb: 500 }, features: ['lms'] } };
    } else if (path === `/tenants/platform/${school._id}/subscription` && request.method() === 'PATCH') {
      requests.push({ path, method: request.method(), body: request.postDataJSON() });
      data = { subscription: request.postDataJSON() };
    } else if (path === `/tenants/platform/${school._id}/memberships`) {
      data = { memberships: [{ userModel: 'Admin', role: 'school_admin', isActive: true, user: { name: 'School Admin', email: 'admin@greenfield.test' } }] };
    } else if (path === `/tenants/platform/${school._id}/admin` && request.method() === 'POST') {
      requests.push({ path, method: request.method(), body: request.postDataJSON() });
      data = { success: true };
    } else if (path === `/tenants/platform/${school._id}/status` && request.method() === 'PATCH') {
      requests.push({ path, method: request.method(), body: request.postDataJSON() });
      data = { success: true };
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });

  await page.goto('/#/platform');
  await page.locator('#platform-schools [data-platform-school]').click();
  expect(platformPaths).toContain(`GET /tenants/platform/${school._id}`);
  await expect(page.locator('.modal-backdrop .modal')).toContainText('Greenfield College');
  await expect(page.locator('.modal-backdrop .modal')).toContainText('12 / 3 / 1');
  await page.locator('.modal-header [data-close-modal]').click();

  await page.getByRole('button', { name: 'Subscription' }).click();
  await page.locator('.modal-backdrop #tenant-subscription-form [name="plan"]').selectOption('premium');
  await expect(page.locator('#tenant-subscription-form')).toContainText('Privileges and usage limits are fixed by the billing plan');
  await expect(page.locator('#tenant-subscription-form [name="limits"]')).toHaveCount(0);
  await expect(page.locator('#tenant-subscription-form [name="features"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => requests.some(request => request.method === 'PATCH' && request.path.endsWith('/subscription'))).toBe(true);
  expect(requests.find(request => request.path.endsWith('/subscription')).body).toMatchObject({
    plan: 'premium',
    status: 'active'
  });

  await page.getByRole('button', { name: 'Members' }).click();
  await expect(page.locator('.modal-backdrop .modal')).toContainText('admin@greenfield.test');
  await page.locator('.modal-header [data-close-workspace-modal]').click();

  await page.getByRole('button', { name: 'Provision admin' }).click();
  await page.locator('#provision-form [name="name"]').fill('New Admin');
  await page.locator('#provision-form [name="email"]').fill('new-admin@greenfield.test');
  await page.locator('#provision-form [name="password"]').fill('TemporaryPass1');
  await page.getByRole('button', { name: 'Provision', exact: true }).click();
  await expect.poll(() => requests.some(request => request.method === 'POST' && request.path.endsWith('/admin'))).toBe(true);

  await page.getByRole('button', { name: 'Suspend' }).click();
  await expect.poll(() => requests.some(request => request.path.endsWith('/status') && request.body.status === 'suspended')).toBe(true);
});

test('legacy superadmin dashboard link opens the main platform workspace', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'superadmin');
    localStorage.setItem('token', 'platform-test-token');
  });
  await page.goto('/Superadmin/dashboard.html');
  await expect(page).toHaveURL(/#\/platform$/);
  await expect(page.getByRole('heading', { name: 'Institution network' })).toBeVisible();
});

test('student can request eligible courses, submit an exam, and pay an invoice', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'student');
    localStorage.setItem('token', 'test-token');
    localStorage.setItem('tenantSlug', 'greenfield');
  });

  const requests = [];
  let registrations = [];
  const offering = {
    _id: 'offering1',
    status: 'open',
    capacity: 60,
    course: { courseId: 'CS101', name: 'Introduction to Computing' },
    programme: { name: 'Computer Science', department: { name: 'Computing' } },
    academicSession: { name: '2026/2027', code: '2026' },
    semester: { name: 'First', code: '1' }
  };
  const exam = {
    _id: 'exam1',
    title: 'Midterm',
    status: 'published',
    maxScore: 100,
    startsAt: new Date(Date.now() - 60_000).toISOString(),
    endsAt: new Date(Date.now() + 3_600_000).toISOString(),
    offering: { course: { name: 'Introduction to Computing' } }
  };
  const invoice = {
    _id: 'invoice1',
    invoiceNumber: 'INV-1',
    description: 'Tuition',
    currency: 'NGN',
    amountMinor: 150000,
    paidMinor: 50000,
    balanceMinor: 100000,
    status: 'partially_paid'
  };
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api', '');
    let data = {};

    if (path === '/tenants/greenfield') {
      data = { tenant: { name: 'Greenfield College', profile: { schoolType: 'University' }, settings: {} } };
    } else if (path === '/students/profile') {
      data = {
        profile: { Firstname: 'Jane', Lastname: 'Doe', studentId: 'GC-2026-001' },
        admission: {
          departmentId: { name: 'Computing' },
          facultyId: { name: 'Science' },
          course: 'BSc Computer Science'
        }
      };
    } else if (path === '/students/grades') {
      data = { grades: [] };
    } else if (path === '/students/recent-activity') {
      data = { recentActivity: [] };
    } else if (path === '/tools/notifications') {
      data = { unread: 1, items: [{ title: 'Library update', body: 'The library closes at 4 pm.', createdAt: '2026-01-01T12:00:00.000Z' }] };
    } else if (path === '/academics/sessions') {
      data = { sessions: [] };
    } else if (path === '/academics/semesters') {
      data = { semesters: [] };
    } else if (path === '/academics/programmes') {
      data = { programmes: [{ _id: 'programme1', name: 'Computer Science', code: 'CSC', department: { name: 'Computing' } }] };
    } else if (path === '/academics/courses') {
      data = {
        courses: [{
          _id: 'curriculum1',
          courseId: 'CSC101',
          name: 'Introduction to Computing',
          creditUnits: 3,
          level: '100L',
          semester: 1,
          classification: 'core',
          prerequisites: [],
          curriculumStatus: 'sample'
        }]
      };
    } else if (path === '/academics/offerings') {
      data = { admission: { faculty: { name: 'Science' }, department: { name: 'Computing' } }, offerings: [offering] };
    } else if (path === '/faculties') {
      data = [];
    } else if (path === '/departments') {
      data = { departments: [] };
    } else if (path === '/academics/registrations' && request.method() === 'GET') {
      data = { registrations };
    } else if (path === '/academics/registrations' && request.method() === 'POST') {
      const body = request.postDataJSON();
      requests.push({ method: request.method(), path, body });
      registrations = [{
        _id: 'registration1',
        offering: {
          _id: offering._id,
          course: offering.course,
          programme: offering.programme
        },
        academicSession: offering.academicSession,
        semester: offering.semester,
        status: 'pending',
        units: 3
      }];
      data = { registration: registrations[0] };
    } else if (path === '/exams') {
      data = { exams: [exam] };
    } else if (path === '/exams/results/published') {
      data = { results: [] };
    } else if (path === '/exams/exam1/attempts') {
      requests.push({ method: request.method(), path, body: request.postDataJSON() });
      data = { attempt: { _id: 'attempt1' }, durationMinutes: 60, expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
    } else if (path === '/exams/attempts/attempt1/paper') {
      data = { title: 'Exam', secondsLeft: 3600, answers: {}, questions: [{ id: 'q1', type: 'choice', prompt: 'Pick one', choices: [{ label: 'a', value: 0 }, { label: 'b', value: 1 }], marks: 1 }] };
    } else if (path === '/exams/attempts/attempt1/answers') {
      data = { saved: true };
    } else if (path === '/exams/attempts/attempt1/submit') {
      requests.push({ method: request.method(), path, body: request.postDataJSON() });
      data = { message: 'Attempt submitted' };
    } else if (path === '/payments/invoices') {
      data = { invoices: [invoice] };
    } else if (path === '/payments/initialize') {
      requests.push({ method: request.method(), path, body: request.postDataJSON() });
      data = { checkoutUrl: 'https://checkout.example.test/payment' };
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
  await page.route('https://checkout.example.test/payment', route => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<h1>Checkout ready</h1>'
  }));

  await page.goto('/?school=greenfield#/student');
  await expect(page.getByRole('heading', { name: 'Welcome, Jane Doe.' })).toBeVisible();
  await expect(page.getByText('Computing · Science')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Notifications (1 unread)' })).toBeVisible();
  await expect(page.getByText('The library closes at 4 pm.')).toBeVisible();
  await expect(page.getByText(/NGN 1,000\.00 outstanding across 1 invoice/)).toBeVisible();

  await page.goto('/?school=greenfield#/academics');
  await expect(page.locator('#student-curriculum-list')).toContainText('CSC101');
  await expect(page.locator('#student-curriculum-list')).toContainText('Sample · review');
  await expect(page.getByText('Available for your admitted department:')).toBeVisible();
  await expect(page.locator('#offering-list').getByText('Introduction to Computing')).toBeVisible();
  await page.getByRole('button', { name: 'Request registration' }).click();
  await expect(page.locator('#student-course-registration-list')).toContainText('pending');

  await page.goto('/?school=greenfield#/exams');
  await page.getByRole('button', { name: 'Start / continue' }).click();
  await expect(page.locator('#xp-time')).toContainText(/\d+:\d{2}/);
  await page.getByRole('radio', { name: 'a', exact: true }).check();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Submit exam' }).click();
  await expect(page.getByRole('heading', { name: 'Exam submitted' })).toBeVisible();

  await page.goto('/?school=greenfield#/payments');
  await expect(page.getByText('NGN 1,000.00')).toBeVisible();
  await page.getByRole('button', { name: 'Pay balance' }).click();
  await expect(page.locator('#invoice-payment-form [name="email"]')).toHaveCount(0);
  await page.locator('#invoice-payment-form [name="provider"]').selectOption('paystack');
  await page.getByRole('button', { name: 'Continue to payment' }).click();
  await expect(page.getByRole('heading', { name: 'Checkout ready' })).toBeVisible();

  await page.goto('/?school=greenfield#/library', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Course notes')).toBeVisible();
  await page.getByRole('button', { name: 'Download' }).click();
  await expect(page.getByRole('heading', { name: 'Download ready' })).toBeVisible();

  expect(requests.find(request => request.path === '/academics/registrations')).toEqual({
    method: 'POST',
    path: '/academics/registrations',
    body: { offering: 'offering1' }
  });
  expect(requests.find(request => request.path === '/exams/exam1/attempts')).toEqual({
    method: 'POST',
    path: '/exams/exam1/attempts',
    body: {}
  });
  expect(requests.find(request => request.path === '/exams/attempts/attempt1/submit')).toEqual({
    method: 'POST',
    path: '/exams/attempts/attempt1/submit',
    body: { answers: { q1: '0' } }
  });
  expect(requests.find(request => request.path === '/payments/initialize')).toMatchObject({
    method: 'POST',
    body: { invoiceId: 'invoice1', provider: 'paystack' }
  });
  expect(requests.find(request => request.path === '/payments/initialize').body.email).toBeUndefined();
  expect(requests.find(request => request.path === '/files/asset1/download')).toMatchObject({
    method: 'GET',
    path: '/files/asset1/download'
  });
});

test('school admins import tenant-scoped curriculum through the catalogue', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'admin');
    localStorage.setItem('token', 'catalogue-admin-token');
    localStorage.setItem('tenantSlug', 'greenfield');
  });

  let importRequest;
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api', '');
    let data = {};
    if (path === '/tenants/greenfield') {
      data = { tenant: { name: 'Greenfield College', profile: { schoolType: 'University' }, settings: {} } };
    } else if (path === '/faculties') {
      data = [];
    } else if (path === '/departments') {
      data = { departments: [{ _id: 'department1', name: 'Computing' }] };
    } else if (path === '/admin/get-all-courses') {
      data = { courses: [] };
    } else if (path === '/admin/get-all-staff') {
      data = { staff: [] };
    } else if (path === '/academics/programmes') {
      data = { programmes: [{ _id: 'programme1', name: 'Computer Science', code: 'CSC', durationSemesters: 8 }] };
    } else if (path === '/seed/courses' && request.method() === 'POST') {
      importRequest = {
        body: request.postDataJSON(),
        tenant: request.headers()['x-tenant-slug']
      };
      data = { message: 'Curriculum import completed.', created: 1, skipped: 0 };
    } else if (path === '/academics/courses') {
      data = { courses: [] };
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });

  await page.goto('/?school=greenfield#/catalogue');
  await page.locator('#curriculum-seed-form [name="coursesJson"]').fill(JSON.stringify([{
    courseId: 'CSC101',
    name: 'Introduction to Computing',
    department: 'department1',
    programme: 'programme1',
    creditUnits: 3,
    level: '100L',
    semester: 1,
    classification: 'core',
    prerequisites: []
  }]));
  await page.getByRole('button', { name: 'Import curriculum' }).click();
  await expect.poll(() => Boolean(importRequest)).toBe(true);
  expect(importRequest).toMatchObject({
    tenant: 'greenfield',
    body: {
      courses: [{
        courseId: 'CSC101',
        department: 'department1',
        programme: 'programme1'
      }]
    }
  });
});

test('only exam officers review attempts and submit marked exam results for approval', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'exam_officer');
    localStorage.setItem('token', 'exam-officer-test-token');
    localStorage.setItem('tenantSlug', 'greenfield');
  });

  const requests = [];
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api', '');
    let data = {};
    if (path === '/tenants/greenfield') data = { tenant: { name: 'Greenfield College', settings: {} } };
    else if (path === '/exams') data = { exams: [{ _id: 'exam1', title: 'Midterm', maxScore: 10, status: 'closed', startsAt: '2026-12-24T10:00:00.000Z', endsAt: '2026-12-24T12:00:00.000Z', offering: { course: { name: 'Biology' } } }] };
    else if (path === '/exams/results/published') data = { results: [] };
    else if (path === '/academics/offerings') data = { offerings: [] };
    else if (path === '/exams/exam1/marking') data = {
      title: 'Midterm',
      maxScore: 10,
      attempts: [{
        _id: 'attempt1',
        status: 'submitted',
        score: null,
        student: { name: 'Jane Doe', studentId: 'S-1' },
        questions: [
          { id: 'q1', type: 'choice', prompt: 'What is 2 + 2?', marks: 2, answer: '4', correctAnswer: '4', correct: true, earned: 2 },
          { id: 'q2', type: 'text', prompt: 'Explain photosynthesis.', marks: 8, answer: 'Plants convert light into energy.', given: null }
        ]
      }]
    };
    else if (path === '/exams/attempts/attempt1/mark') {
      requests.push({ method: request.method(), path, body: request.postDataJSON() });
      data = { score: 10 };
    } else if (path === '/exams/results/submit-for-approval') {
      requests.push({ method: request.method(), path, body: request.postDataJSON() });
      data = { submitted: 1 };
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });

  await page.goto('/?school=greenfield#/exams');
  await expect(page.locator('[data-route="approvals"]')).toHaveCount(0);
  await page.locator('[data-xp-marking="exam1"]').first().click();
  await expect(page.getByText('Correct answer: 4')).toBeVisible();
  await expect(page.getByText('Explain photosynthesis.')).toBeVisible();
  await page.locator('[data-xp-score-set="q2"][data-score="8"]').click();
  await expect(page.locator('[data-xp-total]')).toHaveText('10');
  await page.getByRole('button', { name: 'Save question marks' }).click();
  await expect(page.getByText('Marks saved')).toBeVisible();
  await page.getByRole('button', { name: 'Submit results for admin approval' }).click();
  await expect(page.getByText('1 result(s) sent to the administrator for approval')).toBeVisible();
  expect(requests).toEqual([
    { method: 'POST', path: '/exams/attempts/attempt1/mark', body: { marks: { q2: '8' } } },
    { method: 'POST', path: '/exams/results/submit-for-approval', body: { exam: 'exam1' } }
  ]);
});

test('administrators can approve pending results and exam officers cannot', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'admin');
    localStorage.setItem('token', 'admin-test-token');
    localStorage.setItem('tenantSlug', 'greenfield');
  });

  let approved = false;
  let approvalRequest;
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api', '');
    let data = {};
    if (path === '/tenants/greenfield') data = { tenant: { name: 'Greenfield College', settings: {} } };
    else if (path === '/desk/results/pending') data = { results: approved ? [] : [{
      _id: 'result1',
      score: 8,
      exam: { title: 'Midterm', maxScore: 10 },
      student: { studentId: 'S-1', Firstname: 'Jane', Lastname: 'Doe' }
    }] };
    else if (path === '/desk/results/approve') {
      approvalRequest = request.postDataJSON();
      approved = true;
      data = { approved: 1 };
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });

  await page.goto('/?school=greenfield#/approvals');
  await expect(page.getByText('Jane Doe')).toBeVisible();
  await page.getByRole('checkbox', { name: /Midterm/ }).check();
  await page.getByRole('button', { name: 'Approve and publish selected' }).click();
  await expect.poll(() => approvalRequest).toEqual({ results: [{ id: 'result1', score: '8' }] });
  await expect(page.getByText('No results are waiting for approval.')).toBeVisible();
});

test('exam tables identify examinations by course code', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'student');
    localStorage.setItem('token', 'student-test-token');
    localStorage.setItem('tenantSlug', 'greenfield');
  });

  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api', '');
    let data = {};
    if (path === '/tenants/greenfield') data = { tenant: { name: 'Greenfield College', settings: {} } };
    else if (path === '/exams') data = { exams: [{
      _id: 'exam1',
      title: 'Examination',
      maxScore: 100,
      status: 'published',
      startsAt: '2026-12-30T20:49:00.000Z',
      endsAt: '2026-12-30T20:55:00.000Z',
      offering: { course: { courseId: 'CSC101', name: 'Introduction to Computing' } }
    }] };
    else if (path === '/exams/results/published') data = { results: [{
      score: 18,
      publishedAt: '2027-01-01T00:00:00.000Z',
      exam: { title: 'Examination', offering: { course: { courseId: 'CSC101', name: 'Introduction to Computing' } } },
      student: { Firstname: 'Samuel', Lastname: 'Onyekachi' }
    }] };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });

  await page.goto('/?school=greenfield#/exams');
  await expect(page.locator('#exam-list tbody tr').first()).toContainText('CSC101');
  await expect(page.locator('#exam-list tbody tr').first()).toContainText('Examination');
  await expect(page.locator('#result-list tbody tr').first()).toContainText('CSC101');
  await expect(page.locator('#result-list tbody tr').first()).toContainText('Examination');
});

test('finance users are routed to invoicing without academic administration links', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'finance');
    localStorage.setItem('token', 'finance-test-token');
    localStorage.setItem('tenantSlug', 'greenfield');
  });
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api', '');
    const data = path === '/tenants/greenfield'
      ? { tenant: { name: 'Greenfield College', settings: {} } }
      : path === '/payments/invoices'
        ? { invoices: [] }
        : {};
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });

  await page.goto('/?school=greenfield#/staff');
  await expect(page.getByRole('button', { name: 'Open finance' })).toBeVisible();
  await expect(page.locator('[data-route="academics"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open finance' }).click();
  await expect(page.getByRole('heading', { name: 'Invoices and payments' })).toBeVisible();
});

test('teachers see their assigned course and class counts on the staff dashboard', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('userRole', 'teacher');
    localStorage.setItem('token', 'teacher-test-token');
    localStorage.setItem('tenantSlug', 'greenfield');
  });
  await page.route('https://school-management-api-zeta-two.vercel.app/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api', '');
    const data = path === '/tenants/greenfield'
      ? { tenant: { name: 'Greenfield College', settings: {} } }
      : path === '/staff/dashboard'
        ? { staff: { firstName: 'Ada', department: 'Science' } }
        : path === '/desk/my-courses'
          ? { courses: [{ code: 'BIO101', name: 'Biology', status: 'open', students: [{ _id: 'student-1' }, { _id: 'student-2' }] }] }
          : {};
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });

  await page.goto('/?school=greenfield#/staff');
  await expect(page.getByRole('heading', { name: 'Ada.' })).toBeVisible();
  await expect(page.locator('.metric-card').filter({ hasText: 'Assigned courses' })).toContainText('1');
  await expect(page.locator('.metric-card').filter({ hasText: 'Enrolled students' })).toContainText('2');
  await expect(page.getByRole('cell', { name: /BIO101 Biology/ })).toBeVisible();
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
