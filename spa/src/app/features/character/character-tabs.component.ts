import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CharacterSection, characterLink } from '../../core/page-links';

export type CharacterTab = 'overview' | CharacterSection;

const TABS: ReadonlyArray<{ readonly id: CharacterTab; readonly label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'raids', label: 'Raids' },
  { id: 'mythic-plus', label: 'Mythic+' },
  { id: 'pvp', label: 'PvP' }
];

@Component({
  selector: 'app-character-tabs',
  imports: [RouterLink],
  templateUrl: './character-tabs.component.html',
  styleUrls: ['./character-tabs.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CharacterTabsComponent {
  readonly character = input.required<{ readonly name: string; readonly realm: string }>();
  readonly active = input.required<CharacterTab>();

  readonly tabs = computed(() => TABS.map(tab => ({
    ...tab,
    link: characterLink(this.character(), tab.id === 'overview' ? undefined : tab.id),
    active: tab.id === this.active()
  })));
}
