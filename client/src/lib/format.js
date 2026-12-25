const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export const formatDate = (value) => dateFormat.format(new Date(value));
export const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
