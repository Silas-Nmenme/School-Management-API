function showAlert(message, type = 'danger') {
  const alert = document.getElementById('alert');
  alert.className = `alert alert-${type}`;
  alert.textContent = message;
}

async function loadSessions() {
  const container = document.getElementById('sessions');
  try {
    const data = await SchoolApi.request('/academics/sessions');
    container.innerHTML = data.sessions.length
      ? data.sessions.map((session) =>
          `<div class="list-group-item d-flex justify-content-between"><span><strong>${session.name}</strong> (${session.code})</span><span>${session.status}</span></div>`
        ).join('')
      : '<div class="text-muted">No academic sessions.</div>';
  } catch (error) {
    showAlert(error.message);
  }
}

async function loadOfferings() {
  const container = document.getElementById('offerings');
  try {
    const data = await SchoolApi.request('/academics/offerings');
    container.innerHTML = data.offerings.length
      ? `<div class="table-responsive"><table class="table"><thead><tr><th>Course</th><th>Session</th><th>Semester</th><th>Status</th></tr></thead><tbody>${data.offerings.map((item) =>
          `<tr><td>${item.course?.name || 'Course'}</td><td>${item.academicSession?.name || '-'}</td><td>${item.semester?.name || '-'}</td><td>${item.status}</td></tr>`
        ).join('')}</tbody></table></div>`
      : '<div class="text-muted">No course offerings.</div>';
  } catch (error) {
    showAlert(error.message);
  }
}

document.getElementById('sessionForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const payload = {
    name: data.get('name'),
    code: data.get('code'),
    status: data.get('status') || 'draft',
    startDate: data.get('startDate'),
    endDate: data.get('endDate')
  };
  try {
    await SchoolApi.request('/academics/sessions', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    showAlert('Academic session created.', 'success');
    form.reset();
    await loadSessions();
  } catch (error) {
    showAlert(error.message);
  }
});

document.addEventListener('DOMContentLoaded', () => {
  if (!SchoolApi.requireRole(['admin', 'superadmin'])) return;
  loadSessions();
  loadOfferings();
});
