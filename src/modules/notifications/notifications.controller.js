const asyncHandler = require('../../core/errors/asyncHandler');
const { sendSuccess } = require('../../core/utils/response.util');
const notificationsService = require('./notifications.service');

const getNotifications = asyncHandler(async (req, res) => {
  const data = await notificationsService.getMyNotifications(req.user, req.query.limit);
  return sendSuccess(res, { data });
});

const markRead = asyncHandler(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const data = await notificationsService.markNotificationRead(req.user, id);
  return sendSuccess(res, { message: 'Notification marked as read.', data });
});

const markAllRead = asyncHandler(async (req, res) => {
  const data = await notificationsService.markAllRead(req.user);
  return sendSuccess(res, { message: 'All notifications marked as read.', data });
});

module.exports = {
  getNotifications,
  markRead,
  markAllRead,
};
