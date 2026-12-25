const nextSequentialId = (ids, prefix, width) => {
  const pattern = new RegExp(`^${prefix}(\\d+)$`);
  const highest = ids.reduce((max, id) => {
    const match = String(id).match(pattern);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);

  return `${prefix}${String(highest + 1).padStart(width, '0')}`;
};

module.exports = nextSequentialId;
