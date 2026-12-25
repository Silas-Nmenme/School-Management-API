const getInvoiceBalance = (amountMinor, successfulPaymentAmounts = []) => {
  const paidMinor = successfulPaymentAmounts.reduce(
    (total, amount) => total + Number(amount || 0),
    0
  );

  return {
    paidMinor,
    balanceMinor: Math.max(0, Number(amountMinor) - paidMinor)
  };
};

module.exports = { getInvoiceBalance };
