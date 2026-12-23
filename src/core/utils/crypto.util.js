const crypto = require('crypto');
const env = require('../../config/env');

function getKeyBuffer() {
  const raw = env.crypto.dataEncryptionKey || '';
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw).digest();
}

function encryptText(plainText) {
  if (plainText === null || plainText === undefined || plainText === '') return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKeyBuffer(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptText(cipherText) {
  if (!cipherText) return null;
  const parts = String(cipherText).split(':');
  if (parts.length !== 3) {
    // Graceful fallback for legacy plain or differently encrypted seed records
    return String(cipherText);
  }
  try {
    const [ivHex, tagHex, encHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getKeyBuffer(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

function maskAadhaar(aadhaar) {
  if (!aadhaar) return '';
  const digits = String(aadhaar).replace(/\D/g, '');
  if (digits.length < 4) return 'XXXX XXXX XXXX';
  return `XXXX XXXX ${digits.slice(-4)}`;
}

function maskMobile(mobile) {
  if (!mobile) return '';
  const digits = String(mobile).replace(/\D/g, '');
  if (digits.length < 4) return digits;
  return `XXXXXX${digits.slice(-4)}`;
}

function maskAccountNumber(accountNumber) {
  if (!accountNumber) return '';
  const str = String(accountNumber).trim();
  if (str.length <= 4) return str;
  return `${'*'.repeat(str.length - 4)}${str.slice(-4)}`;
}

function maskPan(pan) {
  if (!pan) return '';
  const clean = String(pan).trim().toUpperCase();
  if (clean.length < 4) return clean;
  return `${clean.slice(0, 2)}XXXXX${clean.slice(-3)}`;
}

function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token) {
  if (!token) return '';
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function generateOtpCode(length = 6) {
  const max = 10 ** length;
  const min = 10 ** (length - 1);
  return String(crypto.randomInt(min, max));
}

module.exports = {
  encryptText,
  decryptText,
  maskAadhaar,
  maskMobile,
  maskAccountNumber,
  maskPan,
  generateSessionToken,
  hashToken,
  generateOtpCode,
};
