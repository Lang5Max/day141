// Calendar-day helpers. Dates are "YYYY-MM-DD" strings; arithmetic runs in UTC, so
// daylight saving time never moves a day.

const DAY = 86400000;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** True for a real calendar day written as YYYY-MM-DD. */
export function isDate(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return false;
  }
  const time = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === text;
}

export function addDays(date, count) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + count * DAY).toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday. */
export function weekday(date) {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

export function mondayOf(date) {
  return addDays(date, -weekday(date));
}

/** ISO 8601 week number, the "Kalenderwoche" (KW) on German calendars. */
export function isoWeek(date) {
  const thursday = addDays(mondayOf(date), 3);
  const jan1 = Date.parse(`${thursday.slice(0, 4)}-01-01T00:00:00Z`);
  return Math.floor((Date.parse(`${thursday}T00:00:00Z`) - jan1) / DAY / 7) + 1;
}

/** "Thu 9 Dec 2027" */
export function readable(date, withYear = true) {
  const [year, month, day] = date.split("-");
  return `${WEEKDAYS[weekday(date)]} ${Number(day)} ${MONTHS[Number(month) - 1]}${withYear ? ` ${year}` : ""}`;
}

export function monthName(index) {
  return MONTHS[index];
}

export function weekdayName(index) {
  return WEEKDAYS[index];
}

/** Whole days from a to b, both included. */
export function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY) + 1;
}
