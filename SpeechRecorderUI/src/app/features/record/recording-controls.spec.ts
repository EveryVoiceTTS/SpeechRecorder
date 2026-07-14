import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RecordingControls } from './recording-controls';

describe('RecordingControls', () => {
  let component: RecordingControls;
  let fixture: ComponentFixture<RecordingControls>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecordingControls],
    }).compileComponents();

    fixture = TestBed.createComponent(RecordingControls);
    fixture.componentRef.setInput('recorderState', 'idle');
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows a labeled record button when idle', () => {
    const button = fixture.nativeElement.querySelector('.record-button') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Start recording');
  });

  it('emits record on click', () => {
    let emitted = false;
    component.record.subscribe(() => (emitted = true));

    (fixture.nativeElement.querySelector('.record-button') as HTMLButtonElement).click();

    expect(emitted).toBe(true);
  });
});
