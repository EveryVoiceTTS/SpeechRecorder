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
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  function buttonLabels(): (string | undefined)[] {
    return Array.from(fixture.nativeElement.querySelectorAll('button')).map((b) =>
      (b as HTMLButtonElement).textContent?.trim(),
    );
  }

  it('shows a labeled record button when there is no recording yet', () => {
    const button = fixture.nativeElement.querySelector('.record-button') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Start recording');
  });

  it('emits toggleRecording on click', () => {
    let emitted = false;
    component.toggleRecording.subscribe(() => (emitted = true));

    (fixture.nativeElement.querySelector('.record-button') as HTMLButtonElement).click();

    expect(emitted).toBe(true);
  });

  it('shows the elapsed time against the maximum while recording', async () => {
    fixture.componentRef.setInput('recording', true);
    fixture.componentRef.setInput('maxDurationMs', 15000);
    await fixture.whenStable();

    const message = fixture.nativeElement.querySelector('.recording-controls__message');
    expect(message.querySelector('[role="status"]').textContent).toBe('Recording');
    expect(message.textContent).toContain('0:00 of 0:15');
  });

  it('offers Skip in every state, but not while recording', async () => {
    expect(buttonLabels()).toContain('Skip this prompt');

    fixture.componentRef.setInput('recording', true);
    await fixture.whenStable();
    const skip = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
      (b) => (b as HTMLButtonElement).textContent?.trim() === 'Skip this prompt',
    ) as HTMLButtonElement;
    expect(skip.disabled).toBe(true);
  });

  it('offers Accept and Re-record for a recording that is not accepted yet', async () => {
    fixture.componentRef.setInput('takeUrl', 'blob:take');
    await fixture.whenStable();

    expect(buttonLabels()).toContain('Accept');
    expect(buttonLabels()).toContain('Re-record');
  });
});
