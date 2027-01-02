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
  let pendingImportCsv = null;

  async function bulkBilling() {
    let departments = [];
    try { departments = (await api('/departments')).departments || []; } catch (_) { /* level billing still works */ }
    panel('tl-bulk', 'Bill many students at once', `<form id="tl-bulk-form"><div class="form-grid">${field('Description', 'description', 'maxlength="200" required')}${field('Amount per student (₦)', 'amount', 'type="number" min="1" step="0.01" required')}<label class="field">Level<select name="level"><option value="">All levels</option>${[1, 2, 3, 4, 5, 6].map((n) => `<option>${n}00L</option>`).join('')}</select></label><label class="field">Department<select name="department"><option value="">All departments</option>${departments.map((d) => `<option value="${h(d._id)}">${h(d.name)}</option>`).join('')}</select></label>${field('Due date', 'dueAt', 'type="date"')}</div><button class="btn btn-primary" style="margin-top:12px">Check and bill</button></form>`);
  }

  const upload = () => panel('tl-import', 'Add many students from a spreadsheet', '<p class="muted">CSV headings: firstName, lastName, email, phone, age, level, department (course is optional). Up to 50 rows. Validate first to catch row errors before creating accounts. Each student is admitted and emailed a temporary password.</p><div class="toolbar-actions"><button class="btn btn-sm btn-outline" type="button" data-download-student-template>Download CSV template</button><button class="btn btn-sm btn-outline" type="button" data-export-students>Export student records</button></div><form id="tl-import-form" style="margin-top:12px"><input type="file" name="file" accept=".csv,text/csv" required> <button class="btn btn-primary">Validate CSV</button></form><div id="tl-result" aria-live="polite"></div>');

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
      const { unread } = await api('/tools/notifications');
      SchoolApp.updateNotificationCount(unread);
    } catch (error) {
      SchoolApp.toast(error.message, 'error');
    }
  }

  function downloadFile(name, content, type = 'text/csv;charset=utf-8') {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function exportStudents(button) {
    button.disabled = true;
    try {
      const response = await fetch(`${SchoolApi.getApiBase()}/tools/students/export`);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.message || `Export failed (${response.status})`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'students.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      say('Student export downloaded');
    } catch (error) {
      say(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  }

  async function importStudents(csv) {
    const result = document.getElementById('tl-result');
    const { created, failed } = await api('/tools/students/import', { csv, preview: false });
    pendingImportCsv = null;
    result.innerHTML = `<p><strong>${created.length} added, ${failed.length} not added.</strong></p>${created.filter((c) => !c.emailed).map((c) => `<p>Row ${c.row}: added, but the email to ${h(c.email)} failed. Use resend credentials.</p>`).join('')}${failed.map((f) => `<p>Row ${f.row}: ${h(f.reason)}</p>`).join('')}`;
  }

  document.addEventListener('click', async (event) => {
    const template = event.target.closest('[data-download-student-template]');
    if (template) return downloadFile('student-import-template.csv', '\uFEFFfirstName,lastName,email,phone,age,level,department,course\r\n');
    const exportButton = event.target.closest('[data-export-students]');
    if (exportButton) return exportStudents(exportButton);
    const confirmImport = event.target.closest('[data-import-confirm]');
    if (confirmImport && pendingImportCsv !== null) {
      confirmImport.disabled = true;
      const fileInput = document.querySelector('#tl-import-form [name="file"]');
      if (fileInput) fileInput.disabled = true;
      try { await importStudents(pendingImportCsv); }
      catch (error) { say(error.message, 'error'); confirmImport.disabled = false; }
      finally { if (fileInput) fileInput.disabled = false; }
      return;
    }
    if (event.target.closest('[data-announcements-read]')) {
      try {
        await SchoolApi.request('/tools/notifications/read', { method: 'POST', body: '{}' });
        await SchoolWorkspaces.render('announcements');
      } catch (error) { say(error.message, 'error'); }
    }
  });

  document.addEventListener('change', (event) => {
    if (!event.target.matches('#tl-import-form [name="file"]')) return;
    pendingImportCsv = null;
    const result = document.getElementById('tl-result');
    if (result) result.textContent = 'CSV changed. Validate it before importing.';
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
        pendingImportCsv = null;
        const file = form.elements.file.files[0];
        if (!file || file.size > 80000) throw new Error('Choose a CSV file under 80 KB');
        form.elements.file.disabled = true;
        const csv = await file.text();
        const preview = await api('/tools/students/import', { csv, preview: true });
        pendingImportCsv = csv;
        document.getElementById('tl-result').innerHTML = `<p><strong>${preview.valid.length} valid, ${preview.failed.length} with errors.</strong> No accounts have been created yet.</p>${preview.valid.map((item) => `<p>Row ${item.row}: ${h(item.email)} — ${h(item.department)}</p>`).join('')}${preview.failed.map((item) => `<p>Row ${item.row}: ${h(item.reason)}</p>`).join('')}${preview.valid.length ? '<button class="btn btn-primary" type="button" data-import-confirm>Import valid rows</button>' : ''}`;
        form.elements.file.disabled = false;
      }
    } catch (error) { say(error.message, 'error'); }
    finally {
      if (form.elements.file) form.elements.file.disabled = false;
      button.disabled = false;
    }
  });

  window.EdvoraTools = { page, notifications };
})();
