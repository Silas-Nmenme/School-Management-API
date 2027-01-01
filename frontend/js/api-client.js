(function () {
  const DEFAULT_API_BASE = 'https://school-management-api-zeta-two.vercel.app/api';
  const nativeFetch = window.fetch.bind(window);

  window.fetch = async function tenantAwareFetch(url, options = {}) {
    if (typeof url === 'string') {
      const legacyPrefix = 'https://school-management-api-zeta-two.vercel.app';
      if (url.startsWith(legacyPrefix)) {
        url = `${getApiBase().replace(/\/api$/, '')}${url.slice(legacyPrefix.length)}`;
      }
    }
    const headers = new Headers(options.headers || {});
    let isApiRequest = true;
    if (typeof url === 'string') {
      try {
        const requestUrl = new URL(url, window.location.href);
        const apiUrl = new URL(getApiBase(), window.location.href);
        isApiRequest = requestUrl.origin === apiUrl.origin;
      } catch (_) {}
    }
    if (!isApiRequest) {
      return nativeFetch(url, { ...options, headers });
    }
    const tenantSlug = getTenantSlug();
    if (tenantSlug && !headers.has('X-Tenant-Slug')) {
      headers.set('X-Tenant-Slug', tenantSlug);
    }
    const role = localStorage.getItem('userRole');
    const token = getToken(role);
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return nativeFetch(url, { ...options, headers });
  };

  function getApiBase() {
    const metaBase = document.querySelector('meta[name="api-base-url"]')?.content;
    const configured = window.SCHOOL_API_BASE_URL ||
      localStorage.getItem('apiBaseUrl') ||
      (metaBase && metaBase.trim()) ||
      DEFAULT_API_BASE;
    return configured.replace(/\/$/, '');
  }

  function getTenantSlug() {
    return localStorage.getItem('tenantSlug') ||
      document.querySelector('meta[name="tenant-slug"]')?.content ||
      new URLSearchParams(window.location.search).get('school') ||
      null;
  }

  function getToken(role) {
    if (role === 'admin') return localStorage.getItem('adminToken') || localStorage.getItem('token');
    if (role === 'staff') return localStorage.getItem('staffToken') || localStorage.getItem('token');
    return localStorage.getItem('token');
  }

  async function request(path, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const tenantSlug = getTenantSlug();
    if (tenantSlug) headers.set('X-Tenant-Slug', tenantSlug);

    const role = localStorage.getItem('userRole');
    if (options.auth !== false) {
      const token = getToken(role);
      if (token) headers.set('Authorization', `Bearer ${token}`);
    }

    const response = await fetch(`${getApiBase()}${path}`, {
      ...options,
      headers
    });

    const contentType = response.headers.get('content-type') || '';
    let data;
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text();
    }

    if (!response.ok) {
      const error = new Error(data?.message || `Request failed (${response.status})`);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    // Two-step sign-in: ask for the emailed code, then carry on as a normal login
    if (data && data.twoFactorRequired) {
      const code = window.prompt('Enter the 6-digit code we emailed you');
      if (!code) throw new Error('Sign-in cancelled');
      return request('/account/verify-2fa', { method: 'POST', auth: false, body: JSON.stringify({ challenge: data.challenge, code: code.trim() }) });
    }

    return data;
  }

  function setTenant(slug) {
    if (slug) localStorage.setItem('tenantSlug', slug);
  }

  function clearSession() {
    ['token', 'adminToken', 'staffToken', 'userRole', 'userEmail', 'userData',
      'staffData', 'staffId', 'studentName'].forEach((key) => localStorage.removeItem(key));
  }

  function requireRole(roles) {
    const role = localStorage.getItem('userRole');
    const allowed = Array.isArray(roles) ? roles : [roles];
    if (!localStorage.getItem('token') || !allowed.includes(role)) {
      window.location.href = '/Login/login.html';
      return false;
    }
    return true;
  }

  window.SchoolApi = {
    request,
    getApiBase,
    getTenantSlug,
    setTenant,
    clearSession,
    requireRole,
    getToken
  };
})();
