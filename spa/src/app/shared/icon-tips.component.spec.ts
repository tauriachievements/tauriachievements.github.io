import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { IconTipText, IconTipsComponent } from './icon-tips.component';

@Component({
  imports: [IconTipsComponent],
  template: `
    <app-icon-tips [spells]="spells" [items]="items" [instant]="instant()">
      <a class="talent" data-tip="Chi Burst" data-tip-spell="123986"></a>
      <a class="trinket" data-tip="Memento" data-tip-note="Item level 860"></a>
      <a class="loot" data-tip="Swarming Plaguehive" data-tip-item="123986"></a>
    </app-icon-tips>
  `
})
class HostComponent {
  readonly instant = signal(false);
  spells: ReadonlyMap<number, IconTipText> = new Map([
    [123986, { details: '40 yd range · 1 sec cast', description: 'Hurls a torrent of Chi energy.' }]
  ]);
  items: ReadonlyMap<number, IconTipText> = new Map([
    [123986, { details: 'Trinket', stats: '+766 Intellect', secondaryStats: '+1295 Haste', description: 'Equip: A swarm of carrion insects.' }]
  ]);
}

function hover(target: Element): void {
  const event = new MouseEvent('pointerover', { bubbles: true });
  Object.defineProperty(event, 'pointerType', { value: 'mouse' });
  target.dispatchEvent(event);
}

async function render() {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  const element: HTMLElement = fixture.nativeElement;
  const text = (selector: string) => element.querySelector(selector)!.textContent;
  return { fixture, element, text };
}

describe('IconTipsComponent', () => {
  it("adds a spell's details and description under its name", async () => {
    const { element, text } = await render();

    hover(element.querySelector('.talent')!);

    expect(element.querySelector('.icon-tip')!.classList.contains('shown')).toBe(true);
    expect([text('.icon-tip b'), text('.icon-tip-details'), text('.icon-tip-description')])
      .toEqual(['Chi Burst', '40 yd range · 1 sec cast', 'Hurls a torrent of Chi energy.']);
  });

  it("shows an item's own text, even where a spell has the same id", async () => {
    const { element, text } = await render();

    hover(element.querySelector('.loot')!);

    expect([text('.icon-tip b'), text('.icon-tip-details'), text('.icon-tip-stats'), text('.icon-tip-secondary'), text('.icon-tip-description')])
      .toEqual(['Swarming Plaguehive', 'Trinket', '+766 Intellect', '+1295 Haste', 'Equip: A swarm of carrion insects.']);

    hover(element.querySelector('.talent')!);
    expect([text('.icon-tip-stats'), text('.icon-tip-secondary')]).toEqual(['', '']);
  });

  it('clears them for an icon without a spell', async () => {
    const { element, text } = await render();

    hover(element.querySelector('.talent')!);
    hover(element.querySelector('.trinket')!);

    expect([text('.icon-tip b'), text('.icon-tip-note'), text('.icon-tip-details'), text('.icon-tip-description')])
      .toEqual(['Memento', 'Item level 860', '', '']);
  });

  it('appears without motion where a page asks for an instant tooltip', async () => {
    const { fixture, element } = await render();
    const isInstant = () => element.querySelector('.icon-tip')!.classList.contains('instant');

    expect(isInstant()).toBe(false);
    fixture.componentInstance.instant.set(true);
    fixture.detectChanges();
    expect(isInstant()).toBe(true);
  });
});
