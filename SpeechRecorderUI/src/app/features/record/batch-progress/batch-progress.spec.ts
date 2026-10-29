import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BatchProgress } from './batch-progress';

describe('BatchProgress', () => {
  let component: BatchProgress;
  let fixture: ComponentFixture<BatchProgress>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BatchProgress],
    }).compileComponents();

    fixture = TestBed.createComponent(BatchProgress);
    fixture.componentRef.setInput('statuses', [
      'accepted',
      'accepted',
      'pending',
      'empty',
      'empty',
    ]);
    fixture.componentRef.setInput('currentIndex', 2);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('shows one box per prompt, marking the current one', () => {
    const pills = fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    expect(pills.length).toBe(5);
    expect(pills[2].getAttribute('aria-current')).toBe('step');
    expect(pills[0].getAttribute('aria-label')).toBe('Prompt 1: accepted');
  });

  it('counts accepted prompts', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('2 of 5 recorded');
  });

  it('emits the index of a clicked box', () => {
    let selected: number | undefined;
    component.selectSlot.subscribe((index) => (selected = index));

    (fixture.nativeElement.querySelectorAll('button')[3] as HTMLButtonElement).click();

    expect(selected).toBe(3);
  });
});
