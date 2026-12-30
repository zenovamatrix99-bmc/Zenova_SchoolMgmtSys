import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFailedStudentCsv,
  parseStudentCsv,
  validateStudentCsvRow,
} from '../src/utils/studentBulkCsv.js';

const headers = 'first_name,last_name,date_of_birth,gender,address,state,city,pincode,parent_name,parent_email,parent_phone,parent_relationship';

test('parses CSV fields with commas, escaped quotes, and embedded newlines', () => {
  const rows = parseStudentCsv(
    `${headers}\r\n"Asha, Jr.","O""Neil",2015-03-10,female,"12 Main St\nApartment 2",Karnataka,Bengaluru,560001,"Parent, One",parent@example.com,9876543210,mother`
  );
  assert.equal(rows[0].first_name, 'Asha, Jr.');
  assert.equal(rows[0].last_name, 'O"Neil');
  assert.equal(rows[0].address, '12 Main St\nApartment 2');
});

test('reports missing and unknown columns on individual rows and rejects malformed quoting', () => {
  const [missingColumnsRow] = parseStudentCsv('first_name,last_name\nAsha,Devi');
  assert.ok(validateStudentCsvRow(missingColumnsRow).some(error => error.column === 'date_of_birth'));
  const [unknownColumnRow] = parseStudentCsv(`${headers},unknown\nAsha,Devi,2015-03-10,female,road,Karnataka,Bengaluru,560001,Parent,parent@example.com,9876543210,mother,value`);
  assert.deepEqual(unknownColumnRow.csvErrors, [{ column: 'unknown', message: "Unknown CSV column 'unknown'." }]);
  assert.deepEqual(validateStudentCsvRow(unknownColumnRow).map(error => error.column), ['unknown']);
  assert.throws(() => parseStudentCsv(`${headers}\n"Asha,Devi,2015-03-10,female,road,Karnataka,Bengaluru,560001,Parent,parent@example.com,9876543210,mother`), /unclosed quoted field/);
  assert.throws(() => parseStudentCsv(`${headers}\n"Asha"x,Devi,2015-03-10,female,road,Karnataka,Bengaluru,560001,Parent,parent@example.com,9876543210,mother`), /data after a closing quote/);
});

test('reports extra values for only the affected CSV row', () => {
  const rows = parseStudentCsv(`${headers}\nAsha,Devi,2015-03-10,female,road,Karnataka,Bengaluru,560001,Parent,parent@example.com,9876543210,mother,extra\nBala,Devi,2015-03-10,female,road,Karnataka,Bengaluru,560001,Parent,parent@example.com,9876543210,mother`);
  assert.equal(rows[0].csvErrors[0].column, 'unmapped_values');
  assert.deepEqual(rows[0].csvOverflowValues, ['extra']);
  assert.equal(rows[1].csvErrors.length, 0);
});

test('preserves physical CSV row numbers when blank lines are skipped', () => {
  const rows = parseStudentCsv(`${headers}\n\nAsha,Devi,2015-03-10,female,road,Karnataka,Bengaluru,560001,Parent,parent@example.com,9876543210,mother`);
  assert.equal(rows[0].csvRowNumber, 3);
});

test('validates a row across columns and returns every local validation issue', () => {
  const [student] = parseStudentCsv(`${headers}\nAsha,Devi,2015-03-10,unknown,road,Karnataka,Bengaluru,123,Parent,bad-email,9876543210,mother`);
  const errors = validateStudentCsvRow(student, { today: new Date('2026-12-25T00:00:00Z') });
  assert.deepEqual(errors.map(error => error.column), ['gender', 'pincode', 'parent_email']);
});

test('failed-record CSV includes source values, row, columns and reasons safely', () => {
  const [student] = parseStudentCsv(`${headers}\n"=HYPERLINK(""https://bad.example"")",Devi,2015-03-10,female,road,Karnataka,Bengaluru,123,Parent,parent@example.com,9876543210,mother`);
  const csv = buildFailedStudentCsv([{
    rowNumber: student.csvRowNumber,
    errors: [{ column: 'pincode', message: 'Use a valid 6-digit Indian PIN code.' }],
  }], [student]);
  assert.match(csv, /csv_row_number/);
  assert.match(csv, /failed_columns/);
  assert.match(csv, /error_details/);
  assert.match(csv, /"'=HYPERLINK/);
  assert.match(csv, /"pincode: Use a valid 6-digit Indian PIN code\."/);
});
