(function () {
  'use strict';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const api = (path, body) => SchoolApi.request(path, body ? { method: 'POST', body: JSON.stringify(body) } : undefined);
  const say = (m, t) => SchoolApp.toast(m, t);
  const panel = (id, title, body) => {
    let box = document.getElementById(id);
    if (!box) {
      box = document.createElement('section');
      box.id = id; box.className = 'panel'; box.style.marginBottom = '16px';
      document.querySelector('.content')?.prepend(box);
    }
    box.innerHTML = `<div class="panel-header"><h3>${h(title)}</h3></div><div class="panel-body">${body}</div>`;
  };
  const field = (label, name, attrs = '') => `<label class="field">${label}<input name="${name}" ${attrs}></label>`;

  async function bulkBilling() {
    let departments = [];
    try { departments = (await api('/departments')).departments || []; } catch (_) { /* level billing still works */ }
    panel('tl-bulk', 'Bill many students at once', `<form id="tl-bulk-form"><div class="form-grid">${field('Description', 'description', 'maxlength="200" required')}${field('Amount per student (₦)', 'amount', 'type="number" min="1" step="0.01" required')}<label class="field">Level<select name="level"><option value="">All levels</option>${[1, 2, 3, 4, 5, 6].map((n) => `<option>${n}00L</option>`).join('')}</select></label><label class="field">Department<select name="department"><option value="">All departments</option>${departments.map((d) => `<option value="${h(d._id)}">${h(d.name)}</option>`).join('')}</select></label>${field('Due date', 'dueAt', 'type="date"')}</div><button class="btn btn-primary" style="margin-top:12px">Check and bill</button></form>`);
  }

  const upload = () => panel('tl-import', 'Add many students from a spreadsheet', '<p class="muted">Save the sheet as CSV with these headings: firstName, lastName, email, phone, age, level, department (course is optional). Up to 50 rows. Each student is admitted and emailed a temporary password.</p><form id="tl-import-form"><input type="file" name="file" accept=".csv,text/csv" required> <button class="btn btn-primary">Upload students</button></form><div id="tl-result"></div>');

  function page(route) {
    const role = SchoolApp.getRole();
    window.EdvoraAssess.page(route, role);
    window.EdvoraMe.page(route, role);
    if (route === 'lms') window.EdvoraReports.attendance(role);
    if (route === 'settings' && role === 'admin') window.EdvoraAccount.logoPanel();
    if (route === 'payments' && ['admin', 'finance'].includes(role)) bulkBilling();
    if ((route === 'people' && role === 'admin') || (route === 'applications' && role === 'registrar')) upload();
  }

  async function notifications() {
    if (SchoolApp.getRole() !== 'student') return;
    try {
      const { items, unread } = await api('/tools/notifications');
      if (!items.length) return;
      panel('tl-notes', unread ? `Notifications (${unread} new)` : 'Notifications', items.map((n) => `<p>${n.readAt ? '' : '● '}<strong>${h(n.title)}</strong> <span class="muted">${new Date(n.createdAt).toLocaleString('en-GB')}</span><br>${h(n.body)}</p>`).join('') + (unread ? '<button class="btn btn-sm btn-outline" data-tl-read>Mark all as read</button>' : ''));
    } catch (_) { /* the dashboard works without notices */ }
  }

  document.addEventListener('click', async (event) => {
    if (!event.target.closest('[data-tl-read]')) return;
    try { await api('/tools/notifications/read', {}); await notifications(); } catch (error) { say(error.message, 'error'); }
  });

  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!['tl-bulk-form', 'tl-import-form'].includes(form.id)) return;
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      if (form.id === 'tl-bulk-form') {
        const data = Object.fromEntries(new FormData(form));
        const check = await api('/payments/invoices/bulk', data);
        if (!check.toBill) say(`No one to bill. ${check.alreadyBilled} already have this invoice.`, 'error');
        else if (window.confirm(`Bill ${check.toBill} student(s), ₦${(check.totalMinor / 100).toLocaleString('en-NG')} in total? ${check.alreadyBilled} already billed will be skipped.`)) {
          await api('/payments/invoices/bulk', { ...data, preview: false });
          say(`${check.toBill} invoice(s) issued`);
          await SchoolWorkspaces.render('payments');
          window.EdvoraTools.page('payments');
        }
      } else {
        const file = form.elements.file.files[0];
        if (!file || file.size > 80000) throw new Error('Choose a CSV file under 80 KB');
        const { created, failed } = await api('/tools/students/import', { csv: await file.text() });
        document.getElementById('tl-result').innerHTML = `<p><strong>${created.length} added, ${failed.length} not added.</strong></p>${created.filter((c) => !c.emailed).map((c) => `<p>Row ${c.row}: added, but the email to ${h(c.email)} failed. Use resend credentials.</p>`).join('')}${failed.map((f) => `<p>Row ${f.row}: ${h(f.reason)}</p>`).join('')}`;
      }
    } catch (error) { say(error.message, 'error'); }
    button.disabled = false;
  });

  window.EdvoraTools = { page, notifications };
})();
