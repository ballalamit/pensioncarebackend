const { z } = require('zod');
const { indianMobileSchema } = require('../auth/auth.validator');

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  dob: z.string().trim().optional(),
  gender: z.string().trim().max(20).optional(),
  department: z.string().trim().max(150).optional(),
  designation: z.string().trim().max(150).optional(),
  email: z.string().trim().email('Enter a valid email address.').max(150).optional().or(z.literal('')),
  state: z.string().trim().max(30).optional(),
  city: z.string().trim().max(30).optional(),
  address: z.string().trim().max(1000).optional(),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode.').optional().or(z.literal('')),
});

const sendChangeMobileOtpSchema = z.object({
  newMobileNumber: indianMobileSchema,
});

const verifyChangeMobileSchema = z.object({
  newMobileNumber: indianMobileSchema,
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit OTP.'),
});

module.exports = {
  updateProfileSchema,
  sendChangeMobileOtpSchema,
  verifyChangeMobileSchema,
};
