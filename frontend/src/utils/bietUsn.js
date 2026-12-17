const BIET_BRANCH_MAP = {
  CS: 'Computer Science & Engineering',
  IS: 'Information Science & Engineering',
  EC: 'Electronics & Communication Engineering',
  EE: 'Electrical & Electronics Engineering',
  ME: 'Mechanical Engineering',
  CV: 'Civil Engineering',
  CE: 'Civil Engineering',
  BT: 'Biotechnology',
  TX: 'Textile Technology',
  CH: 'Chemical Engineering',
  AI: 'Artificial Intelligence & Machine Learning',
  AM: 'Artificial Intelligence & Machine Learning',
  CI: 'Computer Science & Engineering (AI & ML)',
  AD: 'Artificial Intelligence & Data Science',
  DS: 'Data Science',
  CB: 'Computer Science & Business Systems',
  CD: 'Computer Science & Design',
  RI: 'Robotics & Artificial Intelligence',
  MCA: 'Master of Computer Applications (MCA)',
  MBA: 'Master of Business Administration (MBA)'
};

const BIET_UG_USN_REGEX = /^4BD(\d{2})([A-Z]{2})(\d{3})$/;
const BIET_PG_USN_REGEX = /^4BD(\d{2})(MCA|MBA)(\d{2})$/;

export function parseBIETUSN(rawUsn, referenceDate = new Date()) {
  if (!rawUsn || typeof rawUsn !== 'string') {
    return { valid: false, error: 'BIET USN is required (e.g. 4BD23CS001).' };
  }

  const usn = rawUsn.trim().toUpperCase().replace(/\s+/g, '');

  let yearDigits;
  let branchCode;
  let rollStr;
  let isPg = false;

  const ugMatch = usn.match(BIET_UG_USN_REGEX);
  const pgMatch = usn.match(BIET_PG_USN_REGEX);

  if (ugMatch) {
    [, yearDigits, branchCode, rollStr] = ugMatch;
  } else if (pgMatch) {
    [, yearDigits, branchCode, rollStr] = pgMatch;
    isPg = true;
  } else {
    return {
      valid: false,
      error: 'Enter a valid BIET Davangere USN (e.g. 4BD23CS001).'
    };
  }

  const rollNum = parseInt(rollStr, 10);
  if (!Object.prototype.hasOwnProperty.call(BIET_BRANCH_MAP, branchCode)) {
    return { valid: false, error: 'Invalid BIET USN branch code.' };
  }
  if (isNaN(rollNum) || rollNum <= 0) {
    return { valid: false, error: 'Invalid USN roll number.' };
  }

  const admissionYear = 2000 + parseInt(yearDigits, 10);
  const currentYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth();
  const currentAcademicStartYear = currentMonth >= 7 ? currentYear : currentYear - 1;

  if (admissionYear < 2015 || admissionYear > currentYear) {
    return {
      valid: false,
      error: `Invalid USN admission year (${admissionYear}).`
    };
  }

  const isLateralEntry = !isPg && rollNum >= 400 && rollNum < 500;
  let studyYear = currentAcademicStartYear - admissionYear + (isLateralEntry ? 2 : 1);
  const maxYear = isPg ? 2 : 4;
  if (studyYear < 1) studyYear = 1;
  if (studyYear > maxYear) studyYear = maxYear;

  const branch = BIET_BRANCH_MAP[branchCode] || branchCode;

  return {
    valid: true,
    usn,
    branch,
    branchCode,
    year: studyYear,
    admissionYear,
    isLateralEntry
  };
}

export function formatYearLabel(year) {
  const num = Number(year);
  if (num === 1) return '1st Year';
  if (num === 2) return '2nd Year';
  if (num === 3) return '3rd Year';
  if (num === 4) return '4th Year';
  if (num === 5) return '5th Year';
  return `${year} Year`;
}
