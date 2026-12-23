const express = require('express');
const { authenticate } = require('../../core/middleware/auth.middleware');
const { requireRole } = require('../../core/middleware/role.middleware');
const { requireOpenWindow } = require('../../core/middleware/window.middleware');
const validate = require('../../core/middleware/validate.middleware');
const {
  generateQrSchema,
  regenerateQrSchema,
  callbackSchema,
} = require('./aadhaar.validator');
const aadhaarController = require('./aadhaar.controller');

const router = express.Router();

router.post(
  '/qr/generate',
  authenticate,
  requireRole('USER'),
  requireOpenWindow,
  validate(generateQrSchema),
  aadhaarController.generateQr
);

router.post(
  '/qr/regenerate',
  authenticate,
  requireRole('USER'),
  requireOpenWindow,
  validate(regenerateQrSchema),
  aadhaarController.regenerateQr
);

router.get(
  '/status/:transactionId',
  authenticate,
  requireRole('USER', 'ADMIN'),
  aadhaarController.checkStatus
);

// Webhook / callback endpoint for Aadhaar Face Auth provider
router.post('/callback', validate(callbackSchema), aadhaarController.handleCallback);

module.exports = router;
