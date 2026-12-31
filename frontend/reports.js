(function () {
  'use strict';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const api = (path) => SchoolApi.request(path);
  const say = (m, t) => SchoolApp.toast(m, t);
  let last = [];

  function download(name, rows) {
    // A leading = + - @ would be run as a formula by spreadsheet programs
    const cell = (v) => `"${String(v ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([`\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv' }));
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function attendance(role) {
    if (!['admin', 'staff', 'teacher', 'lecturer', 'exam_officer'].includes(role)) return;
    try {
      const { courses } = await api('/lms/attendance/courses');
      let box = document.getElementById('rp-att');
      if (!box) {
        box = document.createElement('section');
        box.id = 'rp-att'; box.className = 'panel'; box.style.marginBottom = '16px';
        document.querySelector('.content')?.append(box);
      }
      box.innerHTML = `<div class="panel-header"><h3>Attendance report</h3></div><div class="panel-body"><form data-rp-att><label>Course <select name="offering" required><option value="">Choose a course</option>${courses.map((c) => `<option value="${h(c.offering)}">${h(c.code)} ${h(c.name)}</option>`).join('')}</select></label> <label>Required % <input name="threshold" type="number" min="1" max="100" value="75" required></label> <button class="btn btn-sm btn-primary">Show</button></form><div id="rp-result"></div></div>`;
    } catch (_) { /* the learning page works without the report */ }
  }

  document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-rp-csv]')) return;
    download('attendance.csv', [['Student ID', 'Name', 'Classes attended', 'Percentage', 'Below requirement'], ...last.map((s) => [s.studentId, s.name, s.attended, s.percent ?? '', s.low ? 'Yes' : 'No'])]);
  });

  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!form.matches('[data-rp-att], [data-rp-revenue]')) return;
    event.preventDefault();
    const query = new URLSearchParams(new FormData(form)).toString();
    try {
      if (form.matches('[data-rp-revenue]')) {
        const { payments } = await api(`/platform/revenue?${query}`);
        if (!payments.length) return say('No payments in those dates', 'error');
        const total = payments.reduce((sum, p) => sum + p.amountMinor, 0);
        return download('platform-revenue.csv', [['Date', 'School', 'Plan', 'Months', 'Method', 'Reference', 'Currency', 'Amount'], ...payments.map((p) => [p.date.slice(0, 10), p.school, p.plan, p.months, p.method, p.reference, p.currency, (p.amountMinor / 100).toFixed(2)]), ['Total', '', '', '', '', '', 'NGN', (total / 100).toFixed(2)]]);
      }
      const d = await api(`/tools/attendance-report?${query}`);
      last = d.students;
      document.getElementById('rp-result').innerHTML = !d.held ? '<p class="muted">No classes have taken attendance yet.</p>' : `<p>${d.held} class(es) held. ${d.students.filter((s) => s.low).length} student(s) below ${d.threshold}%. <button class="btn btn-sm btn-outline" data-rp-csv>Download CSV</button></p><div class="table-wrap"><table><thead><tr><th>Student</th><th>Attended</th><th>%</th></tr></thead><tbody>${d.students.map((s) => `<tr><td>${h(s.name)}<br>${h(s.studentId)}</td><td>${s.attended}</td><td>${s.percent}%${s.low ? ' <strong>(low)</strong>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
    } catch (error) { say(error.message, 'error'); }
  });

  window.EdvoraReports = { attendance };
})();
