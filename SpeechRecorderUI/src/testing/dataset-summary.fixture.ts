import type { DatasetSummary } from '@/app/core/models/prompt';

/** A dataset as listed on the Datasets tab, for unit tests. */
export function createDatasetSummary(overrides: Partial<DatasetSummary> = {}): DatasetSummary {
  return {
    id: 'animals',
    name: 'Animals',
    source: 'animals.tsv',
    createdAt: new Date('2026-10-29T00:00:00Z'),
    retiredAt: null,
    retiredReason: null,
    promptCount: 3,
    activePromptCount: 3,
    clipCount: 0,
    languageIds: ['crk'],
    categoryIds: ['nature', null],
    ...overrides,
  };
}
