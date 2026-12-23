const express = require('express');
const { authenticate } = require('../../core/middleware/auth.middleware');
const { requireRole } = require('../../core/middleware/role.middleware');
const { requireOpenWindow } = require('../../core/middleware/window.middleware');
const validate = require('../../core/middleware/validate.middleware');
const {
  saveDraftSchema,
  saveAndProceedSchema,
  submitApplicationSchema,
} = require('./applications.validator');
const applicationsController = require('./applications.controller');

const router = express.Router();

router.use(authenticate, requireRole('USER'));

router.get('/current', applicationsController.getCurrentApplication);
router.get('/history', applicationsController.getVerificationHistory);

router.post(
  '/draft',
  requireOpenWindow,
  validate(saveDraftSchema),
  applicationsController.saveDraft
);
router.post(
  '/confirm',
  requireOpenWindow,
  validate(saveAndProceedSchema),
  applicationsController.confirmForm
);
router.post(
  '/:applicationNumber/submit',
  requireOpenWindow,
  validate(submitApplicationSchema),
  applicationsController.submitApplication
);

router.get('/:applicationNumber', applicationsController.getApplicationDetails);

module.exports = router;
