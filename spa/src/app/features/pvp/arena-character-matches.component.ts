import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { getClassColor } from '../../game/class-colors';
import { DateLabelPipe } from '../../shared/date-label.pipe';
import { PagerComponent } from '../../shared/pager.component';
import { signedChange } from '../../shared/scan-change';
import { formatClock } from '../../shared/time-format';
import { ArenaGame, ArenaPerson, ArenaSlot, arenaCharacterLink } from './arena-character';
import { formatCompact, historyPage, specIcon } from './arena-character-views';
import { ArenaBracket } from './arena-games';

@Component({
  selector: 'app-arena-character-matches',
  templateUrl: './arena-character-matches.component.html',
  styleUrls: ['./arena-character-matches.component.scss'],
  imports: [DateLabelPipe, DecimalPipe, NgTemplateOutlet, PagerComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ArenaCharacterMatchesComponent {
  readonly games = input.required<readonly ArenaGame[]>();
  readonly page = input.required<number>();
  readonly bracket = input.required<ArenaBracket>();
  readonly pageChange = output<number>();

  readonly shown = computed(() => historyPage(this.games(), this.page()));

  readonly link = arenaCharacterLink;
  readonly icon = specIcon;
  readonly signed = signedChange;
  readonly clock = formatClock;
  readonly compact = formatCompact;

  color(person: ArenaPerson): string {
    return getClassColor(person.classId) ?? '#e0e0e0';
  }

  date(game: ArenaGame): Date {
    return new Date(game.start * 1000);
  }

  queryParams(): Record<string, string> | null {
    return this.bracket() === '3v3' ? { bracket: '3v3' } : null;
  }

  slotKey(slot: ArenaSlot, index: number): string {
    return `${slot.person.realm}/${slot.person.name}/${index}`;
  }
}
