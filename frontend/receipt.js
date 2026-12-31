(function () {
  'use strict';
  const h = (v) => String(v ?? '-').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const day = (v) => v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
  const groups = { Records: ['people', 'applications', 'catalogue', 'files'], Academic: ['academics', 'lms', 'library', 'exams'], Finance: ['payments'], Support: ['requests', 'support', 'contact', 'visit'], Administration: ['setup', 'settings', 'reports', 'profile'] };

  function groupNav(items) {
    const grouped = Object.values(groups).flat();
    const top = items.filter((i) => !grouped.includes(i.route));
    const rest = Object.entries(groups).flatMap(([heading, routes]) => {
      const found = items.filter((i) => routes.includes(i.route));
      return found.length ? [{ heading }, ...found] : [];
    });
    return [{ heading: 'Overview' }, ...top, ...rest];
  }

  async function show(id) {
    const { invoice, payments, school } = await SchoolApi.request(`/payments/invoices/${encodeURIComponent(id)}/receipt`);
    const money = (minor) => `${invoice.currency} ${(minor / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
    const paid = payments.reduce((sum, p) => sum + p.amountMinor, 0);
    const balance = invoice.amountMinor - paid;
    const student = invoice.student || {};
    const name = [student.Firstname, student.Lastname].filter(Boolean).join(' ') || 'Not assigned';
    const message = `${school.name}: ${invoice.invoiceNumber}, ${name}. Paid ${money(paid)}, balance ${money(balance)}.`;
    const canRecord = balance > 0 && localStorage.getItem('userRole') !== 'student';
    document.querySelector('.content').innerHTML = `<button class="btn btn-outline" data-rc-back>Back</button>
    <div class="rc-wrap" style="margin-top:12px"><article class="rc">
      <header class="rc-head"><div>${school.logoUrl ? `<img src="${h(school.logoUrl)}" alt="" height="70">` : ''}<h2>${h(school.name)}</h2><div>${h([school.address?.street, school.address?.city, school.address?.country].filter(Boolean).join(', '))}</div><div>${h(school.contactPhone || '')} ${h(school.contactEmail)}</div></div>
      <div><div class="rc-title">${paid ? 'PAYMENT RECEIPT' : 'INVOICE'}</div><div class="rc-no">${h(invoice.invoiceNumber)}</div><div>${day(payments[0]?.paidAt || invoice.issuedAt || invoice.createdAt)}</div></div></header>
      <div class="rc-two"><div><h3>Student information</h3><div>${h(name)}</div><div>ID: ${h(student.studentId)}</div><div>${h(student.phone || student.email)}</div></div>
      <div><h3>Payment summary</h3><div>Total: ${money(invoice.amountMinor)}</div><div>Paid: <b>${money(paid)}</b></div><div>Balance: <b class="rc-no">${money(balance)}</b></div><div>Due: ${day(invoice.dueAt)}</div><div>Status: <b>${h(invoice.status.replace('_', ' ').toUpperCase())}</b></div></div></div>
      <h3>Fee</h3><table><tr><th>Description</th><th>Amount</th></tr><tr><td>${h(invoice.description)}</td><td>${money(invoice.amountMinor)}</td></tr></table>
      ${balance > 0 && school.bankAccount?.accountNumber ? `<h3>Pay by bank transfer</h3><div>Bank: ${h(school.bankAccount.bankName)}<br>Account name: ${h(school.bankAccount.accountName)}<br>Account number: <b>${h(school.bankAccount.accountNumber)}</b></div>` : ''}
      ${invoice.installments?.length ? `<h3>Instalment plan</h3><table><tr><th>Due</th><th>Amount</th></tr>${invoice.installments.map((i) => `<tr><td>${day(i.dueAt)}</td><td>${money(i.amountMinor)}</td></tr>`).join('')}</table>` : ''}
      <h3>Payment history</h3><table><tr><th>Date</th><th>Method</th><th>Reference</th><th>Amount</th></tr>${payments.map((p) => `<tr><td>${day(p.paidAt)}</td><td>${h(p.provider.replace('_', ' '))}</td><td>${h(p.providerReference)}</td><td>${money(p.amountMinor)}</td></tr>`).join('') || '<tr><td colspan="4">No payments yet</td></tr>'}</table>
    </article><aside class="rc-side">
      <button class="btn btn-primary" data-rc-print>Print / Save PDF</button>
      <a class="btn btn-secondary" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(message)}">Send WhatsApp</a>
      <a class="btn btn-outline" href="mailto:${h(student.email || '')}?subject=${encodeURIComponent(invoice.invoiceNumber)}&body=${encodeURIComponent(message)}">Send email</a>
      ${canRecord && ['admin', 'finance'].includes(localStorage.getItem('userRole')) ? `<form id="rc-plan" data-id="${h(invoice._id)}"><h3>Instalment plan</h3><input name="count" type="number" min="1" max="12" placeholder="Number of parts (1 removes)" required><input name="firstDue" type="date" aria-label="First due date" required><input name="intervalDays" type="number" min="7" max="180" value="30" aria-label="Days between parts" required><button class="btn btn-secondary">Set plan</button></form>` : ''}
      ${canRecord ? `<form id="rc-record" data-id="${h(invoice._id)}"><h3>Record payment</h3><input name="amount" type="number" step="0.01" min="0.01" max="${balance / 100}" placeholder="Amount" required><select name="method"><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="pos">POS</option></select><input name="reference" placeholder="Reference (optional)"><button class="btn btn-primary">Save</button></form>` : ''}
    </aside></div>`;
  }

  const fail = (error) => SchoolApp.toast(error.message, 'error');
  document.addEventListener('click', (event) => {
    const open = event.target.closest('[data-receipt]');
    if (open) show(open.dataset.receipt).catch(fail);
    if (event.target.closest('[data-rc-print]')) window.print();
    if (event.target.closest('[data-rc-back]')) window.SchoolWorkspaces.render('payments');
  });
  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (form.id === 'rc-plan') {
      event.preventDefault();
      event.stopImmediatePropagation();
      try {
        await SchoolApi.request(`/payments/invoices/${encodeURIComponent(form.dataset.id)}/instalments`, { method: 'PUT', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
        await show(form.dataset.id);
      } catch (error) { fail(error); }
      return;
    }
    if (form.id !== 'rc-record') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const data = Object.fromEntries(new FormData(form));
    form.querySelector('button').disabled = true;
    try {
      await SchoolApi.request(`/payments/invoices/${encodeURIComponent(form.dataset.id)}/record`, { method: 'POST', body: JSON.stringify({ method: data.method, reference: data.reference, amountMinor: Math.round(Number(data.amount) * 100) }) });
      await show(form.dataset.id);
    } catch (error) { fail(error); form.querySelector('button').disabled = false; }
  }, true);

  const options = {
    schoolType: ['Nursery/Primary', 'Secondary', 'Primary and Secondary', 'Polytechnic', 'College', 'University', 'Training centre'],
    ownership: ['Private', 'Public', 'Faith-based'],
    studentPopulation: ['1-100', '101-500', '501-2000', 'Over 2000']
  };
  // [name, label, required]
  const fields = [['schoolType', 'School type', true], ['ownership', 'Ownership', true], ['studentPopulation', 'Number of students', true], ['yearEstablished', 'Year established'], ['registrationNumber', 'Ministry approval or CAC number', true], ['website', 'Website'], ['motto', 'School motto'], ['contactPersonName', 'Contact person', true], ['contactPersonRole', 'Their position', true], ['street', 'Street address', true], ['city', 'City', true], ['state', 'State', true]];

  const schoolFields = () => fields.map(([key, text, required]) => {
    const need = required ? 'required' : '';
    const input = options[key]
      ? `<select id="${key}" name="${key}" ${need}><option value="">Select</option>${options[key].map((o) => `<option>${o}</option>`).join('')}</select>`
      : `<input id="${key}" name="${key}" ${key === 'yearEstablished' ? 'type="number" min="1800" max="2100"' : ''} ${need}>`;
    return `<div class="field"><label for="${key}">${text}</label>${input}</div>`;
  }).join('');

  const profileFrom = (data) => Object.fromEntries(fields.slice(0, 9).map(([key]) => [key, data.get(key) || undefined]));

  async function showSchool(id) {
    const [list, sub_, members] = await Promise.allSettled(['', `/${id}/subscription`, `/${id}/memberships`].map((path) => SchoolApi.request(`/tenants/platform${path}`)));
    if (list.status !== 'fulfilled') throw list.reason;
    const school = list.value.tenants.find((t) => t._id === id);
    const plan = sub_.value?.subscription;
    const admins = (members.value?.memberships || []).filter((m) => m.role === 'school_admin').map((m) => `${m.user?.name} (${m.user?.email})`).join(', ');
    const rows = [['Portal', `${location.origin}${location.pathname}?school=${school.slug}`], ['Status', school.status], ['Email', school.contactEmail], ['Phone', school.contactPhone], ['Address', Object.values(school.address || {}).filter(Boolean).join(', ')], ...fields.slice(0, 9).map(([key, text]) => [text, school.profile?.[key]]), ['Plan', plan && `${plan.plan} (${plan.status})`], ['Trial ends', plan && day(plan.trialEndsAt)], ['Administrators', admins || 'None yet'], ['Registered', day(school.createdAt)]];
    const dialog = document.createElement('dialog');
    dialog.className = 'rc';
    dialog.innerHTML = `<h2>${h(school.name)}</h2><table>${rows.map(([k, v]) => `<tr><th align="left">${h(k)}</th><td>${h(v || '-')}</td></tr>`).join('')}</table><form method="dialog"><button class="btn btn-primary">Close</button></form>`;
    dialog.addEventListener('close', () => dialog.remove());
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  document.addEventListener('click', (event) => {
    const name = event.target.closest('[data-school]');
    if (name) showSchool(name.dataset.school).catch(fail);
  });

  window.EdvoraReceipt = { groupNav, schoolFields, profileFrom };
})();
