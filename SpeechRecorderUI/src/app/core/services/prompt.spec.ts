import { TestBed } from '@angular/core/testing';

import { provideTestConfigService } from '../../../testing/config-service.testing';
import { fakeSupabase, provideFakeSupabase } from '../../../testing/fake-supabase';
import { PromptFilter } from '../models/prompt';
import { onlyRecordable, PromptService } from './prompt';

const ANY: PromptFilter = {
  languageId: null,
  datasetId: null,
  categoryId: null,
  randomized: false,
};

// Without Supabase configured, PromptService serves the mock prompts.
describe('PromptService', () => {
  let service: PromptService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestConfigService()] });
    service = TestBed.inject(PromptService);
  });

  it('returns up to the requested number of prompts', async () => {
    const prompts = await service.nextPrompts(ANY, 5);
    expect(prompts.length).toBe(5);
  });

  it('filters by dataset', async () => {
    const prompts = await service.nextPrompts({ ...ANY, datasetId: 'dataset-beta' }, 10);
    expect(prompts.length).toBeGreaterThan(0);
    expect(prompts.every((p) => p.datasetId === 'dataset-beta')).toBe(true);
  });

  it('leaves out excluded prompts', async () => {
    const prompts = await service.nextPrompts(ANY, 10, [1, 2]);
    expect(prompts.map((p) => p.id)).not.toContain(1);
    expect(prompts.map((p) => p.id)).not.toContain(2);
  });

  it('provides filter options', async () => {
    const options = await service.filterOptions();
    expect(options.datasets.length).toBeGreaterThan(0);
  });
});

describe('onlyRecordable', () => {
  it('leaves out languages, datasets, and categories no active prompt uses', () => {
    const option = (id: string) => ({ id, displayName: id });
    const options = onlyRecordable(
      {
        languages: [option('crk'), option('typo')],
        datasets: [option('animals'), option('retired-set')],
        categories: [option('nature'), option('empty')],
      },
      [
        { language_id: 'crk', dataset_id: 'animals', category_id: 'nature' },
        { language_id: 'crk', dataset_id: 'animals', category_id: null },
      ],
    );

    expect(options.languages.map((o) => o.id)).toEqual(['crk']);
    expect(options.datasets.map((o) => o.id)).toEqual(['animals']);
    expect(options.categories.map((o) => o.id)).toEqual(['nature']);
  });
});

describe('PromptService with Supabase', () => {
  const row = (id: number) => ({
    id,
    text: `Prompt ${id}`,
    secondary_text: null,
    language_id: 'crk',
    dataset_id: 'animals',
    category_id: null,
    external_id: `a${id}`,
    previously_recorded: id === 2,
  });

  function setUp(supabase: ReturnType<typeof fakeSupabase>): PromptService {
    TestBed.configureTestingModule({ providers: provideFakeSupabase(supabase.client) });
    return TestBed.inject(PromptService);
  }

  it('asks next_prompts for extra prompts to make up for the excluded ones', async () => {
    const supabase = fakeSupabase({}, { next_prompts: [row(1), row(2), row(3)] });
    const service = setUp(supabase);

    const prompts = await service.nextPrompts({ ...ANY, languageId: 'crk' }, 2, [1]);

    expect(supabase.rpc).toHaveBeenCalledWith('next_prompts', {
      p_language_id: 'crk',
      p_dataset_id: null,
      p_category_id: null,
      p_limit: 3,
      p_randomize: false,
    });
    expect(prompts.map((prompt) => prompt.id)).toEqual([2, 3]);
    expect(prompts[0]).toMatchObject({ externalId: 'a2', previouslyRecorded: true });
  });

  it('reads the filter choices, naming datasets by id when they have no name', async () => {
    const service = setUp(
      fakeSupabase({
        language: { data: [{ id: 'crk', display_name: 'Plains Cree' }], error: null },
        dataset: {
          data: [
            { id: 'animals', name: 'Animals', retired_at: null },
            { id: 'old', name: null, retired_at: '2026-11-01T00:00:00Z' },
          ],
          error: null,
        },
        category: { data: [], error: null },
      }),
    );

    const options = await service.filterOptions();

    expect(options.languages).toEqual([{ id: 'crk', displayName: 'Plains Cree' }]);
    expect(options.datasets).toEqual([
      { id: 'animals', displayName: 'Animals', retired: false },
      { id: 'old', displayName: 'old', retired: true },
    ]);
  });

  it('reports a failed query', async () => {
    const service = setUp(
      fakeSupabase({ category: { data: null, error: { message: 'permission denied' } } }),
    );

    await expect(service.filterOptions()).rejects.toThrow(
      "Couldn't load prompt filters: permission denied",
    );
  });
});
