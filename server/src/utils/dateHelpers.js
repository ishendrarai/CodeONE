/**
 * Calendar dates are formatted in the user's timezone and compared as dates.
 */

function isValidTimezone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone || /^[+-]/.test(timeZone)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
}

function createDateFormatter(timeZone) {
  const formatter = new Intl.DateTimeFormat('en', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return (date) => {
    const { year, month, day } = Object.fromEntries(
      formatter.formatToParts(new Date(date)).map(({ type, value }) => [type, value])
    );
    return `${year.padStart(4, '0')}-${month}-${day}`;
  };
}

function formatDateInTimezone(date, timeZone = 'UTC') {
  return createDateFormatter(timeZone)(date);
}

function diffInCalendarDays(date1, date2) {
  return Math.abs(Date.parse(date2) - Date.parse(date1)) / 86400000;
}

module.exports = {
  isValidTimezone,
  createDateFormatter,
  formatDateInTimezone,
  diffInCalendarDays,
};
