const express = require('express');
const { authenticate } = require('../../core/middleware/auth.middleware');
const { requireRole } = require('../../core/middleware/role.middleware');
const validate = require('../../core/middleware/validate.middleware');
const {
  idParamSchema,
  reviewApplicationSchema,
  reviewChangeRequestSchema,
  upsertEmployeeSchema,
  employeeStatusSchema,
  saveUserSchema,
  updateWindowConfigSchema,
  announcementSchema,
  faqSchema,
} = require('./admin.validator');
const adminController = require('./admin.controller');
const { upsertNomineeSchema, transferNomineeSchema } = require('../nominees/nominees.validator');
const nomineesController = require('../nominees/nominees.controller');
const cmsController = require('../cms/cms.controller');
const {
  createCategorySchema,
  updateCategorySchema,
  statusSchema: cmsStatusSchema,
  createValueSchema,
  updateValueSchema,
} = require('../cms/cms.validator');

const router = express.Router();

router.use(authenticate, requireRole('ADMIN'));

router.get('/dashboard', adminController.getDashboard);

router.get('/applications', adminController.listApplications);
router.get('/applications/:applicationNumber', adminController.getApplicationDetail);
router.patch(
  '/applications/:applicationNumber/review',
  validate(reviewApplicationSchema),
  adminController.reviewApplication
);

router.get('/change-requests', adminController.listChangeRequests);
router.patch(
  '/change-requests/:id/review',
  validate(idParamSchema, 'params'),
  validate(reviewChangeRequestSchema),
  adminController.reviewChangeRequest
);

router.get('/employees', adminController.listEmployees);
router.get('/employees/:employeeId', adminController.getEmployeeDetail);
router.post('/employees', validate(upsertEmployeeSchema), adminController.upsertEmployee);
router.patch(
  '/employees/:employeeId/status',
  validate(employeeStatusSchema),
  adminController.setEmployeeStatus
);
router.get('/employees/:employeeId/nominee', nomineesController.getAdminEmployeeNominee);
router.put(
  '/employees/:employeeId/nominee',
  validate(upsertNomineeSchema),
  nomineesController.upsertAdminEmployeeNominee
);
router.delete('/employees/:employeeId/nominee', nomineesController.deleteAdminEmployeeNominee);
router.post(
  '/employees/:employeeId/transfer-nominee',
  validate(transferNomineeSchema),
  nomineesController.transferToNominee
);

router.get('/users', adminController.listUsers);
router.post('/users', validate(saveUserSchema), adminController.saveUser);

router.put(
  '/config/verification-window',
  validate(updateWindowConfigSchema),
  adminController.updateWindowConfig
);
router.post(
  '/announcements',
  validate(announcementSchema),
  adminController.createAnnouncement
);
router.delete('/announcements/:id', validate(idParamSchema, 'params'), adminController.deactivateAnnouncement);

router.post('/faqs', validate(faqSchema), adminController.createFaq);
router.put('/faqs/:id', validate(idParamSchema, 'params'), validate(faqSchema), adminController.updateFaq);
router.delete('/faqs/:id', validate(idParamSchema, 'params'), adminController.deleteFaq);

router.get('/cms/categories', cmsController.listCategories);
router.post('/cms/categories', validate(createCategorySchema), cmsController.createCategory);
router.put(
  '/cms/categories/:id',
  validate(idParamSchema, 'params'),
  validate(updateCategorySchema),
  cmsController.updateCategory
);
router.patch(
  '/cms/categories/:id/status',
  validate(idParamSchema, 'params'),
  validate(cmsStatusSchema),
  cmsController.updateCategoryStatus
);
router.get(
  '/cms/categories/:id/values',
  validate(idParamSchema, 'params'),
  cmsController.listCategoryValues
);
router.post('/cms/values', validate(createValueSchema), cmsController.createValue);
router.put(
  '/cms/values/:id',
  validate(idParamSchema, 'params'),
  validate(updateValueSchema),
  cmsController.updateValue
);
router.patch(
  '/cms/values/:id/status',
  validate(idParamSchema, 'params'),
  validate(cmsStatusSchema),
  cmsController.updateValueStatus
);
router.delete('/cms/values/:id', validate(idParamSchema, 'params'), cmsController.deleteValue);

module.exports = router;
