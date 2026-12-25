const dateFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });

// Date-only values (YYYY-MM-DD…T00:00Z) are shown in UTC so they don't shift a day.
const asDate = (value) => (value instanceof Date ? value : new Date(value));
const isDateOnly = (value) => typeof value === "string" && /T00:00:00(\.000)?Z$/.test(value);

export function formatDate(value) {
  if (!value) return "";
  return isDateOnly(value) ? new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(asDate(value)) : dateFormat.format(asDate(value));
}

export function formatDateTime(value) {
  return value ? dateTimeFormat.format(asDate(value)) : "";
}

export function formatMonth(value) {
  return monthFormat.format(asDate(value));
}

/** "Today", "Tomorrow", "In 5 days", "3 days ago". */
export function relativeDays(value, now = new Date()) {
  const date = asDate(value);
  const start = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const days = Math.round((start(date) - start(now)) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  return days > 0 ? `In ${days} days` : `${-days} days ago`;
}

export function isSameDay(value, now = new Date()) {
  const date = asDate(value);
  return date.getUTCFullYear() === now.getUTCFullYear() && date.getUTCMonth() === now.getUTCMonth() && date.getUTCDate() === now.getUTCDate();
}

export function fileSize(bytes) {
  if (!bytes) return "";
  return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** True when `value` falls between now and `days` days from now. */
export function withinDays(value, days, now = new Date()) {
  const difference = asDate(value) - now;
  return difference >= 0 && difference <= days * 24 * 60 * 60 * 1000;
}
