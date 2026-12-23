const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const toBool = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).toLowerCase() === 'true' || String(value) === '1';
};

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: toInt(process.env.PORT, 5000),
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  corsOrigin: process.env.CORS_ORIGIN || '*',

  db: {
    server: process.env.DB_SERVER || 'localhost',
    port: toInt(process.env.DB_PORT, 1433),
    database: process.env.DB_DATABASE || 'MMRDA_Life_Certificate',
    user: process.env.DB_USER || 'sa',
    password: process.env.DB_PASSWORD || '',
    encrypt: toBool(process.env.DB_ENCRYPT, false),
    trustServerCertificate: toBool(process.env.DB_TRUST_SERVER_CERTIFICATE, true),
    poolMax: toInt(process.env.DB_POOL_MAX, 10),
    poolMin: toInt(process.env.DB_POOL_MIN, 0),
    requestTimeout: toInt(process.env.DB_REQUEST_TIMEOUT, 30000),
  },

  auth: {
    sessionTokenTtlHours: toInt(process.env.SESSION_TOKEN_TTL_HOURS, 24),
    otpExpirySeconds: toInt(process.env.OTP_EXPIRY_SECONDS, 120),
    otpResendCooldownSeconds: toInt(process.env.OTP_RESEND_COOLDOWN_SECONDS, 30),
    otpMaxAttempts: toInt(process.env.OTP_MAX_ATTEMPTS, 5),
    otpHourlyLimit: toInt(process.env.OTP_HOURLY_LIMIT, 10),
    testMode: toBool(process.env.TEST_MODE, false),
    testOtp: process.env.TEST_OTP || '123456',
  },

  crypto: {
    dataEncryptionKey:
      process.env.DATA_ENCRYPTION_KEY ||
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  },

  window: {
    startMonth: toInt(process.env.VERIFICATION_WINDOW_START_MONTH, 11),
    startDay: toInt(process.env.VERIFICATION_WINDOW_START_DAY, 1),
    endMonth: toInt(process.env.VERIFICATION_WINDOW_END_MONTH, 11),
    endDay: toInt(process.env.VERIFICATION_WINDOW_END_DAY, 30),
    forceOpen: toBool(process.env.FORCE_WINDOW_OPEN, false),
    remarriageExemptAge: toInt(process.env.REMARRIAGE_EXEMPT_AGE, 60),
  },

  aadhaar: {
    provider: (process.env.AADHAAR_PROVIDER || 'mock').toLowerCase(),
    qrExpirySeconds: toInt(process.env.AADHAAR_QR_EXPIRY_SECONDS, 300),
    baseUrl: process.env.AADHAAR_PROVIDER_BASE_URL || '',
    apiKey: process.env.AADHAAR_PROVIDER_API_KEY || '',
    webhookSecret: process.env.AADHAAR_WEBHOOK_SECRET || '',
  },

  sms: {
    provider: (process.env.SMS_PROVIDER || 'mock').toLowerCase(),
    sendInTestMode: toBool(process.env.SMS_SEND_IN_TEST_MODE, false),
    overrideRecipient: (process.env.SMS_OVERRIDE_RECIPIENT || '').trim(),
    otpTemplateText:
      process.env.SMS_OTP_TEMPLATE_TEXT ||
      'Your OTP for login is {otp}. Please do not share this code with anyone. It is valid for {minutes} minutes. MMRDA',
    tatatel: {
      url:
        process.env.SMS_TATATEL_URL ||
        'https://smsgw.tatatel.co.in:9095/campaignService/campaigns/qs',
      user: process.env.SMS_TATATEL_USER || '',
      password: process.env.SMS_TATATEL_PASSWORD || '',
      sender: process.env.SMS_TATATEL_SENDER || 'MMRDA',
      peId: process.env.SMS_TATATEL_PE_ID || '',
      templateId: process.env.SMS_TATATEL_TEMPLATE_ID || '',
    },
  },

  support: {
    phone: process.env.SUPPORT_PHONE || '1800-123-4567',
    email: process.env.SUPPORT_EMAIL || 'support@mmrda.gov.in',
  },

  validateProductionConfig() {
    if (this.nodeEnv !== 'production') return;
    const defaultKey = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    if (!this.crypto.dataEncryptionKey || this.crypto.dataEncryptionKey === defaultKey) {
      throw new Error('Production startup blocked: DATA_ENCRYPTION_KEY must be set to a unique secret.');
    }
    if (this.auth.testMode) {
      throw new Error('Production startup blocked: TEST_MODE must be false in production.');
    }
    if (this.aadhaar.provider === 'mock') {
      throw new Error('Production startup blocked: AADHAAR_PROVIDER cannot be "mock" in production.');
    }
    if (this.sms.provider === 'mock') {
      throw new Error('Production startup blocked: SMS_PROVIDER cannot be "mock" in production.');
    }
    if (this.sms.overrideRecipient) {
      throw new Error('Production startup blocked: SMS_OVERRIDE_RECIPIENT must be empty in production.');
    }
    if (
      this.sms.provider === 'tatatel' &&
      (!this.sms.tatatel.user || !this.sms.tatatel.password || !this.sms.tatatel.peId || !this.sms.tatatel.templateId)
    ) {
      throw new Error('Production startup blocked: Tata SMS gateway credentials and DLT IDs are required.');
    }
    if (!this.db.password) {
      throw new Error('Production startup blocked: DB_PASSWORD must be configured.');
    }
  },
};

module.exports = env;
