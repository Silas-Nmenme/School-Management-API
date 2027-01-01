// Shared by every kind of account: two-step sign-in and ending old sessions.
module.exports = (schema) => {
  schema.add({ twoFactor: { type: Boolean, default: false }, tokensValidAfter: { type: Date, default: null } });
  // Whole seconds, matching the "issued at" time inside a token
  const now = () => new Date(Math.floor(Date.now() / 1000) * 1000);
  schema.pre('save', function () {
    if (!this.isNew && this.isModified('password')) this.tokensValidAfter = now();
  });
  schema.pre(['updateOne', 'findOneAndUpdate'], function () {
    const update = this.getUpdate() || {};
    if (update.password || update.$set?.password) this.set({ tokensValidAfter: now() });
  });
};
