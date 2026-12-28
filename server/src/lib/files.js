const starts =
  (...bytes) =>
  (content) =>
    bytes.every((byte, i) => content[i] === byte);
const isZip = starts(0x50, 0x4b, 0x03, 0x04);
const isText = (content) => !content.includes(0);
const isWebp = (content) =>
  content.toString('latin1', 0, 4) === 'RIFF' && content.toString('latin1', 8, 12) === 'WEBP';
const office = 'application/vnd.openxmlformats-officedocument';

/**
 * Accepted files by extension. `matches` checks that the content is what the name says. Formats
 * that can run scripts in a browser, such as HTML and SVG, are left out on purpose.
 */
const TYPES = {
  png: { mime: 'image/png', matches: starts(0x89, 0x50, 0x4e, 0x47) },
  jpg: { mime: 'image/jpeg', matches: starts(0xff, 0xd8, 0xff) },
  gif: { mime: 'image/gif', matches: starts(0x47, 0x49, 0x46, 0x38) },
  webp: { mime: 'image/webp', matches: isWebp },
  pdf: { mime: 'application/pdf', matches: starts(0x25, 0x50, 0x44, 0x46) },
  txt: { mime: 'text/plain; charset=utf-8', matches: isText },
  md: { mime: 'text/plain; charset=utf-8', matches: isText },
  csv: { mime: 'text/csv; charset=utf-8', matches: isText },
  docx: { mime: `${office}.wordprocessingml.document`, matches: isZip },
  xlsx: { mime: `${office}.spreadsheetml.sheet`, matches: isZip },
  pptx: { mime: `${office}.presentationml.presentation`, matches: isZip },
  zip: { mime: 'application/zip', matches: isZip },
};
TYPES.jpeg = TYPES.jpg;

/** Returns the type to serve the file with, or null if it is not accepted. */
export function detectType(name, content) {
  const extension = name.split('.').at(-1).toLowerCase();
  const type = name.includes('.') && Object.hasOwn(TYPES, extension) ? TYPES[extension] : null;
  return type?.matches(content) ? type.mime : null;
}

/** Drops folders and characters that are unsafe in file names or headers. */
export const cleanFileName = (name) =>
  name
    .split(/[\\/]/)
    .at(-1)
    .replace(/[\p{Cc}\p{Cf}<>:"|?*]/gu, '')
    .trim();

const encode = (name) =>
  encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);

/** Images may open in the browser. Everything else is always downloaded. */
export const contentDisposition = ({ name, mimeType }) =>
  `${mimeType.startsWith('image/') ? 'inline' : 'attachment'}; filename*=UTF-8''${encode(name)}`;
