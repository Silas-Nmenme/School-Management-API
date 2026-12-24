function showAlert(message, type = 'danger') {
  const alert = document.getElementById('alert');
  alert.className = `alert alert-${type}`;
  alert.textContent = message;
}

async function loadAssignments() {
  try {
    const data = await SchoolApi.request('/lms/assignments');
    const container = document.getElementById('assignments');
    container.innerHTML = data.assignments.length
      ? data.assignments.map((assignment) =>
          `<div class="border-bottom py-2"><strong>${assignment.title}</strong><div class="small text-muted">Due: ${new Date(assignment.dueAt).toLocaleString()}</div></div>`
        ).join('')
      : '<div class="text-muted">No assignments.</div>';
  } catch (error) {
    showAlert(error.message);
  }
}

async function loadMaterials() {
  try {
    const data = await SchoolApi.request('/lms/materials');
    const container = document.getElementById('materials');
    container.innerHTML = data.materials.length
      ? data.materials.map((material) =>
          `<div class="border-bottom py-2"><strong>${material.title}</strong><div class="small text-muted">${material.mimeType} · ${material.sizeBytes} bytes</div></div>`
        ).join('')
      : '<div class="text-muted">No course materials.</div>';
  } catch (error) {
    showAlert(error.message);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const role = localStorage.getItem('userRole');
  if (!role) {
    window.location.href = '../Login/login.html';
    return;
  }
  loadAssignments();
  loadMaterials();
});
