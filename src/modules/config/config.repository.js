const { query } = require('../../config/db');

async function getAllConfigMap() {
  try {
    const result = await query('SELECT ConfigKey, ConfigValue FROM dbo.system_config');
    const map = {};
    for (const row of result.recordset || []) {
      map[row.ConfigKey] = row.ConfigValue;
    }
    return map;
  } catch (err) {
    // Allow boot/window checks to fall back to env if SYSTEM_CONFIG hasn't been seeded yet
    if (err && (err.number === 208 || /Invalid object name/i.test(err.message))) {
      return {};
    }
    throw err;
  }
}

async function upsertConfig(key, value, updatedBy = null) {
  await query(
    `MERGE dbo.system_config AS target
     USING (SELECT @ConfigKey AS ConfigKey) AS source
     ON target.ConfigKey = source.ConfigKey
     WHEN MATCHED THEN
        UPDATE SET ConfigValue = @ConfigValue, UpdatedBy = @UpdatedBy, UpdatedOn = SYSDATETIME()
     WHEN NOT MATCHED THEN
        INSERT (ConfigKey, ConfigValue, UpdatedBy) VALUES (@ConfigKey, @ConfigValue, @UpdatedBy);`,
    {
      ConfigKey: key,
      ConfigValue: String(value),
      UpdatedBy: updatedBy,
    }
  );
}

async function getActiveAnnouncements() {
  try {
    const result = await query(
      `SELECT AnnouncementID, Title, Message, CreatedOn, ExpiresOn
       FROM dbo.announcements
       WHERE IsActive = 1 AND (ExpiresOn IS NULL OR ExpiresOn >= SYSDATETIME())
       ORDER BY CreatedOn DESC, AnnouncementID DESC`
    );
    return result.recordset || [];
  } catch (err) {
    if (err && (err.number === 208 || /Invalid object name/i.test(err.message))) {
      return [];
    }
    throw err;
  }
}

async function getActiveStates() {
  const result = await query(
    `SELECT StateId, StateName, StateCode
     FROM dbo.state
     WHERE Status = 1
     ORDER BY StateName`
  );
  return result.recordset || [];
}

async function getActiveCitiesByState(stateId) {
  const result = await query(
    `SELECT CityId, StateId, CityName
     FROM dbo.city
     WHERE Status = 1 AND (@StateId IS NULL OR StateId = @StateId)
     ORDER BY CityName`,
    { StateId: stateId || null }
  );
  return result.recordset || [];
}

async function getActiveFaqs() {
  try {
    const result = await query(
      `SELECT faq_id, question_en, question_mr, answer_en, answer_mr, sort_order
       FROM dbo.faqs
       WHERE is_active = 1
       ORDER BY sort_order ASC, faq_id ASC`
    );
    return result.recordset || [];
  } catch (err) {
    if (err && (err.number === 208 || /Invalid object name/i.test(err.message))) {
      return [];
    }
    throw err;
  }
}

module.exports = {
  getAllConfigMap,
  upsertConfig,
  getActiveAnnouncements,
  getActiveStates,
  getActiveCitiesByState,
  getActiveFaqs,
};
