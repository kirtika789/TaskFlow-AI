const write = (level, method) => (message, meta) => {
  const line = `${new Date().toISOString()} ${level} ${message}`;
  if (meta === undefined) console[method](line);
  else console[method](line, meta);
};

export const logger = {
  info: write('INFO', 'log'),
  warn: write('WARN', 'warn'),
  error: write('ERROR', 'error'),
};
