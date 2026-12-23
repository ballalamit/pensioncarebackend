const crypto = require('crypto');
const AadhaarProviderInterface = require('./aadhaarProvider.interface');

/**
 * Sandbox / Mock Aadhaar QR + Face Auth Provider.
 * Replace or extend via aadhaarProvider.factory.js once vendor API spec is ready.
 */
class MockAadhaarProvider extends AadhaarProviderInterface {
  constructor() {
    super('mock');
  }

  async generateQrSession({ applicationId, employeeId, expirySeconds = 300 }) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + expirySeconds * 1000);
    const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
    const transactionId = `AAD-${now.getUTCFullYear()}-${rand}`;
    const payloadObj = {
      txnId: transactionId,
      appId: applicationId,
      empId: employeeId,
      ts: now.toISOString(),
      exp: expiresAt.toISOString(),
      intent: 'MMRDA_LIFE_CERT_FACE_AUTH',
    };

    return {
      transactionId,
      qrPayload: Buffer.from(JSON.stringify(payloadObj)).toString('base64'),
      generatedAt: now,
      expiresAt,
    };
  }

  async checkStatus({ transactionId, currentRecord, simulateStatus = null }) {
    if (simulateStatus) {
      const normalized = String(simulateStatus).toUpperCase();
      if (normalized === 'VERIFIED') {
        return {
          status: 'VERIFIED',
          verifiedAt: new Date(),
          message: 'Aadhaar face verification successful.',
        };
      }
      if (normalized === 'FAILED') {
        return {
          status: 'FAILED',
          failureReason: 'Face match failed or cancelled in Aadhaar app.',
          message: 'Aadhaar verification failed. Please regenerate QR and retry.',
        };
      }
    }

    if (currentRecord && currentRecord.verification_status === 'VERIFIED') {
      return {
        status: 'VERIFIED',
        verifiedAt: currentRecord.verification_date || new Date(),
        message: 'Aadhaar verification successful.',
      };
    }

    if (currentRecord && currentRecord.expires_at && new Date(currentRecord.expires_at) <= new Date()) {
      return {
        status: 'EXPIRED',
        message: 'QR session has expired. Please generate a new QR code.',
      };
    }

    // Without external callback or explicit simulate flag, stay PENDING/PROCESSING until callback updates DB
    const current = (currentRecord && currentRecord.verification_status) || 'PENDING';
    if (current === 'PENDING') {
      return {
        status: 'PROCESSING',
        message: 'Waiting for user to complete Face Verification in Aadhaar app.',
      };
    }

    return {
      status: current,
      failureReason: (currentRecord && currentRecord.failure_reason) || null,
      message:
        current === 'FAILED'
          ? (currentRecord && currentRecord.failure_reason) || 'Aadhaar verification failed.'
          : 'Verification is being processed.',
    };
  }

  parseWebhookPayload(body) {
    return {
      transactionId: body.transactionId || body.provider_transaction_id,
      status: String(body.status || '').toUpperCase(),
      failureReason: body.failureReason || body.reason || null,
      verifiedAt: body.verifiedAt ? new Date(body.verifiedAt) : new Date(),
    };
  }
}

module.exports = MockAadhaarProvider;
