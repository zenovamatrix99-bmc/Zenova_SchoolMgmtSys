export const STUDENT_BULK_CSV_COLUMNS = [
  'first_name',
  'last_name',
  'date_of_birth',
  'gender',
  'phone',
  'blood_group',
  'address',
  'state',
  'city',
  'state_id',
  'city_id',
  'locality',
  'locality_id',
  'pincode',
  'parent_name',
  'parent_email',
  'parent_phone',
  'whatsapp_phone',
  'parent_relationship',
];

export const REQUIRED_STUDENT_CSV_COLUMNS = [
  'first_name',
  'last_name',
  'date_of_birth',
  'gender',
  'address',
  'state',
  'city',
  'pincode',
  'parent_name',
  'parent_email',
  'parent_phone',
  'parent_relationship',
];

export const MAX_STUDENT_BULK_ROWS = 100;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[0-9()\-\s]{7,20}$/;
const VALID_GENDERS = new Set(['male', 'female', 'other']);
const VALID_RELATIONSHIPS = new Set(['father', 'mother', 'guardian', 'other']);

function splitCsvRecords(text) {
  const records = [];
  let record = [];
  let field = '';
  let quoted = false;
  let quoteClosed = false;
  let lineNumber = 1;
  let recordLineNumber = 1;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
          quoteClosed = true;
        }
      } else {
        field += character;
        if (character === '\n' || (character === '\r' && text[index + 1] !== '\n')) {
          lineNumber += 1;
        }
      }
      continue;
    }

    if (character === '"') {
      if (field.trim()) throw new Error('CSV contains a quote in an unquoted field.');
      field = '';
      quoted = true;
    } else if (character === ',') {
      record.push(field);
      field = '';
      quoteClosed = false;
    } else if (character === '\n' || character === '\r') {
      record.push(field);
      records.push({ fields: record, lineNumber: recordLineNumber });
      record = [];
      field = '';
      quoteClosed = false;
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      lineNumber += 1;
      recordLineNumber = lineNumber;
    } else if (quoteClosed) {
      if (!/\s/.test(character)) throw new Error('CSV contains data after a closing quote.');
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error('CSV contains an unclosed quoted field.');
  if (record.length || field.length) {
    record.push(field);
    records.push({ fields: record, lineNumber: recordLineNumber });
  }
  return records;
}

export function parseStudentCsv(input) {
  if (typeof input !== 'string' || !input.trim()) {
    throw new Error('Choose a CSV file that contains a header and student rows.');
  }

  const records = splitCsvRecords(input.replace(/^\uFEFF/, ''));
  const nonEmptyRecords = records.filter(record => record.fields.some(value => value.trim()));
  if (nonEmptyRecords.length < 2) {
    throw new Error('The CSV must include a header row and at least one student.');
  }

  const headers = nonEmptyRecords[0].fields.map(header => header.trim().toLowerCase());
  if (headers.some(header => !header)) throw new Error('CSV headers cannot be blank.');
  if (new Set(headers).size !== headers.length) throw new Error('CSV contains duplicate column headers.');

  const unknownHeaders = headers.filter(header => !STUDENT_BULK_CSV_COLUMNS.includes(header));

  const rows = nonEmptyRecords.slice(1).map(record => {
    const overflowValues = record.fields.slice(headers.length).filter(value => value.trim());
    const row = Object.fromEntries(
      STUDENT_BULK_CSV_COLUMNS.map(column => {
        const index = headers.indexOf(column);
        return [column, index >= 0 ? (record.fields[index] || '').trim() : ''];
      })
    );
    Object.defineProperty(row, 'csvRowNumber', { value: record.lineNumber });
    Object.defineProperty(row, 'csvUnknownFields', {
      value: Object.fromEntries(
        unknownHeaders.map(header => [header, record.fields[headers.indexOf(header)] || ''])
      ),
    });
    Object.defineProperty(row, 'csvOverflowValues', { value: overflowValues });
    Object.defineProperty(row, 'csvErrors', {
      value: [
        ...unknownHeaders.map(column => ({ column, message: `Unknown CSV column '${column}'.` })),
        ...(overflowValues.length
          ? [{ column: 'unmapped_values', message: 'This row has more values than the CSV header.' }]
          : []),
      ],
    });
    return row;
  });

  if (rows.length > MAX_STUDENT_BULK_ROWS) {
    throw new Error(`A bulk upload can contain at most ${MAX_STUDENT_BULK_ROWS} students.`);
  }
  return rows;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function getAge(dateOfBirth, today = new Date()) {
  const birthDate = new Date(`${dateOfBirth}T00:00:00.000Z`);
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear();
  if (
    today.getUTCMonth() < birthDate.getUTCMonth()
    || (today.getUTCMonth() === birthDate.getUTCMonth() && today.getUTCDate() < birthDate.getUTCDate())
  ) age -= 1;
  return age;
}

export function validateStudentCsvRow(row, { today = new Date(), classMinAge, classMaxAge } = {}) {
  const errors = [...(row.csvErrors || [])];
  const addError = (column, message) => errors.push({ column, message });
  const value = column => String(row[column] || '').trim();

  for (const column of REQUIRED_STUDENT_CSV_COLUMNS) {
    if (!value(column)) addError(column, `${column} is required.`);
  }

  if (value('first_name').length > 100) addError('first_name', 'First name cannot exceed 100 characters.');
  if (value('last_name').length > 100) addError('last_name', 'Last name cannot exceed 100 characters.');
  if (value('date_of_birth') && !isValidDate(value('date_of_birth'))) {
    addError('date_of_birth', 'Use a valid date in YYYY-MM-DD format.');
  } else if (value('date_of_birth')) {
    const age = getAge(value('date_of_birth'), today);
    if (age < 3 || age > 16) addError('date_of_birth', 'Student age must be between 3 and 16 years.');
    if (
      classMinAge != null
      && classMaxAge != null
      && (age < Number(classMinAge) || age > Number(classMaxAge))
    ) {
      addError('date_of_birth', `Student age must be between ${classMinAge} and ${classMaxAge} for the selected class.`);
    }
  }

  if (value('gender') && !VALID_GENDERS.has(value('gender').toLowerCase())) {
    addError('gender', 'Use male, female, or other.');
  }
  if (value('phone').length > 20) addError('phone', 'Phone cannot exceed 20 characters.');
  if (value('blood_group').length > 5) addError('blood_group', 'Blood group cannot exceed 5 characters.');
  if (value('state').length > 100) addError('state', 'State cannot exceed 100 characters.');
  if (value('city').length > 100) addError('city', 'City cannot exceed 100 characters.');
  if (value('locality').length > 150) addError('locality', 'Locality cannot exceed 150 characters.');
  if (value('pincode') && !/^[1-9]\d{5}$/.test(value('pincode'))) {
    addError('pincode', 'Use a valid 6-digit Indian PIN code.');
  }

  if (value('parent_name').length > 150) addError('parent_name', 'Parent or guardian name cannot exceed 150 characters.');
  if (value('parent_email') && (!EMAIL_REGEX.test(value('parent_email')) || value('parent_email').length > 150)) {
    addError('parent_email', 'Enter a valid email address (maximum 150 characters).');
  }
  if (value('parent_phone').length > 20) addError('parent_phone', 'Parent phone cannot exceed 20 characters.');
  if (value('whatsapp_phone') && !PHONE_REGEX.test(value('whatsapp_phone'))) {
    addError('whatsapp_phone', 'Enter a valid phone number (7–20 characters).');
  }
  if (value('parent_relationship') && !VALID_RELATIONSHIPS.has(value('parent_relationship').toLowerCase())) {
    addError('parent_relationship', 'Use father, mother, guardian, or other.');
  }

  return errors;
}

export function buildFailedStudentCsv(failedResults, students) {
  const studentByRow = new Map(students.map(student => [student.csvRowNumber, student]));
  const unknownHeaders = [...new Set(
    students.flatMap(student => Object.keys(student.csvUnknownFields || {}))
  )];
  const headers = [
    'csv_row_number',
    ...STUDENT_BULK_CSV_COLUMNS,
    ...unknownHeaders,
    'unmapped_values',
    'failed_columns',
    'error_details',
  ];
  const escape = value => {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const lines = [headers.map(escape).join(',')];

  for (const result of failedResults) {
    const student = studentByRow.get(result.rowNumber) || {};
    const errors = result.errors || [];
    const values = [
      result.rowNumber,
      ...STUDENT_BULK_CSV_COLUMNS.map(column => student[column] || ''),
      ...unknownHeaders.map(column => student.csvUnknownFields?.[column] || ''),
      (student.csvOverflowValues || []).join('; '),
      [...new Set(errors.map(error => error.column))].join('; '),
      errors.map(error => `${error.column}: ${error.message}`).join('; '),
    ];
    lines.push(values.map(escape).join(','));
  }

  return `${lines.join('\r\n')}\r\n`;
}
