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

describe('zipEntries downloading ahead', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('downloads up to three clips at once, and keeps them in order', async () => {
    const clips = ['a', 'b', 'c', 'd', 'e'].map((id) => ({
      clipId: id,
      path: `wavs/${id}.wav`,
      url: `https://signed/${id}`,
    }));
    // Each download waits until the test finishes it, in any order.
    const pending = new Map<string, () => void>();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (url: string) =>
          new Promise<Response>((resolve) =>
            pending.set(url.slice(-1), () => resolve(new Response(url))),
          ),
      ),
    );
    const entries = zipEntries({ ...plan, files: [], audio: clips }, [], {
      freshLink: vi.fn(),
      onProgress: () => undefined,
    });

    const first = entries.next();
    await vi.waitFor(() => expect(pending.size).toBe(3));
    expect([...pending.keys()]).toEqual(['a', 'b', 'c']);

    // The third and second finish before the first; the zip still starts with "a".
    pending.get('c')!();
    pending.get('b')!();
    pending.get('a')!();
    expect((await first).value?.name).toBe('wavs/a.wav');

    // Asking for the next clip (once "a" is written) starts "d".
    const second = entries.next();
    await vi.waitFor(() => expect(pending.has('d')).toBe(true));
    pending.get('d')!();
    const names = [(await second).value?.name, (await entries.next()).value?.name];

    const fourth = entries.next();
    await vi.waitFor(() => expect(pending.has('e')).toBe(true));
    pending.get('e')!();
    names.push((await fourth).value?.name, (await entries.next()).value?.name);
    expect(names).toEqual(['wavs/b.wav', 'wavs/c.wav', 'wavs/d.wav', 'wavs/e.wav']);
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
