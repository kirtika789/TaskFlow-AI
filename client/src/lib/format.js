const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export const formatDate = (value) => dateFormat.format(new Date(value));
export const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** For "YYYY-MM-DD" values, which mean the same day in every time zone. */
export const formatDay = (value) => dayFormat.format(new Date(value));
export const formatTime = (value) => timeFormat.format(new Date(value));
