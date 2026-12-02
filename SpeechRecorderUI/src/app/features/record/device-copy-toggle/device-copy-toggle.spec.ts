import { TestBed } from '@angular/core/testing';

import { DeviceCopyService } from '../../../core/storage/device-copy';
import { DeviceCopyToggle } from './device-copy-toggle';

function render(mode: 'off' | 'optional' | 'always', supported: boolean): HTMLElement {
  const setEnabled = vi.fn();
  TestBed.configureTestingModule({
    imports: [DeviceCopyToggle],
    providers: [
      {
        provide: DeviceCopyService,
        useValue: { mode, supported, enabled: () => false, setEnabled },
      },
    ],
  });
  const fixture = TestBed.createComponent(DeviceCopyToggle);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('DeviceCopyToggle', () => {
  it('shows nothing when the community turned the device copy off', () => {
    expect(render('off', true).textContent?.trim()).toBe('');
  });

  it('offers a toggle when the copy is optional', () => {
    expect(render('optional', true).querySelector('mat-slide-toggle')?.textContent).toContain(
      'Also save a copy on this computer',
    );
  });

  it('says a copy is always saved', () => {
    expect(render('always', true).textContent).toContain('also saved on this computer');
  });

  it('explains when the browser cannot save a copy', () => {
    expect(render('always', false).textContent).toContain('Use Chrome or Edge');
  });
});
