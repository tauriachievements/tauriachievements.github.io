import { Pipe, PipeTransform } from '@angular/core';
import { DateStyle, dateLabel } from './date-format';

@Pipe({ name: 'dateLabel' })
export class DateLabelPipe implements PipeTransform {
  transform(value: Date | string | number | null | undefined, style: DateStyle, timeZone?: string): string {
    return value === null || value === undefined || value === '' ? '' : dateLabel(value, style, timeZone);
  }
}
