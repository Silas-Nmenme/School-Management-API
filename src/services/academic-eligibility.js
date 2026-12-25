const sameId = (left, right) => {
  const leftId = left?._id || left;
  const rightId = right?._id || right;
  return Boolean(leftId && rightId && String(leftId) === String(rightId));
};

const programmeMatchesAdmission = (programme, admission) =>
  sameId(programme?.department, admission?.departmentId);

module.exports = { programmeMatchesAdmission };
