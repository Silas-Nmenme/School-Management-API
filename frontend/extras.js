(function () {
  'use strict';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const get = (path) => SchoolApi.request(path);
  const enc = encodeURIComponent;
  const listOf = (d) => Array.isArray(d) ? d : Object.values(d || {}).find(Array.isArray);
  const countOf = (d) => listOf(d)?.length ?? Object.values(d || {}).find((v) => typeof v === 'number') ?? 0;
  const label = (x) => [x.name || x.courseName || [x.firstName || x.Firstname, x.lastName || x.Lastname].filter(Boolean).join(' '), x.code || x.courseCode || x.courseId || x.status].filter(Boolean).join(' · ');
  const rows = (items) => items.length ? `<ul>${items.map((x) => `<li>${h(label(x))}</li>`).join('')}</ul>` : '<p class="muted">Nothing found.</p>';
  const panel = (title, body) => `<section class="panel" style="margin-top:16px"><div class="panel-header"><h3>${title}</h3></div><div class="panel-body">${body}</div></section>`;
  const append = (html) => document.querySelector('.setup-steps, .dashboard-grid')?.parentElement.insertAdjacentHTML('beforeend', html);

  async function setup() {
    if (!document.querySelector('.setup-steps')) return;
    const link = `${location.origin}${location.pathname}?school=${enc(SchoolApi.getTenantSlug() || '')}#/login`;
    append(panel('Your school link', `<p><a href="${h(link)}">${h(link)}</a></p><button class="btn btn-secondary" data-copy="${h(link)}">Copy link</button>`)
      + panel('Setup progress', '<ul id="x-progress"><li>Checking…</li></ul>')
      + panel('Recent applications', '<div id="x-recent">Loading…</div>')
      + panel('Reset a staff password', '<form id="x-reset"><select name="id" required></select> <input name="newPassword" type="password" minlength="8" placeholder="New password" required> <button class="btn btn-secondary">Reset</button></form>'));
    const steps = [['Faculties', '/faculties'], ['Departments', '/departments'], ['Courses', '/admin/get-all-courses'], ['Staff', '/admin/get-all-staff'], ['Academic sessions', '/academics/sessions'], ['Students', '/students/student-count']];
    const results = await Promise.allSettled(steps.map(([, path]) => get(path)));
    const progress = document.getElementById('x-progress');
    if (!progress) return;
    progress.innerHTML = steps.map(([name], i) => {
      if (results[i].status !== 'fulfilled') return `<li>${name}: could not load</li>`;
      const n = countOf(results[i].value);
      return `<li>${n ? '✅' : '⬜'} ${name}: ${n}</li>`;
    }).join('');
    const staff = results[3].status === 'fulfilled' ? listOf(results[3].value) || [] : [];
    document.querySelector('#x-reset select').innerHTML = staff.map((x) => `<option value="${h(x._id)}">${h(label(x))}</option>`).join('');
    const recent = document.getElementById('x-recent');
    try { recent.innerHTML = rows(listOf(await get('/admin/applications/recent?limit=5')) || []); }
    catch (error) { recent.textContent = error.message; }
  }

  const lookups = {
    'Search departments': (q) => `/departments/search?q=${enc(q)}`,
    'Department by name': (q) => `/departments/name/${enc(q)}`,
    'Departments in faculty (ID)': (q) => `/departments/faculty/${enc(q)}`,
    'Courses in department (ID)': (q) => `/departments/${enc(q)}/courses`,
    'Faculty by name': (q) => `/faculties/name/${enc(q)}`,
    'Course by ID': (q) => `/admin/get-course/${enc(q)}`
  };

  function catalogue() {
    append(panel('Look up the catalogue', `<form id="x-lookup"><select name="kind">${Object.keys(lookups).map((k) => `<option>${k}</option>`).join('')}</select> <input name="q" placeholder="Name or ID" required> <button class="btn btn-secondary">Look up</button></form><div id="x-result"></div>`));
  }

  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!['x-lookup', 'x-reset'].includes(form.id)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const data = Object.fromEntries(new FormData(form));
    try {
      if (form.id === 'x-reset') {
        await SchoolApi.request(`/staff/${enc(data.id)}/change-password`, { method: 'PUT', body: JSON.stringify({ newPassword: data.newPassword }) });
        SchoolApp.toast('Staff password reset');
        form.reset();
      } else {
        const found = await get(lookups[data.kind](data.q));
        const item = listOf(found) || [found.department || found.faculty || found.course || found.data || found];
        document.getElementById('x-result').innerHTML = rows(item);
      }
    } catch (error) { SchoolApp.toast(error.message, 'error'); }
  }, true);

  document.addEventListener('click', async (event) => {
    const copy = event.target.closest('[data-copy]');
    const check = event.target.closest('[data-check-status]');
    try {
      if (copy) { await navigator.clipboard.writeText(copy.dataset.copy); SchoolApp.toast('Link copied'); }
      if (check) {
        const { tenant } = await get(`/tenants/${enc(check.dataset.checkStatus)}`);
        SchoolApp.toast(`${tenant.name}: ${tenant.status}`);
      }
    } catch (error) { SchoolApp.toast(error.message, 'error'); }
  });

  // Suggest the portal identifier from the school name
  document.addEventListener('input', (event) => {
    const form = event.target.closest('#school-register-form');
    if (!form || event.target.name !== 'name') return;
    const slug = form.elements.requestedSlug;
    if (slug.value && slug.value !== slug.dataset.auto) return;
    slug.value = slug.dataset.auto = event.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  });

  window.EdvoraExtras = { setup, catalogue };
})();
