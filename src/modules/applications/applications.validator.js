const { z } = require('zod');

const bankInputSchema = z.object({
  accountHolderName: z.string().trim().min(1).max(200),
  accountNumber: z.string().trim().regex(/^\d{6,18}$/, 'Account number must be 6 to 18 digits.'),
  confirmAccountNumber: z.string().trim().optional(),
  bankName: z.string().trim().min(1).max(150),
  branchName: z.string().trim().min(1).max(150),
  ifscCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code.'),
  accountType: z.enum(['Savings', 'Current', 'Other']).default('Savings'),
});

const employmentDetailsSchema = z.object({
  organizationName: z.string().trim().max(200).optional().nullable(),
  organizationAddress: z.string().trim().max(1000).optional().nullable(),
  appointmentDate: z.string().trim().optional().nullable(),
  salaryDetails: z.string().trim().max(1000).optional().nullable(),
});

const saveDraftSchema = z.object({
  bank: bankInputSchema.partial().optional(),
  employmentOption: z.enum(['yes', 'no']).optional().nullable(),
  employmentDetails: employmentDetailsSchema.optional().nullable(),
  remarriageOption: z.enum(['yes', 'no']).optional().nullable(),
  remarriageDate: z.string().trim().optional().nullable(),
  declarationAccepted: z.boolean().optional().default(false),
  place: z.string().trim().max(100).optional().nullable(),
  declarationDate: z.string().trim().optional().nullable(),
});

const saveAndProceedSchema = z
  .object({
    bank: bankInputSchema,
    employmentOption: z.enum(['yes', 'no']),
    employmentDetails: employmentDetailsSchema.optional().nullable(),
    remarriageOption: z.enum(['yes', 'no']).optional().nullable(),
    remarriageDate: z.string().trim().optional().nullable(),
    declarationAccepted: z.literal(true, {
      errorMap: () => ({ message: 'Please accept the life certificate declaration.' }),
    }),
    place: z.string().trim().min(1, 'Place is required.').max(100),
    declarationDate: z.string().trim().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (
      data.bank.confirmAccountNumber !== undefined &&
      data.bank.confirmAccountNumber !== data.bank.accountNumber
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['bank', 'confirmAccountNumber'],
        message: 'Account numbers do not match.',
      });
    }
    if (data.employmentOption === 'yes') {
      const ed = data.employmentDetails || {};
      if (!ed.organizationName || !ed.organizationAddress || !ed.appointmentDate || !ed.salaryDetails) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['employmentDetails'],
          message: 'Complete all employment details when employment is accepted.',
        });
      }
    }
    if (data.remarriageOption === 'yes' && !data.remarriageDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['remarriageDate'],
        message: 'Date of remarriage is required.',
      });
    }
  });

const submitApplicationSchema = z
  .object({
    aadhaarUnverifiedReason: z
      .string()
      .trim()
      .max(1000, 'Issue description must be 1000 characters or fewer.')
      .optional()
      .nullable(),
  })
  .optional()
  .default({});

module.exports = {
  saveDraftSchema,
  saveAndProceedSchema,
  submitApplicationSchema,
};
