const test = require('node:test');
const assert = require('node:assert/strict');
const { upsertNomineeSchema } = require('../src/modules/nominees/nominees.validator');
const { checkNomineeEligibility } = require('../src/modules/nominees/nominees.service');

test('upsertNomineeSchema allows only Spouse relationship', () => {
  const valid = upsertNomineeSchema.safeParse({
    nomineeName: 'Sunita Deshmukh',
    relationship: 'Spouse',
    mobileNumber: '9876543210',
  });
  assert.equal(valid.success, true);

  const rejected = upsertNomineeSchema.safeParse({
    nomineeName: 'Rahul Deshmukh',
    relationship: 'Son',
    mobileNumber: '9876543210',
  });
  assert.equal(rejected.success, false);
});

test('checkNomineeEligibility blocks marriage at or after age 60', () => {
  // Under 60 without flag -> eligible
  assert.equal(
    checkNomineeEligibility({
      dob: '1970-01-01',
      isMarriedAfter60: false,
      marriageDate: null,
      hasRemarriageDeclaration: false,
    }).eligible,
    true
  );

  // Explicit isMarriedAfter60 flag -> blocked
  assert.equal(
    checkNomineeEligibility({
      dob: '1962-01-01',
      isMarriedAfter60: true,
      marriageDate: '2024-05-01',
      hasRemarriageDeclaration: false,
    }).eligible,
    false
  );

  // Age >= 60 AND remarried -> blocked
  assert.equal(
    checkNomineeEligibility({
      dob: '1960-01-01',
      isMarriedAfter60: false,
      marriageDate: null,
      hasRemarriageDeclaration: true,
    }).eligible,
    false
  );

  // Age >= 60 without marriage/remarriage -> still eligible
  assert.equal(
    checkNomineeEligibility({
      dob: '1960-01-01',
      isMarriedAfter60: false,
      marriageDate: null,
      hasRemarriageDeclaration: false,
    }).eligible,
    true
  );
});
