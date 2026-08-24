import { TestBed } from '@angular/core/testing';

import { PromptService } from './prompt';

describe('PromptService', () => {
  let service: PromptService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PromptService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('lists all prompts with no filters', async () => {
    const prompts = await service.listPrompts();
    expect(prompts.length).toBeGreaterThan(0);
  });

  it('filters by dataset', async () => {
    const prompts = await service.listPrompts({ datasetId: 'dataset-beta' });
    expect(prompts.length).toBeGreaterThan(0);
    expect(prompts.every((p) => p.dataset === 'dataset-beta')).toBe(true);
  });

  it('respects limit', async () => {
    const prompts = await service.listPrompts({ limit: 2 });
    expect(prompts.length).toBe(2);
  });
});
