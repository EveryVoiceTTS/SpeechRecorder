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
    fixture.componentRef.setInput('completed', 2);
    fixture.componentRef.setInput('total', 5);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders progress out of the total', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('2 of 5');
  });
});
