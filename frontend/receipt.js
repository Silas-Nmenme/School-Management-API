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
      <h3>Payment history</h3><table><tr><th>Date</th><th>Method</th><th>Reference</th><th>Amount</th></tr>${payments.map((p) => `<tr><td>${day(p.paidAt)}</td><td>${h(p.provider.replace('_', ' '))}</td><td>${h(p.providerReference)}</td><td>${money(p.amountMinor)}</td></tr>`).join('') || '<tr><td colspan="4">No payments yet</td></tr>'}</table>
    </article><aside class="rc-side">
      <button class="btn btn-primary" data-rc-print>Print / Save PDF</button>
      <a class="btn btn-secondary" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(message)}">Send WhatsApp</a>
      <a class="btn btn-outline" href="mailto:${h(student.email || '')}?subject=${encodeURIComponent(invoice.invoiceNumber)}&body=${encodeURIComponent(message)}">Send email</a>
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

  window.EdvoraReceipt = { groupNav };
})();
