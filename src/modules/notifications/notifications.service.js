const notificationsRepository = require('./notifications.repository');

async function notify(payload) {
  return notificationsRepository.createNotification(payload);
}

async function getMyNotifications(user, limitQuery) {
  const limit = Math.min(100, Math.max(1, Number.parseInt(limitQuery || '50', 10)));
  return notificationsRepository.listNotifications({
    recipientId: user.userId,
    limit,
  });
}

async function markNotificationRead(user, notificationId) {
  const updated = await notificationsRepository.markAsRead({
    notificationId,
    recipientId: user.userId,
  });
  return { notificationId, updated };
}

async function markAllRead(user) {
  await notificationsRepository.markAllAsRead({
    recipientId: user.userId,
  });
  return { markedAllRead: true };
}

module.exports = {
  notify,
  getMyNotifications,
  markNotificationRead,
  markAllRead,
};
