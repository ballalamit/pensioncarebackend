const { z } = require('zod');
const { indianMobileSchema } = require('../auth/auth.validator');

const reviewApplicationSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED']),
    remarks: z.string().trim().max(1000).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'REJECTED' && !data.remarks) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['remarks'],
        message: 'Rejection reason is required when rejecting an application.',
      });
    }
  });

const reviewChangeRequestSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED']),
    rejectedReason: z.string().trim().max(1000).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'REJECTED' && !data.rejectedReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectedReason'],
        message: 'Rejected reason is required when rejecting a request.',
      });
    }
  });

const upsertEmployeeSchema = z.object({
  id: z.number().int().nonnegative().optional().default(0),
  employeeId: z.string().trim().min(1).max(50),
  employeeName: z.string().trim().min(2).max(200),
  mobileNumber: indianMobileSchema.optional().nullable(),
  email: z.string().trim().email().max(150).optional().nullable().or(z.literal('')),
  aadhaar: z.string().trim().regex(/^\d{12}$/).optional().nullable(),
  pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/).optional().nullable(),
  dob: z.string().trim().optional().nullable(),
  retirementDate: z.string().trim().optional().nullable(),
  designation: z.string().trim().max(150).optional().nullable(),
  pensionType: z.string().trim().max(100).optional().nullable(),
  department: z.string().trim().max(150).optional().nullable(),
  gender: z.string().trim().max(20).optional().nullable(),
  status: z.string().trim().max(50).optional().default('Active'),
  inactiveReason: z.string().trim().max(500).optional().nullable(),
  isMarriedAfter60: z.boolean().optional().default(false),
  marriageDate: z.string().trim().optional().nullable(),
});

const employeeStatusSchema = z.object({
  isActive: z.boolean(),
  inactiveReason: z.string().trim().max(500).optional().nullable(),
});

const saveUserSchema = z.object({
  targetUserId: z.number().int().nonnegative().optional().default(0),
  fullName: z.string().trim().min(2).max(150),
  mobileNo: indianMobileSchema,
  userGroupId: z.number().int().positive(),
  employeeId: z.string().trim().max(20).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

const updateWindowConfigSchema = z.object({
  startMmDd: z.string().trim().regex(/^\d{2}-\d{2}$/, 'Use MM-DD format.').optional(),
  endMmDd: z.string().trim().regex(/^\d{2}-\d{2}$/, 'Use MM-DD format.').optional(),
  forceOpen: z.boolean().optional(),
  autoApproveAfterAadhaar: z.boolean().optional(),
  remarriageExemptAge: z.number().int().min(18).max(100).optional(),
});

const announcementSchema = z.object({
  title: z.string().trim().max(200).optional().nullable(),
  message: z.string().trim().min(3).max(1000),
  isActive: z.boolean().optional().default(true),
  expiresOn: z.string().trim().optional().nullable(),
});

const faqSchema = z.object({
  questionEn: z.string().trim().min(3).max(500),
  questionMr: z.string().trim().max(500).optional().nullable(),
  answerEn: z.string().trim().min(3).max(4000),
  answerMr: z.string().trim().max(4000).optional().nullable(),
  sortOrder: z.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive('Invalid numeric ID.'),
});

module.exports = {
  idParamSchema,
  reviewApplicationSchema,
  reviewChangeRequestSchema,
  upsertEmployeeSchema,
  employeeStatusSchema,
  saveUserSchema,
  updateWindowConfigSchema,
  announcementSchema,
  faqSchema,
};
