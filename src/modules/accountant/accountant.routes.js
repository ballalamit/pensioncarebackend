const express = require('express');
const { authenticate } = require('../../core/middleware/auth.middleware');
const { requireRole } = require('../../core/middleware/role.middleware');
const validate = require('../../core/middleware/validate.middleware');
const { clearanceSchema } = require('./accountant.validator');
const accountantController = require('./accountant.controller');

const router = express.Router();

router.use(authenticate, requireRole('ACCOUNTANT', 'ADMIN'));

router.get('/dashboard', accountantController.getDashboard);
router.get('/applications', accountantController.listRecords);
router.patch(
  '/applications/:applicationNumber/clearance',
  validate(clearanceSchema),
  accountantController.recordClearance
);
router.get('/reports/export', accountantController.exportCsv);

module.exports = router;
