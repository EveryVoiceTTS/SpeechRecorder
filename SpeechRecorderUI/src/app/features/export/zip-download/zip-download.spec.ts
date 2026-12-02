import { TestBed } from '@angular/core/testing';
import { ExportZipPlan } from '@speech-recorder/storage-adaptor';

import { STORAGE_ADAPTOR } from '../../../core/storage/storage-adaptor.token';
import { formatBytes, ZipDownload } from './zip-download';

function render(estimatedBytes: number, streamsToDisk: boolean): HTMLElement {
  if (streamsToDisk) {
    vi.stubGlobal('showSaveFilePicker', vi.fn());
  }
  const plan: ExportZipPlan = { layout: 'nested', files: [], audio: [], estimatedBytes };
  TestBed.configureTestingModule({
    imports: [ZipDownload],
    providers: [{ provide: STORAGE_ADAPTOR, useValue: {} }],
  });
  const fixture = TestBed.createComponent(ZipDownload);
  fixture.componentRef.setInput('plan', plan);
  fixture.componentRef.setInput('fileName', 'export.zip');
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('ZipDownload', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('explains the size, the egress allowance and the other limits', () => {
    const element = render(300 * 1024 ** 2, true);
    expect(element.textContent).toContain('about 300 MB');
    expect(element.textContent).toContain('egress');
    expect(element.textContent).toContain('Keep this tab open');
    expect(element.querySelector('a')?.getAttribute('href')).toBe(
      'https://speech-recorder.everyvoice.ca/exporting',
    );
  });

  it("refuses a zip over 1 GB where the browser can't save to disk", () => {
    const element = render(2 * 1024 ** 3, false);
    expect(element.textContent).toContain("can't make one this big");
    expect(element.querySelector('button')).toBeNull();
  });

  it('allows a big zip where the browser saves to disk', () => {
    const element = render(2 * 1024 ** 3, true);
    expect(element.textContent).toContain('about 2.0 GB');
    expect(element.querySelector('button')?.textContent).toContain('Save audio zip');
  });
});

describe('formatBytes', () => {
  it('shows megabytes, then gigabytes', () => {
    expect(formatBytes(1000)).toBe('1 MB');
    expect(formatBytes(250 * 1024 ** 2)).toBe('250 MB');
    expect(formatBytes(1.25 * 1024 ** 3)).toBe('1.3 GB');
  });
});
