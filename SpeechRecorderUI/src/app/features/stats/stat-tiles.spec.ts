import { TestBed } from '@angular/core/testing';

import { StatTiles } from './stat-tiles';

describe('StatTiles', () => {
  it('shows each label with its value', async () => {
    const fixture = TestBed.createComponent(StatTiles);
    fixture.componentRef.setInput('label', 'Totals');
    fixture.componentRef.setInput('tiles', [
      { label: 'Clips today', value: '3' },
      { label: 'Total clips', value: '40' },
    ]);
    await fixture.whenStable();

    const items = [...fixture.nativeElement.querySelectorAll('li')].map((li: HTMLElement) => [
      li.querySelector('.stat-tiles__label')?.textContent?.trim(),
      li.querySelector('.stat-tiles__value')?.textContent?.trim(),
    ]);
    expect(items).toEqual([
      ['Clips today', '3'],
      ['Total clips', '40'],
    ]);
    expect(fixture.nativeElement.querySelector('ul').getAttribute('aria-label')).toBe('Totals');
  });
});
