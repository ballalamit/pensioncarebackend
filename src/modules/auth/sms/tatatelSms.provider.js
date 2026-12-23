const AppError = require('../../../core/errors/AppError');
const env = require('../../../config/env');

class TatatelSmsProvider {
  constructor(config = env.sms.tatatel, overrideRecipient = env.sms.overrideRecipient) {
    this.name = 'tatatel';
    this.config = config;
    this.overrideRecipient = overrideRecipient || '';
  }

  async sendOtpSms({ mobileNumber, message }) {
    if (!this.config.url || !this.config.user || !this.config.password || !this.config.peId || !this.config.templateId) {
      throw new AppError(
        'Tata SMS gateway is not configured completely.',
        500,
        'SMS_CONFIG_ERROR'
      );
    }

    const effectiveMobile =
      env.nodeEnv !== 'production' && this.overrideRecipient
        ? this.overrideRecipient
        : mobileNumber;
    const cleanMobile = String(effectiveMobile).replace(/\D/g, '').slice(-10);
    const params = new URLSearchParams({
      recipient: `91${cleanMobile}`,
      dr: 'false',
      msg: message,
      user: this.config.user,
      pswd: this.config.password,
      sender: this.config.sender || 'MMRDA',
      PE_ID: this.config.peId,
      Template_ID: this.config.templateId,
    });

    const targetUrl = `${this.config.url}?${params.toString()}`;

    let response;
    try {
      response = await fetch(targetUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(10000),
      });
    } catch (err) {
      throw new AppError(
        `Unable to reach SMS gateway: ${err.message}`,
        502,
        'SMS_GATEWAY_UNREACHABLE'
      );
    }

    const bodyText = await response.text();
    let parsed = null;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      // Gateway may return plain text acknowledgement
    }

    const isExplicitError =
      !response.ok ||
      (parsed && (parsed.status === 'error' || parsed.status === 'failed' || parsed.errorCode)) ||
      (!parsed && /\b(error|failed|invalid|unauthorized)\b/i.test(bodyText));

    if (isExplicitError) {
      throw new AppError(
        'SMS gateway rejected OTP delivery request.',
        502,
        'SMS_DELIVERY_FAILED'
      );
    }

    return {
      provider: this.name,
      delivered: true,
      recipient: `91${cleanMobile}`,
      gatewayResponse: parsed || bodyText.slice(0, 200),
    };
  }
}

module.exports = TatatelSmsProvider;
