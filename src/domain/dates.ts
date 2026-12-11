export function today(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Ljubljana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
export function addDays(date: string, count: number) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}
export function weekday(date: string) {
  return new Date(date + 'T12:00:00Z').getUTCDay();
}
export function weekStart(date = today()) {
  return addDays(date, -((weekday(date) + 6) % 7));
}
export function weekDays(date = today()) {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart(date), i));
}
export function dateLabel(
  date: string,
  opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' },
) {
  return new Intl.DateTimeFormat('fr-FR', { ...opts, timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
}
