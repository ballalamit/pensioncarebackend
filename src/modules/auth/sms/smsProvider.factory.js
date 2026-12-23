const env = require('../../../config/env');
const MockSmsProvider = require('./mockSms.provider');
const TatatelSmsProvider = require('./tatatelSms.provider');

function formatOtpMessage(otp, expirySeconds = env.auth.otpExpirySeconds) {
  const minutes = Math.max(1, Math.round(expirySeconds / 60));
  const template =
    env.sms.otpTemplateText ||
    'Your OTP for login is {otp}. Please do not share this code with anyone. It is valid for {minutes} minutes. MMRDA';
  return template.replace(/\{otp\}/g, String(otp)).replace(/\{minutes\}/g, String(minutes));
}

function getSmsProvider() {
  if (env.nodeEnv === 'test') {
    return new MockSmsProvider();
  }

  const configured = String(env.sms.provider || 'mock').toLowerCase();
  if (configured === 'mock') {
    return new MockSmsProvider();
  }

  if (env.auth.testMode && !env.sms.sendInTestMode) {
    return new MockSmsProvider();
  }

  if (configured === 'tatatel') {
    return new TatatelSmsProvider();
  }

  throw new Error(`Unsupported SMS provider: ${configured}`);
}

module.exports = {
  getSmsProvider,
  formatOtpMessage,
};
