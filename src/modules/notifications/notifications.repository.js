const { query } = require('../../config/db');

async function createNotification({
  recipientId,
  title,
  message,
  type = 'INFO',
  referenceId = null,
}) {
  try {
    const res = await query(
      `INSERT INTO dbo.notifications (recipient_id, title, message, type, reference_id)
       OUTPUT INSERTED.notification_id
       VALUES (@RecipientId, @Title, @Message, @Type, @ReferenceId)`,
      {
        RecipientId: recipientId,
        Title: title,
        Message: message,
        Type: type,
        ReferenceId: referenceId || null,
      }
    );
    return res.recordset && res.recordset[0] ? res.recordset[0].notification_id : null;
  } catch (err) {
    if (err && (err.number === 208 || /Invalid object name/i.test(err.message))) {
      return null;
    }
    throw err;
  }
}

async function listNotifications({ recipientId, limit = 50 }) {
  const res = await query(
    `SELECT TOP (@Limit)
        notification_id, title, message, type, reference_id, is_read, read_at, created_at
     FROM dbo.notifications
     WHERE recipient_id = @RecipientId
     ORDER BY created_at DESC, notification_id DESC`,
    { RecipientId: recipientId, Limit: limit }
  );
  const unreadRes = await query(
    `SELECT COUNT(*) AS UnreadCount
     FROM dbo.notifications
     WHERE recipient_id = @RecipientId AND is_read = 0`,
    { RecipientId: recipientId }
  );
  return {
    items: res.recordset || [],
    unreadCount: (unreadRes.recordset && unreadRes.recordset[0] && unreadRes.recordset[0].UnreadCount) || 0,
  };
}

async function markAsRead({ notificationId, recipientId }) {
  const res = await query(
    `UPDATE dbo.notifications
     SET is_read = 1, read_at = COALESCE(read_at, SYSDATETIME())
     WHERE notification_id = @NotificationId
       AND recipient_id = @RecipientId`,
    {
      NotificationId: notificationId,
      RecipientId: recipientId,
    }
  );
  return res.rowsAffected ? res.rowsAffected[0] > 0 : true;
}

async function markAllAsRead({ recipientId }) {
  await query(
    `UPDATE dbo.notifications
     SET is_read = 1, read_at = COALESCE(read_at, SYSDATETIME())
     WHERE recipient_id = @RecipientId AND is_read = 0`,
    { RecipientId: recipientId }
  );
}

module.exports = {
  createNotification,
  listNotifications,
  markAsRead,
  markAllAsRead,
};
