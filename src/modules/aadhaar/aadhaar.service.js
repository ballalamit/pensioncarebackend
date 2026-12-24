const env = require('../../config/env');
const AppError = require('../../core/errors/AppError');
const { getAadhaarProvider } = require('./providers/aadhaarProvider.factory');
const notificationsService = require('../notifications/notifications.service');
const applicationsRepository = require('../applications/applications.repository');
const aadhaarRepository = require('./aadhaar.repository');

async function generateQr(user, { applicationId }) {
  const application = await aadhaarRepository.getApplicationByApplicationId(applicationId);
  if (!application) {
    throw new AppError('Application not found.', 404, 'APPLICATION_NOT_FOUND');
  }
  if (application.employee_id !== user.employeeId) {
    throw new AppError('You cannot verify an application owned by another employee.', 403, 'FORBIDDEN');
  }
  if (['PENDING_APPROVAL', 'APPROVED'].includes(String(application.application_status || '').toUpperCase())) {
    throw new AppError(
      `Application is already ${application.application_status} and Aadhaar QR cannot be generated.`,
      409,
      'APPLICATION_LOCKED'
    );
  }
  if (application.aadhaar_verification_status === 'VERIFIED') {
    throw new AppError('Aadhaar is already verified for this application.', 409, 'ALREADY_VERIFIED');
  }

  await aadhaarRepository.expireOpenQrSessions(applicationId);

  const provider = getAadhaarProvider();
  const session = await provider.generateQrSession({
    applicationId,
    employeeId: user.employeeId,
    expirySeconds: env.aadhaar.qrExpirySeconds,
  });

  await aadhaarRepository.createVerificationSession({
    applicationId,
    transactionId: session.transactionId,
    qrPayload: session.qrPayload,
    expiresAt: session.expiresAt,
    providerName: provider.name,
  });

  return {
    transactionId: session.transactionId,
    qrPayload: session.qrPayload,
    generatedAt: session.generatedAt,
    expiresAt: session.expiresAt,
    applicationId,
    status: 'qrGenerated',
  };
}

function toFrontendStatus(dbStatus) {
  switch (String(dbStatus || '').toUpperCase()) {
    case 'QR_GENERATED':
      return 'qrGenerated';
    case 'PENDING':
      return 'pending';
    case 'PROCESSING':
      return 'processing';
    case 'VERIFIED':
      return 'verified';
    case 'FAILED':
      return 'failed';
    case 'EXPIRED':
      return 'expired';
    default:
      return 'pending';
  }
}

async function checkStatus(user, transactionId, { simulate = null } = {}) {
  const record = await aadhaarRepository.getVerificationByTransactionId(transactionId);
  if (!record) {
    throw new AppError('Aadhaar verification transaction not found.', 404, 'TXN_NOT_FOUND');
  }
  if (user.roleCode === 'USER' && record.employee_id !== user.employeeId) {
    throw new AppError('Forbidden.', 403, 'FORBIDDEN');
  }

  const provider = getAadhaarProvider(record.provider_name || env.aadhaar.provider);
  const simulateStatus = env.aadhaar.provider === 'mock' && env.nodeEnv !== 'production' ? simulate : null;
  const result = await provider.checkStatus({
    transactionId,
    currentRecord: record,
    simulateStatus,
  });

  if (result.status && result.status !== record.verification_status) {
    await aadhaarRepository.updateVerificationStatus({
      transactionId,
      applicationId: record.application_id,
      status: result.status,
      failureReason: result.failureReason || null,
      verifiedAt: result.verifiedAt || null,
    });

    if (result.status === 'VERIFIED' || result.status === 'FAILED') {
      await applicationsRepository.recordStatusHistory({
        applicationId: record.application_id,
        fromStatus: record.application_status,
        toStatus: result.status === 'VERIFIED' ? 'AADHAAR_VERIFIED' : 'AADHAAR_FAILED',
        stage: result.status === 'VERIFIED' ? 'AADHAAR_VERIFIED' : 'AADHAAR_FAILED',
        remarks: result.message || result.failureReason || null,
        changedById: record.EmpUserId || user.userId,
      });
      if (record.EmpUserId || user.userId) {
        await notificationsService.notify({
          recipientId: record.EmpUserId || user.userId,
          title:
            result.status === 'VERIFIED'
              ? 'Aadhaar Verification Completed'
              : 'Aadhaar Verification Failed',
          message:
            result.message ||
            (result.status === 'VERIFIED'
              ? `Aadhaar verification succeeded for ${record.application_id}.`
              : `Aadhaar verification failed for ${record.application_id}.`),
          type: 'AADHAAR',
          referenceId: record.application_id,
        });
      }
    }
  }

  return {
    transactionId,
    applicationId: record.application_id,
    status: toFrontendStatus(result.status),
    verifiedAt: result.verifiedAt || record.verification_date || null,
    message: result.message || '',
  };
}

async function handleProviderCallback(headers, rawBody, body) {
  if (env.nodeEnv === 'production' && env.aadhaar.provider === 'mock') {
    throw new AppError('Mock Aadhaar callback is disabled in production.', 403, 'PROVIDER_DISABLED');
  }
  const provider = getAadhaarProvider();
  if (!provider.verifyWebhookSignature(headers, rawBody)) {
    throw new AppError('Invalid provider webhook signature.', 401, 'INVALID_SIGNATURE');
  }

  const parsed = provider.parseWebhookPayload(body);
  const record = await aadhaarRepository.getVerificationByTransactionId(parsed.transactionId);
  if (!record) {
    throw new AppError('Aadhaar verification transaction not found.', 404, 'TXN_NOT_FOUND');
  }

  await aadhaarRepository.updateVerificationStatus({
    transactionId: parsed.transactionId,
    applicationId: record.application_id,
    status: parsed.status,
    failureReason: parsed.failureReason,
    verifiedAt: parsed.verifiedAt,
  });

  if (parsed.status === 'VERIFIED' || parsed.status === 'FAILED') {
    await applicationsRepository.recordStatusHistory({
      applicationId: record.application_id,
      fromStatus: record.application_status,
      toStatus: parsed.status === 'VERIFIED' ? 'AADHAAR_VERIFIED' : 'AADHAAR_FAILED',
      stage: parsed.status === 'VERIFIED' ? 'AADHAAR_VERIFIED' : 'AADHAAR_FAILED',
      remarks: parsed.failureReason || 'Aadhaar callback update',
    });
    if (record.EmpUserId) {
      await notificationsService.notify({
        recipientId: record.EmpUserId,
        title:
          parsed.status === 'VERIFIED'
            ? 'Aadhaar Verification Completed'
            : 'Aadhaar Verification Failed',
        message:
          parsed.status === 'VERIFIED'
            ? `Aadhaar verification succeeded for ${record.application_id}.`
            : parsed.failureReason || `Aadhaar verification failed for ${record.application_id}.`,
        type: 'AADHAAR',
        referenceId: record.application_id,
      });
    }
  }

  return {
    transactionId: parsed.transactionId,
    applicationId: record.application_id,
    status: toFrontendStatus(parsed.status),
  };
}

module.exports = {
  generateQr,
  checkStatus,
  handleProviderCallback,
};
