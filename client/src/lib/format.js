const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export const formatDate = (value) => dateFormat.format(new Date(value));
export const formatSize = (bytes) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
export const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** For "YYYY-MM-DD" values, which mean the same day in every time zone. */
export const formatDay = (value) => dayFormat.format(new Date(value));
export const formatTime = (value) => timeFormat.format(new Date(value));

const shortDayFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const longDayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const monthFormat = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
export const formatShortDay = (value) => shortDayFormat.format(new Date(value));
export const formatLongDay = (value) => longDayFormat.format(new Date(value));
/** Takes "YYYY-MM". */
export const formatMonth = (value) => monthFormat.format(new Date(`${value}-01`));
