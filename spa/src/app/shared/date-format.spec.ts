import { describe, expect, it } from 'vitest';
import { DateStyle, dateLabel } from './date-format';
import { DateLabelPipe } from './date-label.pipe';
import { SERVER_TIME_ZONE } from './time-format';

const CHRISTMAS = new Date(2026, 11, 25, 21, 41, 5);

describe('dateLabel', () => {
  it('writes the day first, a short month and 24-hour time', () => {
    const styles: Record<DateStyle, string> = {
      day: '25 Dec',
      date: '25 Dec 2026',
      year: '2026',
      time: '21:41',
      dayTime: '25 Dec, 21:41',
      dateTime: '25 Dec 2026, 21:41',
      weekday: 'Fri 25 Dec',
      weekdayTime: 'Fri 25 Dec, 21:41',
      weekdayDateTime: 'Fri 25 Dec 2026, 21:41',
      iso: '2026-12-25T21:41:05'
    };
    for (const [style, label] of Object.entries(styles)) {
      expect(dateLabel(CHRISTMAS, style as DateStyle)).toBe(label);
    }
  });

  it('shortens September to three letters like every other month', () => {
    expect(dateLabel(new Date(2026, 8, 16), 'day')).toBe('16 Sep');
  });

  it('writes single digits without a zero in the day and with one in the hour', () => {
    expect(dateLabel(new Date(2026, 9, 3, 9, 5), 'dateTime')).toBe('3 Oct 2026, 09:05');
  });

  it('reads a timestamp, an ISO time and a plain day', () => {
    expect(dateLabel(CHRISTMAS.getTime(), 'dayTime')).toBe('25 Dec, 21:41');
    expect(dateLabel(CHRISTMAS.toISOString(), 'dayTime')).toBe('25 Dec, 21:41');
    expect(dateLabel('2026-09-01', 'date')).toBe('1 Sep 2026');
  });

  it('writes the time of a named zone, summer and winter time included', () => {
    expect(dateLabel('2026-07-15T07:00:00.000Z', 'dateTime', SERVER_TIME_ZONE)).toBe('15 Jul 2026, 09:00');
    expect(dateLabel('2026-12-31T23:30:00.000Z', 'dateTime', SERVER_TIME_ZONE)).toBe('1 Jan 2027, 00:30');
  });

  it('writes the time of an offset and of UTC', () => {
    expect(dateLabel('2026-09-15T22:00:00.000Z', 'dateTime', '+0200')).toBe('16 Sep 2026, 00:00');
    expect(dateLabel('2026-09-15T22:00:00.000Z', 'dateTime', 'UTC')).toBe('15 Sep 2026, 22:00');
    expect(dateLabel('2026-01-15T22:00:00.000Z', 'dateTime', 'Europe/London')).toBe('15 Jan 2026, 22:00');
  });
});

describe('DateLabelPipe', () => {
  const pipe = new DateLabelPipe();

  it('writes the same label in a template', () => {
    expect(pipe.transform(CHRISTMAS, 'dateTime')).toBe('25 Dec 2026, 21:41');
    expect(pipe.transform('2026-07-15T07:00:00.000Z', 'time', SERVER_TIME_ZONE)).toBe('09:00');
  });

  it('shows nothing when there is no date', () => {
    expect([pipe.transform(null, 'day'), pipe.transform(undefined, 'day'), pipe.transform('', 'day')]).toEqual(['', '', '']);
  });
});
