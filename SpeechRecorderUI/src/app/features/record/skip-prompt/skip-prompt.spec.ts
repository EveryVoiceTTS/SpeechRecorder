import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SkipPrompt } from './skip-prompt';

describe('SkipPrompt', () => {
  let fixture: ComponentFixture<SkipPrompt>;
  let skipped: string[];

  async function render(reasons: string[], allowOther = true): Promise<HTMLElement> {
    fixture = TestBed.createComponent(SkipPrompt);
    fixture.componentRef.setInput('reasons', reasons);
    fixture.componentRef.setInput('allowOther', allowOther);
    skipped = [];
    fixture.componentInstance.skip.subscribe((reason) => skipped.push(reason));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    await click(element, 'Skip this prompt');
    return element;
  }

  async function click(element: HTMLElement, label: string): Promise<void> {
    Array.from(element.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === label)!
      .click();
    await fixture.whenStable();
  }

  async function choose(element: HTMLElement, label: string): Promise<void> {
    Array.from(element.querySelectorAll('mat-radio-button'))
      .find((r) => r.textContent?.trim() === label)!
      .querySelector('input')!
      .click();
    await fixture.whenStable();
  }

  async function type(element: HTMLElement, text: string): Promise<void> {
    const input = element.querySelector('input[matInput]') as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  it('asks for a typed reason when the config lists none', async () => {
    const element = await render([]);
    expect(element.querySelector('mat-radio-group')).toBeNull();

    await type(element, '  Too long  ');
    await click(element, 'Confirm skip');
    expect(skipped).toEqual(['Too long']);
  });

  it('offers the listed reasons', async () => {
    const element = await render(['Has a mistake', 'Hard to say']);
    expect(element.querySelector('input[matInput]')).toBeNull(); // until "Other"

    await choose(element, 'Hard to say');
    await click(element, 'Confirm skip');
    expect(skipped).toEqual(['Hard to say']);
  });

  it('takes a typed reason for "Other"', async () => {
    const element = await render(['Has a mistake']);
    await choose(element, 'Other');
    await type(element, 'Rude word');
    await click(element, 'Confirm skip');
    expect(skipped).toEqual(['Rude word']);
  });

  it('leaves out "Other" when the config turns it off', async () => {
    const element = await render(['Has a mistake'], false);
    const options = Array.from(element.querySelectorAll('mat-radio-button')).map((r) =>
      r.textContent?.trim(),
    );
    expect(options).toEqual(['Has a mistake']);
  });

  it('skips without a reason if none is chosen', async () => {
    const element = await render(['Has a mistake']);
    await click(element, 'Confirm skip');
    expect(skipped).toEqual(['']);
  });
});
