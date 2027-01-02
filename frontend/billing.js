(function () {
  'use strict';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const cash = (minor, currency = 'NGN') => `${h(currency)} ${(Number(minor || 0) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
  const day = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
  const featureNames = { lms: 'Learning materials', assignments: 'Assignments', attendance: 'Attendance', exams: 'Exams and results', reports: 'Advanced reports', bulk_tools: 'Bulk imports, exports, and invoicing' };
  const api = (path, method, body) => SchoolApi.request(path, method ? { method, body: JSON.stringify(body) } : undefined);
  const say = (m, t) => SchoolApp.toast(m, t);
  const role = () => SchoolApp.getRole();
  const panel = (title, body, id = '') => `<section class="panel" style="margin-bottom:16px"${id ? ` id="${id}"` : ''}><div class="panel-header"><h3>${h(title)}</h3></div><div class="panel-body">${body}</div></section>`;
  const table = (heads, rows, empty) => rows.length ? `<div class="table-wrap"><table><thead><tr>${heads.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="muted">${empty}</p>`;
  const input = (label, name, attrs = '') => `<label class="field">${label}<input name="${name}" ${attrs} required></label>`;
  const bank = (a) => a ? `<p>Bank: <strong>${h(a.bankName)}</strong><br>Account name: <strong>${h(a.accountName)}</strong><br>Account number: <strong style="font-size:1.3em;letter-spacing:.05em">${h(a.accountNumber)}</strong></p>` : '';
  const bankForm = (a, kind) => `<form data-bl-form="${kind}"><div class="form-grid">${input('Bank name', 'bankName', `maxlength="100" value="${h(a?.bankName)}"`)}${input('Account name', 'accountName', `maxlength="100" value="${h(a?.accountName)}"`)}${input('Account number (10 digits)', 'accountNumber', `inputmode="numeric" pattern="[0-9]{10}" maxlength="10" value="${h(a?.accountNumber)}"`)}</div><button class="btn btn-primary" style="margin-top:12px">Save bank details</button></form>`;
  const today = () => new Date().toISOString().slice(0, 10);
  const slot = () => {
    let box = document.getElementById('bl-slot');
    if (!box) {
      box = document.createElement('div'); box.id = 'bl-slot';
      document.querySelector('.content')?.prepend(box);
    }
    return box;
  };

  // ---- Finance page (student and school admin) ----
  async function payments() {
    const box = slot();
    try {
      const student = role() === 'student';
      const [{ bankAccount }, list] = await Promise.all([api('/payments/bank-account'), api(`/payments/transfers${student ? '' : '?status=pending'}`)]);
      if (student) {
        box.innerHTML = panel('Pay by bank transfer', bankAccount
          ? `${bank(bankAccount)}<p class="muted">Transfer the amount, then choose “Pay by transfer” beside your invoice so your school can confirm it.</p>`
          : '<p>Your school has not added its bank account yet. Contact the bursary.</p>')
          + (list.items.length ? panel('My transfers', table(['Invoice', 'Amount', 'Sent', 'Status'], list.items.map((p) => [h(p.invoice?.invoiceNumber), cash(p.amountMinor, p.currency), day(p.transfer?.paidOn),
            p.status === 'pending' ? 'Awaiting confirmation' : p.status === 'successful' ? 'Confirmed' : `Not confirmed: ${h(p.rejectionReason)}`]), '')) : '');
      } else {
        box.innerHTML = panel(`Transfers awaiting confirmation (${list.total})`, table(['Student', 'Invoice', 'Amount', 'Sender', 'Reference', 'Date', ''], list.items.map((p) => [
          h(`${p.student?.Firstname || ''} ${p.student?.Lastname || ''}`), h(p.invoice?.invoiceNumber), cash(p.amountMinor, p.currency), h(p.transfer?.payerName), h(p.providerReference) + (p.transfer?.receipt ? ` <button class="btn btn-sm btn-outline" data-download-asset="${h(p.transfer.receipt)}">Receipt</button>` : ''), day(p.transfer?.paidOn),
          `<button class="btn btn-sm btn-primary" data-bl-review="confirm" data-id="${h(p._id)}">Confirm</button> <button class="btn btn-sm btn-outline" data-bl-review="reject" data-id="${h(p._id)}">Reject</button>`]), 'Nothing is waiting. Check your bank statement before confirming a transfer.'))
          + (role() === 'admin' ? panel(bankAccount ? 'School bank account shown on invoices' : 'Add your school bank account', `${bankAccount ? '' : '<p>Students cannot pay by transfer until you add this.</p>'}${bankForm(bankAccount, 'school-bank')}`) : '');
      }
    } catch (error) { box.innerHTML = `<div class="platform-alert" role="alert">${h(error.message)}</div>`; }
  }

  async function openTransfer(invoiceId, balance) {
    const { bankAccount } = await api('/payments/bank-account');
    if (!bankAccount) return say('Your school has not added its bank account yet', 'error');
    const dialog = document.createElement('dialog');
    dialog.className = 'rc';
    dialog.innerHTML = `<h2>Pay by bank transfer</h2>${bank(bankAccount)}<form data-bl-form="transfer" data-id="${h(invoiceId)}"><div class="form-grid">${input('Amount you sent', 'amount', `type="number" step="0.01" min="0.01" max="${balance / 100}" value="${balance / 100}"`)}${input('Date sent', 'paidOn', `type="date" max="${today()}" value="${today()}"`)}${input('Name on the sending account', 'payerName', 'maxlength="100"')}${input('Transfer reference or session ID', 'reference', 'maxlength="100"')}<label class="field">Receipt or screenshot (optional)<input name="receiptFile" type="file" accept="application/pdf,image/jpeg,image/png"></label></div><div class="toolbar-actions" style="margin-top:12px"><button class="btn btn-primary">I have sent the money</button><button type="button" class="btn btn-outline" data-bl-close>Cancel</button></div></form>`;
    dialog.addEventListener('close', () => dialog.remove());
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  async function uploadReceipt(file) {
    const prepared = await api('/files/presign', 'POST', { purpose: 'other', originalName: file.name, mimeType: file.type, sizeBytes: file.size });
    let options = { method: 'PUT', headers: { 'Content-Type': file.type }, body: file }, confirm = {};
    if (prepared.provider === 'cloudinary') {
      const data = new FormData();
      Object.entries(prepared.uploadFields).forEach(([k, v]) => data.append(k, String(v)));
      data.append('file', file);
      options = { method: 'POST', body: data };
    }
    const response = await fetch(prepared.uploadUrl, options);
    const stored = prepared.provider === 'cloudinary' ? await response.json().catch(() => ({})) : {};
    if (!response.ok) throw new Error(`Receipt upload failed: ${stored.error?.message || response.status}`);
    if (stored.resource_type) confirm = { resourceType: stored.resource_type };
    await api(`/files/${prepared.assetId}/confirm`, 'PATCH', confirm);
    return prepared.assetId;
  }

  // ---- Student: return to the dashboard once the school confirms ----
  const watchKey = 'pendingTransfers';
  const watched = () => JSON.parse(localStorage.getItem(watchKey) || '[]');
  async function check() {
    if (role() !== 'student' || !watched().length || document.hidden) return;
    try {
      const { items } = await api('/payments/transfers');
      const done = items.filter((p) => watched().includes(p._id) && p.status !== 'pending');
      if (!done.length) return;
      localStorage.setItem(watchKey, JSON.stringify(watched().filter((id) => !done.some((p) => p._id === id))));
      const ok = done.every((p) => p.status === 'successful');
      say(ok ? 'Payment confirmed. Thank you.' : 'A transfer could not be confirmed. See your payments page.', ok ? 'success' : 'error');
      if (SchoolApp.currentHash() === 'student') window.dispatchEvent(new HashChangeEvent('hashchange'));
      else SchoolApp.navigate('student');
    } catch (_) { /* try again on the next tick */ }
  }
  setInterval(check, 15000);

  async function dashboard() {
    if (role() !== 'student') return;
    try {
      const { items } = await api('/payments/transfers');
      const waiting = items.filter((p) => p.status === 'pending');
      localStorage.setItem(watchKey, JSON.stringify([...new Set([...watched(), ...waiting.map((p) => p._id)])]));
      if (waiting.length) slot().innerHTML = panel('Payment awaiting confirmation', `<p>${waiting.map((p) => cash(p.amountMinor, p.currency)).join(', ')} sent. Your school will confirm it and email you.</p>`);
      check();
    } catch (_) { /* dashboard still works without this */ }
  }

  // ---- School admin overview reminders ----
  async function overview() {
    if (role() !== 'admin') return;
    try {
      const [{ bankAccount }, list] = await Promise.all([api('/payments/bank-account'), api('/payments/transfers?status=pending')]);
      const notes = [!bankAccount && 'Add your school bank account so students can pay by transfer.', list.total && `${list.total} transfer(s) are waiting for your confirmation.`].filter(Boolean);
      if (notes.length) slot().innerHTML = panel('Needs your attention', `${notes.map((n) => `<p>${h(n)}</p>`).join('')}<button class="btn btn-primary btn-sm" data-route="payments">Open finance</button>`);
    } catch (_) { /* reminders are optional */ }
  }

  // ---- School admin: subscription billing ----
  async function billing() {
    if (role() !== 'admin') return SchoolApp.navigate('login');
    document.getElementById('app').innerHTML = SchoolApp.shell('Plan and billing', 'School administrator', [{ route: 'admin', icon: '◫', label: 'Overview' }, { route: 'payments', icon: '₦', label: 'Finance' }], 'Administrator', '<div id="bl-page"><div class="skeleton"></div></div>');
    const target = document.getElementById('bl-page');
    try {
      const d = await api('/billing'), s = d.subscription || {};
      const waiting = d.transfers.some((t) => t.status === 'pending');
      const limits = s.limits || {}, used = d.usage || {};
      const missing = [!d.plans.length && 'plan prices', !d.bankAccount && 'the bank account to pay into'].filter(Boolean);
      target.innerHTML = panel('Current plan', `<p><strong>${h(s.plan || 'None')}</strong>, ${h(String(s.status || '').replace('_', ' '))}. ${s.plan === 'trial' ? 'Trial ends' : 'Paid until'} ${day(s.plan === 'trial' ? s.trialEndsAt : s.currentPeriodEndsAt)}.</p>`
          + table(['', 'Used', 'Limit'], ['students', 'staff', 'courses'].map((k) => [k, used[k] ?? 0, limits[k] ?? 'No limit']), ''))
        + panel('Available plans', table(['Plan', 'Price per month', 'Students', 'Staff', 'Courses', 'Included privileges'], d.plans.map((p) => [`<strong>${h(p.key)}</strong>`, cash(p.priceMinor), p.studentLimit, p.staffLimit ?? 10, p.courseLimit ?? 50, (p.features || []).map((feature) => h(featureNames[feature] || feature)).join(', ') || 'Core school management']), 'No plans have been published yet.'))
        + panel('Pay by bank transfer', missing.length ? `<p>You cannot pay yet: platform support still has to add ${missing.join(' and ')}.</p><button class="btn btn-sm btn-outline" data-route="helpdesk">Contact platform support</button>`
          : waiting ? '<p>We have your payment notice. Your plan changes as soon as it is confirmed, and you will get an email.</p>'
            : `<p>1. Transfer the money to this account.</p>${bank(d.bankAccount)}<p>2. Tell us you have paid.</p><form data-bl-form="plan-transfer"><div class="form-grid"><label class="field">Plan<select name="plan">${d.plans.map((p) => `<option value="${h(p.key)}">${h(p.key)}: ${cash(p.priceMinor)} per month</option>`).join('')}</select></label>${input('Months', 'months', 'type="number" min="1" max="36" value="1"')}${input('Name on the sending account', 'payerName', 'maxlength="100"')}${input('Transfer reference or session ID', 'reference', 'maxlength="100"')}</div><p class="muted">Send the monthly price multiplied by the number of months.</p><button class="btn btn-primary">I have made the payment</button></form>`)
        + panel('Your transfers', table(['Date', 'Plan', 'Amount', 'Status'], d.transfers.map((t) => [day(t.createdAt), h(t.plan), cash(t.amountMinor), t.status === 'rejected' ? `Rejected: ${h(t.rejectionReason)}` : h(t.status)]), 'No transfers yet.'));
    } catch (error) { target.innerHTML = `<div class="platform-alert" role="alert">${h(error.message)}</div>`; }
  }

  // ---- Super admin: platform account and plan transfers ----
  async function platformSection() {
    const [{ bankAccount }, list] = await Promise.all([api('/platform/bank-account'), api('/platform/transfers')]);
    return panel(`Plan transfers awaiting confirmation (${list.total})`, table(['School', 'Plan', 'Months', 'Amount', 'Sender', 'Reference', ''], list.items.map((t) => [h(t.tenant?.name), h(t.plan), t.months, cash(t.amountMinor), h(t.payerName), h(t.reference),
      `<button class="btn btn-sm btn-primary" data-bl-review="confirm" data-platform="1" data-id="${h(t._id)}">Confirm</button> <button class="btn btn-sm btn-outline" data-bl-review="reject" data-platform="1" data-id="${h(t._id)}">Reject</button>`]), 'Nothing is waiting.'))
      + panel('Platform bank account for plan payments', bankForm(bankAccount, 'platform-bank'));
  }

  const rerender = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

  document.addEventListener('click', async (event) => {
    if (event.target.closest('[data-bl-close]')) return event.target.closest('dialog').close();
    const pay = event.target.closest('[data-bl-pay]');
    if (pay) return openTransfer(pay.dataset.blPay, Number(pay.dataset.balance)).catch((e) => say(e.message, 'error'));
    const review = event.target.closest('[data-bl-review]');
    if (!review) return;
    const { blReview: decision, id, platform } = review.dataset;
    let reason;
    if (decision === 'reject') { reason = window.prompt('Why can this transfer not be confirmed? The payer will see this.'); if (!reason) return; }
    else if (!window.confirm('Have you seen this money in the bank account?')) return;
    review.disabled = true;
    try {
      const d = await api(`${platform ? '/platform' : '/payments'}/transfers/${id}/${decision}`, 'POST', { reason });
      say(`${decision === 'confirm' ? 'Confirmed' : 'Rejected'}.${d.emailSent === false ? ' The email could not be sent.' : ''}`);
      rerender();
    } catch (error) { say(error.message, 'error'); review.disabled = false; }
  });

  document.addEventListener('submit', async (event) => {
    const form = event.target.closest('[data-bl-form]');
    if (!form) return;
    event.preventDefault();
    const body = Object.fromEntries(new FormData(form)), button = form.querySelector('button');
    button.disabled = true;
    try {
      const kind = form.dataset.blForm;
      if (kind === 'transfer') {
        const file = form.elements.receiptFile.files[0];
        delete body.receiptFile;
        if (file) body.receiptAssetId = await uploadReceipt(file);
        const { payment } = await api(`/payments/invoices/${form.dataset.id}/transfer`, 'POST', body);
        localStorage.setItem(watchKey, JSON.stringify([...watched(), payment._id]));
        form.closest('dialog').close();
        say('Sent. Your school will confirm your payment.');
        return SchoolApp.navigate('student');
      }
      const [path, method] = { 'school-bank': ['/payments/bank-account', 'PUT'], 'platform-bank': ['/platform/bank-account', 'PUT'], 'plan-transfer': ['/billing/transfers', 'POST'] }[kind];
      await api(path, method, body);
      say('Saved');
      rerender();
    } catch (error) { say(error.message, 'error'); button.disabled = false; }
  });

  window.EdvoraBilling = { payments, dashboard, overview, billing, platformSection };
})();
