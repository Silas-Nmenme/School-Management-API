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

<<<<<<< HEAD
=======
<<<<<<< HEAD
=======
<<<<<<< HEAD
>>>>>>> 4b61d9295ddecf3d2b395b36534f0592bd930519
>>>>>>> 4b1dd723acd59a12734f4405d1124860aaf8297d
  function approvals(page) {
    return load(page, 'Result approval', '/desk/results/pending', ({ results }) => results.length
      ? panel('Awaiting approval', `<form id="approve-form"><p><label><input type="checkbox" data-all> Select all</label></p>${results.map((r) => `<p><label><input type="checkbox" name="result" value="${h(r._id)}" data-score="${h(r.score)}"> ${h(r.student?.studentId)} · ${h(r.student?.Firstname)} ${h(r.student?.Lastname)} · ${h(r.exam?.title)} · <strong>${h(r.score)}/${h(r.exam?.maxScore)}</strong></label></p>`).join('')}<button class="btn btn-primary" type="submit">Approve selected</button></form>`)
      : '<p>No results are waiting for approval.</p>');
  }

  const sheet = ({ student, semesters, units, cgpa }) => `<div id="transcript"><h2>Academic transcript</h2><p>${h(student.Firstname)} ${h(student.Lastname)} · ${h(student.studentId)}</p>`
    + (semesters.map((s) => panel(`${h(s.session)} · ${h(s.semester)}`, table(['Code', 'Course', 'Units', 'Score', 'Grade'], s.courses.map((c) => [c.code, c.name, c.units, c.total, c.grade]), '') + `<p><strong>GPA ${s.gpa}</strong> · CGPA ${s.cgpa}</p>`)).join('') || '<p>No approved results yet.</p>')
    + (cgpa ? `<h3>CGPA ${cgpa} (${units} units, 5-point scale)</h3><p>Unofficial until signed by the school.</p>` : '')
    + '</div><button class="btn btn-primary" data-print>Print or save as PDF</button>';

  function results(page) {
    if (SchoolApp.getRole() === 'student') return load(page, 'Results', '/desk/transcript', sheet);
    page('Transcripts', 'Workspace', '<form id="transcript-lookup"><div class="field"><label>Student ID</label><input name="studentId" required></div><button class="btn btn-primary" type="submit">Show transcript</button></form><div id="desk"></div>');
  }

  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-print]')) window.print();
  });
  document.addEventListener('change', (event) => {
    if (event.target.matches('[data-all]')) document.querySelectorAll('[name="result"]').forEach((box) => { box.checked = event.target.checked; });
  });
  document.addEventListener('submit', async (event) => {
    const { id } = event.target;
    if (id !== 'approve-form' && id !== 'transcript-lookup') return;
    event.preventDefault();
    try {
      if (id === 'transcript-lookup') {
        const studentId = encodeURIComponent(event.target.elements.studentId.value.trim());
        document.getElementById('desk').innerHTML = sheet(await SchoolApi.request(`/desk/transcript?studentId=${studentId}`));
        return;
      }
      const chosen = [...event.target.querySelectorAll('[name="result"]:checked')].map((box) => ({ id: box.value, score: box.dataset.score }));
      const { approved } = await SchoolApi.request('/desk/results/approve', { method: 'POST', body: JSON.stringify({ results: chosen }) });
      SchoolApp.toast(`${approved} result(s) approved`);
      location.reload();
    } catch (error) {
      SchoolApp.toast(error.message, 'error');
    }
  });

<<<<<<< HEAD
=======
<<<<<<< HEAD
=======
=======
>>>>>>> 33ab8da5159e0514899209041c664397e5e5c33a
>>>>>>> 4b61d9295ddecf3d2b395b36534f0592bd930519
>>>>>>> 4b1dd723acd59a12734f4405d1124860aaf8297d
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

<<<<<<< HEAD
  window.EdvoraDesk = { support, teaching, finance, approvals, results };
=======
<<<<<<< HEAD
  window.EdvoraDesk = { support, teaching, finance, approvals, results };
=======
<<<<<<< HEAD
  window.EdvoraDesk = { support, teaching, finance, approvals, results };
=======
  window.EdvoraDesk = { support, teaching, finance };
>>>>>>> 33ab8da5159e0514899209041c664397e5e5c33a
>>>>>>> 4b61d9295ddecf3d2b395b36534f0592bd930519
>>>>>>> 4b1dd723acd59a12734f4405d1124860aaf8297d
})();
