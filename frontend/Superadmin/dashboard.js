function showAlert(message, type) {
  const alert = document.getElementById('alert');
  alert.className = `alert alert-${type}`;
  alert.textContent = message;
}

async function loadTenants() {
  const rows = document.getElementById('tenantRows');
  rows.innerHTML = '<tr><td colspan="4">Loading...</td></tr>';
  try {
    const data = await SchoolApi.request('/tenants/platform');
    if (!data.tenants.length) {
      rows.innerHTML = '<tr><td colspan="4">No schools registered.</td></tr>';
      return;
    }
    rows.innerHTML = data.tenants.map((tenant) => `
      <tr>
        <td>${tenant.name}</td>
        <td><code>${tenant.slug}</code></td>
        <td>${tenant.status}</td>
        <td>
          <button class="btn btn-sm btn-success me-1" data-action="active" data-id="${tenant._id}">Activate</button>
          <button class="btn btn-sm btn-warning me-1" data-action="suspended" data-id="${tenant._id}">Suspend</button>
          <button class="btn btn-sm btn-secondary me-1" data-action="deactivated" data-id="${tenant._id}">Deactivate</button>
          <button class="btn btn-sm btn-outline-primary" data-action="provision" data-id="${tenant._id}">Provision Admin</button>
        </td>
      </tr>
    `).join('');
  } catch (error) {
    showAlert(error.message, 'danger');
    rows.innerHTML = '<tr><td colspan="4">Unable to load schools.</td></tr>';
  }
}

async function updateStatus(id, status) {
  try {
    await SchoolApi.request(`/tenants/platform/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
    showAlert(`School ${status}.`, 'success');
    await loadTenants();
  } catch (error) {
    showAlert(error.message, 'danger');
  }

  async function provisionAdmin(tenantId) {
    const name = window.prompt('School administrator name');
    if (!name) return;
    const email = window.prompt('School administrator email');
    if (!email) return;
    const password = window.prompt('Temporary password (minimum 8 characters)');
    if (!password || password.length < 8) {
      showAlert('A password of at least 8 characters is required.', 'danger');
      return;
    }
    try {
      await SchoolApi.request(`/tenants/platform/${tenantId}/admin`, {
        method: 'POST',
        body: JSON.stringify({ name, email, password })
      });
      showAlert('School administrator provisioned.', 'success');
    } catch (error) {
      showAlert(error.message, 'danger');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!SchoolApi.requireRole('superadmin')) return;
  loadTenants();
});

document.getElementById('refreshBtn').addEventListener('click', loadTenants);
document.getElementById('tenantRows').addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'provision') {
    provisionAdmin(button.dataset.id);
  } else {
    updateStatus(button.dataset.id, button.dataset.action);
  }
});
document.getElementById('logoutBtn').addEventListener('click', () => {
  SchoolApi.clearSession();
  window.location.href = '../Login/login.html';
});
