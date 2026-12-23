const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateVerificationWindow, calculateAge } = require('../src/core/utils/date.util');
const {
  encryptText,
  decryptText,
  maskAadhaar,
  maskAccountNumber,
  maskPan,
  maskMobile,
} = require('../src/core/utils/crypto.util');

test('Verification window is open between Nov 1 and Nov 30 IST', () => {
  const nov1 = new Date('2026-11-01T00:05:00+05:30');
  const nov30 = new Date('2026-11-30T23:50:00+05:30');
  const oct31 = new Date('2026-10-31T23:50:00+05:30');
  const dec1 = new Date('2026-12-01T00:05:00+05:30');

  assert.equal(evaluateVerificationWindow({ now: nov1 }).isOpen, true);
  assert.equal(evaluateVerificationWindow({ now: nov30 }).isOpen, true);
  assert.equal(evaluateVerificationWindow({ now: oct31 }).isOpen, false);
  assert.equal(evaluateVerificationWindow({ now: dec1 }).isOpen, false);
  assert.equal(evaluateVerificationWindow({ now: dec1, forceOpen: true }).isOpen, true);
});

test('calculateAge accurately calculates completed years in IST', () => {
  const asOf = new Date('2026-11-15T10:00:00+05:30');
  assert.equal(calculateAge('1966-11-15', asOf), 60);
  assert.equal(calculateAge('1966-11-16', asOf), 59);
});

test('AES-256-GCM encryption roundtrip and masking helpers work', () => {
  const secret = '123456789012';
  const encrypted = encryptText(secret);
  assert.ok(encrypted.includes(':'));
  assert.notEqual(encrypted, secret);
  assert.equal(decryptText(encrypted), secret);

  assert.equal(maskAadhaar('123456789012'), 'XXXX XXXX 9012');
  assert.equal(maskAccountNumber('123456789012'), '********9012');
  assert.equal(maskPan('ABCDE1234F'), 'ABXXXXX34F');
  assert.equal(maskMobile('9876543210'), 'XXXXXX3210');
});
