import type { ManagedPrompt } from '@/app/core/models/prompt';

/** A prompt as listed on the Prompts page, for unit tests. */
export function createManagedPrompt(overrides: Partial<ManagedPrompt> = {}): ManagedPrompt {
  return {
    id: 1,
    text: 'The dog runs.',
    secondaryText: null,
    languageId: 'crk',
    datasetId: 'animals',
    categoryId: null,
    externalId: null,
    createdAt: new Date('2026-10-29T00:00:00Z'),
    retiredAt: null,
    retiredReason: null,
    replacesPromptId: null,
    replacedById: null,
    clipCount: 0,
    invalidClipCount: 0,
    skipCount: 0,
    suggestionCount: 0,
    ...overrides,
  };
}
