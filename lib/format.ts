// Building a date formatter is slow; toLocaleDateString builds one on every call.
const full = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
  short = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
export const prettyDate = (iso: string) => full.format(new Date(iso));
export const shortDate = (iso: string) => short.format(new Date(iso));
const day = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
  month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
export const dayDate = (iso: string) => day.format(new Date(iso));
export const monthName = (iso: string) => month.format(new Date(iso));
