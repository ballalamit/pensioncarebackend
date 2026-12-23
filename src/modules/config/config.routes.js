const express = require('express');
const configController = require('./config.controller');
const cmsController = require('../cms/cms.controller');

const router = express.Router();

router.get('/config/verification-window', configController.getVerificationWindow);
router.get('/config/support', configController.getSupportInfo);
router.get('/config/states', configController.getStates);
router.get('/config/cities', configController.getCities);
router.get('/config/faqs', configController.getFaqs);
router.get('/config/master-data', cmsController.getPublicMasterData);
router.get('/announcements', configController.getAnnouncements);

module.exports = router;
