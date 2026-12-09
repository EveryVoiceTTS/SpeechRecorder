import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { fakeSupabase, provideFakeSupabase } from '../../../testing/fake-supabase';
import { PromptUpload } from '../models/prompt';
import { compareWithExisting, PromptImportService } from './prompt-import';

describe('compareWithExisting', () => {
  it('sorts matching external ids into unchanged and changed, and ignores the rest', () => {
    const matches = compareWithExisting(
      [
        { text: 'Dog', secondaryText: null, externalId: 'a1' },
        { text: 'Cat', secondaryText: 'chat', externalId: 'a2' },
        { text: 'Horse', secondaryText: null, externalId: 'a3' },
        { text: 'Bird', secondaryText: null, externalId: null },
      ],
      [
        { external_id: 'a1', text: 'Dog', secondary_text: null },
        { external_id: 'a2', text: 'Cat', secondary_text: null },
      ],
    );

    expect(matches.unchanged.map((match) => match.externalId)).toEqual(['a1']);
    expect(matches.changed).toEqual([
      {
        externalId: 'a2',
        existing: { text: 'Cat', secondaryText: null },
        uploaded: { text: 'Cat', secondaryText: 'chat' },
      },
    ]);
  });
});

describe('PromptImportService', () => {
  function setUp(supabase: ReturnType<typeof fakeSupabase>): PromptImportService {
    TestBed.configureTestingModule({ providers: provideFakeSupabase(supabase.client) });
    return TestBed.inject(PromptImportService);
  }

  const upload: PromptUpload = {
    languageId: 'crk',
    newLanguageName: 'Plains Cree',
    datasetId: 'animals',
    newDataset: { name: 'Animals', source: 'animals.psv' },
    categoryId: null,
    newCategoryName: null,
    prompts: [{ text: 'Dog', secondaryText: null, externalId: 'a1' }],
    updateChanged: true,
  };

  it('creates the new language and dataset, then saves the prompts in one call', async () => {
    const result = { added: 1, updated: 0, unchanged: 0, kept: 0 };
    const supabase = fakeSupabase({}, { import_prompts: result });
    const service = setUp(supabase);

    expect(await service.importPrompts(upload)).toEqual(result);

    expect(supabase.queries['language'].calls).toEqual([
      ['insert', [{ id: 'crk', display_name: 'Plains Cree' }]],
    ]);
    expect(supabase.queries['dataset'].calls).toEqual([
      ['insert', [{ id: 'animals', name: 'Animals', source: 'animals.psv' }]],
    ]);
    expect(supabase.queries['category']).toBeUndefined();
    expect(supabase.rpc).toHaveBeenCalledWith('import_prompts', {
      p_language_id: 'crk',
      p_dataset_id: 'animals',
      p_category_id: null,
      p_prompts: [{ text: 'Dog', secondary_text: null, external_id: 'a1' }],
      p_update_changed: true,
    });
  });

  it("stops before saving prompts if a new language can't be created", async () => {
    const supabase = fakeSupabase({
      language: { error: { message: 'duplicate key value' } },
    });
    const service = setUp(supabase);

    await expect(service.importPrompts(upload)).rejects.toThrow(
      "Couldn't save to language: duplicate key value",
    );
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('only looks up prompts that have an external id', async () => {
    const supabase = fakeSupabase(
      {},
      { match_uploaded_prompts: [{ external_id: 'a1', text: 'Dog', secondary_text: null }] },
    );
    const service = setUp(supabase);

    const matches = await service.matchExisting('animals', [
      { text: 'Dog', secondaryText: null, externalId: 'a1' },
      { text: 'Cat', secondaryText: null, externalId: null },
    ]);

    expect(supabase.rpc).toHaveBeenCalledWith('match_uploaded_prompts', {
      p_dataset_id: 'animals',
      p_external_ids: ['a1'],
    });
    expect(matches.unchanged).toHaveLength(1);

    supabase.rpc.mockClear();
    await service.matchExisting('animals', [
      { text: 'Cat', secondaryText: null, externalId: null },
    ]);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
});
