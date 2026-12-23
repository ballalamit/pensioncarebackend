function getIstParts(date = new Date()) {
  const istString = date.toLocaleString('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const [datePart] = istString.split(',');
  const [year, month, day] = datePart.trim().split('-').map((n) => Number.parseInt(n, 10));
  return { year, month, day };
}

function evaluateVerificationWindow({
  now = new Date(),
  startMonth = 11,
  startDay = 1,
  endMonth = 11,
  endDay = 30,
  forceOpen = false,
} = {}) {
  const { year, month, day } = getIstParts(now);
  const currentMmDd = month * 100 + day;
  const startMmDd = startMonth * 100 + startDay;
  const endMmDd = endMonth * 100 + endDay;

  const withinDates =
    startMmDd <= endMmDd
      ? currentMmDd >= startMmDd && currentMmDd <= endMmDd
      : currentMmDd >= startMmDd || currentMmDd <= endMmDd;

  const pad = (n) => String(n).padStart(2, '0');
  const openingDate = `${year}-${pad(startMonth)}-${pad(startDay)}`;
  const closingDate = `${year}-${pad(endMonth)}-${pad(endDay)}`;

  return {
    isOpen: Boolean(forceOpen || withinDates),
    withinDates,
    forceOpen: Boolean(forceOpen),
    year,
    openingDate,
    closingDate,
    message:
      forceOpen || withinDates
        ? `Annual life verification window is open (${openingDate} to ${closingDate}).`
        : `Annual life verification portal is closed. Online applications are accepted from ${openingDate} to ${closingDate}.`,
  };
}

function calculateAge(dob, asOf = new Date()) {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const ref = getIstParts(asOf);
  let age = ref.year - birth.getUTCFullYear();
  const birthMonth = birth.getUTCMonth() + 1;
  const birthDay = birth.getUTCDate();
  if (ref.month < birthMonth || (ref.month === birthMonth && ref.day < birthDay)) {
    age -= 1;
  }
  return age;
}

function formatDisplayDate(value) {
  if (!value) return '';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(dt.getUTCDate()).padStart(2, '0');
  const month = months[dt.getUTCMonth()];
  const year = dt.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

module.exports = {
  getIstParts,
  evaluateVerificationWindow,
  calculateAge,
  formatDisplayDate,
};
