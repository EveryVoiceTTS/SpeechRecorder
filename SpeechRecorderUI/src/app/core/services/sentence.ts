import { Service } from '@angular/core';

import { Sentence, SentenceFilter } from '../models/sentence';

/**
 * Sample prompts, shaped like StorageAdaptor/mock/sentences.ts, so the
 * Record flow has something realistic to display.
 *
 * TODO: replace with a real data source. Note the ADR's own `listSentences`
 * comment on the StorageAdaptor interface questions whether sentences even
 * belong behind the storage adaptor -- see
 * internal_documentation/implementation-plan.md open question 4.
 */
const MOCK_SENTENCES: Sentence[] = [
  {
    id: 'sent-001',
    text: 'The sun rises over the mountains in the morning.',
    language: 'xyz',
    dataset: 'dataset-alpha',
    domain: 'nature',
    source: 'nature.csv',
  },
  {
    id: 'sent-002',
    text: 'We gather near the river every summer.',
    language: 'xyz',
    dataset: 'dataset-alpha',
    domain: 'conversational',
    source: 'conversation.psv',
  },
  {
    id: 'sent-003',
    text: 'The children are learning the old songs.',
    language: 'xyz',
    dataset: 'dataset-alpha',
    domain: 'conversational',
    source: 'elders-archive.txt',
  },
  {
    id: 'sent-004',
    text: 'Fresh berries grow along the northern path.',
    language: 'xyz',
    dataset: 'dataset-alpha',
    domain: 'nature',
    source: 'nature.csv',
  },
  {
    id: 'sent-005',
    text: 'Our elders share stories by the fire.',
    language: 'xyz',
    dataset: 'dataset-alpha',
    domain: 'conversational',
    source: 'elders-archive2.txt',
  },
  {
    id: 'sent-006',
    text: 'The wind carries the sound of the water.',
    language: 'xyz',
    dataset: 'dataset-alpha',
    domain: 'nature',
    source: 'nature.csv',
  },
  {
    id: 'sent-007',
    text: 'Spring brings new life to the valley.',
    language: 'xyz',
    dataset: 'dataset-beta',
    domain: 'nature',
    source: 'nature.csv',
  },
  {
    id: 'sent-008',
    text: 'She walks slowly through the tall grass.',
    language: 'xyz',
    dataset: 'dataset-beta',
    domain: 'conversational',
    source: 'conversation.psv',
  },
  {
    id: 'sent-009',
    text: 'Count the stars visible on a clear night.',
    language: 'xyz',
    dataset: 'dataset-beta',
    domain: 'numbers',
    source: 'admin',
  },
  {
    id: 'sent-010',
    text: 'The river runs deep beneath the old bridge.',
    language: 'xyz',
    dataset: 'dataset-beta',
    domain: 'nature',
    source: 'nature.csv',
  },
];

/** Provides sentences for the recording queue. */
@Service()
export class SentenceService {
  private readonly sentences: Sentence[] = MOCK_SENTENCES;

  /**
   * Returns sentences matching the given filters.
   *
   * Async to mirror the shape a real backend call would have, even though
   * the mock data resolves immediately.
   */
  async listSentences(filters: SentenceFilter = {}): Promise<Sentence[]> {
    let results = this.sentences.filter((sentence) => {
      if (filters.languageId && sentence.language !== filters.languageId) {
        return false;
      }
      if (filters.datasetId && sentence.dataset !== filters.datasetId) {
        return false;
      }
      if (filters.domain && sentence.domain !== filters.domain) {
        return false;
      }
      if (filters.pattern && !sentence.text.includes(filters.pattern)) {
        return false;
      }
      return true;
    });

    if (filters.randomized) {
      results = shuffled(results);
    }

    if (filters.limit) {
      results = results.slice(0, filters.limit);
    }

    return results;
  }
}

/** Fisher-Yates shuffle. Returns a new array; leaves the input untouched. */
function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
