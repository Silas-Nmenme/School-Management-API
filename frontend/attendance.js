(function () {
  'use strict';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const api = (path, body) => SchoolApi.request(path, body ? { method: 'POST', body: JSON.stringify(body) } : undefined);
  const say = (m, t) => SchoolApp.toast(m, t);
  const time = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const button = (attrs, label, kind = 'primary') => `<button class="btn btn-sm btn-${kind}" ${attrs}>${label}</button>`;

  async function panel() {
    const role = SchoolApp.getRole();
    if (!['student', 'admin', 'staff', 'teacher', 'lecturer'].includes(role)) return;
    let box = document.getElementById('att-panel');
    if (!box) {
      box = document.createElement('section');
      box.id = 'att-panel'; box.className = 'panel'; box.style.marginBottom = '16px';
      document.querySelector('.content')?.prepend(box);
    }
    let body;
    try {
      const { courses } = await api('/lms/attendance/courses');
      const student = role === 'student';
      const rows = courses.map((c) => {
        const s = c.session;
        const action = student
          ? c.marked ? '<strong>Marked present</strong>' : s ? button(`data-att-mark="${h(s._id)}" data-code="${s.needsCode ? 1 : ''}"`, 'Mark attendance') : '<span class="muted">Opens when class starts</span>'
          : s ? `Open until ${time(s.closesAt)}${s.classCode ? `, class code <strong>${h(s.classCode)}</strong>` : ''} ${button(`data-att-roster="${h(s._id)}"`, 'Class list', 'secondary')} ${button(`data-att-close="${h(s._id)}"`, 'Close', 'outline')}`
            : button(`data-att-open="${h(c.offering)}"`, 'Start attendance (15 min)');
        return `<tr><td><strong>${h(c.code)}</strong> ${h(c.name)}</td>${student ? `<td>${c.attended}</td>` : ''}<td>${action}</td></tr>`;
      }).join('');
      body = courses.length
        ? `${student ? '' : '<label><input type="checkbox" id="att-code"> Require a class code (shown to you, read it out in class)</label>'}<div class="table-wrap"><table><thead><tr><th>Course</th>${student ? '<th>Classes attended</th>' : ''}<th>Attendance</th></tr></thead><tbody>${rows}</tbody></table></div><div id="att-roster"></div>`
        : `<p class="muted">${student ? 'Attendance appears here once your course registration is approved.' : 'No course offerings yet.'}</p>`;
    } catch (error) { body = `<p role="alert">${h(error.message)}</p>`; }
    box.innerHTML = `<div class="panel-header"><h3>Class attendance</h3>${button('data-att-refresh', 'Refresh', 'outline')}</div><div class="panel-body">${body}</div>`;
  }

  async function roster(id) {
    const { students } = await api(`/lms/attendance/sessions/${id}`);
    document.getElementById('att-roster').innerHTML = `<h4>Class list: ${students.filter((s) => s.status).length} of ${students.length} present</h4><div class="table-wrap"><table><tbody>${students.map((s) => `<tr><td>${h(s.Firstname)} ${h(s.Lastname)}<br>${h(s.studentId)}</td><td>${s.status ? h(s.status) : button(`data-att-for="${h(s._id)}" data-session="${h(id)}"`, 'Mark present', 'outline')}</td></tr>`).join('')}</tbody></table></div>`;
  }

  document.addEventListener('click', async (event) => {
    const el = event.target.closest('[data-att-mark],[data-att-open],[data-att-close],[data-att-roster],[data-att-for],[data-att-refresh],[data-download],[data-storage-check]');
    if (!el) return;
    const d = el.dataset;
    try {
      if ('storageCheck' in d) {
        const result = await api('/files/storage-check');
        return say(result.message, result.success ? 'success' : 'error');
      }
      if (d.download) {
        const { downloadUrl } = await api(`/lms/${d.download}/download`);
        return void window.location.assign(downloadUrl);
      }
      if (d.attRoster) return await roster(d.attRoster);
      if (d.attFor) { await api(`/lms/attendance/sessions/${d.session}/students/${d.attFor}`, {}); return await roster(d.session); }
      if (d.attMark) {
        const code = d.code ? window.prompt('Enter the class code your lecturer read out') : undefined;
        if (code === null) return;
        await api(`/lms/attendance/sessions/${d.attMark}/mark`, { code });
        say('Attendance marked');
      }
      if (d.attOpen) await api('/lms/attendance/sessions', { offering: d.attOpen, minutes: 15, requireCode: document.getElementById('att-code')?.checked });
      if (d.attClose) await api(`/lms/attendance/sessions/${d.attClose}/close`, {});
      await panel();
    } catch (error) { say(error.message, 'error'); }
  });

  window.EdvoraAttendance = { panel };
})();
