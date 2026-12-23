const express = require('express');
const { authenticate } = require('../../core/middleware/auth.middleware');
const { requireRole } = require('../../core/middleware/role.middleware');
const validate = require('../../core/middleware/validate.middleware');
const {
  updateProfileSchema,
  sendChangeMobileOtpSchema,
  verifyChangeMobileSchema,
} = require('./pensioner.validator');
const pensionerController = require('./pensioner.controller');
const { upsertNomineeSchema } = require('../nominees/nominees.validator');
const nomineesController = require('../nominees/nominees.controller');

const router = express.Router();

router.use(authenticate, requireRole('USER'));

router.get('/dashboard', pensionerController.getDashboard);
router.get('/profile', pensionerController.getProfile);
router.put('/profile', validate(updateProfileSchema), pensionerController.updateProfile);

router.get('/nominee', nomineesController.getMyNominee);
router.put('/nominee', validate(upsertNomineeSchema), nomineesController.upsertMyNominee);
router.delete('/nominee', nomineesController.deleteMyNominee);

router.post(
  '/change-mobile/send-otp',
  validate(sendChangeMobileOtpSchema),
  pensionerController.sendChangeMobileOtp
);
router.post(
  '/change-mobile/verify',
  validate(verifyChangeMobileSchema),
  pensionerController.verifyChangeMobile
);
router.get('/change-mobile/requests', pensionerController.getChangeMobileRequests);

module.exports = router;
