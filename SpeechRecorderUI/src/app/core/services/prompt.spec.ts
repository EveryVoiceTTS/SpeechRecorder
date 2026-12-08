import { TestBed } from '@angular/core/testing';

import { provideTestConfigService } from '../../../testing/config-service.testing';
import { PromptFilter } from '../models/prompt';
import { onlyRecordable, PromptService } from './prompt';

const ANY: PromptFilter = {
  languageId: null,
  datasetId: null,
  categoryId: null,
  randomized: false,
};

// Without Supabase configured, PromptService serves the mock prompts.
// TODO: expand tests to cover the Supabase path with a mocked client.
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
