// Screens: support requests, lecturer overview, finance overview.
(function () {
  'use strict';
  const h = (v) => SchoolApp.escapeHtml(v);
  const panel = (title, body) => `<section class="panel" style="margin-bottom:16px"><div class="panel-header"><h3>${title}</h3></div><div class="panel-body">${body}</div></section>`;
  const metrics = (items) => `<div class="metric-grid">${items.map(([label, value]) => panel(h(label), `<h2>${h(value)}</h2>`)).join('')}</div>`;
  const table = (heads, rows, empty) => rows.length
    ? `<div class="table-wrap"><table><thead><tr>${heads.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${h(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    : `<p>${empty}</p>`;

  async function load(page, title, path, build) {
    page(title, 'Workspace', '<div id="desk">Loading…</div>');
    const target = document.getElementById('desk');
    try {
      target.innerHTML = build(await SchoolApi.request(path));
    } catch (error) {
      target.textContent = error.message;
    }
  }

  const thread = (t) => `<p><strong>${h(t.studentName)}</strong> · ${h(t.category)} · ${h(t.status)} · ${new Date(t.createdAt).toLocaleDateString()}</p><p>${h(t.message)}</p>${(t.replies || []).map((r) => `<p style="margin-left:16px"><strong>${h(r.name)}:</strong> ${h(r.body)}</p>`).join('')}`;

  function support(page) {
    const student = SchoolApp.getRole() === 'student';
    const form = `<form id="support-form"><div class="form-grid"><div class="field"><label>Category</label><select name="category"><option>General</option><option>Technical</option><option>Billing</option><option>Academic</option></select></div><div class="field"><label>Subject</label><input name="subject" required></div><div class="field full"><label>Message</label><textarea name="message" required></textarea></div></div><div class="form-actions"><button class="btn btn-primary" type="submit">Submit request</button></div></form>`;
    const reply = (t) => `<form data-reply="${h(t._id)}"><div class="field"><textarea name="message" placeholder="Reply" aria-label="Reply" required maxlength="4000"></textarea></div><div class="form-actions"><select name="status" aria-label="Status"><option>In Progress</option><option>Resolved</option><option>Closed</option></select><button class="btn btn-primary" type="submit">Send reply</button></div></form>`;
    return load(page, student ? 'Support' : 'Support inbox', `/desk/support${student ? '/mine' : ''}`, ({ tickets }) =>
      (student ? panel('New request', form) : '')
      + (tickets.map((t) => panel(h(t.subject), thread(t) + (student ? '' : reply(t)))).join('') || '<p>No requests yet.</p>'));
  }

  const teaching = (page) => load(page, 'My courses', '/desk/my-courses', ({ courses }) =>
    metrics([['Courses', courses.length], ['Class places', courses.reduce((n, c) => n + c.students.length, 0)]])
    + (courses.map((c) => panel(`${h(c.code)} · ${h(c.name)} (${c.students.length})`,
      table(['Student ID', 'Name', 'Email'], c.students.map((s) => [s.studentId, `${s.Firstname} ${s.Lastname}`, s.email]), 'No registered students yet.'))).join('')
      || '<p>No courses are assigned to you yet. Ask your school administrator.</p>'));

  const finance = (page) => load(page, 'Finance overview', '/payments/invoices', ({ invoices }) => {
    const live = invoices.filter((i) => !['draft', 'cancelled'].includes(i.status));
    const late = (i) => i.balanceMinor > 0 && i.dueAt && new Date(i.dueAt) < new Date();
    const currencies = [...new Set(live.map((i) => i.currency))];
    return (currencies.map((currency) => {
      const list = live.filter((i) => i.currency === currency);
      const total = (items, key) => `${currency} ${(items.reduce((n, i) => n + (i[key] || 0), 0) / 100).toLocaleString()}`;
      return metrics([['Collected', total(list, 'paidMinor')], ['Outstanding', total(list, 'balanceMinor')], ['Overdue', total(list.filter(late), 'balanceMinor')]]);
    }).join('') || '<p>No invoices issued yet.</p>')
      + panel('Overdue invoices', table(['Invoice', 'Description', 'Balance', 'Due'], live.filter(late).map((i) => [i.invoiceNumber, i.description, `${i.currency} ${(i.balanceMinor / 100).toLocaleString()}`, new Date(i.dueAt).toLocaleDateString()]), 'Nothing overdue.'));
  });

  document.addEventListener('submit', async (event) => {
    const form = event.target.closest('[data-reply]');
    if (!form) return;
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      await SchoolApi.request(`/desk/support/${form.dataset.reply}/reply`, { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      SchoolApp.toast('Reply sent');
      location.reload();
    } catch (error) {
      SchoolApp.toast(error.message, 'error');
      button.disabled = false;
    }
  });

  window.EdvoraDesk = { support, teaching, finance };
})();
