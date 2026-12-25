(function () {
  'use strict';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const card = (label, value) => `<article class="metric-card card"><strong>${h(value)}</strong><span>${h(label)}</span></article>`;
  const panel = (title, rows, empty) => `<section class="panel"><div class="panel-header"><h3>${title}</h3></div><div class="panel-body">${rows.join('') || `<p class="muted">${empty}</p>`}</div></section>`;

  async function stats() {
    const target = document.getElementById('platform-content');
    if (!target) return;
    let box = document.getElementById('platform-stats');
    if (!box) {
      box = document.createElement('div');
      box.id = 'platform-stats';
      target.before(box);
    }
    try {
      const d = await SchoolApi.request('/tenants/platform/stats');
      const total = Object.values(d.schools).reduce((a, b) => a + b, 0);
      const money = d.revenue.map((r) => `${r._id} ${(r.total / 100).toLocaleString()}`).join(', ') || '0';
      box.innerHTML = `<div class="stat-grid">${card('Schools', total)}${card('Active', d.schools.active || 0)}${card('Awaiting approval', d.schools.pending || 0)}${card('Suspended', d.schools.suspended || 0)}${card('Students', d.totals.students)}${card('Staff', d.totals.staff)}${card('School admins', d.totals.admins)}${card('Fees recorded by schools', money)}</div>
      <div class="dashboard-grid" style="margin:16px 0">
        ${panel('Approval queue', d.pending.map((s) => `<p><button type="button" class="link-button" data-school="${h(s._id)}">${h(s.name)}</button> ${h(s.contactEmail)} <button class="btn btn-sm btn-secondary" data-tenant-status="${h(s._id)}" data-status="active">Approve</button></p>`), 'No schools are waiting.')}
        ${panel('Trials ending or ended', d.endingTrials.map((s) => `<p>${h(s.tenant?.name)}: ${h(new Date(s.trialEndsAt).toLocaleDateString('en-GB'))}</p>`), 'None in the next 7 days.')}
        ${panel('Subscription plans', Object.entries(d.plans).map(([plan, n]) => `<p>${h(plan)}: ${h(n)}</p>`), 'No subscriptions yet.')}
      </div>`;
    } catch (error) {
      box.textContent = error.message;
    }
  }
  window.EdvoraPlatform = { stats };
})();
