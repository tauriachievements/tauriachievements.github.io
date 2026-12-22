import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { SpecTierListComponent } from './spec-tier-list.component';
import { RoleTierList, SPEC_TIERS, TierSpec } from './tier-list';

function spec(id: number, name: string, count: number): TierSpec {
  return {
    id, classId: 6, name, color: '#c41f3b', art: `assets/spec-art/${id}.webp`, score: 2000, count, percentOfBest: 100,
    fewPlayers: count < 10, note: '2,000 Mythic+ score', label: `${name}, S tier`, rankingsQuery: { view: 'players', class: 6, spec: name }
  };
}

const tanks: RoleTierList = {
  role: 'tank',
  title: 'Tank',
  characterCount: 1234,
  rows: SPEC_TIERS.map((tier, index) => ({ tier, specs: index === 0 ? [spec(250, 'Blood', 12), spec(581, 'Vengeance', 3)] : [] })),
  unplayed: ['Guardian Druid', 'Brewmaster Monk']
};

const healers: RoleTierList = {
  role: 'healer',
  title: 'Heal',
  characterCount: 0,
  rows: SPEC_TIERS.map(tier => ({ tier, specs: [] })),
  unplayed: []
};

async function render(lists: RoleTierList[], link: string, scope: string) {
  await TestBed.configureTestingModule({
    imports: [SpecTierListComponent],
    providers: [provideRouter([])]
  }).compileComponents();
  const fixture = TestBed.createComponent(SpecTierListComponent);
  fixture.componentRef.setInput('lists', lists);
  fixture.componentRef.setInput('link', link);
  fixture.componentRef.setInput('scope', scope);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SpecTierListComponent', () => {
  it('draws every tier of each list, with a link per spec to the rankings the page names', async () => {
    const element = await render([tanks], '/mythic-plus', 'this season');

    expect([...element.querySelectorAll('.tier-label')].map(label => label.textContent?.trim())).toEqual(['S', 'A', 'B', 'C', 'F']);
    const links = [...element.querySelectorAll<HTMLAnchorElement>('a.tier-spec')];
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/mythic-plus?view=players&class=6&spec=Blood',
      '/mythic-plus?view=players&class=6&spec=Vengeance'
    ]);
    expect(links.map(link => link.getAttribute('aria-label'))).toEqual(['Blood, S tier', 'Vengeance, S tier']);
    expect([...element.querySelectorAll('.few-players')].map(badge => badge.textContent?.trim())).toEqual(['3']);
    expect(element.querySelector('.tier-count')?.textContent?.trim()).toBe('1,234 characters');
  });

  it("names the specs nobody played and a list nobody was scored in, in the page's own scope", async () => {
    const element = await render([tanks, healers], '/raid-logs/leaderboard', 'on Mythic');

    expect(element.querySelector('.unplayed')?.textContent?.trim()).toBe('Not played on Mythic: Guardian Druid, Brewmaster Monk.');
    expect(element.querySelector('.empty-note')?.textContent?.trim()).toBe('No Heal scores were logged on Mythic.');
  });
});
