const { z } = require('zod');
const { indianMobileSchema } = require('../auth/auth.validator');

const bankSubSchema = z
  .object({
    accountHolderName: z.string().trim().max(200).optional().nullable(),
    accountNumber: z.string().trim().min(6).max(30).optional().nullable().or(z.literal('')),
    bankName: z.string().trim().max(150).optional().nullable(),
    branchName: z.string().trim().max(150).optional().nullable(),
    ifscCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid 11-character IFSC code.')
      .optional()
      .nullable()
      .or(z.literal('')),
    accountType: z.enum(['Savings', 'Current', 'Other']).optional().nullable(),
  })
  .optional()
  .nullable();

const addressSubSchema = z
  .object({
    state: z.string().trim().max(50).optional().nullable(),
    city: z.string().trim().max(50).optional().nullable(),
    address: z.string().trim().max(500).optional().nullable(),
    pincode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'PIN code must be 6 digits.')
      .optional()
      .nullable()
      .or(z.literal('')),
  })
  .optional()
  .nullable();

const upsertNomineeSchema = z.object({
  nomineeName: z.string().trim().min(2, 'Nominee name is required.').max(200),
  relationship: z
    .enum(['Spouse'], {
      errorMap: () => ({ message: 'Only Spouse can be registered as a nominee.' }),
    })
    .optional()
    .default('Spouse'),
  mobileNumber: indianMobileSchema,
  email: z.string().trim().email('Enter a valid email address.').max(150).optional().nullable().or(z.literal('')),
  dob: z.string().trim().optional().nullable(),
  gender: z.enum(['Male', 'Female', 'Other']).optional().nullable(),
  aadhaar: z
    .string()
    .trim()
    .regex(/^\d{12}$/, 'Aadhaar number must be exactly 12 digits.')
    .optional()
    .nullable()
    .or(z.literal('')),
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'Enter a valid 10-character PAN number.')
    .optional()
    .nullable()
    .or(z.literal('')),
  bank: bankSubSchema,
  address: addressSubSchema,
});

const transferNomineeSchema = z.object({
  deathDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Death date must be in YYYY-MM-DD format.'),
  remarks: z.string().trim().max(1000).optional().nullable(),
});

module.exports = {
  upsertNomineeSchema,
  transferNomineeSchema,
};
