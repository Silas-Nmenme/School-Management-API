(function () {
  'use strict';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const api = (path, body) => SchoolApi.request(path, body ? { method: 'POST', body: JSON.stringify(body) } : undefined);
  const say = (m, t) => SchoolApp.toast(m, t);
  const when = (d) => new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const cash = (minor, currency) => `${currency} ${(minor / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
  const teachers = ['admin', 'staff', 'teacher', 'lecturer', 'exam_officer'];
  let owing = [];
  const panel = (id, title, body) => {
    let box = document.getElementById(id);
    if (!box) {
      box = document.createElement('section');
      box.id = id; box.className = 'panel'; box.style.marginBottom = '16px';
      document.querySelector('.content')?.prepend(box);
    }
    box.innerHTML = `<div class="panel-header"><h3>${h(title)}</h3></div><div class="panel-body">${body}</div>`;
  };

  async function scores() {
    try {
      const { exams } = await api('/exams');
      panel('as-scores', 'Enter scores for a class', exams.length
        ? `<label class="field">Exam<select id="as-exam"><option value="">Choose an exam</option>${exams.map((e) => `<option value="${h(e._id)}">${h(e.title)}${e.offering?.course?.name ? ` (${h(e.offering.course.name)})` : ''}</option>`).join('')}</select></label><div id="as-sheet"></div>`
        : '<p class="muted">Create an exam first, then enter its scores here.</p>');
    } catch (error) { panel('as-scores', 'Enter scores for a class', `<p>${h(error.message)}</p>`); }
  }

  async function sheet(examId) {
    const target = document.getElementById('as-sheet');
    if (!examId) return void (target.innerHTML = '');
    const { exam, students } = await api(`/tools/scores/${examId}`);
    target.innerHTML = students.length ? `<form id="as-form" data-exam="${h(examId)}"><p class="muted">Out of ${exam.maxScore}. Leave a box empty to skip that student.</p><div class="table-wrap"><table><thead><tr><th>Student ID</th><th>Name</th><th>Score</th><th></th></tr></thead><tbody>${students.map((s) => `<tr><td>${h(s.studentId)}</td><td>${h(s.Firstname)} ${h(s.Lastname)}</td><td><input type="number" step="0.5" min="0" max="${exam.maxScore}" data-id="${h(s.studentId)}" value="${s.score ?? ''}" aria-label="Score for ${h(s.studentId)}"></td><td>${s.published ? 'Released' : s.score == null ? '' : 'Awaiting approval'}</td></tr>`).join('')}</tbody></table></div><details><summary>Or paste from a spreadsheet</summary><textarea name="paste" rows="5" placeholder="Student ID, score (one per line)" style="width:100%"></textarea></details><button class="btn btn-primary" style="margin-top:12px">Save scores</button></form>` : '<p class="muted">No students are registered for this course.</p>';
  }

  async function slip(studentId) {
    const d = await api(`/tools/course-slip${studentId ? `?studentId=${encodeURIComponent(studentId)}` : ''}`);
    const units = d.courses.reduce((n, c) => n + c.units, 0);
    document.querySelector('.content').innerHTML = `<button class="btn btn-outline" data-as-back>Back</button><div class="rc-wrap" style="margin-top:12px"><article class="rc"><header class="rc-head"><div><h2>${h(d.school)}</h2>${d.logoUrl ? `<img src="${h(d.logoUrl)}" alt="" height="70">` : ''}<div>Course registration slip and exam card</div></div></header>
      <p><strong>${h(d.student.Firstname)} ${h(d.student.Lastname)}</strong><br>ID: ${h(d.student.studentId)}<br>Level: ${h(d.student.currentLevel || '-')}</p>
      <table><thead><tr><th>Code</th><th>Course</th><th>Session</th><th>Units</th><th>Exam</th></tr></thead><tbody>${d.courses.map((c) => `<tr><td>${h(c.code)}</td><td>${h(c.name)}</td><td>${h(c.term)}</td><td>${c.units}</td><td>${c.exams.map((e) => `${h(e.title)}: ${when(e.startsAt)} (${e.durationMinutes} min)`).join('<br>') || 'Not yet scheduled'}</td></tr>`).join('') || '<tr><td colspan="5">No approved courses yet</td></tr>'}</tbody></table>
      <p>Total units: <strong>${units}</strong></p><p style="margin-top:48px">Student signature: ______________ &nbsp; Registrar: ______________</p></article><aside class="rc-side"><button class="btn btn-primary" data-rc-print>Print / Save PDF</button></aside></div>`;
  }

  async function debtors(level = '') {
    try {
      owing = (await api(`/tools/debtors${level ? `?level=${level}` : ''}`)).items;
      panel('as-debtors', `Unpaid fees (${owing.length})`, `<div class="toolbar-actions"><select id="as-level" aria-label="Filter by level"><option value="">All levels</option>${[1, 2, 3, 4, 5, 6].map((n) => `<option ${level === `${n}00L` ? 'selected' : ''}>${n}00L</option>`).join('')}</select><button class="btn btn-sm btn-primary" data-as-remind>Email reminders to ticked</button><button class="btn btn-sm btn-outline" data-as-csv>Download CSV</button></div>` + (owing.length
        ? `<div class="table-wrap" style="max-height:360px;overflow:auto"><table><thead><tr><th><input type="checkbox" data-as-all aria-label="Tick all"></th><th>Student</th><th>Level</th><th>Owes</th><th>Overdue invoices</th><th>Last reminder</th></tr></thead><tbody>${owing.map((r) => `<tr><td><input type="checkbox" name="as-pick" value="${h(r.student)}" aria-label="Pick ${h(r.name)}"></td><td>${h(r.name)}<br>${h(r.studentId)}${r.whatsapp ? `<br><a target="_blank" rel="noopener" href="https://wa.me/${h(r.whatsapp)}?text=${encodeURIComponent(`Hello ${r.name}, our records show ${cash(r.balanceMinor, r.currency)} in school fees outstanding. Please sign in to your portal for details.`)}">Message on WhatsApp</a>` : ''}</td><td>${h(r.level)}</td><td>${cash(r.balanceMinor, h(r.currency))}</td><td>${r.overdue}</td><td>${r.remindedAt ? when(r.remindedAt) : 'Never'}</td></tr>`).join('')}</tbody></table></div>`
        : '<p class="muted">No one owes anything.</p>'));
    } catch (error) { panel('as-debtors', 'Unpaid fees', `<p>${h(error.message)}</p>`); }
  }

  function downloadCsv() {
    // A leading = + - @ would be run as a formula by spreadsheet programs
    const cell = (v) => `"${String(v ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
    const rows = [['Student ID', 'Name', 'Level', 'Email', 'Currency', 'Amount owed', 'Overdue invoices'], ...owing.map((r) => [r.studentId, r.name, r.level, r.email, r.currency, (r.balanceMinor / 100).toFixed(2), r.overdue])];
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([`\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv' }));
    link.download = 'unpaid-fees.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function page(route, role) {
    if (route === 'exams' && teachers.includes(role)) scores();
    if (route === 'payments' && ['admin', 'finance'].includes(role)) debtors();
    if (route === 'academics' && role === 'student') panel('as-slip', 'Course slip and exam card', '<button class="btn btn-secondary" data-as-slip>View and print</button>');
    if (route === 'academics' && ['admin', 'registrar', 'exam_officer'].includes(role)) panel('as-slip', 'Print a student\'s course slip', '<form id="as-slip-form"><input name="studentId" placeholder="Student ID" required> <button class="btn btn-secondary">Open</button></form>');
  }

  const fail = (error) => say(error.message, 'error');
  document.addEventListener('click', async (event) => {
    if (event.target.closest('[data-as-slip]')) return slip().catch(fail);
    if (event.target.closest('[data-as-back]')) { await SchoolWorkspaces.render('academics'); return window.EdvoraTools.page('academics'); }
    if (event.target.closest('[data-as-csv]')) return downloadCsv();
    const button = event.target.closest('[data-as-remind]');
    if (!button) return;
    const students = [...document.querySelectorAll('[name="as-pick"]:checked')].map((b) => b.value);
    if (!students.length) return say('Tick at least one student', 'error');
    if (students.length > 50) return say('Send to at most 50 students at a time', 'error');
    button.disabled = true;
    try {
      const d = await api('/tools/debtors/remind', { students });
      say(`${d.sent} sent, ${d.skipped} already reminded today, ${d.failed} failed`, d.failed ? 'error' : 'success');
      await debtors(document.getElementById('as-level').value);
    } catch (error) { fail(error); button.disabled = false; }
  });
  document.addEventListener('change', (event) => {
    if (event.target.id === 'as-exam') sheet(event.target.value).catch(fail);
    if (event.target.id === 'as-level') debtors(event.target.value);
    if (event.target.matches('[data-as-all]')) document.querySelectorAll('[name="as-pick"]').forEach((b, i) => { b.checked = event.target.checked && i < 50; });
  });
  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (form.id === 'as-slip-form') { event.preventDefault(); return slip(form.elements.studentId.value.trim()).catch(fail); }
    if (form.id !== 'as-form') return;
    event.preventDefault();
    const pasted = form.elements.paste.value.trim();
    const scoresToSave = pasted
      ? pasted.split('\n').map((line) => { const [studentId, score] = line.split(/[,\t]/); return { studentId, score: score?.trim() ?? '' }; })
      : [...form.querySelectorAll('input[data-id]')].filter((i) => i.value !== '').map((i) => ({ studentId: i.dataset.id, score: i.value }));
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const d = await api(`/tools/scores/${form.dataset.exam}`, { scores: scoresToSave });
      say(`${d.saved} score(s) saved${d.released ? ' and released' : ', awaiting approval'}`);
      await sheet(form.dataset.exam);
    } catch (error) { fail(error); button.disabled = false; }
  });

  window.EdvoraAssess = { page };
})();
