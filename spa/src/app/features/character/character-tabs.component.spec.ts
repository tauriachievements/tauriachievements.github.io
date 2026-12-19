import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { CharacterTabsComponent } from './character-tabs.component';

function render(active: 'overview' | 'raids' | 'mythic-plus' | 'pvp') {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(CharacterTabsComponent);
  fixture.componentRef.setInput('character', { name: 'Sósa', realm: 'Evermoon' });
  fixture.componentRef.setInput('active', active);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('CharacterTabsComponent', () => {
  it('links the overview and the three sections of the character', () => {
    const links = [...render('raids').querySelectorAll('a')];

    expect(links.map(link => link.textContent?.trim())).toEqual(['Overview', 'Raids', 'Mythic+', 'PvP']);
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/s%C3%B3sa-evermoon',
      '/s%C3%B3sa-evermoon/raids',
      '/s%C3%B3sa-evermoon/mythic-plus',
      '/s%C3%B3sa-evermoon/pvp'
    ]);
  });

  it('marks the tab the reader is on', () => {
    const links = [...render('pvp').querySelectorAll('a')];

    expect(links.map(link => link.getAttribute('aria-current'))).toEqual([null, null, null, 'page']);
    expect(links[3].classList).toContain('active');
  });
});
