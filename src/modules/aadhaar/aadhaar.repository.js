const { query, withTransaction } = require('../../config/db');

async function getApplicationByApplicationId(applicationId) {
  const result = await query(
    `SELECT TOP 1 Id, APPLICATION_ID, employee_id, application_status, aadhaar_verification_status
     FROM dbo.applications
     WHERE APPLICATION_ID = @ApplicationId`,
    { ApplicationId: applicationId }
  );
  return (result.recordset && result.recordset[0]) || null;
}

async function expireOpenQrSessions(applicationId) {
  await query(
    `UPDATE dbo.aadhaar_verifications
     SET verification_status = 'EXPIRED'
     WHERE application_id = @ApplicationId
       AND verification_status IN ('QR_GENERATED', 'PENDING', 'PROCESSING')`,
    { ApplicationId: applicationId }
  );
}

async function createVerificationSession({
  applicationId,
  transactionId,
  qrPayload,
  expiresAt,
  providerName,
}) {
  const result = await query(
    `INSERT INTO dbo.aadhaar_verifications
        (application_id, provider_transaction_id, verification_status, verification_date, qr_payload, expires_at, created_at, provider_name)
     OUTPUT INSERTED.verification_id
     VALUES
        (@ApplicationId, @TxnId, 'PENDING', NULL, @QrPayload, @ExpiresAt, SYSDATETIME(), @ProviderName)`,
    {
      ApplicationId: applicationId,
      TxnId: transactionId,
      QrPayload: qrPayload,
      ExpiresAt: expiresAt,
      ProviderName: providerName,
    }
  );

  await query(
    `UPDATE dbo.applications
     SET
        aadhaar_verification_status = 'PENDING',
        aadhaar_transaction_id = @TxnId,
        current_stage = CASE WHEN application_status = 'DRAFT' THEN 'AADHAAR_PENDING' ELSE current_stage END,
        updated_at = SYSDATETIME()
     WHERE APPLICATION_ID = @ApplicationId`,
    { ApplicationId: applicationId, TxnId: transactionId }
  );

  return result.recordset[0].verification_id;
}

async function getVerificationByTransactionId(transactionId) {
  const result = await query(
    `SELECT TOP 1
        V.verification_id,
        V.application_id,
        V.provider_transaction_id,
        V.verification_status,
        V.verification_date,
        V.failure_reason,
        V.qr_payload,
        V.expires_at,
        V.created_at,
        V.provider_name,
        A.employee_id,
        A.application_status,
        E.Id AS EmpNumericId,
        E.UserID AS EmpUserId
     FROM dbo.aadhaar_verifications AS V
     INNER JOIN dbo.applications AS A
        ON A.APPLICATION_ID = V.application_id
     INNER JOIN dbo.employees AS E
        ON E.employee_Id = A.employee_id
     WHERE V.provider_transaction_id = @TxnId
     ORDER BY V.verification_id DESC`,
    { TxnId: transactionId }
  );
  return (result.recordset && result.recordset[0]) || null;
}

async function updateVerificationStatus({
  transactionId,
  applicationId,
  status,
  failureReason = null,
  verifiedAt = null,
}) {
  return withTransaction(async (tx) => {
    await tx.query(
      `UPDATE dbo.aadhaar_verifications
       SET
          verification_status = @Status,
          verification_date = CASE WHEN @Status = 'VERIFIED' THEN COALESCE(@VerifiedAt, SYSDATETIME()) ELSE verification_date END,
          failure_reason = @FailureReason
       WHERE provider_transaction_id = @TxnId`,
      {
        TxnId: transactionId,
        Status: status,
        VerifiedAt: verifiedAt || null,
        FailureReason: failureReason || null,
      }
    );

    if (status === 'VERIFIED') {
      await tx.query(
        `UPDATE dbo.applications
         SET
            aadhaar_verification_status = 'VERIFIED',
            verification_date = CAST(COALESCE(@VerifiedAt, SYSDATETIME()) AS DATE),
            aadhaar_verified_at = COALESCE(@VerifiedAt, SYSDATETIME()),
            aadhaar_unverified_reason = NULL,
            aadhaar_transaction_id = @TxnId,
            current_stage = 'AADHAAR_VERIFIED',
            application_status = CASE WHEN application_status IN ('DRAFT', 'AADHAAR_PENDING', 'AADHAAR_FAILED') THEN 'AADHAAR_VERIFIED' ELSE application_status END,
            updated_at = SYSDATETIME()
         WHERE APPLICATION_ID = @ApplicationId`,
        {
          ApplicationId: applicationId,
          TxnId: transactionId,
          VerifiedAt: verifiedAt || null,
        }
      );
    } else if (status === 'FAILED') {
      await tx.query(
        `UPDATE dbo.applications
         SET
            aadhaar_verification_status = 'FAILED',
            aadhaar_unverified_reason = @FailureReason,
            current_stage = 'AADHAAR_FAILED',
            updated_at = SYSDATETIME()
         WHERE APPLICATION_ID = @ApplicationId`,
        {
          ApplicationId: applicationId,
          FailureReason: failureReason || 'Aadhaar verification failed.',
        }
      );
    } else if (status === 'PROCESSING' || status === 'EXPIRED') {
      await tx.query(
        `UPDATE dbo.applications
         SET
            aadhaar_verification_status = @Status,
            updated_at = SYSDATETIME()
         WHERE APPLICATION_ID = @ApplicationId`,
        { ApplicationId: applicationId, Status: status }
      );
    }
  });
}

module.exports = {
  getApplicationByApplicationId,
  expireOpenQrSessions,
  createVerificationSession,
  getVerificationByTransactionId,
  updateVerificationStatus,
};
