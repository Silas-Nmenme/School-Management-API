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

document.getElementById('materialForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const file = data.get('file');
  if (!file || file.size === 0) {
    showAlert('Choose a file.');
    return;
  }
  try {
    const presigned = await SchoolApi.request('/files/presign', {
      method: 'POST',
      body: JSON.stringify({
        purpose: 'course-material',
        originalName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size
      })
    });
    let uploadResult;
    if (presigned.provider === 'cloudinary') {
      const uploadBody = new FormData();
      Object.entries(presigned.uploadFields).forEach(([name, value]) => uploadBody.append(name, String(value)));
      uploadBody.append('file', file);
      const uploadResponse = await fetch(presigned.uploadUrl, { method: 'POST', body: uploadBody });
      if (!uploadResponse.ok) throw new Error('Cloudinary upload failed');
      uploadResult = await uploadResponse.json();
    } else {
      const uploadResponse = await fetch(presigned.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file
      });
      if (!uploadResponse.ok) throw new Error('Object upload failed');
    }
    await SchoolApi.request(`/files/${presigned.assetId}/confirm`, {
      method: 'PATCH',
      ...(uploadResult ? { body: JSON.stringify({ resourceType: uploadResult.resource_type }) } : {})
    });
    await SchoolApi.request('/lms/materials', {
      method: 'POST',
      body: JSON.stringify({
        offering: data.get('offering'),
        title: data.get('title'),
        fileKey: presigned.key,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        visibility: 'enrolled'
      })
    });
    showAlert('Course material uploaded.', 'success');
    form.reset();
    await loadMaterials();
  } catch (error) {
    showAlert(error.message);
  }
});
