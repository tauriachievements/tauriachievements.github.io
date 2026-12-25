import { formatDate } from '@angular/common';

const FORMATS = {
  day: 'd MMM',
  date: 'd MMM y',
  year: 'y',
  time: 'HH:mm',
  dayTime: 'd MMM, HH:mm',
  dateTime: 'd MMM y, HH:mm',
  weekday: 'EEE d MMM',
  weekdayTime: 'EEE d MMM, HH:mm',
  weekdayDateTime: 'EEE d MMM y, HH:mm',
  iso: 'yyyy-MM-ddTHH:mm:ss'
} as const;

export type DateStyle = keyof typeof FORMATS;

export function dateLabel(value: Date | string | number, style: DateStyle, timeZone?: string): string {
  return formatDate(value, FORMATS[style], 'en-US', timeZone?.includes('/') ? offsetAt(value, timeZone) : timeZone);
}

function offsetAt(value: Date | string | number, timeZone: string): string | undefined {
  return new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(new Date(value))
    .find(part => part.type === 'timeZoneName')?.value;
}
