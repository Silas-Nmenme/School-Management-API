const SCHOOL_TYPE_GROUPS = Object.freeze({
  primary: ['primary school', 'nursery/primary', 'nursery and primary', 'primary'],
  secondary: ['secondary school', 'secondary'],
  combined: ['primary and secondary', 'primary & secondary'],
  higher_education: ['university', 'polytechnic', 'college', 'training centre', 'training center']
});

const normalizeSchoolType = (schoolType) => {
  const normalized = String(schoolType || '').trim().toLocaleLowerCase();
  return Object.entries(SCHOOL_TYPE_GROUPS).find(([, aliases]) => aliases.includes(normalized))?.[0] || null;
};

module.exports = { SCHOOL_TYPE_GROUPS, normalizeSchoolType };
