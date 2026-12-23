const express = require('express');
const { z } = require('zod');
const { authenticate } = require('../../core/middleware/auth.middleware');
const validate = require('../../core/middleware/validate.middleware');
const notificationsController = require('./notifications.controller');

const idParamSchema = z.object({
  id: z.coerce.number().int().positive('Invalid notification ID.'),
});

const router = express.Router();

router.use(authenticate);

router.get('/', notificationsController.getNotifications);
router.patch('/read-all', notificationsController.markAllRead);
router.patch('/:id/read', validate(idParamSchema, 'params'), notificationsController.markRead);

module.exports = router;
