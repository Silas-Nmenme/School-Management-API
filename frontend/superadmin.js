(function () {
  'use strict';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const day = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not set';
  const naira = (minor) => `₦${(Number(minor || 0) / 100).toLocaleString('en-NG')}`;
  const words = (s) => h(String(s || 'none').replace(/_/g, ' '));
  const featureNames = {
    lms: 'Learning materials',
    assignments: 'Assignments',
    attendance: 'Attendance',
    exams: 'Exams and results',
    reports: 'Advanced reports',
    bulk_tools: 'Bulk imports, exports, and invoicing'
  };
  const planFeatures = {
    trial: ['lms', 'assignments', 'attendance'],
    basic: [],
    standard: ['lms', 'assignments', 'attendance'],
    premium: ['lms', 'assignments', 'attendance', 'exams', 'reports'],
    enterprise: ['lms', 'assignments', 'attendance', 'exams', 'reports', 'bulk_tools']
  };
  const api = (path, method, body) => SchoolApi.request(path, method ? { method, body: JSON.stringify(body) } : undefined);
  const toast = (message, type = 'success') => {
    const n = document.createElement('div');
    n.className = `toast ${type}`; n.textContent = message;
    document.getElementById('toast-region').appendChild(n);
    setTimeout(() => n.remove(), 4200);
  };
  const emailNote = (ok) => ok === false ? ' The email could not be sent.' : '';
  const panel = (title, body) => `<section class="panel" style="margin-bottom:16px"><div class="panel-header"><h3>${h(title)}</h3></div><div class="panel-body">${body}</div></section>`;
  const table = (heads, rows, empty) => rows.length
    ? `<div class="table-wrap"><table><thead><tr>${heads.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    : `<p class="muted">${empty}</p>`;
  const field = (label, name, attrs = '') => `<label class="field">${label}<input name="${name}" ${attrs}></label>`;
  const area = (label, name, full = true) => `<label class="field${full ? ' full' : ''}">${label}<textarea name="${name}" maxlength="4000" required></textarea></label>`;
  const select = (label, name, options) => `<label class="field">${label}<select name="${name}">${options.map((o) => `<option value="${h(o)}">${words(o)}</option>`).join('')}</select></label>`;
  const form = (kind, inner, button, data = '') => `<form data-sa-form="${kind}" ${data}><div class="form-grid">${inner}</div><button class="btn btn-primary" style="margin-top:12px">${button}</button></form>`;
  const pager = (d, key) => d.pages > 1 ? `<div class="toolbar-actions" style="margin-top:12px"><button class="btn btn-sm btn-outline" data-sa-page="${key}:${d.page - 1}" ${d.page <= 1 ? 'disabled' : ''}>Previous</button><span class="muted">Page ${d.page} of ${d.pages}</span><button class="btn btn-sm btn-outline" data-sa-page="${key}:${d.page + 1}" ${d.page >= d.pages ? 'disabled' : ''}>Next</button></div>` : '';
  const link = (query, label) => `<a href="#/console?${query}">${label}</a>`;
  const pages = {};
  let userType = 'admins';
  const params = () => new URLSearchParams(location.hash.split('?')[1] || '');
  const page = (key) => pages[key] || 1;

  function barChart(title, months, values, format = String) {
    const max = Math.max(...values, 0);
    const bars = values.map((v, i) => {
      const height = max ? (v / max) * 100 : 0;
      const label = new Date(`${months[i]}-15`).toLocaleDateString('en-GB', { month: 'short' });
      return `<rect x="${i * 30 + 4}" y="${118 - height}" width="22" height="${height}" fill="var(--brand)"><title>${h(months[i])}: ${h(format(v))}</title></rect><text x="${i * 30 + 15}" y="132" font-size="9" text-anchor="middle" fill="currentColor">${label}</text>`;
    }).join('');
    const total = values.reduce((a, b) => a + b, 0);
    return panel(title, `<p class="muted">${h(format(total))} in 12 months. Highest month: ${h(format(max))}</p>${total ? `<svg viewBox="0 0 364 136" style="width:100%;max-width:640px" role="img" aria-label="${h(title)}: ${months.map((m, i) => `${m} ${format(values[i])}`).join(', ')}">${bars}</svg>` : '<p class="muted">No records in this period yet.</p>'}`);
  }

  const views = {
    async charts() {
      const d = await api('/platform/charts');
      return barChart('New schools', d.months, d.schools) + barChart('New students', d.months, d.students)
        + barChart('Subscription revenue paid to the platform', d.months, d.revenueMinor, naira)
        + panel('Download revenue', '<p class="muted">Subscription payments only. School fees are not included.</p><form data-rp-revenue><label>From <input type="date" name="from" required></label> <label>To <input type="date" name="to" required></label> <button class="btn btn-sm btn-primary">Download CSV</button></form>');
    },
    async billing() {
      const [{ plans }, od] = await Promise.all([api('/platform/plans'), api(`/platform/overdue?page=${page('overdue')}`)]);
      const planForms = ['trial', 'basic', 'standard', 'premium', 'enterprise'].map((key) => {
        const p = plans.find((x) => x.key === key);
        return panel(`${key[0].toUpperCase()}${key.slice(1)} plan${p ? '' : ' (not set up)'}`, form('plan',
          field('Price per month (₦)', 'price', `type="number" min="0" step="0.01" required value="${p ? p.priceMinor / 100 : ''}"`)
          + field('Student limit', 'studentLimit', `type="number" min="0" required value="${p?.studentLimit ?? ''}"`)
          + field('Staff limit', 'staffLimit', `type="number" min="0" required value="${p?.staffLimit ?? 10}"`)
          + field('Course limit', 'courseLimit', `type="number" min="0" required value="${p?.courseLimit ?? 50}"`)
          + (key === 'trial' ? field('Trial length (days)', 'trialDays', `type="number" min="0" max="365" required value="${p?.trialDays ?? 30}"`) : '')
          + `<p class="muted full"><strong>Included privileges:</strong> ${planFeatures[key].map((feature) => featureNames[feature]).join(', ') || 'Core school management'}. Tier privileges are fixed and updates apply to current subscribers.</p>`, 'Save plan', `data-key="${key}"`));
      }).join('');
      const setup = plans.some((p) => p.key !== 'trial' && p.priceMinor > 0) ? '' : panel('Schools cannot see any plans yet', '<p>Load suggested plans, then edit the prices and limits to what you want to charge.</p><button class="btn btn-primary" data-sa-starters>Load starter plans</button>');
      return setup + await EdvoraBilling.platformSection() + panel('Overdue accounts', table(['School', 'Plan', 'Status', 'Ended', ''], od.items.filter((s) => s.tenant).map((s) => [
        link(`tab=school&id=${h(s.tenant._id)}`, h(s.tenant.name)), words(s.plan), words(s.status),
        day(s.status === 'trial' ? s.trialEndsAt : s.currentPeriodEndsAt),
        `<button class="btn btn-sm btn-secondary" data-sa-remind="${h(s.tenant._id)}">Email reminder</button>`]), 'No accounts are overdue.') + pager(od, 'overdue')) + planForms;
    },
    async school() {
      const id = encodeURIComponent(params().get('id') || '');
      const [d, u] = await Promise.all([api(`/platform/schools/${id}`), api(`/platform/schools/${id}/users?type=${userType}&page=${page('users')}`)]);
      const t = d.tenant, s = d.subscription || {}, a = t.address || {}, p = t.profile || {};
      const actions = { pending: ['approve', 'reject'], rejected: ['approve'], active: ['suspend'], suspended: ['reactivate'], deactivated: ['reactivate'] }[t.status] || [];
      const facts = [['Status', words(t.status)], ['Reason', h(t.statusReason || 'None')], ['Portal ID', h(t.slug)], ['Email', h(t.contactEmail)], ['Phone', h(t.contactPhone || 'Not given')],
        ['Type', h([p.schoolType, p.ownership].filter(Boolean).join(', ') || 'Not given')], ['Contact person', h(p.contactPersonName || 'Not given')],
        ['Address', h([a.street, a.city, a.state, a.country].filter(Boolean).join(', ') || 'Not given')], ['Registered', day(t.createdAt)]];
      return `<h2>${h(t.name)}</h2>`
        + panel('Profile', table(['Field', 'Value'], facts, '') + `<div class="toolbar-actions" style="margin-top:12px">${actions.map((x) => `<button class="btn btn-sm btn-secondary" data-sa-action="${x}" data-id="${h(t._id)}">${x[0].toUpperCase()}${x.slice(1)}</button>`).join('')}<button class="btn btn-sm btn-danger" data-sa-delete-school="${h(t._id)}" data-school-name="${h(t.name)}">Permanently delete school</button></div>`)
        + panel('Plan', `<p>${words(s.plan)}, ${words(s.status)}. ${s.plan === 'trial' ? `Trial ends ${day(s.trialEndsAt)}` : `Paid until ${day(s.currentPeriodEndsAt)}`}. ${d.totals.students} of ${s.limits?.students ?? 'no limit'} students.</p>`
          + (s.plan === 'trial' ? form('trial', field('Extend trial by (days)', 'days', 'type="number" min="1" max="180" required'), 'Extend trial', `data-id="${h(t._id)}"`) : ''))
        + panel('Subscription payments to the platform', table(['Date', 'Amount', 'Plan', 'Method', 'Reference', 'Covers until'], d.payments.map((x) => [day(x.paidAt), naira(x.amountMinor), words(x.plan), words(x.method), h(x.reference), day(x.periodEnd)]), 'No subscription payments recorded.')
          + '<h4>Record a payment or renewal you have received</h4>' + form('payment', select('Plan', 'plan', ['basic', 'standard', 'premium', 'enterprise']) + field('Months', 'months', 'type="number" min="1" max="36" value="1" required') + field('Amount received (₦)', 'amount', 'type="number" min="1" step="0.01" required') + select('Method', 'method', ['bank_transfer', 'pos', 'cash', 'online']) + field('Payment reference', 'reference', 'required maxlength="100"'), 'Record payment', `data-id="${h(t._id)}"`))
        + panel('Online fee payments', '<p class="muted">Create a subaccount for this school in your Paystack or Flutterwave dashboard and paste its code. Online payment stays off for the school until you do.</p>' + form('gateway', field('Paystack subaccount code', 'paystackSubaccount', `value="${h(t.gateway?.paystackSubaccount)}"`) + field('Flutterwave subaccount ID', 'flutterwaveSubaccount', `value="${h(t.gateway?.flutterwaveSubaccount)}"`), 'Save codes', `data-id="${h(t._id)}"`))
        + panel('Users', `<div class="toolbar-actions">${['admins', 'staff', 'students'].map((x) => `<button class="btn btn-sm ${x === userType ? 'btn-primary' : 'btn-outline'}" data-sa-users="${x}">${x} (${d.totals[x]})</button>`).join('')}</div>`
          + table(['Name', 'Email', 'Role or ID'], u.items.map((x) => [h(x.name || `${x.firstName || x.Firstname || ''} ${x.lastName || x.Lastname || ''}`), h(x.email), h(x.role || x.studentId || '')]), 'No users of this type.') + pager(u, 'users'))
        + panel('Support tickets', table(['Subject', 'Status', 'Updated'], d.tickets.map((x) => [h(x.subject), words(x.status), day(x.updatedAt)]), 'No tickets.'))
        + panel('Super admin activity', table(['When', 'By', 'What happened'], d.activity.map((x) => [day(x.createdAt), h(x.actorEmail), h(x.summary)]), 'No actions recorded for this school yet.'));
    },
    async deletions() {
      const d = await api('/platform/deletion-requests');
      return panel('School deletion requests', table(['School', 'Requested by', 'Reason', 'Identity checks', 'Submitted', 'Actions'], d.items.map((item) => [
        h(item.tenant?.name || item.schoolName || 'School unavailable'),
        h(item.requestedBy?.email || item.requesterEmail || 'redacted'),
        h(item.reason || 'No reason retained'),
        item.identityVerifiedAt ? 'Email + registration details verified' : 'Unverified',
        day(item.createdAt),
        `<button class="btn btn-sm btn-danger" data-sa-approve-deletion="${h(item._id)}" data-school-name="${h(item.tenant?.name || item.schoolName)}">Review and approve</button> <button class="btn btn-sm btn-outline" data-sa-reject-deletion="${h(item._id)}">Reject</button>`
      ]), 'No deletion requests are awaiting review.'));
    },
    async tickets() {
      const filter = params().get('status') || '';
      const d = await api(`/platform/tickets?page=${page('tickets')}&status=${encodeURIComponent(filter)}`);
      return `<p>${['', 'open', 'in_progress', 'resolved', 'closed'].map((s) => link(`tab=tickets&status=${s}`, s ? words(s) : 'all')).join(' | ')}</p>`
        + (d.items.map((t) => panel(`${t.subject} (${t.tenant?.name || 'School'})`, thread(t)
          + form('ticket', select('Status', 'status', [t.status, ...['open', 'in_progress', 'resolved', 'closed'].filter((s) => s !== t.status)]) + '<label class="field full">Reply (leave empty to only change status)<textarea name="reply" maxlength="4000"></textarea></label>', 'Update ticket', `data-id="${h(t._id)}"`))).join('') || '<p class="muted">No tickets here.</p>') + pager(d, 'tickets');
    },
    async announcements() {
      const [d, schools] = await Promise.all([api(`/platform/announcements?page=${page('ann')}`), api('/tenants/platform?status=active&limit=100')]);
      return panel('New announcement', form('announce', field('Title', 'title', 'maxlength="150" required') + select('Send to', 'audience', ['all', 'selected']) + area('Message', 'body')
        + `<fieldset class="field full"><legend>Schools (used when sending to selected)</legend>${schools.tenants.map((t) => `<label><input type="checkbox" name="tenants" value="${h(t._id)}"> ${h(t.name)}</label>`).join('') || 'No active schools.'}${schools.pagination.total > 100 ? '<p>Showing the 100 newest.</p>' : ''}</fieldset>`
        + '<label><input type="checkbox" name="sendEmail" checked> Also email the schools</label>', 'Send announcement'))
        + panel('Sent', table(['Date', 'Title', 'To', 'Emails sent / failed'], d.items.map((x) => [day(x.createdAt), h(x.title), x.audience === 'all' ? 'All schools' : h(x.tenants.map((t) => t.name).join(', ')), `${x.email.sent} / ${x.email.failed}`]), 'Nothing sent yet.') + pager(d, 'ann'));
    },
    async audit() {
      const d = await api(`/platform/audit?page=${page('audit')}`);
      return panel('Audit log', table(['When', 'Who', 'Action', 'Details'], d.items.map((x) => [new Date(x.createdAt).toLocaleString('en-GB'), h(x.actorEmail), h(x.action), h(x.summary)]), 'No actions recorded yet.') + pager(d, 'audit'));
    },
    // School administrator side
    async helpdesk() {
      const t = await api(`/helpdesk/tickets?page=${page('mine')}`);
      return panel('Ask the platform for help', form('new-ticket', field('Subject', 'subject', 'maxlength="150" required') + area('Message', 'message'), 'Send ticket'))
        + t.items.map((x) => panel(`${x.subject} (${x.status.replace('_', ' ')})`, thread(x) + (x.status === 'closed' ? '' : form('school-reply', area('Reply', 'message'), 'Send reply', `data-id="${h(x._id)}"`)))).join('') + pager(t, 'mine');
    }
  };
  const thread = (t) => t.messages.map((m) => `<p style="white-space:pre-wrap"><strong>${h(m.from === 'platform' ? 'Platform' : m.name)}</strong> <span class="muted">${new Date(m.at).toLocaleString('en-GB')}</span><br>${h(m.body)}</p>`).join('');

  let version = 0;
  async function render(route) {
    const isHelp = route === 'helpdesk';
    if (SchoolApp.getRole() !== (isHelp ? 'admin' : 'superadmin')) return SchoolApp.navigate('login');
    const requested = params().get('tab');
    const tab = isHelp ? 'helpdesk' : Object.hasOwn(views, requested) && requested !== 'helpdesk' ? requested : 'charts';
    const nav = isHelp ? '' : `<div class="toolbar-actions" style="margin-bottom:16px">${[['charts', 'Charts'], ['billing', 'Plans and billing'], ['deletions', 'Deletion requests'], ['tickets', 'Tickets'], ['announcements', 'Announcements'], ['audit', 'Audit log']].map(([k, l]) => `<a class="btn btn-sm ${k === tab ? 'btn-primary' : 'btn-outline'}" href="#/console?tab=${k}">${l}</a>`).join('')}</div>`;
    const items = isHelp ? [{ route: 'admin', icon: '◫', label: 'Overview' }] : [{ route: 'platform', icon: '◎', label: 'Schools' }];
    if (isHelp) items.push({ route: 'announcements', icon: '▣', label: 'Announcements' });
    document.getElementById('app').innerHTML = SchoolApp.shell(isHelp ? 'Platform help' : 'Platform administration', isHelp ? 'School administrator' : 'Super administrator', items, isHelp ? 'Administrator' : 'Super administrator', `${nav}<div id="sa-view"><div class="skeleton"></div></div>`);
    const mine = ++version;
    let html;
    try { html = await views[tab](); } catch (error) { html = `<div class="platform-alert" role="alert">${h(error.message)}</div>`; }
    if (!isHelp && tab !== 'billing') {
      try {
        const [{ total }, { bankAccount }] = await Promise.all([api('/platform/transfers'), api('/platform/bank-account')]);
        const note = total ? `${total} plan payment(s) are waiting for your confirmation.` : !bankAccount ? 'Add your bank account so schools can pay for plans.' : '';
        if (note) html = `<div class="platform-alert">${note} <a href="#/console?tab=billing">Open plans and billing</a></div>${html}`;
      } catch (_) { /* the page still works without the reminder */ }
    }
    const target = document.getElementById('sa-view');
    if (mine === version && target) target.innerHTML = html;
    if (mine === version && tab === 'audit') window.EdvoraMe.security();
  }
  const refresh = () => render(location.hash.startsWith('#/helpdesk') ? 'helpdesk' : 'console');

  async function act(id, action) {
    let reason = '';
    if (action === 'reject') {
      reason = window.prompt('Reason for rejection (the school will see this)');
      if (reason === null) return false;
    }
    const status = { approve: 'active', reactivate: 'active', reject: 'rejected', suspend: 'suspended', deactivate: 'deactivated' }[action];
    const d = await api(`/tenants/platform/${id}/status`, 'PATCH', { status, reason });
    toast(`School is now ${d.tenant?.status || status}.${emailNote(d.emailSent)}`);
    return true;
  }

  document.addEventListener('click', async (event) => {
    const el = event.target.closest('[data-sa-starters],[data-sa-page],[data-sa-users],[data-sa-action],[data-sa-remind],[data-sa-approve-deletion],[data-sa-reject-deletion],[data-sa-delete-school]');
    if (!el) return;
    const { saPage, saUsers, saAction, saRemind, id, saApproveDeletion, saRejectDeletion, saDeleteSchool, schoolName } = el.dataset;
    try {
      if ('saStarters' in el.dataset) { const d = await api('/platform/plans/starters', 'POST', {}); toast(`${d.added} plan(s) added. Check the prices.`); }
      if (saPage) { const [k, n] = saPage.split(':'); pages[k] = Number(n); }
      if (saUsers) { userType = saUsers; pages.users = 1; }
      if (saAction && !await act(id, saAction)) return;
      if (saApproveDeletion) {
        const target = document.getElementById('sa-view');
        target.innerHTML = `<h2>Approve deletion: ${h(schoolName)}</h2>${form('deletion-otp', field('Current super-admin password', 'password', 'type="password" required'), 'Send approval code', `data-id="${h(saApproveDeletion)}"`)}<button class="btn btn-outline" data-sa-page="deletions:1">Cancel</button>`;
        return;
      }
      if (saRejectDeletion) {
        const reason = window.prompt('Why are you rejecting this deletion request?');
        if (reason === null) return;
        await api(`/platform/deletion-requests/${saRejectDeletion}/reject`, 'POST', { reason });
        toast('Deletion request rejected.');
      }
      if (saDeleteSchool) {
        const target = document.getElementById('sa-view');
        target.innerHTML = `<h2>Delete school: ${h(schoolName)}</h2>${form('school-delete-otp', field('Current super-admin password', 'password', 'type="password" required'), 'Send verification code', `data-id="${h(saDeleteSchool)}"`)}<button class="btn btn-outline" data-sa-page="school:1">Cancel</button>`;
        return;
      }
      if (saRemind) { el.disabled = true; const d = await api(`/platform/schools/${saRemind}/reminder`, 'POST', {}); toast(d.emailSent ? 'Reminder sent.' : 'The email could not be sent.', d.emailSent ? 'success' : 'error'); }
      await refresh();
    } catch (error) { toast(error.message, 'error'); el.disabled = false; }
  });

  document.addEventListener('submit', async (event) => {
    const el = event.target.closest('[data-sa-form]');
    if (!el) return;
    event.preventDefault();
    const fd = new FormData(el), body = Object.fromEntries(fd), { id, key } = el.dataset;
    const button = el.querySelector('button');
    button.disabled = true;
    try {
      const calls = {
        plan: () => api(`/platform/plans/${key}`, 'PUT', body),
        gateway: () => api(`/platform/schools/${id}/gateway`, 'PUT', body),
        trial: () => api(`/platform/schools/${id}/trial`, 'POST', body),
        payment: () => api(`/platform/schools/${id}/payments`, 'POST', body),
        ticket: () => api(`/platform/tickets/${id}`, 'PATCH', body),
        announce: () => api('/platform/announcements', 'POST', { ...body, tenants: fd.getAll('tenants'), sendEmail: fd.has('sendEmail') }),
        'new-ticket': () => api('/helpdesk/tickets', 'POST', body),
        'school-reply': () => api(`/helpdesk/tickets/${id}/reply`, 'POST', body)
      };
      if (el.dataset.saForm === 'deletion-otp') {
        await api(`/platform/deletion-requests/${id}/otp`, 'POST', { password: body.password });
        const requestId = id;
        document.getElementById('sa-view').innerHTML = `<h2>Confirm deletion request</h2>${form('deletion-approve', field('Six-digit code sent to your super-admin email', 'code', 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required') + field('Exact registered school name', 'schoolName', 'required') + field('School registration number', 'registrationNumber', 'required'), 'Approve permanent deletion', `data-id="${h(requestId)}"`)}<a class="btn btn-outline" href="#/console?tab=deletions">Cancel</a>`;
        return;
      }
      if (el.dataset.saForm === 'deletion-approve') {
        await api(`/platform/deletion-requests/${id}/approve`, 'POST', body);
        toast('Approved school data has been deleted.');
        location.hash = '#/console?tab=deletions';
        return;
      }
      if (el.dataset.saForm === 'school-delete-otp') {
        await api(`/platform/schools/${id}/delete-otp`, 'POST', { password: body.password });
        document.getElementById('sa-view').innerHTML = `<h2>Confirm permanent deletion</h2>${form('school-delete-confirm', field('Six-digit code sent to your super-admin email', 'code', 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required') + field('Exact registered school name', 'schoolName', 'required'), 'Delete school and all its data', `data-id="${h(id)}"`)}<a class="btn btn-outline" href="#/console?tab=school&id=${h(params().get('id') || '')}">Cancel</a>`;
        return;
      }
      if (el.dataset.saForm === 'school-delete-confirm') {
        await api(`/platform/schools/${id}/delete`, 'POST', body);
        toast('School and school data permanently deleted.');
        location.hash = '#/console?tab=deletions';
        return;
      }
      const d = await calls[el.dataset.saForm]();
      toast(`Saved.${emailNote(d.emailSent)}`);
      await refresh();
    } catch (error) { toast(error.message, 'error'); button.disabled = false; }
  });

  window.EdvoraConsole = { render, act };
})();
