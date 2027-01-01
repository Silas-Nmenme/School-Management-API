const form = document.getElementById('tenantForm');
const alertBox = document.getElementById('alert');
const submitBtn = document.getElementById('submitBtn');

function showAlert(message, type) {
  alertBox.className = `alert alert-${type}`;
  alertBox.textContent = message;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting...';
  const data = new FormData(form);
  const payload = {
    name: data.get('name'),
    requestedSlug: data.get('requestedSlug'),
    contactEmail: data.get('contactEmail'),
    contactPhone: data.get('contactPhone'),
    profile: { schoolType: data.get('schoolType') },
    address: {
      city: data.get('city'),
      state: data.get('state'),
      country: data.get('country')
    }
  };

  try {
    const result = await SchoolApi.request('/tenants/register', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(payload)
    });
    showAlert(`Registration submitted. School identifier: ${result.tenant.slug}`, 'success');
    form.reset();
  } catch (error) {
    showAlert(error.message, 'danger');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit registration';
  }
});
