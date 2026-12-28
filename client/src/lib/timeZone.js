// Browsers may still report India's zone under its old name.
const current = (zone) => (zone === 'Asia/Calcutta' ? 'Asia/Kolkata' : zone);

export const browserTimeZone = () => current(Intl.DateTimeFormat().resolvedOptions().timeZone);

/** The saved zone is always included, because browsers list some zones under another name. */
export const timeZones = (saved) =>
  [...new Set([saved, 'UTC', ...Intl.supportedValuesOf('timeZone').map(current)])].sort();
