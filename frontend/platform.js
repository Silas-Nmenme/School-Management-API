(function () {
  'use strict';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const card = (label, value) => `<article class="metric-card card"><strong>${h(value)}</strong><span>${h(label)}</span></article>`;
  const panel = (title, rows, empty) => `<section class="panel"><div class="panel-header"><h3>${title}</h3></div><div class="panel-body">${rows.join('') || `<p class="muted">${h(empty)}</p>`}</div></section>`;
  const schoolButton = (school, detail) => school?._id
    ? `<button type="button" class="link-button" data-platform-school="${h(school._id)}">${h(detail)}</button>`
    : h(detail);

  async function stats() {
    const target = document.getElementById('platform-content');
    if (!target) return;
    let box = document.getElementById('platform-stats');
    if (!box) {
      box = document.createElement('div');
      box.id = 'platform-stats';
      target.before(box);
    }
    box.innerHTML = '<div class="skeleton"></div>';
    try {
      const d = await SchoolApi.request('/tenants/platform/stats');
      const schools = d.schools || {};
      const plans = d.plans || {};
      const subscriptionStatuses = d.subscriptionStatuses || {};
      const totals = d.totals || {};
      const totalSchools = Object.values(schools).reduce((sum, count) => sum + Number(count || 0), 0);
      const payments = (d.revenue || []).map(payment =>
        `${h(payment._id || 'NGN')} ${(Number(payment.total || 0) / 100).toLocaleString()}`
      ).join(', ') || '0';
      const endingTrials = d.endingTrials || [];
      const expiredTrials = d.expiredTrials || [];
      box.innerHTML = `<div class="metric-grid">${card('Schools', totalSchools)}${card('Active schools', schools.active || 0)}${card('Awaiting approval', schools.pending || 0)}${card('Suspended / deactivated', Number(schools.suspended || 0) + Number(schools.deactivated || 0))}${card('Students', totals.students || 0)}${card('Staff', totals.staff || 0)}${card('School admins', totals.admins || 0)}${card('Active subscriptions', subscriptionStatuses.active || 0)}${card('Trial subscriptions', subscriptionStatuses.trial || 0)}${card('Past-due subscriptions', subscriptionStatuses.past_due || 0)}${card('School fees paid to schools (30d)', payments)}</div>
      <div class="dashboard-grid" style="margin:16px 0">
        ${panel('School approval queue', (d.pending || []).map(s => `<p>${schoolButton(s, s.name)} <span class="muted">${h(s.contactEmail)}</span> <button class="btn btn-sm btn-secondary" data-tenant-status="${h(s._id)}" data-status="active">Approve</button></p>`), 'No schools are waiting.')}
        ${panel('Trials ending in 7 days', endingTrials.map(subscription => `<p>${schoolButton(subscription.tenant || {}, subscription.tenant?.name || 'School')} <span class="muted">${subscription.trialEndsAt ? h(new Date(subscription.trialEndsAt).toLocaleDateString('en-GB')) : 'Date not set'}</span></p>`), 'No trials are ending soon.')}
        ${panel('Expired trials', expiredTrials.map(subscription => `<p>${schoolButton(subscription.tenant || {}, subscription.tenant?.name || 'School')} <span class="muted">${subscription.trialEndsAt ? h(new Date(subscription.trialEndsAt).toLocaleDateString('en-GB')) : 'Date not set'}</span></p>`), 'No expired trials.')}
        ${panel('Subscription plans', Object.entries(plans).map(([plan, count]) => `<p>${h(plan)}: <strong>${h(count)}</strong></p>`), 'No subscriptions yet.')}
        ${panel('Subscription status', Object.entries(subscriptionStatuses).map(([status, count]) => `<p>${h(status.replace(/_/g, ' '))}: <strong>${h(count)}</strong></p>`), 'No subscriptions yet.')}
      </div>`;
    } catch (error) {
      box.innerHTML = '<div class="platform-alert" role="alert"></div>';
      box.querySelector('[role="alert"]').textContent = error.message;
    }
  }
  window.EdvoraPlatform = { stats };
})();
