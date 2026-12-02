import { ExportZipPlan, RecordingNotFoundError } from '@speech-recorder/storage-adaptor';

import { downloadFilesAsZip, zipEntries } from './export-zip';

const plan: ExportZipPlan = {
  layout: 'flat',
  files: [{ name: 'metadata.psv', content: 'basename|raw_text\n' }],
  audio: [
    { clipId: 'c1', path: 'wavs/c1.wav', url: 'https://signed/c1' },
    { clipId: 'c2', path: 'wavs/c2.wav', url: 'https://signed/c2-expired' },
    { clipId: 'c3', path: 'wavs/c3.wav', url: null },
    { clipId: 'c4', path: 'wavs/c4.wav', url: 'https://signed/c4-gone' },
  ],
  estimatedBytes: 0,
};

describe('zipEntries', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('adds the metadata, then each clip, then lists the missing audio', async () => {
    // Links ending in "-expired" or "-gone" fail; every other link works.
    const fails = (url: string) => url.endsWith('-expired') || url.endsWith('-gone');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => new Response('wav', { status: fails(url) ? 400 : 200 })),
    );
    const freshLink = vi.fn(async (clipId: string) => {
      if (clipId === 'c4') throw new RecordingNotFoundError();
      return `https://fresh/${clipId}`;
    });
    const progress: number[] = [];
    const missing: ExportZipPlan['audio'] = [];

    const names: string[] = [];
    for await (const entry of zipEntries(plan, missing, {
      freshLink,
      onProgress: (done) => progress.push(done),
    })) {
      names.push(entry.name);
    }

    // c2's link had expired, so a fresh one was used; c3 and c4 have no audio.
    expect(names).toEqual(['metadata.psv', 'wavs/c1.wav', 'wavs/c2.wav', 'missing-audio.txt']);
    expect(freshLink).toHaveBeenCalledWith('c2');
    expect(missing.map((clip) => clip.clipId)).toEqual(['c3', 'c4']);
    expect(progress).toEqual([1, 2, 3, 4]);
  });
});

describe('downloadFilesAsZip', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says which file failed when a link no longer works', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 400 })),
    );

    await expect(
      downloadFilesAsZip([{ name: 'clips.json', url: 'https://signed/clips.json' }], 'm.zip'),
    ).rejects.toThrow("clips.json couldn't be fetched");
  });

  it('downloads the files as one zip', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}')),
    );
    const createObjectURL = vi.fn(() => 'blob:zip');
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    await downloadFilesAsZip(
      [
        { name: 'metadata.psv', url: 'https://signed/metadata.psv' },
        { name: 'clips.json', url: 'https://signed/clips.json' },
      ],
      'm.zip',
    );

    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });
});
