(function () {
  'use strict';

  const app = document.getElementById('app');
  const routes = new Set([
    'home', 'school-register', 'login', 'register', 'reset', 'track', 'change-password',
    'platform', 'admin', 'staff', 'student', 'academics', 'lms', 'library', 'announcements', 'exams', 'payments', 'applications',
    'console', 'helpdesk', 'billing', 'setup', 'people', 'catalogue', 'requests', 'settings', 'reports', 'profile', 'contact', 'visit', 'support', 'files', 'teaching', 'finance-overview', 'results', 'approvals'
  ]);

  const state = {
    tenant: null,
    loading: false,
    modal: null,
    platformTenants: [],
    platformPage: 1,
    platformPagination: { page: 1, limit: 25, total: 0, pages: 0 },
    platformSearchTimer: null,
    examTimer: null
  };

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function toast(message, type = 'success') {
    const region = document.getElementById('toast-region');
    const node = document.createElement('div');
    node.className = `toast ${type}`;
    node.textContent = message;
    region.appendChild(node);
    setTimeout(() => node.remove(), 4200);
  }

  function currentHash() {
    return (location.hash.replace(/^#\/?/, '') || 'home').split('?')[0];
  }

  function dashboardRoute(role = getRole()) {
    if (role === 'admin') return 'admin';
    if (role === 'superadmin') return 'platform';
    if (role === 'student') return 'student';
    if (role === 'lecturer') return 'teaching';
    if (role === 'finance') return 'finance-overview';
    if (role === 'registrar') return 'applications';
    if (role === 'exam_officer') return 'exams';
    if (role === 'moderator') return 'applications';
    if (['staff', 'teacher', 'lecturer', 'administrator', 'finance', 'librarian', 'registrar', 'exam_officer'].includes(role)) return 'staff';
    return 'home';
  }

  function schoolTypeGroup() {
    const type = String(state.tenant?.profile?.schoolType || '').trim().toLowerCase();
    if (['primary school', 'nursery/primary', 'nursery and primary', 'primary'].includes(type)) return 'primary';
    if (['secondary school', 'secondary'].includes(type)) return 'secondary';
    if (['primary and secondary', 'primary & secondary'].includes(type)) return 'combined';
    if (['university', 'polytechnic', 'college', 'training centre', 'training center'].includes(type)) return 'higher_education';
    return null;
  }

  function replaceRoute(route) {
    history.replaceState(history.state, '', `${location.pathname}${location.search}#/${route}`);
  }

  function navigate(route) {
    if (route === 'login' && hasActiveSession()) {
      const dashboard = dashboardRoute();
      if (currentHash() !== dashboard) {
        replaceRoute(dashboard);
        router();
      }
      return;
    }
    location.hash = `#/${route}`;
  }

  function tenantSlug() {
    const params = new URLSearchParams(location.hash.split('?')[1] || location.search);
    return params.get('school') || localStorage.getItem('tenantSlug');
  }

  function setTenantFromUrl() {
    const params = new URLSearchParams(location.hash.split('?')[1] || location.search);
    const slug = params.get('school');
    if (slug) {
      localStorage.setItem('tenantSlug', slug);
    }
  }

  function getToken(role) {
    if (role === 'admin' || role === 'superadmin') return localStorage.getItem('adminToken') || localStorage.getItem('token');
    if (['staff', 'teacher', 'lecturer', 'administrator', 'finance', 'librarian', 'registrar', 'exam_officer'].includes(role)) {
      return localStorage.getItem('staffToken') || localStorage.getItem('token');
    }
    return localStorage.getItem('token');
  }

  function tokenPayload(token) {
    try {
      const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const binary = atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '='));
      const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (_) {
      return null;
    }
  }

  function tokenRole(token) {
    return tokenPayload(token)?.role || null;
  }

  function getRole() {
    return localStorage.getItem('userRole');
  }

  function hasActiveSession() {
    const token = getToken(getRole());
    if (!token) return false;
    const payload = tokenPayload(token);
    const expiration = Number(payload?.exp);
    if (payload?.exp !== undefined && Number.isFinite(expiration) && expiration * 1000 <= Date.now()) {
      clearSession();
      return false;
    }
    return true;
  }

  function isAuthenticated(roleList) {
    const role = getRole();
    return hasActiveSession() && (!roleList || roleList.includes(role));
  }

  function brandHref() {
    return hasActiveSession() ? `#/${dashboardRoute()}` : '#/home';
  }

  function clearSession() {
    SchoolApi.clearSession();
  }

  async function logout() {
    if (getRole() === 'student') {
      try {
        await SchoolApi.request('/students/logout', { method: 'POST' });
      } catch (_) {
        // The local session is cleared below regardless
      }
    }
    clearSession();
    navigate('login');
  }

  function statusBadge(value) {
    const label = value || 'Unknown';
    return `<span class="status ${escapeHtml(String(label).toLowerCase().replace(/\s+/g, '-'))}">${escapeHtml(label)}</span>`;
  }

  function brandName() {
    return state.tenant?.name || 'Edvora';
  }

  function pageHeader(title, kicker) {
    return `<div class="topbar-left"><button class="icon-button mobile-menu" data-action="open-menu" aria-label="Open navigation">☰</button><div><div class="page-kicker">${escapeHtml(kicker || 'Workspace')}</div><h1>${escapeHtml(title)}</h1></div></div>`;
  }

  function topbar(title, kicker) {
    return `<header class="topbar">${pageHeader(title, kicker)}<div class="topbar-actions"><button class="icon-button" data-action="logout" title="Logout" aria-label="Logout">↗</button></div></header>`;
  }

  function sidebar(items, roleLabel) {
    const role = getRole();
    if (role === 'superadmin') items = [...items, { route: 'console', icon: '▤', label: 'Console' }];
    if (role === 'admin') items = [...items, { route: 'billing', icon: '₦', label: 'Plan and billing' }, { route: 'helpdesk', icon: '✉', label: 'Platform help' }];
    const name = localStorage.getItem('userEmail') || roleLabel || 'Account';
    return `<aside class="sidebar" id="sidebar">
      <a class="brand" href="${brandHref()}">${role !== 'superadmin' && state.tenant?.logoUrl ? `<img src="${escapeHtml(state.tenant.logoUrl)}" alt="" width="36" height="36" style="object-fit:contain">` : `<span class="brand-mark">${escapeHtml((brandName()).slice(0, 1).toUpperCase())}</span>`}<span>${escapeHtml(brandName())}</span></a>
      <nav class="sidebar-nav">${window.EdvoraReceipt.groupNav(items).map(item => item.heading ? `<small class="nav-heading">${item.heading}</small>` : `<button class="nav-item ${currentHash() === item.route ? 'active' : ''}" data-route="${item.route}"><span class="nav-icon">${item.icon}</span><span>${escapeHtml(item.label)}</span>${item.route === 'announcements' && role === 'student' ? '<span class="nav-badge" data-notification-badge hidden></span>' : ''}</button>`).join('')}</nav>
      <div class="sidebar-footer"><div class="profile-chip"><div class="avatar">${escapeHtml((roleLabel || role || 'U').slice(0, 1).toUpperCase())}</div><div><strong>${escapeHtml(name)}</strong><span>${escapeHtml(roleLabel || role || 'User')}</span></div></div></div>
    </aside><div class="mobile-overlay" id="mobile-overlay"></div>`;
  }

  function shell(title, kicker, items, roleLabel, content) {
    return `<div class="app-shell">${sidebar(items, roleLabel)}<main class="main-area">${topbar(title, kicker)}<div class="content">${content}</div></main></div>`;
  }

  function renderLanding() {
    app.innerHTML = `<main class="landing">
      <nav class="landing-nav"><a class="brand" href="${brandHref()}"><span class="brand-mark">E</span><span>Edvora</span></a><div class="nav-actions"><a class="nav-link" href="#/track">Track application</a><button class="btn btn-outline" data-route="login">Sign in</button><button class="btn btn-primary" data-route="school-register">Register a school</button></div></nav>
      <section class="hero"><div><div class="eyebrow">One campus. Every operation.</div><h1>Run your school with <span>clarity.</span></h1><p class="hero-copy">Edvora connects admissions, academic operations, learning, examinations, attendance, and finance in one secure multi-school workspace.</p><div class="hero-actions"><button class="btn btn-primary" data-route="school-register">Register your school</button><button class="btn btn-outline" data-route="login">Open workspace</button></div></div>
      <div class="hero-visual"><div class="mini-window"><div class="mini-top"><div class="mini-logo">Institution overview</div><div class="avatar">S</div></div><div class="mini-grid"><div class="metric-mini"><strong>People</strong><span>Students & staff</span></div><div class="metric-mini"><strong>Study</strong><span>Courses & programmes</span></div><div class="metric-mini"><strong>Learn</strong><span>Attendance & LMS</span></div></div><div class="chart"><i style="height:42%"></i><i style="height:58%"></i><i style="height:48%"></i><i style="height:72%"></i><i style="height:64%"></i><i style="height:88%"></i><i style="height:78%"></i></div></div></div></section>
      <section class="feature-band"><div class="feature-inner"><div class="section-heading"><div><div class="eyebrow">Complete operations</div><h2>Built for modern institutions</h2></div><button class="btn btn-outline" data-route="applications">Explore admissions</button></div><div class="feature-grid">
      <article class="feature-card"><div class="feature-icon">AD</div><h3>Admissions</h3><p>Manage applications, departmental choices, reviews, and applicant decisions.</p></article>
      <article class="feature-card"><div class="feature-icon">AC</div><h3>Academics</h3><p>Configure sessions, semesters, programmes, departments, and course offerings.</p></article>
      <article class="feature-card"><div class="feature-icon">LM</div><h3>Learning</h3><p>Publish assignments, materials, attendance records, and student submissions.</p></article>
      <article class="feature-card"><div class="feature-icon">EX</div><h3>Examinations</h3><p>Schedule secure exams, collect attempts, and publish controlled results.</p></article>
      </div></div></section>
      <section class="solution-section"><div class="solution-inner"><div><div class="eyebrow">One connected workspace</div><h2>Every school function, in one place</h2><p>Give administrators, staff, lecturers, and students a focused workspace tailored to their role.</p></div><div class="solution-grid"><article><span>01</span><h3>Admissions</h3><p>Applications, departmental choices, review decisions, and applicant tracking.</p></article><article><span>02</span><h3>Academic operations</h3><p>Sessions, semesters, programmes, departments, faculty, and course offerings.</p></article><article><span>03</span><h3>Learning</h3><p>Assignments, submissions, attendance, course materials, examinations, and results.</p></article><article><span>04</span><h3>Finance</h3><p>Institutional invoices, payment initialization, and provider webhook records.</p></article></div></div></section>
      <section class="landing-cta"><div><div class="eyebrow">Start with your institution</div><h2>Build a better digital campus.</h2><p>Register your school and submit it for platform review.</p></div><div class="hero-actions"><button class="btn btn-primary" data-route="school-register">Register a school</button><button class="btn btn-outline" data-route="login">Sign in</button></div></section>
      <footer class="landing-footer"><a class="brand" href="${brandHref()}"><span class="brand-mark">E</span><span>Edvora</span></a><div><a href="#/track">Track application</a><a href="#/contact">Contact</a><a href="#/visit">Visit campus</a><a href="#/login">Sign in</a><a href="#/school-register">Register</a></div><p>Institutional education technology, one workspace.</p></footer>
    </main>`;
  }

  async function renderSchoolRegister() {
    app.innerHTML = `<main class="auth-layout"><section class="auth-aside"><a class="brand" href="${brandHref()}"><span class="brand-mark light">E</span><span>Edvora</span></a><div><h1>Establish your digital campus.</h1><p>Submit your institution for review and receive a dedicated school workspace after approval.</p></div><div class="auth-proof"><div><strong>1</strong><span>Unified workspace</span></div><div><strong>360°</strong><span>Institution visibility</span></div></div></section><section class="auth-panel"><div class="auth-card"><div class="eyebrow">New institution</div><h1>Register a school</h1><p>Tell us about the institution you want to operate on Edvora.</p><div id="form-alert"></div><form id="school-register-form"><div class="form-grid">
    <div class="field full"><label for="name">School name</label><input id="name" name="name" required><span class="field-error"></span></div>
    <div class="field"><label for="requestedSlug">Portal identifier</label><input id="requestedSlug" name="requestedSlug" pattern="[a-z0-9\\-]+" placeholder="greenfield-college" required><span class="field-error"></span></div>
    <div class="field"><label for="contactEmail">Contact email</label><input id="contactEmail" name="contactEmail" type="email" required><span class="field-error"></span></div>
    <div class="field"><label for="contactPhone">Contact phone</label><input id="contactPhone" name="contactPhone"><span class="field-error"></span></div>
    ${window.EdvoraReceipt.schoolFields()}<div class="field"><label for="country">Country</label><input id="country" name="country"><span class="field-error"></span></div>
    <div class="field"><label for="adminName">Administrator full name</label><input id="adminName" name="adminName" required><span class="field-error"></span></div>
    <div class="field"><label for="adminPassword">Administrator password (8+ characters)</label><input id="adminPassword" name="adminPassword" type="password" minlength="8" autocomplete="new-password" required><span class="field-error"></span></div>
    </div><div class="form-actions"><a class="nav-link" href="#/login">Already registered?</a><button class="btn btn-primary" type="submit">Submit registration</button></div></form></div></section></main>`;
    document.getElementById('school-register-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      try {
        const result = await SchoolApi.request('/tenants/register', {
          method: 'POST', auth: false,
          body: JSON.stringify({
            name: data.get('name'),
            requestedSlug: data.get('requestedSlug'),
            contactEmail: data.get('contactEmail'),
            contactPhone: data.get('contactPhone'),
            adminName: data.get('adminName'),
            adminPassword: data.get('adminPassword'),
            address: { street: data.get('street'), city: data.get('city'), state: data.get('state'), country: data.get('country') },
            profile: window.EdvoraReceipt.profileFrom(data)
          })
        });
        const slug = result.tenant.slug;
        const portalUrl = `${location.origin}${location.pathname}?school=${encodeURIComponent(slug)}#/login`;
        form.closest('.auth-card').innerHTML = `<div class="eyebrow">Submitted for review</div><h1>Registration received</h1><p>${escapeHtml(result.message || 'Your school registration is pending platform review.')}</p><div class="panel"><div class="panel-body"><p><strong>School:</strong> ${escapeHtml(result.tenant.name)}</p><p><strong>Portal identifier:</strong> ${escapeHtml(slug)}</p><p><strong>Status:</strong> ${escapeHtml(result.tenant.status)}</p></div></div><h3>Your dedicated school link</h3><p><a href="${escapeHtml(portalUrl)}">${escapeHtml(portalUrl)}</a></p><div class="toolbar-actions"><button class="btn btn-secondary" data-copy="${escapeHtml(portalUrl)}">Copy link</button><button class="btn btn-outline" data-check-status="${escapeHtml(slug)}">Check approval status</button></div><h3>What happens next?</h3><ol><li>We review your school. You get an email when it is approved.</li><li>Sign in at your link as Administrator, using the contact email and the password you just set.</li><li>Open School setup: settings, faculties, departments, courses, calendar, then staff.</li><li>Share your link with staff and students.</li></ol>`;
      } catch (error) {
        toast(error.message, 'error');
      } finally {
        button.disabled = false;
      }
    });
  }

  async function renderLogin() {
    setTenantFromUrl();
    app.innerHTML = `<main class="auth-layout"><section class="auth-aside"><a class="brand" href="${brandHref()}"><span class="brand-mark light">E</span><span>${escapeHtml(state.tenant?.name || 'Edvora')}</span></a><div><h1>Welcome back.</h1><p>Sign in to the workspace assigned to your institution and role.</p></div><div class="auth-proof"><div><strong>Role-aware</strong><span>Secure access</span></div><div><strong>Tenant-safe</strong><span>School isolation</span></div></div></section><section class="auth-panel"><div class="auth-card"><div class="eyebrow">Secure workspace</div><h1>Sign in</h1><p>Choose the account type you use.</p><div class="role-tabs"><button class="role-tab active" data-role="student">Student</button><button class="role-tab" data-role="staff">Staff</button><button class="role-tab" data-role="admin">Admin</button></div><form id="login-form"><div class="form-grid"><div class="field full"><label>Email address</label><input name="email" type="email" autocomplete="email" required></div><div class="field full"><label>Password</label><input name="password" type="password" autocomplete="current-password" required></div></div><div class="form-actions"><button class="btn btn-secondary" type="button" data-route="reset">Forgot password</button><button class="btn btn-primary" type="submit">Sign in</button></div><p class="muted">New applicant? <a href="#/applications">Apply for admission</a></p></form></div></section></main>`;

    let selectedRole = 'student';
    document.querySelectorAll('.role-tab').forEach(tab => tab.addEventListener('click', () => {
      document.querySelectorAll('.role-tab').forEach(item => item.classList.remove('active'));
      tab.classList.add('active');
      selectedRole = tab.dataset.role;
    }));
    document.getElementById('login-form').addEventListener('submit', async event => {
      event.preventDefault();
      const button = event.currentTarget.querySelector('[type="submit"]');
      const data = new FormData(event.currentTarget);
      button.disabled = true;
      try {
        const endpoint = selectedRole === 'student' ? '/students/login' : selectedRole === 'staff' ? '/staff/login' : '/admin/login';
        const result = await SchoolApi.request(endpoint, {
          method: 'POST', auth: false,
          body: JSON.stringify({ email: data.get('email'), password: data.get('password') })
        });
        localStorage.setItem('token', result.token);
        localStorage.setItem('userEmail', data.get('email'));
        if (selectedRole === 'admin') {
          localStorage.setItem('adminToken', result.token);
          const role = result.admin?.role || tokenRole(result.token) || 'admin';
          localStorage.setItem('userRole', role);
          navigate(role === 'superadmin' ? 'platform' : 'admin');
        } else if (selectedRole === 'staff') {
          localStorage.setItem('staffToken', result.token);
          localStorage.setItem('staffId', result.staff?.id || '');
          const role = result.staff?.role || tokenRole(result.token) || 'staff';
          localStorage.setItem('userRole', role);
          navigate(result.staff?.mustChangePassword ? 'profile' : 'staff');
        } else {
          localStorage.setItem('userRole', 'student');
          navigate(result.mustChangePassword ? 'change-password' : 'student');
        }
        toast('Signed in successfully');
      } catch (error) {
        toast(error.message, 'error');
      } finally {
        button.disabled = false;
      }
    });
  }

  function renderStudentPasswordChange() {
    if (!isAuthenticated(['student'])) return navigate('login');
    app.innerHTML = `<main class="auth-layout"><section class="auth-aside"><a class="brand" href="#/student"><span class="brand-mark light">E</span><span>${escapeHtml(state.tenant?.name || 'Edvora')}</span></a><div><h1>Secure your student portal.</h1><p>Your school issued a temporary password. Choose a new password before continuing.</p></div></section><section class="auth-panel"><div class="auth-card"><div class="eyebrow">First sign-in</div><h1>Change your password</h1><p>Use at least 8 characters. Your temporary password will stop working after this change.</p><form id="student-password-change-form"><div class="form-grid"><div class="field full"><label>Email address</label><input type="email" value="${escapeHtml(localStorage.getItem('userEmail') || '')}" readonly></div><div class="field full"><label>Temporary password</label><input name="currentPassword" type="password" autocomplete="current-password" required></div><div class="field full"><label>New password</label><input name="newPassword" type="password" minlength="8" autocomplete="new-password" required></div><div class="field full"><label>Confirm new password</label><input name="confirmPassword" type="password" minlength="8" autocomplete="new-password" required></div></div><div class="form-actions"><button class="btn btn-primary" type="submit">Set password and continue</button></div></form></div></section></main>`;
    document.getElementById('student-password-change-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = Object.fromEntries(new FormData(form).entries());
      if (data.newPassword !== data.confirmPassword) {
        toast('New passwords do not match', 'error');
        return;
      }
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      try {
        const result = await SchoolApi.request('/students/change-password', {
          method: 'POST',
          body: JSON.stringify(data)
        });
        localStorage.setItem('token', result.token);
        toast('Password updated. Your student portal is ready.');
        navigate('student');
      } catch (error) {
        toast(error.message, 'error');
      } finally {
        button.disabled = false;
      }
    });
  }

  async function renderReset() {
    window.EdvoraAccount.reset(app, state.tenant?.name);
  }

  async function renderTrack() {
    app.innerHTML = `<main class="auth-layout"><section class="auth-aside"><a class="brand" href="${brandHref()}"><span class="brand-mark light">E</span><span>Edvora</span></a><div><h1>Track your application.</h1><p>Enter the application ID returned after submission.</p></div></section><section class="auth-panel"><div class="auth-card"><div class="eyebrow">Admissions</div><h1>Application status</h1><form id="track-form"><div class="form-grid"><div class="field full"><label>Application ID</label><input name="id" required></div></div><div class="form-actions"><a class="nav-link" href="#/home">Back home</a><button class="btn btn-primary" type="submit">Check status</button></div></form><div id="track-result" style="margin-top:18px"></div></div></section></main>`;
    document.getElementById('track-form').addEventListener('submit', async event => {
      event.preventDefault();
      const id = new FormData(event.currentTarget).get('id');
      try {
        const data = await SchoolApi.request(`/applications/${encodeURIComponent(id)}/status`, { auth: false });
        document.getElementById('track-result').innerHTML = `<div class="panel"><div class="panel-body"><strong>${statusBadge(data.status)}</strong><p>Applicant ID: ${escapeHtml(data.studentId || 'Pending')}</p><p>${escapeHtml(data.remarks || 'No remarks yet.')}</p></div></div>`;
      } catch (error) { toast(error.message, 'error'); }
    });
  }

  async function loadTenantBranding() {
    const slug = tenantSlug();
    if (!slug) return;
    try {
      const data = await SchoolApi.request(`/tenants/${encodeURIComponent(slug)}`, { auth: false });
      state.tenant = data.tenant;
      if (data.tenant?.settings?.primaryColor) document.documentElement.style.setProperty('--brand', data.tenant.settings.primaryColor);
    } catch (error) { /* tenant will be handled on portal routes */ }
  }

  function metricCard(label, value, icon) {
    return `<article class="metric-card card"><div class="metric-top"><span class="metric-icon">${escapeHtml(icon)}</span><span class="status active">Live</span></div><strong>${escapeHtml(value ?? 0)}</strong><span>${escapeHtml(label)}</span></article>`;
  }

  async function renderPlatform() {
    if (!isAuthenticated(['superadmin'])) return navigate('login');
    const content = `<div class="welcome-row"><div><div class="eyebrow">Platform</div><h2>Institution network</h2><p>Review school onboarding, subscriptions, and account access across the platform.</p></div><div class="toolbar-actions"><a class="btn btn-outline" href="#/console?tab=deletions">Deletion requests</a><button class="btn btn-primary" data-action="refresh-platform">Refresh</button></div></div><div id="platform-content"></div><section class="panel"><div class="panel-header"><h3>Registered schools</h3><span id="platform-school-count" class="muted"></span></div><div class="toolbar" style="padding:14px"><input id="platform-school-search" type="search" placeholder="Search school, portal ID, or email" aria-label="Search schools"><select id="platform-school-status" aria-label="Filter schools by status"><option value="all">All statuses</option><option value="pending">Pending</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="deactivated">Deactivated</option><option value="rejected">Rejected</option></select><select id="platform-school-plan" aria-label="Filter schools by plan"><option value="">All plans</option><option value="trial">Trial</option><option value="basic">Basic</option><option value="standard">Standard</option><option value="premium">Premium</option><option value="enterprise">Enterprise</option></select><select id="platform-school-billing" aria-label="Filter schools by billing"><option value="">Any billing state</option><option value="overdue">Overdue</option><option value="active">Paid and active</option><option value="trial">On trial</option></select></div><div id="platform-schools" class="table-wrap"><div class="skeleton"></div></div></section>`;
    app.innerHTML = shell('Platform administration', 'Super administrator', [
      { route: 'platform', icon: '◎', label: 'Schools' },
      { route: 'applications', icon: '▧', label: 'Global applications' }
    ], 'Super administrator', content);
    document.getElementById('platform-school-search').addEventListener('input', () => {
      clearTimeout(state.platformSearchTimer);
      state.platformSearchTimer = setTimeout(() => {
        state.platformPage = 1;
        loadPlatform();
      }, 250);
    });
    document.getElementById('platform-school-status').addEventListener('change', () => {
      state.platformPage = 1;
      loadPlatform();
    });
    ['platform-school-plan', 'platform-school-billing'].forEach(id => document.getElementById(id).addEventListener('change', () => {
      state.platformPage = 1;
      loadPlatform();
    }));
    await loadPlatform();
  }

  async function loadPlatform() {
    const target = document.getElementById('platform-content');
    const schoolsTarget = document.getElementById('platform-schools');
    if (target) target.innerHTML = '<div class="skeleton"></div>';
    if (schoolsTarget) schoolsTarget.innerHTML = '<div class="skeleton"></div>';
    try {
      const query = new URLSearchParams({
        page: String(state.platformPage),
        limit: '25',
        search: document.getElementById('platform-school-search')?.value.trim() || '',
        status: document.getElementById('platform-school-status')?.value || 'all',
        plan: document.getElementById('platform-school-plan')?.value || '',
        billing: document.getElementById('platform-school-billing')?.value || ''
      });
      const [data] = await Promise.all([
        SchoolApi.request(`/tenants/platform?${query}`),
        window.EdvoraPlatform.stats()
      ]);
      state.platformTenants = data.tenants || [];
      state.platformPagination = data.pagination || {
        page: 1,
        limit: state.platformTenants.length || 25,
        total: state.platformTenants.length,
        pages: state.platformTenants.length ? 1 : 0
      };
      renderPlatformTenants();
    } catch (error) {
      if (target) target.innerHTML = `<div class="platform-alert">${escapeHtml(error.message)}</div>`;
      if (schoolsTarget) schoolsTarget.innerHTML = `<div class="empty"><div><div class="empty-icon">!</div>Unable to load schools. ${escapeHtml(error.message)}</div></div>`;
    }
  }

  function renderPlatformTenants() {
    const target = document.getElementById('platform-schools');
    if (!target) return;
    const tenants = state.platformTenants;
    const pagination = state.platformPagination;
    const count = document.getElementById('platform-school-count');
    if (count) count.textContent = `${pagination.total || 0} institutions`;
    const table = tenants.length ? `<div class="table-wrap"><table><thead><tr><th>Institution</th><th>Identifier</th><th>Status</th><th>Actions</th></tr></thead><tbody>${tenants.map(t => `<tr><td><button type="button" class="link-button" data-platform-school="${escapeHtml(t._id)}">${escapeHtml(t.name)}</button><br><span class="muted">${escapeHtml(t.contactEmail || '')}</span></td><td><code>${escapeHtml(t.slug)}</code></td><td>${statusBadge(t.status)}</td><td><div class="toolbar-actions">${t.status === 'pending' ? `<button class="btn btn-sm btn-outline" data-tenant-status="${escapeHtml(t._id)}" data-status="rejected">Reject</button>` : ''}${t.status === 'active' ? `<button class="btn btn-sm btn-secondary" data-tenant-status="${escapeHtml(t._id)}" data-status="suspended">Suspend</button><button class="btn btn-sm btn-outline" data-tenant-status="${escapeHtml(t._id)}" data-status="deactivated">Deactivate</button>` : `<button class="btn btn-sm btn-secondary" data-tenant-status="${escapeHtml(t._id)}" data-status="active">${t.status === 'pending' ? 'Approve' : 'Reactivate'}</button>`}<button class="btn btn-sm btn-outline" data-provision="${escapeHtml(t._id)}">Provision admin</button><button class="btn btn-sm btn-outline" data-tenant-subscription="${escapeHtml(t._id)}">Subscription</button><button class="btn btn-sm btn-outline" data-tenant-memberships="${escapeHtml(t._id)}">Members</button><button class="btn btn-sm btn-danger" data-platform-delete="${escapeHtml(t._id)}">Delete school</button></div></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty"><div><div class="empty-icon">◎</div>${pagination.total ? 'No schools on this page.' : 'No schools match these filters.'}</div></div>`;
    const pages = pagination.pages || 0;
    const pager = pages > 1 ? `<div class="toolbar-actions" style="justify-content:flex-end;padding:12px"><button class="btn btn-sm btn-outline" data-platform-page="${pagination.page - 1}" ${pagination.page <= 1 ? 'disabled' : ''}>Previous</button><span class="muted">Page ${pagination.page} of ${pages}</span><button class="btn btn-sm btn-outline" data-platform-page="${pagination.page + 1}" ${pagination.page >= pages ? 'disabled' : ''}>Next</button></div>` : '';
    target.innerHTML = table + pager;
  }

  async function updateTenantStatus(id, status) {
    if (status === 'deactivated' && !window.confirm('Deactivate this school portal? It will no longer be accessible to its users.')) return;
    const current = state.platformTenants.find(t => String(t._id) === String(id))?.status;
    const action = status === 'active' ? (['suspended', 'deactivated'].includes(current) ? 'reactivate' : 'approve')
      : { suspended: 'suspend', deactivated: 'deactivate', rejected: 'reject' }[status];
    try {
      if (!await window.EdvoraConsole.act(id, action)) return;
      state.platformPage = 1;
      await loadPlatform();
    } catch (error) { toast(error.message, 'error'); }
  }

  function openProvisionModal(id) {
    openModal('Provision school administrator', `<form id="provision-form"><div class="form-grid"><div class="field"><label>Name</label><input name="name" required></div><div class="field"><label>Email</label><input name="email" type="email" required></div><div class="field full"><label>Temporary password</label><input name="password" type="password" minlength="8" required></div></div><div class="modal-footer"><button type="button" class="btn btn-secondary" data-close-modal>Cancel</button><button type="submit" class="btn btn-primary">Provision</button></div></form>`, id);
  }

  function openPlatformDeleteModal(id) {
    const tenant = state.platformTenants.find(item => String(item._id) === String(id));
    if (!tenant) return toast('School details are unavailable. Refresh the list and try again.', 'error');
    openModal('Permanently delete school', `<p class="muted">This permanently removes all school data and uploaded files. Only redacted billing and audit evidence is retained.</p><form id="platform-delete-otp-form"><div class="field"><label>Current super-admin password</label><input name="password" type="password" required></div><div class="modal-footer"><button type="button" class="btn btn-secondary" data-close-modal>Cancel</button><button class="btn btn-danger">Send verification code</button></div></form>`, { type: 'delete-school', tenantId: tenant._id, name: tenant.name });
  }

  async function openPlatformSchool(id) {
    const tenant = state.platformTenants.find(item => String(item._id) === String(id));
    openModal('School details', '<div class="skeleton"></div>', { type: 'school', tenantId: id });
    try {
      const data = await SchoolApi.request(`/tenants/platform/${encodeURIComponent(id)}`);
      const school = data.tenant || tenant || {};
      const totals = data.totals || {};
      const subscription = data.subscription || {};
      const address = school.address || {};
      const rows = [
        ['School', school.name],
        ['Portal ID', school.slug],
        ['Status', school.status],
        ['Contact email', school.contactEmail],
        ['Contact phone', school.contactPhone],
        ['Website', school.profile?.website],
        ['Location', [address.street, address.city, address.state, address.country].filter(Boolean).join(', ')],
        ['Registered', school.createdAt ? new Date(school.createdAt).toLocaleDateString() : ''],
        ['Plan / subscription', `${subscription.plan || 'Not configured'} / ${subscription.status || 'Not configured'}`],
        ['Students / staff / admins', `${totals.students ?? 0} / ${totals.staff ?? 0} / ${totals.admins ?? 0}`],
        ['Membership records', totals.memberships ?? 0]
      ];
      const body = rows.map(([label, value]) => `<div class="field"><span class="field-label">${escapeHtml(label)}</span><strong>${escapeHtml(value || '—')}</strong></div>`).join('');
      const portalUrl = `${location.origin}${location.pathname}?school=${encodeURIComponent(school.slug || '')}#/login`;
      const modalBody = document.querySelector('.modal-backdrop .modal-body');
      if (modalBody) modalBody.innerHTML = `<div class="form-grid">${body}</div><p style="margin-top:16px"><a href="#/console?tab=school&id=${escapeHtml(school._id)}" data-close-modal>Full details, users and payments</a></p><p><a href="${escapeHtml(portalUrl)}" target="_blank" rel="noopener">Open school portal</a></p>`;
    } catch (error) {
      const modalBody = document.querySelector('.modal-backdrop .modal-body');
      if (modalBody) modalBody.innerHTML = `<div class="platform-alert">${escapeHtml(error.message)}</div>`;
    }
  }

  function openModal(title, body, context) {
    state.modal = context;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `<section class="modal" role="dialog" aria-modal="true"><div class="modal-header"><h3>${escapeHtml(title)}</h3><button class="icon-button" data-close-modal aria-label="Close">×</button></div><div class="modal-body">${body}</div></section>`;
    document.body.appendChild(backdrop);
  }

  function closeModal() {
    if (state.examTimer) {
      clearInterval(state.examTimer);
      state.examTimer = null;
    }
    document.querySelector('.modal-backdrop')?.remove();
    state.modal = null;
  }

  async function renderAdmin() {
    if (!isAuthenticated(['admin'])) return navigate('login');
    const schoolGroup = schoolTypeGroup();
    const schoolNavigation = [
      { route: 'admin', icon: '◫', label: 'Overview' },
      { route: 'setup', icon: '✓', label: 'School setup' },
      { route: 'people', icon: '◎', label: 'People' },
      { route: 'applications', icon: '▧', label: 'Applications' },
      { route: 'academics', icon: '◷', label: 'Academics' },
      { route: 'lms', icon: '▤', label: 'Learning' },
      { route: 'announcements', icon: '▣', label: 'Announcements' },
      { route: 'exams', icon: '◈', label: 'Examinations' },
      { route: 'approvals', icon: '✓', label: 'Result approval' },
      { route: 'files', icon: '↥', label: 'Files' },
      { route: 'payments', icon: '₦', label: 'Finance' },
      { route: 'requests', icon: '✉', label: 'Requests' },
      { route: 'reports', icon: '▤', label: 'Reports' },
      { route: 'settings', icon: '⚙', label: 'Settings' }
    ];
    if (schoolGroup === 'higher_education') schoolNavigation.splice(3, 0, { route: 'catalogue', icon: '▦', label: 'Faculties & departments' });
    const schoolTitle = {
      primary: ['Primary school dashboard', 'Learners, classes and school operations'],
      secondary: ['Secondary school dashboard', 'Students, learning and examinations'],
      combined: ['Primary and secondary dashboard', 'Whole-school operations across both levels'],
      higher_education: ['Higher education dashboard', 'Faculties, programmes and academic operations']
    }[schoolGroup] || ['School management dashboard', 'School administration'];
    app.innerHTML = shell(schoolTitle[0], schoolTitle[1], schoolNavigation, 'School administrator', `<div id="admin-content"><div class="metric-grid"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div></div>`);
    try {
      const [overviewResult, approvalsResult] = await Promise.allSettled([
        SchoolApi.request('/admin/dashboard/overview'),
        SchoolApi.request('/desk/results/pending')
      ]);
      if (overviewResult.status === 'rejected') throw overviewResult.reason;
      const data = overviewResult.value;
      const pendingResults = approvalsResult.status === 'fulfilled' ? approvalsResult.value.results : null;
      const pendingApprovals = Array.isArray(pendingResults) ? pendingResults.length : null;
      const approvalsNote = approvalsResult.status === 'rejected'
        ? `<p class="muted">${escapeHtml(approvalsResult.reason.message)}</p>`
        : pendingApprovals === null ? '<p class="muted">Results awaiting approval count is unavailable.</p>' : '';
      const dashboardViews = {
        primary: {
          intro: 'Keep learner records, class groups and school operations in view.',
          metrics: [['Learners', data.totalStudents, 'ST'], ['Classes', data.activeCourses, 'CL'], ['Teaching staff', data.staffMembers, 'SF'], ['Admissions to review', data.pendingApplications, 'AP'], ['Open fee invoices', data.openInvoices, '₦']],
          panelTitle: 'Primary school priorities',
          panel: `<p><strong>${data.totalApplications}</strong> admissions received</p><p><strong>${data.pendingApplications}</strong> applications need attention.</p><p><strong>${data.openInvoices}</strong> fee invoices remain open.</p><button class="btn btn-sm btn-outline" data-route="people">Manage learners and staff</button> <button class="btn btn-sm btn-outline" data-route="academics">Open class subjects</button>`
        },
        secondary: {
          intro: 'Focus on secondary-level learning, examinations and student progression.',
          metrics: [['Students', data.totalStudents, 'ST'], ['Active classes', data.activeCourses, 'CL'], ['Staff members', data.staffMembers, 'SF'], ['Pending applications', data.pendingApplications, 'AP'], ['Upcoming examinations', data.upcomingExams, 'EX'], ['Results for approval', pendingApprovals ?? '—', '✓']],
          panelTitle: 'Learning and assessment',
          panel: `<p><strong>${data.pendingCourseRegistrations}</strong> learning requests need review.</p><p><strong>${pendingApprovals ?? '—'}</strong> results await approval.</p><p><strong>${data.upcomingExams}</strong> examinations are scheduled.</p><button class="btn btn-sm btn-outline" data-route="exams">Manage examinations</button> <button class="btn btn-sm btn-outline" data-route="approvals">Review results</button>`
        },
        combined: {
          intro: 'Coordinate primary and secondary programmes in one school-wide view.',
          metrics: [['Students', data.totalStudents, 'ST'], ['Classes and courses', data.activeCourses, 'CL'], ['Staff members', data.staffMembers, 'SF'], ['Admissions', data.pendingApplications, 'AP'], ['Open invoices', data.openInvoices, '₦'], ['Upcoming examinations', data.upcomingExams, 'EX']],
          panelTitle: 'Whole-school operations',
          panel: `<p><strong>${data.totalApplications}</strong> admissions received.</p><p><strong>${data.pendingCourseRegistrations}</strong> academic requests need review.</p><p><strong>${pendingApprovals ?? '—'}</strong> results await approval.</p><button class="btn btn-sm btn-outline" data-route="people">Manage school community</button> <button class="btn btn-sm btn-outline" data-route="academics">Open academics</button>`
        },
        higher_education: {
          intro: 'Monitor admissions, teaching, examinations, and fees.',
          metrics: [['Students', data.totalStudents, 'ST'], ['Active courses', data.activeCourses, 'CO'], ['Staff members', data.staffMembers, 'SF'], ['Pending applications', data.pendingApplications, 'AP'], ['Course requests to review', data.pendingCourseRegistrations, 'CR'], ['Results awaiting approval', pendingApprovals ?? '—', '✓'], ['Open fee invoices', data.openInvoices, '₦'], ['Upcoming examinations', data.upcomingExams, 'EX']],
          panelTitle: 'Academic operations',
          panel: `<p><strong>${data.totalApplications}</strong> applications received</p><p><strong>${data.pendingCourseRegistrations}</strong> course registration requests need review.</p><p><strong>${pendingApprovals ?? '—'}</strong> results are waiting for approval.</p><p><strong>${data.openInvoices}</strong> invoices remain open.</p>${approvalsNote}<div class="toolbar-actions"><button class="btn btn-sm btn-outline" data-route="academics">Review course requests</button><button class="btn btn-sm btn-outline" data-route="approvals">Review results</button><button class="btn btn-sm btn-outline" data-route="payments">Open finance</button></div>`
        }
      };
      const view = dashboardViews[schoolGroup] || dashboardViews.higher_education;
      app.querySelector('#admin-content').innerHTML = `<div class="welcome-row"><div><div class="eyebrow">${escapeHtml(schoolTitle[0])}</div><h2>Good ${new Date().getHours() < 12 ? 'morning' : 'afternoon'}.</h2><p>${escapeHtml(view.intro)}</p></div><button class="btn btn-primary" data-action="open-user-modal">Add student or staff</button></div><div class="metric-grid">${view.metrics.map(([label, value, icon]) => metricCard(label, value, icon)).join('')}</div><div class="dashboard-grid"><div class="panel"><div class="panel-header"><h3>Recent admissions</h3><button class="btn btn-sm btn-secondary" data-route="applications">View all</button></div><div class="table-wrap">${applicationsTable(data.recentApplications || [])}</div></div><div class="panel"><div class="panel-header"><h3>${escapeHtml(view.panelTitle)}</h3></div><div class="panel-body">${view.panel}</div></div></div>`;
      window.EdvoraBilling.overview();
    } catch (error) {
      app.querySelector('#admin-content').innerHTML = `<div class="empty"><div><div class="empty-icon">!</div>${escapeHtml(error.message)}</div></div>`;
    }
  }

  function applicationsTable(applications) {
    if (!applications.length) return `<div class="empty"><div><div class="empty-icon">▧</div>No recent applications.</div></div>`;
    return `<table><thead><tr><th>Applicant</th><th>Programme choice</th><th>Status</th><th>Submitted</th></tr></thead><tbody>${applications.map(a => `<tr><td>${escapeHtml(`${a.firstName || ''} ${a.lastName || ''}`.trim())}</td><td>${escapeHtml(a.course || '-')}</td><td>${statusBadge(a.status)}</td><td>${escapeHtml(a.submissionDate ? new Date(a.submissionDate).toLocaleDateString() : '-')}</td></tr>`).join('')}</tbody></table>`;
  }

  async function renderStaff() {
    const role = getRole();
    if (!isAuthenticated(['staff', 'teacher', 'lecturer', 'administrator', 'finance', 'librarian', 'registrar', 'exam_officer'])) return navigate('login');
    const staffDashboardRoles = ['staff', 'teacher', 'administrator'];
    const academicRoles = ['staff', 'teacher', 'lecturer'];
    const navigation = [];
    if (staffDashboardRoles.includes(role)) navigation.push({ route: 'staff', icon: '◫', label: 'Overview' });
    if (['staff', 'teacher', 'administrator'].includes(role)) navigation.push({ route: 'people', icon: '◎', label: 'Students & team' });
    if (academicRoles.includes(role)) {
      navigation.push(
        { route: 'academics', icon: '◷', label: 'Academics' },
        { route: 'lms', icon: '▤', label: 'Learning' },
        { route: 'exams', icon: '◈', label: 'Examinations' },
        { route: 'files', icon: '↥', label: 'Files' }
      );
    }
    if (role === 'finance') navigation.push({ route: 'payments', icon: '₦', label: 'Finance' });
    if (role === 'registrar') navigation.push({ route: 'applications', icon: '▧', label: 'Admissions' }, { route: 'academics', icon: '◷', label: 'Registrations' }, { route: 'results', icon: '▤', label: 'Transcripts' });
    if (role === 'exam_officer') navigation.push({ route: 'exams', icon: '◈', label: 'Examinations' }, { route: 'results', icon: '▤', label: 'Transcripts' }, { route: 'academics', icon: '◷', label: 'Courses' });
    navigation.push({ route: 'profile', icon: '⚙', label: 'Account' });
    if (!staffDashboardRoles.includes(role)) {
      const nextStep = role === 'finance'
        ? '<p>Review invoices and record school fee payments in the finance workspace.</p><button class="btn btn-primary" data-route="payments">Open finance</button>'
        : '<p>Open an available workspace from the navigation to continue.</p>';
      app.innerHTML = shell('Staff workspace', 'Role-specific access', navigation, role, `<section class="panel"><div class="panel-header"><h3>${escapeHtml(role)} workspace</h3></div><div class="panel-body">${nextStep}</div></section>`);
      return;
    }
    app.innerHTML = shell('Staff workspace', 'Academic operations', navigation, 'Staff', `<div id="staff-content"><div class="metric-grid"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div></div>`);
    try {
      const data = await SchoolApi.request('/staff/dashboard');
      if (role === 'teacher') {
        let courses = [];
        let courseError = '';
        try {
          courses = (await SchoolApi.request('/desk/my-courses')).courses || [];
        } catch (error) {
          courseError = `<p role="alert">${escapeHtml(error.message)}</p>`;
        }
        const studentCount = courses.reduce((total, course) => total + course.students.length, 0);
        const courseRows = courses.length
          ? `<div class="table-wrap"><table><thead><tr><th>Course</th><th>Students</th><th>Status</th></tr></thead><tbody>${courses.map(course => `<tr><td><strong>${escapeHtml(course.code || '')}</strong> ${escapeHtml(course.name || '')}</td><td>${course.students.length}</td><td>${statusBadge(course.status)}</td></tr>`).join('')}</tbody></table></div>`
          : '<p class="muted">No courses are currently assigned to you.</p>';
        app.querySelector('#staff-content').innerHTML = `<div class="welcome-row"><div><div class="eyebrow">Teaching overview</div><h2>${escapeHtml(data.staff?.firstName || 'Welcome')}.</h2><p>${escapeHtml(data.staff?.department || 'Your assigned courses and classes')}</p></div><div class="toolbar-actions"><button class="btn btn-primary" data-route="lms">Open learning workspace</button><button class="btn btn-outline" data-route="exams">Open examinations</button></div></div><div class="metric-grid">${metricCard('Assigned courses', courses.length, 'CO')}${metricCard('Enrolled students', studentCount, 'ST')}</div><section class="panel"><div class="panel-header"><h3>My courses</h3></div><div class="panel-body">${courseError}${courseRows}</div></section>`;
      } else {
        app.querySelector('#staff-content').innerHTML = `<div class="welcome-row"><div><div class="eyebrow">Staff workspace</div><h2>${escapeHtml(data.staff?.firstName || 'Welcome')}.</h2><p>${escapeHtml(data.staff?.department || 'Institutional staff')}</p></div></div><div class="metric-grid">${metricCard('Students', data.metrics?.totalStudents, 'ST')}${metricCard('Active courses', data.metrics?.activeCourses, 'CO')}${metricCard('Pending applications', data.metrics?.pendingApplications, 'AP')}</div><div class="panel"><div class="panel-header"><h3>Responsibilities</h3></div><div class="panel-body">${(data.responsibilities || []).map(r => `<p>• ${escapeHtml(r)}</p>`).join('')}</div></div>`;
      }
    } catch (error) { app.querySelector('#staff-content').innerHTML = `<div class="empty"><div><div class="empty-icon">!</div>${escapeHtml(error.message)}</div></div>`; }
  }

  async function renderStudent() {
    if (!isAuthenticated(['student'])) return navigate('login');
    app.innerHTML = shell('Student workspace', 'Personal dashboard', [
      { route: 'student', icon: '◫', label: 'Overview' },
      { route: 'academics', icon: '◷', label: 'Courses' },
      { route: 'lms', icon: '▤', label: 'Learning' },
      { route: 'announcements', icon: '▣', label: 'Announcements' },
      { route: 'exams', icon: '◈', label: 'Examinations' },
      { route: 'results', icon: '✓', label: 'Results' },
      { route: 'files', icon: '↥', label: 'Files' },
      { route: 'payments', icon: '₦', label: 'Finance' },
      { route: 'profile', icon: '◎', label: 'Profile' },
      { route: 'support', icon: '✉', label: 'Support' }
    ], 'Student', `<div id="student-content"><div class="metric-grid"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div></div>`);
    try {
      const results = await Promise.allSettled([
        SchoolApi.request('/students/profile'),
        SchoolApi.request('/academics/registrations'),
        SchoolApi.request('/students/grades'),
        SchoolApi.request('/exams'),
        SchoolApi.request('/exams/results/published'),
        SchoolApi.request('/payments/invoices'),
        SchoolApi.request('/students/recent-activity'),
        SchoolApi.request('/tools/notifications')
      ]);
      const [profileResult, registrationResult, gradesResult, examsResult, resultsResult, invoicesResult, activityResult, notificationResult] = results;
      if (profileResult.status === 'rejected') throw profileResult.reason;
      const profile = profileResult.value;
      const p = profile.profile || {};
      const registrations = registrationResult.status === 'fulfilled' ? registrationResult.value.registrations || [] : [];
      const grades = gradesResult.status === 'fulfilled' ? gradesResult.value.grades || [] : [];
      const exams = examsResult.status === 'fulfilled' ? examsResult.value.exams || [] : [];
      const publishedResults = resultsResult.status === 'fulfilled' ? resultsResult.value.results || [] : [];
      const invoices = invoicesResult.status === 'fulfilled' ? invoicesResult.value.invoices || [] : [];
      const activity = activityResult.status === 'fulfilled' ? activityResult.value.recentActivity || [] : [];
      const notificationData = notificationResult.status === 'fulfilled' ? notificationResult.value : null;
      if (notificationData) window.SchoolApp.updateNotificationCount(notificationData.unread);
      const enrolled = registrations.filter(item => item.status === 'registered');
      const pending = registrations.filter(item => item.status === 'pending');
      const openInvoices = invoices.filter(item => Number(item.balanceMinor ?? item.amountMinor) > 0);
      const outstandingByCurrency = openInvoices.reduce((totals, invoice) => {
        const currency = invoice.currency || 'NGN';
        totals[currency] = (totals[currency] || 0) + Number(invoice.balanceMinor ?? invoice.amountMinor);
        return totals;
      }, {});
      const admission = profile.admission;
      const admissionText = admission
        ? `${admission.admissionLevel || p.currentLevel || 'Level not set'} · ${admission.departmentId?.name || admission.departmentName || 'Department'}${admission.facultyId?.name || admission.facultyName ? ` · ${admission.facultyId?.name || admission.facultyName}` : ''}`
        : 'No accepted admission is linked to this account. Contact the registrar.';
      const courseRows = registrations.length ? `<table><thead><tr><th>Course</th><th>Programme</th><th>Session / semester</th><th>Status</th></tr></thead><tbody>${registrations.slice(0, 6).map(item => `<tr><td>${escapeHtml(item.offering?.course?.name || 'Course')}</td><td>${escapeHtml(item.offering?.programme?.name || '-')}</td><td>${escapeHtml(item.academicSession?.code || item.academicSession?.name || '-')} / ${escapeHtml(item.semester?.name || '-')}</td><td>${statusBadge(item.status)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty"><div>No course requests or registrations yet.</div></div>';
      const examRows = exams.length ? `<table><thead><tr><th>Examination</th><th>Course</th><th>Schedule</th></tr></thead><tbody>${exams.slice(0, 5).map(item => `<tr><td>${escapeHtml(item.title)}</td><td>${escapeHtml(item.offering?.course?.name || '-')}</td><td>${escapeHtml(item.startsAt ? new Date(item.startsAt).toLocaleString() : '-')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty"><div>No eligible published examinations.</div></div>';
      const feeSummary = Object.entries(outstandingByCurrency).map(([currency, amount]) => `<p><strong>${escapeHtml(currency)} ${(amount / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> outstanding across ${openInvoices.filter(invoice => invoice.currency === currency).length} invoice(s)</p>`).join('') || '<p class="muted">No fees are currently due.</p>';
      const sectionError = result => result.status === 'rejected' ? `<p class="muted">${escapeHtml(result.reason.message)}</p>` : '';
      const notificationItems = notificationData?.items || [];
      const notificationsPanel = `<section class="panel"><div class="panel-header"><h3>Notifications${notificationData?.unread ? ` (${notificationData.unread} unread)` : ''}</h3><button class="btn btn-sm btn-secondary" data-route="announcements">View all</button></div><div class="panel-body">${notificationItems.length ? notificationItems.slice(0, 4).map(item => `<article class="announcement-item"><div><strong>${escapeHtml(item.title)}</strong><span class="muted">${escapeHtml(item.createdAt ? new Date(item.createdAt).toLocaleString() : '')}</span></div><p>${escapeHtml(item.body)}</p></article>`).join('') : '<p class="muted">No notifications yet.</p>'}${sectionError(notificationResult)}</div></section>`;
      app.querySelector('#student-content').innerHTML = `<div class="welcome-row"><div><div class="eyebrow">${escapeHtml(state.tenant?.name || 'School portal')} · Student portal</div><h2>Welcome, ${escapeHtml(`${p.Firstname || ''} ${p.Lastname || ''}`.trim() || 'Student')}.</h2><p>Student ID ${escapeHtml(p.studentId || '-')} · ${escapeHtml(admission?.admissionLevel || p.currentLevel || 'Level not assigned')} · ${escapeHtml(admission?.course || 'Academic account')}</p></div><div class="toolbar-actions"><button class="btn btn-primary" data-route="academics">Browse my courses</button><button class="btn btn-outline" data-route="payments">Pay school fees</button></div></div><section class="panel"><div class="panel-header"><h3>Admission record</h3><span class="status ${admission ? 'active' : 'pending'}">${admission ? 'Accepted' : 'Needs review'}</span></div><div class="panel-body"><p>${escapeHtml(admissionText)}</p></div></section><div class="metric-grid">${metricCard('Registered courses', enrolled.length, 'CO')}${metricCard('Requests awaiting approval', pending.length, 'CR')}${metricCard('Eligible examinations', exams.length, 'EX')}${metricCard('Published results', publishedResults.length, 'GR')}${metricCard('Open fee invoices', openInvoices.length, '₦')}</div><div class="dashboard-grid"><section class="panel"><div class="panel-header"><h3>Course registrations</h3><button class="btn btn-sm btn-secondary" data-route="academics">View catalogue</button></div><div class="table-wrap">${courseRows}${sectionError(registrationResult)}</div></section><section class="panel"><div class="panel-header"><h3>Fees and balances</h3><button class="btn btn-sm btn-secondary" data-route="payments">View invoices</button></div><div class="panel-body">${feeSummary}${sectionError(invoicesResult)}</div></section><section class="panel"><div class="panel-header"><h3>Upcoming examinations</h3><button class="btn btn-sm btn-secondary" data-route="exams">Open exams</button></div><div class="table-wrap">${examRows}${sectionError(examsResult)}</div></section><section class="panel"><div class="panel-header"><h3>Recent grades</h3></div><div class="table-wrap">${gradesTable(grades)}</div>${sectionError(gradesResult)}</section>${notificationsPanel}</div><div class="panel" style="margin-top:16px"><div class="panel-header"><h3>Recent activity</h3></div><div class="panel-body">${activity.length ? activity.slice(-8).reverse().map(item => `<p><strong>${escapeHtml(item.action)}</strong><br><span class="muted">${escapeHtml(item.timestamp ? new Date(item.timestamp).toLocaleString() : '')} ${escapeHtml(item.details || '')}</span></p>`).join('') : '<div class="empty"><div>No recent activity.</div></div>'}${sectionError(activityResult)}</div></div>`;
      window.EdvoraBilling.dashboard();
      window.EdvoraMe.card();
    } catch (error) { app.querySelector('#student-content').innerHTML = `<div class="empty"><div><div class="empty-icon">!</div>${escapeHtml(error.message)}</div></div>`; }
  }

  function coursesTable(courses) {
    if (!courses.length) return `<div class="empty"><div><div class="empty-icon">CO</div>No courses registered.</div></div>`;
    return `<table><thead><tr><th>Course</th><th>Course ID</th><th>Status</th></tr></thead><tbody>${courses.map(c => `<tr><td><strong>${escapeHtml(c.name)}</strong></td><td>${escapeHtml(c.courseId)}</td><td>${statusBadge('Registered')}</td></tr>`).join('')}</tbody></table>`;
  }

  function gradesTable(grades) {
    if (!grades.length) return `<div class="empty"><div><div class="empty-icon">GR</div>No grades published.</div></div>`;
    return `<table><thead><tr><th>Course</th><th>Grade</th><th>Date</th></tr></thead><tbody>${grades.map(g => `<tr><td>${escapeHtml(g.courseId)}</td><td><strong>${escapeHtml(g.grade)}</strong></td><td>${escapeHtml(g.date ? new Date(g.date).toLocaleDateString() : '-')}</td></tr>`).join('')}</tbody></table>`;
  }

  async function renderApplications() {
    const registrar = isAuthenticated(['registrar']);
    const isAdmin = registrar || isAuthenticated(['admin', 'superadmin']);
    if (!isAdmin) {
      app.innerHTML = `<main class="auth-layout"><section class="auth-aside"><a class="brand" href="${brandHref()}"><span class="brand-mark light">E</span><span>Edvora Admissions</span></a><div><h1>Apply to study.</h1><p>Choose a faculty, department, and available course.</p></div></section><section class="auth-panel"><div class="auth-card"><div id="application-form-container"></div></div></section></main>`;
      await renderApplicationForm();
      return;
    }
    app.innerHTML = shell('Applications', 'Admissions', registrar ? [
      { route: 'applications', icon: '▧', label: 'Admissions' },
      { route: 'academics', icon: '◷', label: 'Registrations' },
      { route: 'results', icon: '▤', label: 'Transcripts' },
      { route: 'profile', icon: '⚙', label: 'Account' }
    ] : [
      { route: 'admin', icon: '◫', label: 'Overview' },
      { route: 'applications', icon: '▧', label: 'Applications' },
      { route: 'academics', icon: '◷', label: 'Academics' }
    ], registrar ? 'Registrar' : 'School administration', `<div class="welcome-row"><div><div class="eyebrow">Admissions</div><h2>Applications</h2><p>Assign the entry level, then choose “Accept & provision account” to create the student login and email credentials.</p></div></div><div class="panel"><div class="toolbar" style="padding:14px"><div class="search"><input id="application-search" placeholder="Search applicant or email"></div><select id="application-status" class="field"><option value="all">All statuses</option><option>Pending</option><option>Under Review</option><option>Approved</option><option>Rejected</option><option>Accepted</option></select><form id="application-email-lookup" class="toolbar-actions"><input name="email" type="email" placeholder="Look up exact email" required><button class="btn btn-sm btn-secondary" type="submit">Find</button></form></div><div id="application-lookup-result"></div><div id="application-list" class="table-wrap"></div></div>`);
    if (registrar) window.EdvoraTools.page('applications');
    await loadApplications();
  }

  async function renderApplicationForm() {
    const target = document.getElementById('application-form-container');
    try {
      await window.EdvoraAdmission.render(target, { toast });
    } catch (error) { target.innerHTML = `<div class="empty"><div><div class="empty-icon">!</div>${escapeHtml(error.message)}</div></div>`; }
  }

  async function loadApplications() {
    const target = document.getElementById('application-list');
    try {
      const data = await SchoolApi.request('/admin/applications');
      const render = items => {
        target.innerHTML = items.length ? `<table><thead><tr><th>Applicant</th><th>Email</th><th>Age</th><th>Admission level</th><th>Course</th><th>Status</th><th>Action</th></tr></thead><tbody>${items.map(a => `<tr><td>${escapeHtml(`${a.firstName} ${a.lastName}`)}</td><td>${escapeHtml(a.email)}</td><td>${a.age ? escapeHtml(a.age) : `<input class="field" data-application-age="${escapeHtml(a._id)}" type="number" min="1" max="120" placeholder="Required" aria-label="Applicant age" required>`}</td><td><select class="field" data-application-level="${escapeHtml(a._id)}"><option value="">${a.admissionLevel ? escapeHtml(a.admissionLevel) : 'Assign level'}</option>${['100L', '200L', '300L', '400L', '500L', '600L'].map(level => `<option value="${level}" ${a.admissionLevel === level ? 'selected' : ''}>${level}</option>`).join('')}</select></td><td>${escapeHtml(a.course)}</td><td>${statusBadge(a.status)}</td><td><button class="btn btn-sm btn-outline" data-application-details="${escapeHtml(a._id)}">Details</button><select class="field" data-application-status="${escapeHtml(a._id)}"><option value="${escapeHtml(a.status)}">${escapeHtml(a.status)}</option><option value="Under Review">Under Review</option><option value="Approved">Approved</option><option value="Rejected">Rejected</option><option value="Accepted">Accept &amp; provision account</option></select>${a.status === 'Accepted' ? `<button class="btn btn-sm btn-outline" data-resend-admission-credentials="${escapeHtml(a._id)}">Resend login</button>` : ''}</td></tr>`).join('')}</tbody></table>` : `<div class="empty"><div><div class="empty-icon">▧</div>No applications found.</div></div>`;
      };
      render(data.applications || []);
      document.getElementById('application-search').oninput = event => {
        const q = event.target.value.toLowerCase();
        render((data.applications || []).filter(a => `${a.firstName} ${a.lastName} ${a.email}`.toLowerCase().includes(q)));
      };
      document.getElementById('application-status').onchange = async event => {
        const status = event.target.value;
        const endpoint = status === 'all' ? '/admin/applications' : `/admin/applications/filter/${encodeURIComponent(status)}`;
        try { const filtered = await SchoolApi.request(endpoint); render(filtered.applications || []); } catch (error) { toast(error.message, 'error'); }
      };
      target.onchange = async event => {
        const select = event.target.closest('[data-application-status]');
        if (!select) return;
        try {
          const applicationId = select.dataset.applicationStatus;
          const payload = { status: select.value };
          if (payload.status === 'Accepted') {
            const ageInput = target.querySelector(`[data-application-age="${applicationId}"]`);
            if (ageInput) payload.age = Number(ageInput.value);
            payload.admissionLevel = target.querySelector(`[data-application-level="${applicationId}"]`)?.value;
          }
          const result = await SchoolApi.request(`/admin/applications/${applicationId}/status`, {
            method: 'PUT',
            body: JSON.stringify(payload)
          });
          if (payload.status === 'Accepted' && result.credentialsSent) {
            toast(`Admission accepted. Login credentials were emailed to ${result.application.email}.`);
          } else if (payload.status === 'Accepted' && result.studentAccountCreated) {
            toast('Admission accepted, but credential email failed. Use Resend login to retry.', 'error');
          } else {
            toast('Application status updated');
          }
          await loadApplications();
        } catch (error) { toast(error.message, 'error'); }
      };
      target.onclick = async event => {
        const button = event.target.closest('[data-resend-admission-credentials]');
        if (!button) return;
        button.disabled = true;
        try {
          const result = await SchoolApi.request(`/admin/applications/${button.dataset.resendAdmissionCredentials}/credentials/resend`, { method: 'POST' });
          toast(result.message || 'Temporary login credentials sent');
        } catch (error) {
          toast(error.message, 'error');
        } finally {
          button.disabled = false;
        }
      };
    } catch (error) { target.innerHTML = `<div class="empty"><div>${escapeHtml(error.message)}</div></div>`; }
  }

  async function renderAcademics() {
    const role = getRole();
    if (!isAuthenticated(['admin', 'superadmin', 'staff', 'student'])) return navigate('login');
    const student = role === 'student';
    app.innerHTML = shell('Academic workspace', 'Sessions, programmes, courses', [
      student ? { route: 'student', icon: '◫', label: 'Overview' } : { route: 'admin', icon: '◫', label: 'Overview' },
      { route: 'academics', icon: '◷', label: 'Academics' },
      { route: 'lms', icon: '▤', label: 'Learning' }
    ], role === 'student' ? 'Student' : 'Academic management', `<div class="welcome-row"><div><div class="eyebrow">Academic operations</div><h2>${student ? 'Course catalogue' : 'Academic structure'}</h2></div></div><div class="dashboard-grid"><div class="panel"><div class="panel-header"><h3>Academic sessions</h3>${student ? '' : '<button class="btn btn-sm btn-primary" data-action="new-session">New session</button>'}</div><div id="sessions-list" class="table-wrap"></div></div><div class="panel"><div class="panel-header"><h3>Programme catalogue</h3></div><div id="programme-list" class="table-wrap"></div></div></div><div class="panel" style="margin-top:16px"><div class="panel-header"><h3>Course offerings</h3>${student ? '' : '<button class="btn btn-sm btn-primary" data-action="new-offering">New offering</button>'}</div><div id="offering-list" class="table-wrap"></div></div>`);
    await loadAcademics();
  }

  async function loadAcademics() {
    try {
      const [sessions, programmes, offerings] = await Promise.all([
        SchoolApi.request('/academics/sessions'),
        SchoolApi.request('/academics/programmes'),
        SchoolApi.request('/academics/offerings')
      ]);
      document.getElementById('sessions-list').innerHTML = sessions.sessions?.length ? `<table><thead><tr><th>Name</th><th>Code</th><th>Status</th></tr></thead><tbody>${sessions.sessions.map(s => `<tr><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.code)}</td><td>${statusBadge(s.status)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty"><div><div class="empty-icon">◷</div>No sessions configured.</div></div>`;
      document.getElementById('programme-list').innerHTML = programmes.programmes?.length ? `<table><thead><tr><th>Programme</th><th>Code</th><th>Level</th></tr></thead><tbody>${programmes.programmes.map(p => `<tr><td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.code)}</td><td>${escapeHtml(p.level)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty"><div><div class="empty-icon">AC</div>No programmes configured.</div></div>`;
      document.getElementById('offering-list').innerHTML = offerings.offerings?.length ? `<table><thead><tr><th>Course</th><th>Session</th><th>Semester</th><th>Capacity</th><th>Status</th><th>Action</th></tr></thead><tbody>${offerings.offerings.map(o => `<tr><td>${escapeHtml(o.course?.name || '-')}</td><td>${escapeHtml(o.academicSession?.name || '-')}</td><td>${escapeHtml(o.semester?.name || '-')}</td><td>${escapeHtml(o.capacity)}</td><td>${statusBadge(o.status)}</td><td>${getRole() === 'student' && o.status === 'open' ? `<button class="btn btn-sm btn-primary" data-register-offering="${escapeHtml(o._id)}">Register</button>` : '-'}</td></tr>`).join('')}</tbody></table>` : `<div class="empty"><div><div class="empty-icon">CO</div>No course offerings.</div></div>`;
    } catch (error) { toast(error.message, 'error'); }
  }

  async function renderLms() {
    const role = getRole();
    if (!isAuthenticated(['admin', 'superadmin', 'staff', 'student'])) return navigate('login');
    app.innerHTML = shell('Learning management', 'Assignments and materials', [
      role === 'student' ? { route: 'student', icon: '◫', label: 'Overview' } : { route: 'admin', icon: '◫', label: 'Overview' },
      { route: 'lms', icon: '▤', label: 'Learning' },
      { route: 'exams', icon: '◈', label: 'Examinations' }
    ], role === 'student' ? 'Student' : 'Academic staff', `<div class="welcome-row"><div><div class="eyebrow">Digital learning</div><h2>Course workspace</h2></div></div><div class="dashboard-grid"><div class="panel"><div class="panel-header"><h3>Assignments</h3></div><div id="assignment-list" class="table-wrap"></div></div><div class="panel"><div class="panel-header"><h3>Course materials</h3></div><div id="material-list" class="table-wrap"></div></div></div>`);
    try {
      const [assignments, materials] = await Promise.all([
        SchoolApi.request('/lms/assignments'),
        SchoolApi.request('/lms/materials')
      ]);
      document.getElementById('assignment-list').innerHTML = assignments.assignments?.length ? `<table><thead><tr><th>Title</th><th>Due</th><th>Status</th><th>Action</th></tr></thead><tbody>${assignments.assignments.map(a => `<tr><td>${escapeHtml(a.title)}</td><td>${escapeHtml(new Date(a.dueAt).toLocaleString())}</td><td>${statusBadge(a.status)}</td><td>${getRole() === 'student' ? `<button class="btn btn-sm btn-primary" data-submit-assignment="${escapeHtml(a._id)}">Submit</button>` : '-'}</td></tr>`).join('')}</tbody></table>` : `<div class="empty"><div><div class="empty-icon">AS</div>No assignments.</div></div>`;
      document.getElementById('material-list').innerHTML = materials.materials?.length ? `<table><thead><tr><th>Title</th><th>Type</th><th>Visibility</th></tr></thead><tbody>${materials.materials.map(m => `<tr><td>${escapeHtml(m.title)}</td><td>${escapeHtml(m.mimeType)}</td><td>${statusBadge(m.visibility)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty"><div><div class="empty-icon">MF</div>No materials.</div></div>`;
    } catch (error) { toast(error.message, 'error'); }
  }

  async function renderExams() {
    if (!isAuthenticated(['admin', 'superadmin', 'staff', 'teacher', 'student'])) return navigate('login');
    app.innerHTML = shell('Examinations', 'Schedules and results', [
      getRole() === 'student' ? { route: 'student', icon: '◫', label: 'Overview' } : { route: 'admin', icon: '◫', label: 'Overview' },
      { route: 'exams', icon: '◈', label: 'Examinations' }
    ], getRole() === 'student' ? 'Student' : 'Academic staff', `<div class="welcome-row"><div><div class="eyebrow">Assessment</div><h2>Examination centre</h2></div></div><div class="panel"><div class="panel-header"><h3>Published examinations</h3></div><div id="exam-list" class="table-wrap"></div></div><div class="panel" style="margin-top:16px"><div class="panel-header"><h3>Published results</h3></div><div id="result-list" class="table-wrap"></div></div>`);
    try {
      const [exams, results] = await Promise.all([
        SchoolApi.request('/exams'),
        SchoolApi.request('/exams/results/published')
      ]);
      document.getElementById('exam-list').innerHTML = exams.exams?.length ? `<table><thead><tr><th>Exam</th><th>Start</th><th>End</th><th>Score</th><th>Status</th></tr></thead><tbody>${exams.exams.map(e => {
        const code = e.offering?.course?.courseId || e.offering?.course?.code;
        const title = escapeHtml(e.title);
        const examLabel = code ? `<strong>${escapeHtml(code)}</strong><div class="muted">${title}</div>` : title;
        return `<tr><td>${examLabel}</td><td>${escapeHtml(new Date(e.startsAt).toLocaleString())}</td><td>${escapeHtml(new Date(e.endsAt).toLocaleString())}</td><td>${escapeHtml(e.maxScore)}</td><td>${getRole() === 'student' ? `<button class="btn btn-sm btn-primary" data-start-exam="${escapeHtml(e._id)}">Start</button>` : statusBadge(e.status)}</td></tr>`;
      }).join('')}</tbody></table>` : `<div class="empty"><div><div class="empty-icon">EX</div>No examinations available.</div></div>`;
      document.getElementById('result-list').innerHTML = results.results?.length ? `<table><thead><tr><th>Exam</th><th>Student</th><th>Score</th><th>Published</th></tr></thead><tbody>${results.results.map(r => {
        const code = r.exam?.offering?.course?.courseId || r.exam?.offering?.course?.code;
        const title = escapeHtml(r.exam?.title || '-');
        const examLabel = code ? `<strong>${escapeHtml(code)}</strong><div class="muted">${title}</div>` : title;
        return `<tr><td>${examLabel}</td><td>${escapeHtml(r.student?.Firstname ? `${r.student.Firstname} ${r.student.Lastname}` : '-')}</td><td><strong>${escapeHtml(r.score)}</strong></td><td>${escapeHtml(r.publishedAt ? new Date(r.publishedAt).toLocaleDateString() : '-')}</td></tr>`;
      }).join('')}</tbody></table>` : `<div class="empty"><div><div class="empty-icon">RS</div>No published results.</div></div>`;
    } catch (error) { toast(error.message, 'error'); }
  }

  async function renderPayments() {
    if (!isAuthenticated(['admin', 'superadmin', 'finance', 'student'])) return navigate('login');
    app.innerHTML = shell('Payments and finance', 'Billing', [
      getRole() === 'student' ? { route: 'student', icon: '◫', label: 'Overview' } : { route: 'admin', icon: '◫', label: 'Overview' },
      { route: 'payments', icon: '₦', label: 'Payments' }
    ], getRole() === 'student' ? 'Student' : 'Finance', `<div class="welcome-row"><div><div class="eyebrow">Financial records</div><h2>Invoices</h2></div></div><div class="panel"><div class="panel-header"><h3>Invoice history</h3></div><div id="invoice-list" class="table-wrap"></div></div>`);
    try {
      const data = await SchoolApi.request('/payments/invoices');
      document.getElementById('invoice-list').innerHTML = data.invoices?.length ? `<table><thead><tr><th>Reference</th><th>Description</th><th>Amount</th><th>Currency</th><th>Status</th><th>Action</th></tr></thead><tbody>${data.invoices.map(i => `<tr><td>${escapeHtml(i.invoiceNumber)}</td><td>${escapeHtml(i.description)}</td><td><strong>${escapeHtml((i.amountMinor / 100).toFixed(2))}</strong></td><td>${escapeHtml(i.currency)}</td><td>${statusBadge(i.status)}</td><td>${['issued','partially_paid','overdue'].includes(i.status) ? `<button class="btn btn-sm btn-primary" data-pay-invoice="${escapeHtml(i._id)}">Pay</button>` : '-'}</td></tr>`).join('')}</tbody></table>` : `<div class="empty"><div><div class="empty-icon">₦</div>No invoices found.</div></div>`;
    } catch (error) { toast(error.message, 'error'); }
  }

  async function router() {
    setTenantFromUrl();
    let route = currentHash();
    const hasToken = Boolean(getToken(getRole()));
    const activeSession = hasActiveSession();
    if (hasToken && !activeSession) {
      route = 'login';
      replaceRoute(route);
    } else if (activeSession && tokenPayload(getToken(getRole()))?.mustChangePassword === true && route !== 'change-password') {
      route = 'change-password';
      replaceRoute(route);
    } else if (activeSession && (route === 'home' || route === 'login')) {
      route = dashboardRoute();
      replaceRoute(route);
    }
    await loadTenantBranding();
    if (!routes.has(route)) return renderLanding();
    switch (route) {
      case 'home': renderLanding(); break;
      case 'school-register': renderSchoolRegister(); break;
      case 'login': renderLogin(); break;
      case 'change-password': renderStudentPasswordChange(); break;
      case 'reset': renderReset(); break;
      case 'track': renderTrack(); break;
      case 'platform': renderPlatform(); break;
      case 'console':
      case 'helpdesk': await window.EdvoraConsole.render(route); break;
      case 'billing': await window.EdvoraBilling.billing(); break;
      case 'admin': renderAdmin(); break;
      case 'staff': renderStaff(); break;
      case 'student': renderStudent(); break;
      case 'applications': renderApplications(); break;
      case 'academics':
      case 'lms':
      case 'announcements':
      case 'library':
      case 'exams':
      case 'payments':
      case 'register':
      case 'setup':
      case 'people':
      case 'catalogue':
      case 'requests':
      case 'settings':
      case 'reports':
      case 'profile':
      case 'contact':
      case 'visit':
      case 'support':
      case 'teaching':
      case 'results':
      case 'approvals':
      case 'finance-overview':
      case 'files':
        if (window.SchoolWorkspaces) {
          await window.SchoolWorkspaces.render(route);
          window.EdvoraTools.page(route);
        } else {
          renderLanding();
        }
        break;
    }
  }

  document.addEventListener('click', async event => {
    const routeButton = event.target.closest('[data-route]');
    if (routeButton) navigate(routeButton.dataset.route);
    const openMenu = event.target.closest('[data-action="open-menu"]');
    if (openMenu) {
      document.getElementById('sidebar')?.classList.add('open');
      document.getElementById('mobile-overlay')?.classList.add('open');
    }
    if (event.target.id === 'mobile-overlay') {
      document.getElementById('sidebar')?.classList.remove('open');
      event.target.classList.remove('open');
    }
    if (event.target.closest('[data-action="logout"]')) logout();
    if (event.target.closest('[data-close-modal]')) closeModal();
    if (event.target.closest('[data-action="refresh-platform"]')) loadPlatform();
    const platformPageButton = event.target.closest('[data-platform-page]');
    if (platformPageButton && !platformPageButton.disabled) {
      state.platformPage = Number(platformPageButton.dataset.platformPage);
      loadPlatform();
    }
    const schoolDetailsButton = event.target.closest('[data-platform-school]');
    if (schoolDetailsButton) openPlatformSchool(schoolDetailsButton.dataset.platformSchool);
    const deleteButton = event.target.closest('[data-platform-delete]');
    if (deleteButton) openPlatformDeleteModal(deleteButton.dataset.platformDelete);
    const statusButton = event.target.closest('[data-tenant-status]');
    if (statusButton) updateTenantStatus(statusButton.dataset.tenantStatus, statusButton.dataset.status);
    const provisionButton = event.target.closest('[data-provision]');
    if (provisionButton) openProvisionModal(provisionButton.dataset.provision);
    if (event.target.closest('[data-action="new-session"]')) openModal('Create academic session', `<form id="session-form"><div class="form-grid"><div class="field"><label>Name</label><input name="name" required></div><div class="field"><label>Code</label><input name="code" required></div><div class="field"><label>Start date</label><input name="startDate" type="date" required></div><div class="field"><label>End date</label><input name="endDate" type="date" required></div><div class="field full"><label>Status</label><select name="status"><option>draft</option><option>upcoming</option><option>active</option><option>closed</option></select></div></div><div class="modal-footer"><button type="button" class="btn btn-secondary" data-close-modal>Cancel</button><button class="btn btn-primary" type="submit">Create</button></div></form>`);
    if (event.target.closest('[data-action="new-offering"]')) openModal('Create course offering', `<form id="offering-form"><div class="form-grid"><div class="field"><label>Course ID</label><input name="course" required></div><div class="field"><label>Programme ID</label><input name="programme" required></div><div class="field"><label>Academic session ID</label><input name="academicSession" required></div><div class="field"><label>Semester ID</label><input name="semester" required></div><div class="field"><label>Capacity</label><input name="capacity" type="number" min="1" required></div><div class="field"><label>Status</label><select name="status"><option>draft</option><option>open</option><option>closed</option><option>cancelled</option></select></div></div><div class="modal-footer"><button type="button" class="btn btn-secondary" data-close-modal>Cancel</button><button class="btn btn-primary" type="submit">Create</button></div></form>`);
    if (event.target.closest('[data-action="open-user-modal"]')) openModal('Add user', `<form id="user-form"><div class="form-grid"><div class="field full"><label>User type</label><select name="type" id="user-type"><option value="student">Student</option><option value="staff">Staff</option></select></div><div class="field"><label>First name</label><input name="firstName" required></div><div class="field"><label>Last name</label><input name="lastName" required></div><div class="field"><label>Email</label><input name="email" type="email" required></div><div class="field"><label>Phone</label><input name="phone" required></div><div class="field"><label>Password</label><input name="password" type="password" minlength="8" required></div><div class="field" id="student-id-field"><label>Student ID</label><input name="studentId"></div><div class="field" id="age-field"><label>Age</label><input name="age" type="number" min="1" max="150"></div><div class="field hidden" id="role-field"><label>Staff role</label><select name="role"><option value="staff">Staff</option><option value="teacher">Teacher</option><option value="administrator">Administrator</option><option value="lecturer">Lecturer</option><option value="finance">Finance</option><option value="librarian">Librarian</option></select></div><div class="field hidden" id="department-field"><label>Department</label><input name="department"></div></div><div class="modal-footer"><button type="button" class="btn btn-secondary" data-close-modal>Cancel</button><button class="btn btn-primary" type="submit">Add user</button></div></form>`);
    const registerOffering = event.target.closest('[data-register-offering]');
    if (registerOffering) {
      try {
        await SchoolApi.request('/academics/registrations', {
          method: 'POST',
          body: JSON.stringify({ offering: registerOffering.dataset.registerOffering, units: 3 })
        });
        toast('Course registration submitted');
        await loadAcademics();
      } catch (error) { toast(error.message, 'error'); }
    }
    const submitAssignment = event.target.closest('[data-submit-assignment]');
    if (submitAssignment) openModal('Submit assignment', `<form id="assignment-submit-form"><input type="hidden" name="assignment" value="${escapeHtml(submitAssignment.dataset.submitAssignment)}"><div class="field full"><label>Submission text (optional if attaching a file)</label><textarea name="text"></textarea></div><div class="field full"><label>Attachment (optional)</label><input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx,.pptx,.xlsx"></div><div class="modal-footer"><button type="button" class="btn btn-secondary" data-close-modal>Cancel</button><button class="btn btn-primary" type="submit">Submit</button></div></form>`);
    const payInvoice = event.target.closest('[data-pay-invoice]');
    if (payInvoice) {
      const email = localStorage.getItem('userEmail');
      try {
        const payment = await SchoolApi.request('/payments/initialize', {
          method: 'POST',
          body: JSON.stringify({
            invoiceId: payInvoice.dataset.payInvoice,
            provider: 'paystack',
            email,
            callbackUrl: `${location.origin}${location.pathname}?school=${encodeURIComponent(SchoolApi.getTenantSlug() || '')}#/student`
          })
        });
        if (payment.checkoutUrl) location.href = payment.checkoutUrl;
      } catch (error) { toast(error.message, 'error'); }
    }
  });

  document.addEventListener('change', event => {
    if (event.target.id === 'user-type') {
      const staff = event.target.value === 'staff';
      document.getElementById('student-id-field')?.classList.toggle('hidden', staff);
      document.getElementById('age-field')?.classList.toggle('hidden', staff);
      document.getElementById('role-field')?.classList.toggle('hidden', !staff);
      document.getElementById('department-field')?.classList.toggle('hidden', !staff);
    }
  });

  document.addEventListener('submit', async event => {
    if (event.target.id === 'platform-delete-otp-form') {
      event.preventDefault();
      const context = state.modal;
      const password = new FormData(event.target).get('password');
      const button = event.target.querySelector('button[type="submit"], button:not([type])');
      button.disabled = true;
      try {
        const result = await SchoolApi.request(`/platform/schools/${encodeURIComponent(context.tenantId)}/delete-otp`, { method: 'POST', body: JSON.stringify({ password }) });
        openModal('Confirm school deletion', `<p class="muted">A code was sent to your super-admin email. This action cannot be undone.</p><form id="platform-delete-confirm-form"><div class="field"><label>Verification code</label><input name="code" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" required></div><div class="field"><label>Type the exact school name: ${escapeHtml(context.name)}</label><input name="schoolName" required></div><div class="modal-footer"><button type="button" class="btn btn-secondary" data-close-modal>Cancel</button><button class="btn btn-danger">Delete school and all its data</button></div></form>`, context);
        toast(result.message || 'Verification code sent');
      } catch (error) { toast(error.message, 'error'); button.disabled = false; }
      return;
    }
    if (event.target.id === 'platform-delete-confirm-form') {
      event.preventDefault();
      const context = state.modal;
      const body = Object.fromEntries(new FormData(event.target));
      const button = event.target.querySelector('button[type="submit"], button:not([type])');
      if (!window.confirm(`Permanently delete ${context.name} and all its school data?`)) return;
      button.disabled = true;
      try {
        const result = await SchoolApi.request(`/platform/schools/${encodeURIComponent(context.tenantId)}/delete`, { method: 'POST', body: JSON.stringify(body) });
        closeModal();
        toast(result.message || 'School permanently deleted');
        await loadPlatform();
      } catch (error) { toast(error.message, 'error'); button.disabled = false; }
      return;
    }
    if (event.target.id === 'assignment-submit-form') {
      event.preventDefault();
      const data = new FormData(event.target);
      try {
        await SchoolApi.request('/lms/submissions', {
          method: 'POST',
          body: JSON.stringify({ assignment: data.get('assignment'), text: data.get('text') })
        });
        toast('Assignment submitted');
        closeModal();
      } catch (error) { toast(error.message, 'error'); }
    }
    if (event.target.id === 'user-form') {
      event.preventDefault();
      const data = new FormData(event.target);
      const type = data.get('type');
      const payload = type === 'student'
        ? {
            Firstname: data.get('firstName'),
            Lastname: data.get('lastName'),
            email: data.get('email'),
            phone: data.get('phone'),
            studentId: data.get('studentId'),
            age: Number(data.get('age')),
            password: data.get('password'),
            confirmpassword: data.get('password')
          }
        : {
            firstName: data.get('firstName'),
            lastName: data.get('lastName'),
            email: data.get('email'),
            phone: data.get('phone'),
            password: data.get('password'),
            role: data.get('role'),
            department: data.get('department')
          };
      try {
        await SchoolApi.request(type === 'student' ? '/admin/add-student' : '/admin/add-staff', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        toast(`${type === 'student' ? 'Student' : 'Staff member'} added`);
        closeModal();
      } catch (error) { toast(error.message, 'error'); }
    }
    if (event.target.id === 'offering-form') {
      event.preventDefault();
      const data = new FormData(event.target);
      const payload = Object.fromEntries(data.entries());
      payload.capacity = Number(payload.capacity);
      try {
        await SchoolApi.request('/academics/offerings', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        toast('Course offering created');
        closeModal();
        await loadAcademics();
      } catch (error) { toast(error.message, 'error'); }
    }
    if (event.target.id === 'provision-form') {
      event.preventDefault();
      const data = new FormData(event.target);
      try {
        await SchoolApi.request(`/tenants/platform/${state.modal}/admin`, { method: 'POST', body: JSON.stringify({ name: data.get('name'), email: data.get('email'), password: data.get('password') }) });
        toast('School administrator provisioned');
        closeModal();
        await loadPlatform();
      } catch (error) { toast(error.message, 'error'); }
    }
    if (event.target.id === 'session-form') {
      event.preventDefault();
      const data = new FormData(event.target);
      try {
        await SchoolApi.request('/academics/sessions', { method: 'POST', body: JSON.stringify(Object.fromEntries(data.entries())) });
        toast('Academic session created');
        closeModal();
        await loadAcademics();
      } catch (error) { toast(error.message, 'error'); }
    }
  });

  function updateNotificationCount(unread) {
    document.querySelectorAll('[data-notification-badge]').forEach(badge => {
      const count = Number(unread) || 0;
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count === 0;
      badge.setAttribute('aria-label', `${count} new notifications`);
    });
  }

  window.SchoolApp = { shell, toast, escapeHtml, isAuthenticated, getRole, getSchoolType: () => state.tenant?.profile?.schoolType || '', navigate, currentHash, updateNotificationCount, refreshPlatform: loadPlatform };
  window.addEventListener('hashchange', router);
  router();
})();
