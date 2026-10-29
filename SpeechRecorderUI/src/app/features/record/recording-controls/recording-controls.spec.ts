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

  it('offers Accept and Re-record for a recording that is not accepted yet', async () => {
    fixture.componentRef.setInput('takeUrl', 'blob:take');
    await fixture.whenStable();

    const labels = Array.from(fixture.nativeElement.querySelectorAll('button')).map((b) =>
      (b as HTMLButtonElement).textContent?.trim(),
    );
    expect(labels).toContain('Accept');
    expect(labels).toContain('Re-record');
  });
});
