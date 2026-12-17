// utils/bietUsn.js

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

/**
 * Validates and parses a BIET Davangere VTU USN (e.g. 4BD23CS001).
 * Auto-detects admission year, current year of study, lateral entry status, and branch.
 *
 * @param {string} rawUsn
 * @param {Date} [referenceDate=new Date()]
 * @returns {{ valid: boolean, usn?: string, branch?: string, branchCode?: string, year?: number, admissionYear?: number, isLateralEntry?: boolean, error?: string }}
 */
function parseBIETUSN(rawUsn, referenceDate = new Date()) {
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
      error: 'Invalid BIET USN format. Expected BIET Davangere VTU USN like 4BD23CS001 (4BD + 2-digit year + 2-letter branch + 3-digit roll).'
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
  const currentMonth = referenceDate.getMonth(); // 0-indexed (7 = August)
  // Academic year typically begins in August/September
  const currentAcademicStartYear = currentMonth >= 7 ? currentYear : currentYear - 1;

  if (admissionYear < 2015 || admissionYear > currentYear) {
    return {
      valid: false,
      error: `Invalid USN admission year (${admissionYear}). Please enter a valid BIET USN.`
    };
  }

  // Lateral entry diploma students join directly into 2nd year (roll 400-499)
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

module.exports = {
  BIET_BRANCH_MAP,
  parseBIETUSN
};
