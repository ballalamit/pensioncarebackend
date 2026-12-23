class MockSmsProvider {
  constructor() {
    this.name = 'mock';
  }

  async sendOtpSms({ mobileNumber, message }) {
    if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
      console.info(`[SMS Mock] Recipient=91${mobileNumber} (delivery skipped in mock/test-safe mode)`);
    }
    return {
      provider: this.name,
      delivered: true,
      recipient: `91${mobileNumber}`,
      previewLength: String(message || '').length,
    };
  }
}

module.exports = MockSmsProvider;
