import { TestBed } from '@angular/core/testing';

import { SentenceService } from './sentence';

describe('SentenceService', () => {
  let service: SentenceService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SentenceService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('lists all sentences with no filters', async () => {
    const sentences = await service.listSentences();
    expect(sentences.length).toBeGreaterThan(0);
  });

  it('filters by dataset', async () => {
    const sentences = await service.listSentences({ datasetId: 'dataset-beta' });
    expect(sentences.length).toBeGreaterThan(0);
    expect(sentences.every((s) => s.dataset === 'dataset-beta')).toBe(true);
  });

  it('respects limit', async () => {
    const sentences = await service.listSentences({ limit: 2 });
    expect(sentences.length).toBe(2);
  });
});
