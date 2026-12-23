const { z } = require('zod');

const generateQrSchema = z.object({
  applicationId: z.string().trim().min(1, 'Application ID is required.'),
});

const regenerateQrSchema = z.object({
  applicationId: z.string().trim().min(1, 'Application ID is required.'),
  previousTransactionId: z.string().trim().optional().nullable(),
});

const callbackSchema = z.object({
  transactionId: z.string().trim().min(1, 'Transaction ID is required.'),
  status: z.enum(['PENDING', 'PROCESSING', 'VERIFIED', 'FAILED', 'EXPIRED']),
  failureReason: z.string().trim().optional().nullable(),
  verifiedAt: z.string().trim().optional().nullable(),
});

module.exports = {
  generateQrSchema,
  regenerateQrSchema,
  callbackSchema,
};
