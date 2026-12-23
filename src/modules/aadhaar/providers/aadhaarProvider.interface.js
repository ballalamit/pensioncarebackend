/**
 * Aadhaar QR + Face Verification Provider Contract.
 * Implement these methods when integrating the live UIDAI / ASA / vendor API.
 */
class AadhaarProviderInterface {
  constructor(name) {
    this.name = name;
  }

  // eslint-disable-next-line no-unused-vars
  async generateQrSession({ applicationId, employeeId, aadhaarNumber, expirySeconds }) {
    throw new Error('generateQrSession() must be implemented by provider.');
  }

  // eslint-disable-next-line no-unused-vars
  async checkStatus({ transactionId, currentRecord }) {
    throw new Error('checkStatus() must be implemented by provider.');
  }

  // eslint-disable-next-line no-unused-vars
  verifyWebhookSignature(headers, rawBody) {
    return true;
  }

  // eslint-disable-next-line no-unused-vars
  parseWebhookPayload(body) {
    throw new Error('parseWebhookPayload() must be implemented by provider.');
  }
}

module.exports = AadhaarProviderInterface;
