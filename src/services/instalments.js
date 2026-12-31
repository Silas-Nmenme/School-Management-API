// Payments cover instalments in date order.
const nextInstalment = (invoice, paidMinor, balanceMinor) => {
  let total = 0;
  for (const part of invoice.installments || []) {
    total += part.amountMinor;
    if (total > paidMinor) return Math.min(total - paidMinor, balanceMinor);
  }
  return balanceMinor;
};

const overdueMinor = (invoice, paidMinor, now = new Date()) => {
  const parts = invoice.installments || [];
  const due = parts.length
    ? parts.filter((p) => p.dueAt < now).reduce((sum, p) => sum + p.amountMinor, 0)
    : invoice.dueAt && invoice.dueAt < now ? invoice.amountMinor : 0;
  return Math.max(0, due - paidMinor);
};

module.exports = { nextInstalment, overdueMinor };
