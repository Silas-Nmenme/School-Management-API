function showAlert(message, type = 'danger') {
  const alert = document.getElementById('alert');
  alert.className = `alert alert-${type}`;
  alert.textContent = message;
}

document.getElementById('paymentForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  try {
    const result = await SchoolApi.request('/payments/initialize', {
      method: 'POST',
      body: JSON.stringify({
        invoiceId: data.get('invoiceId'),
        email: data.get('email'),
        provider: data.get('provider'),
        callbackUrl: `${window.location.origin}/Payments/payments.html`
      })
    });
    if (!result.checkoutUrl) throw new Error('Payment checkout URL was not returned');
    window.location.href = result.checkoutUrl;
  } catch (error) {
    showAlert(error.message);
  }
});
