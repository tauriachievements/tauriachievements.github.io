import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, input, output, viewChild } from '@angular/core';
import { getClassColor } from '../../game/class-colors';
import { GIVEAWAY_COLUMNS, GiveawayCharacter, GiveawayResult } from './christmas-giveaway';

const NAME_LIST = new Intl.ListFormat('en', { type: 'conjunction' });

@Component({
  selector: 'app-giveaway-result',
  templateUrl: './giveaway-result.component.html',
  styleUrls: ['./giveaway-result.component.scss'],
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GiveawayResultComponent {
  readonly results = input.required<readonly GiveawayResult[]>();
  readonly closed = output<void>();

  readonly columns = GIVEAWAY_COLUMNS;
  readonly winnerText = computed(() => {
    const winners = this.results().filter(result => result.place === 1);
    const names = NAME_LIST.format(winners.map(result => result.character.name));
    return `${names} ${winners.length > 1 ? 'tie' : 'wins'} with ${winners[0]?.total} points`;
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  onDialogClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.close();
    }
  }

  classColor(character: GiveawayCharacter): string | null {
    return (character.classId && getClassColor(character.classId)) || null;
  }
}
