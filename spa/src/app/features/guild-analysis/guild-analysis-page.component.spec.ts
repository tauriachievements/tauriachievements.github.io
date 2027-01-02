import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { GuildAnalysis, GuildAnalysisPlayer } from './guild-analysis';
import { GuildAnalysisPageComponent } from './guild-analysis-page.component';
import { GuildScoresFile } from './guild-scores';

function player(name: string, artifactTraits: number): GuildAnalysisPlayer {
  return { name, race: 10, gender: 0, class: 3, playedTime: 0, achievementPoints: 0, artifactRelics: 0, artifactTraits, itemLevel: 880 };
}

const ANALYSIS: GuildAnalysis = {
  timestamp: '2027-01-01 09:53:58 CET',
  guild: { name: 'Competence Optional', realm: 'Evermoon', faction: 'Horde' },
  players: [player('Arokh', 54), player('Sósa', 53), player('Nobody', 52)]
};

const SCORES: GuildScoresFile = {
  v: 1,
  difficulties: [
    { slug: 'mythic', name: 'Mythic', shortName: 'M', tiers: {} },
    { slug: 'heroic', name: 'Heroic', shortName: 'HC', tiers: {} }
  ],
  players: {
    Arokh: { mythicPlus: 1304.4, raid: { score: 4914, difficulty: 'mythic', role: 'dps' } },
    Sósa: { mythicPlus: 1400, raid: { score: 6000, difficulty: 'heroic', role: 'dps' } }
  }
};

describe('GuildAnalysisPageComponent', () => {
  let fixture: ComponentFixture<GuildAnalysisPageComponent>;
  let page: HTMLElement;

  async function open(scores: GuildScoresFile | null): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              data: { guild: { key: 'competence-optional', guid: '', name: 'Competence Optional', realm: 'Evermoon' }, analysis: ANALYSIS, scores },
              queryParamMap: convertToParamMap({})
            }
          }
        }
      ]
    });
    fixture = TestBed.createComponent(GuildAnalysisPageComponent);
    page = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  }

  const textOf = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
  const names = () => [...page.querySelectorAll('.player-name')].map(textOf);
  const column = (label: string) =>
    [...page.querySelectorAll<HTMLElement>('tbody td')].filter(cell => cell.dataset['label'] === label).map(textOf);

  async function search(value: string): Promise<void> {
    const input = page.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  describe('with scores', () => {
    beforeEach(() => open(SCORES));

    it('shows each member\'s Mythic+ and raid score, and a dash for a member without one', () => {
      expect(column('M+ score')).toEqual(['1,304.4', '1,400', '–']);
      expect(column('Raid score')).toEqual(['4,914 M', '6,000 HC', '–']);
    });

    it('sorts by a score from its header', async () => {
      const header = [...page.querySelectorAll<HTMLButtonElement>('th button')].find(button => button.textContent?.includes('M+'))!;
      header.click();
      await fixture.whenStable();

      expect(names()).toEqual(['Sósa', 'Arokh', 'Nobody']);
    });

    it('finds members as you type, says when nobody matches, and Reset clears the search', async () => {
      await search('sosa');
      expect(names()).toEqual(['Sósa']);

      await search('zzz');
      expect(names()).toEqual([]);
      expect(page.querySelector('.empty-roster')?.textContent).toContain('No members match');

      page.querySelector<HTMLButtonElement>('.filter-reset')!.click();
      await fixture.whenStable();
      expect(names()).toEqual(['Arokh', 'Sósa', 'Nobody']);
      expect(page.querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe('');
    });
  });

  it('still shows the roster when the scores didn\'t load', async () => {
    await open(null);

    expect(names()).toEqual(['Arokh', 'Sósa', 'Nobody']);
    expect(column('M+ score')).toEqual(['–', '–', '–']);
  });
});
