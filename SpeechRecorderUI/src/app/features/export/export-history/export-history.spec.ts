import { TestBed } from '@angular/core/testing';

import type { ExportManifest, PastExport } from '../../../core/models/export';
import { STORAGE_ADAPTOR } from '../../../core/storage/storage-adaptor.token';
import { ExportHistory } from './export-history';

const manifest: ExportManifest = {
  created_at: '2026-12-08T10:00:00.000Z',
  initiated_by: { id: 'c1', display_name: 'Coordinator' },
  clip_count: 12,
  storage_folder: 'exports/2026-12-08T10-00-00-000Z',
  zip_layout: null,
  filters: {
    review_statuses: ['valid'],
    language_ids: ['crk'],
    dataset_ids: null,
    speaker_ids: null,
    recorded_from: null,
    recorded_before: null,
  },
};

const exports: PastExport[] = [
  {
    folder: manifest.storage_folder,
    files: [{ name: 'export.json', url: 'https://signed/good/export.json' }],
  },
  {
    folder: 'exports/2026-12-01T10-00-00-000Z',
    files: [{ name: 'export.json', url: 'https://signed/broken/export.json' }],
  },
];

describe('ExportHistory', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function render(listExports: () => Promise<PastExport[]>) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('good')
          ? new Response(JSON.stringify(manifest))
          : new Response('', { status: 404 }),
      ),
    );
    TestBed.configureTestingModule({
      imports: [ExportHistory],
      providers: [{ provide: STORAGE_ADAPTOR, useValue: { listExports } }],
    });
    const fixture = TestBed.createComponent(ExportHistory);
    fixture.componentRef.setInput('names', new Map([['crk', 'Plains Cree']]));
    await fixture.whenStable();
    return fixture;
  }

  it('lists earlier exports, with who made them and their choices', async () => {
    const fixture = await render(async () => exports);
    const text = (fixture.nativeElement as HTMLElement).textContent;

    expect(text).toContain('12 clips · by Coordinator');
    expect(text).toContain('Languages: Plains Cree');
    expect(text).toContain("Its details (export.json) couldn't be read.");
  });

  it('hands an export’s choices to the form', async () => {
    const fixture = await render(async () => exports);
    const used: ExportManifest[] = [];
    fixture.componentInstance.useFilters.subscribe((m) => used.push(m));

    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Use these choices'))!
      .click();

    expect(used).toEqual([manifest]);
  });

  it('says when there are none, and when they cannot be listed', async () => {
    expect((await render(async () => [])).nativeElement.textContent).toContain('No exports yet.');
    TestBed.resetTestingModule();
    const failing = await render(async () => {
      throw new Error('offline');
    });
    expect(failing.nativeElement.textContent).toContain("Couldn't list earlier exports");
  });
});
