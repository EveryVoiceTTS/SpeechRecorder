import { TestBed } from '@angular/core/testing';
import { ExportResult } from '@speech-recorder/storage-adaptor';

import { PromptService } from '../../core/services/prompt';
import { ReviewService } from '../../core/services/review';
import { STORAGE_ADAPTOR } from '../../core/storage/storage-adaptor.token';
import { ExportPage } from './export-page';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

async function render(result: ExportResult | Error, available = true) {
  const exportDataset =
    result instanceof Error ? vi.fn().mockRejectedValue(result) : vi.fn().mockResolvedValue(result);
  TestBed.configureTestingModule({
    imports: [ExportPage],
    providers: [
      { provide: STORAGE_ADAPTOR, useValue: { exportDataset } },
      {
        provide: ReviewService,
        useValue: { available, speakers: async () => [{ id: 's1', displayName: 'Mary' }] },
      },
      {
        provide: PromptService,
        useValue: {
          filterOptions: async () => ({
            languages: [{ id: 'crk', displayName: 'Plains Cree' }],
            datasets: [],
            categories: [],
          }),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(ExportPage);
  await settle();
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const clickCreate = async (label = 'Save list to storage only') => {
    Array.from(element.querySelectorAll('button'))
      .find((b) => b.textContent?.includes(label))!
      .click();
    await settle();
    fixture.detectChanges();
  };
  const tick = (label: string) => {
    const box = Array.from(element.querySelectorAll('mat-checkbox')).find((c) =>
      c.textContent?.includes(label),
    );
    (box!.querySelector('input') as HTMLInputElement).click();
    fixture.detectChanges();
  };
  return { element, exportDataset, clickCreate, tick };
}

describe('ExportPage', () => {
  it('explains that exporting needs Supabase', async () => {
    const { element } = await render({ folder: '', clipCount: 0, files: [] }, false);
    expect(element.textContent).toContain('Exporting needs a Supabase project');
  });

  it('exports valid clips by default, and offers the metadata as one zip', async () => {
    const { element, exportDataset, clickCreate } = await render({
      folder: 'exports/2026-12-02T10-00-00-000Z',
      clipCount: 3,
      files: [{ name: 'metadata.psv', url: 'https://signed/metadata.psv' }],
    });

    await clickCreate();

    expect(exportDataset).toHaveBeenCalledWith({
      statuses: ['valid'],
      languageIds: [],
      datasetIds: [],
      speakerIds: [],
    });
    expect(element.textContent).toContain('Exported 3 clips');
    // One button downloads all the metadata files, instead of a link for each.
    expect(element.querySelector('a[href="https://signed/metadata.psv"]')).toBeNull();
    const download = Array.from(element.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Download metadata (zip)'),
    );
    expect(download).toBeTruthy();
  });

  it('prepares a zip, with the flat layout when ticked', async () => {
    const { element, exportDataset, clickCreate, tick } = await render({
      folder: 'exports/2026-12-02T10-00-00-000Z',
      clipCount: 1,
      files: [],
      zip: {
        layout: 'flat',
        files: [],
        audio: [{ clipId: 'c1', path: 'wavs/c1.wav', url: 'https://signed/c1.wav' }],
        estimatedBytes: 5 * 1024 ** 2,
      },
    });

    tick('wavs/');
    await clickCreate('Prepare zip');

    expect(exportDataset.mock.calls[0][0].zipLayout).toBe('flat');
    expect(element.querySelector('app-zip-download')?.textContent).toContain('about 5 MB');
  });

  it('adds unreviewed and invalid clips when ticked', async () => {
    const { exportDataset, clickCreate, tick } = await render({
      folder: 'x',
      clipCount: 0,
      files: [],
    });

    tick('not reviewed yet');
    tick('marked invalid');
    await clickCreate();

    expect(exportDataset.mock.calls[0][0].statuses).toEqual(['valid', 'unreviewed', 'invalid']);
  });

  it('says when nothing matches', async () => {
    const { element, clickCreate } = await render({ folder: 'x', clipCount: 0, files: [] });
    await clickCreate();
    expect(element.textContent).toContain('No clips match these choices');
  });

  it('shows why an export failed', async () => {
    const { element, clickCreate } = await render(new Error('Only coordinators can do that.'));
    await clickCreate();
    expect(element.textContent).toContain("Couldn't create the export: Only coordinators");
  });
});
