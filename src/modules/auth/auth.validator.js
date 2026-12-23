const { z } = require('zod');

const indianMobileSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.');

const sendOtpSchema = z.object({
  mobileNumber: indianMobileSchema,
  countryCode: z.string().trim().optional().default('+91'),
  loginType: z.string().trim().optional(),
});

const resendOtpSchema = z.object({
  mobileNumber: indianMobileSchema,
  transactionId: z.string().trim().optional().nullable(),
  loginType: z.string().trim().optional(),
});

const verifyOtpSchema = z.object({
  mobileNumber: indianMobileSchema,
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit OTP.'),
  transactionId: z.string().trim().optional().nullable(),
  loginType: z.string().trim().optional(),
});

const refreshTokenSchema = z.object({
  refreshToken: z.string().trim().min(10, 'Refresh token is required.'),
});

module.exports = {
  indianMobileSchema,
  sendOtpSchema,
  resendOtpSchema,
  verifyOtpSchema,
  refreshTokenSchema,
};
