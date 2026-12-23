const express = require('express');
const validate = require('../../core/middleware/validate.middleware');
const { authenticate } = require('../../core/middleware/auth.middleware');
const { requireRole } = require('../../core/middleware/role.middleware');
const {
  sendOtpSchema,
  resendOtpSchema,
  verifyOtpSchema,
  refreshTokenSchema,
} = require('./auth.validator');
const {
  sendChangeMobileOtpSchema,
  verifyChangeMobileSchema,
} = require('../pensioner/pensioner.validator');
const authController = require('./auth.controller');
const pensionerController = require('../pensioner/pensioner.controller');

const router = express.Router();

router.post('/send-otp', validate(sendOtpSchema), authController.sendOtp);
router.post('/resend-otp', validate(resendOtpSchema), authController.resendOtp);
router.post('/verify-otp', validate(verifyOtpSchema), authController.verifyOtp);
router.post('/refresh', validate(refreshTokenSchema), authController.refresh);
router.get('/session', authenticate, authController.validateSession);
router.post('/logout', authenticate, authController.logout);

// Route aliases matching Flutter ProfileRepository documentation
router.post(
  '/change-mobile/send-otp',
  authenticate,
  requireRole('USER'),
  validate(sendChangeMobileOtpSchema),
  pensionerController.sendChangeMobileOtp
);
router.post(
  '/change-mobile/verify-otp',
  authenticate,
  requireRole('USER'),
  validate(verifyChangeMobileSchema),
  pensionerController.verifyChangeMobile
);

module.exports = router;
