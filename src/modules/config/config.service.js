const env = require('../../config/env');
const { evaluateVerificationWindow } = require('../../core/utils/date.util');
const configRepository = require('./config.repository');

function parseMmDd(value, fallbackMonth, fallbackDay) {
  if (!value || !/^\d{1,2}-\d{1,2}$/.test(String(value).trim())) {
    return { month: fallbackMonth, day: fallbackDay };
  }
  const [m, d] = String(value)
    .trim()
    .split('-')
    .map((n) => Number.parseInt(n, 10));
  if (m < 1 || m > 12 || d < 1 || d > 31) {
    return { month: fallbackMonth, day: fallbackDay };
  }
  return { month: m, day: d };
}

async function getSystemSettings() {
  const map = await configRepository.getAllConfigMap();
  const start = parseMmDd(
    map.VERIFICATION_WINDOW_START,
    env.window.startMonth,
    env.window.startDay
  );
  const end = parseMmDd(
    map.VERIFICATION_WINDOW_END,
    env.window.endMonth,
    env.window.endDay
  );

  const forceOpen =
    map.FORCE_WINDOW_OPEN !== undefined
      ? String(map.FORCE_WINDOW_OPEN).toLowerCase() === 'true'
      : env.window.forceOpen;

  const autoApproveAfterAadhaar =
    String(map.AUTO_APPROVE_AFTER_AADHAAR || 'false').toLowerCase() === 'true';

  const remarriageExemptAge = Number.parseInt(
    map.REMARRIAGE_EXEMPT_AGE || env.window.remarriageExemptAge,
    10
  );

  return {
    start,
    end,
    forceOpen,
    autoApproveAfterAadhaar,
    remarriageExemptAge: Number.isNaN(remarriageExemptAge) ? 60 : remarriageExemptAge,
    supportPhone: map.SUPPORT_PHONE || env.support.phone,
    supportEmail: map.SUPPORT_EMAIL || env.support.email,
  };
}

async function getVerificationWindow() {
  const settings = await getSystemSettings();
  return evaluateVerificationWindow({
    startMonth: settings.start.month,
    startDay: settings.start.day,
    endMonth: settings.end.month,
    endDay: settings.end.day,
    forceOpen: settings.forceOpen,
  });
}

async function getAnnouncements() {
  const rows = await configRepository.getActiveAnnouncements();
  return rows.map((row) => ({
    id: row.AnnouncementID,
    title: row.Title || '',
    message: row.Message,
    createdOn: row.CreatedOn,
  }));
}

async function getSupportInfo() {
  const settings = await getSystemSettings();
  return {
    phone: settings.supportPhone,
    email: settings.supportEmail,
  };
}

async function getStates() {
  return configRepository.getActiveStates();
}

async function getCities(stateId) {
  return configRepository.getActiveCitiesByState(stateId);
}

async function getFaqs() {
  const rows = await configRepository.getActiveFaqs();
  return rows.map((r) => ({
    id: r.faq_id,
    questionEn: r.question_en,
    questionMr: r.question_mr || '',
    answerEn: r.answer_en,
    answerMr: r.answer_mr || '',
    sortOrder: r.sort_order,
  }));
}

module.exports = {
  getSystemSettings,
  getVerificationWindow,
  getAnnouncements,
  getSupportInfo,
  getStates,
  getCities,
  getFaqs,
};
