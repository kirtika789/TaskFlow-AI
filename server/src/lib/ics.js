const MAX_LINE_BYTES = 75;

const escapeText = (text) =>
  text
    .replace(/\\/g, '\\\\')
    .replace(/[;,]/g, '\\$&')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/\p{Cc}/gu, '');

/** Long lines continue on the next one after a space, never in the middle of a character. */
function fold(line) {
  const lines = [''];
  let bytes = 0;
  for (const character of line) {
    const size = Buffer.byteLength(character);
    if (bytes + size > MAX_LINE_BYTES) {
      lines.push(' ');
      bytes = 1;
    }
    lines[lines.length - 1] += character;
    bytes += size;
  }
  return lines.join('\r\n');
}

const compactDay = (date) => date.toISOString().slice(0, 10).replaceAll('-', '');
const stamp = (date) => date.toISOString().replace(/[-:]|\.\d+/g, '');

/** All-day events in the iCalendar format (RFC 5545). `day` is a Date at midnight UTC. */
export function buildCalendar(name, events) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TaskFlow AI//Deadlines//EN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(name)}`,
    ...events.flatMap(({ id, title, description, url, day, updatedAt }) => [
      'BEGIN:VEVENT',
      `UID:${id}@taskflow-ai`,
      `DTSTAMP:${stamp(updatedAt)}`,
      `DTSTART;VALUE=DATE:${compactDay(day)}`,
      `DTEND;VALUE=DATE:${compactDay(new Date(day.getTime() + 24 * 60 * 60_000))}`,
      `SUMMARY:${escapeText(title)}`,
      `DESCRIPTION:${escapeText(description)}`,
      `URL:${url}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
