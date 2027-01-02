const { normalizeSchoolType } = require('./school-type');

const PRIMARY_SOURCE = 'https://nerdc.gov.ng/content_manager/nursery_primary.html';
const JUNIOR_SOURCE = 'https://nerdc.gov.ng/content_manager/jss1-3.html';
const UK_PRIMARY_SOURCE = 'https://www.gov.uk/government/publications/national-curriculum-in-england-primary-curriculum';
const UK_SECONDARY_SOURCE = 'https://www.gov.uk/government/publications/national-curriculum-in-england-secondary-curriculum';

const primarySubjects = [
  'English Studies',
  'Mathematics',
  'Science',
  'Computing',
  'Art and Design',
  'Design and Technology',
  'Geography',
  'History',
  'Music',
  'Physical and Health Education',
  'French',
  'Nigerian Language (school-selected)',
  'Social Studies',
  'Civic Education',
  'Agricultural Science',
  'Christian Religious Studies / Islamic Religious Studies'
];

const juniorSecondarySubjects = [
  'English Studies',
  'Mathematics',
  'Basic Science and Technology',
  'Computing',
  'Business Studies',
  'Social Studies',
  'Civic Education',
  'History',
  'Geography',
  'Culture and Creative Arts',
  'Physical and Health Education',
  'French',
  'Nigerian Language (school-selected)',
  'Christian Religious Studies / Islamic Religious Studies',
  'Pre-Vocational Studies'
];

const seniorSecondarySubjects = [
  'English Language',
  'Mathematics',
  'Biology',
  'Chemistry',
  'Physics',
  'Further Mathematics',
  'Agricultural Science',
  'Computer Studies',
  'Economics',
  'Government',
  'Geography',
  'History',
  'Literature in English',
  'Commerce',
  'Financial Accounting',
  'French',
  'Nigerian Language (school-selected)',
  'Christian Religious Studies / Islamic Religious Studies',
  'Physical and Health Education'
];

const levelSubjects = new Map();
for (let year = 1; year <= 6; year += 1) {
  levelSubjects.set(`Primary ${year}`, {
    framework: 'England National Curriculum (Key Stages 1-2) with Nigerian NERDC primary subjects',
    sourceReference: `${UK_PRIMARY_SOURCE}; ${PRIMARY_SOURCE}`,
    subjects: primarySubjects
  });
}
for (let year = 1; year <= 3; year += 1) {
  levelSubjects.set(`JSS ${year}`, {
    framework: 'England National Curriculum (Key Stages 3-4) with Nigerian NERDC JSS subjects',
    sourceReference: `${UK_SECONDARY_SOURCE}; ${JUNIOR_SOURCE}`,
    subjects: juniorSecondarySubjects
  });
  levelSubjects.set(`SS ${year}`, {
    framework: 'England National Curriculum (Key Stages 3-4) adapted as a Nigerian senior-secondary starter list; school review required',
    sourceReference: UK_SECONDARY_SOURCE,
    subjects: seniorSecondarySubjects
  });
}

const slug = (value) => value.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');

const schoolTypeAllowsLevel = (schoolType, level) => {
  const type = normalizeSchoolType(schoolType);
  if (level.startsWith('Primary ')) {
    return ['primary', 'combined'].includes(type);
  }
  if (level.startsWith('JSS ') || level.startsWith('SS ')) {
    return ['secondary', 'combined'].includes(type);
  }
  return false;
};

const buildSubjectSeeds = (schoolType, level) => {
  const curriculum = levelSubjects.get(level);
  if (!curriculum || !schoolTypeAllowsLevel(schoolType, level)) return [];
  const prefix = slug(level);
  return curriculum.subjects.map((name) => ({
    code: `${prefix}-${slug(name)}`,
    name,
    level,
    framework: curriculum.framework,
    sourceReference: curriculum.sourceReference
  }));
};

module.exports = {
  buildSubjectSeeds,
  schoolTypeAllowsLevel,
  subjectLevels: [...levelSubjects.keys()]
};
