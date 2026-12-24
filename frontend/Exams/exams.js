function showAlert(message, type = 'danger') {
  const alert = document.getElementById('alert');
  alert.className = `alert alert-${type}`;
  alert.textContent = message;
}

async function loadExams() {
  try {
    const data = await SchoolApi.request('/exams');
    const container = document.getElementById('examList');
    container.innerHTML = data.exams.length
      ? data.exams.map((exam) =>
          `<div class="border-bottom py-3 d-flex justify-content-between align-items-center">
            <div><strong>${exam.title}</strong><div class="small text-muted">${new Date(exam.startsAt).toLocaleString()} - ${new Date(exam.endsAt).toLocaleString()}</div></div>
            ${localStorage.getItem('userRole') === 'student' ? `<button class="btn btn-primary btn-sm" data-exam-id="${exam._id}">Start attempt</button>` : ''}
          </div>`
        ).join('')
      : '<div class="text-muted">No published exams.</div>';
  } catch (error) {
    showAlert(error.message);
  }
}

document.getElementById('examList').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-exam-id]');
  if (!button) return;
  button.disabled = true;
  try {
    const result = await SchoolApi.request(`/exams/${button.dataset.examId}/attempts`, { method: 'POST', body: '{}' });
    showAlert(`Exam attempt started. Duration: ${result.durationMinutes} minutes.`, 'success');
  } catch (error) {
    showAlert(error.message);
  } finally {
    button.disabled = false;
  }
});

document.addEventListener('DOMContentLoaded', () => {
  if (!localStorage.getItem('token')) {
    window.location.href = '../Login/login.html';
    return;
  }
  loadExams();
});
