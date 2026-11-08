import { DecimalPipe, PercentPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { getClassColor } from '../../game/class-colors';
import { signedChange } from '../../shared/scan-change';
import { ArenaPerson, arenaCharacterLink } from './arena-character';
import { PersonStat, personKey } from './arena-character-stats';
import { specIcon } from './arena-character-views';
import { ArenaBracket } from './arena-games';

@Component({
  selector: 'app-arena-people-list',
  templateUrl: './arena-people-list.component.html',
  styleUrls: ['./arena-people-list.component.scss'],
  imports: [DecimalPipe, PercentPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ArenaPeopleListComponent {
  readonly people = input.required<readonly PersonStat[]>();
  readonly bracket = input.required<ArenaBracket>();
  readonly label = input.required<string>();
  readonly showRating = input(false, { transform: booleanAttribute });

  readonly key = personKey;
  readonly link = arenaCharacterLink;
  readonly icon = specIcon;
  readonly signed = signedChange;

  color(person: ArenaPerson): string {
    return getClassColor(person.classId) ?? '#e0e0e0';
  }

  queryParams(): Record<string, string> | null {
    return this.bracket() === '3v3' ? { bracket: '3v3' } : null;
  }
}
