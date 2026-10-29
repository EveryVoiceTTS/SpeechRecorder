import type { ReviewableClip } from '@/app/core/models/review';

/** A clip as listed on the Review page, for unit tests. */
export function createReviewableClip(overrides: Partial<ReviewableClip> = {}): ReviewableClip {
  return {
    clipId: '10000000-0000-4000-8000-000000000001',
    promptId: 7,
    textRecorded: 'The dog runs.',
    promptText: 'The dog runs.',
    languageId: 'crk',
    datasetId: 'animals',
    durationMs: 1500,
    recordedAt: new Date('2026-10-29T12:00:00Z'),
    storagePath: 'recordings/7/clip.wav',
    status: null,
    reason: null,
    correctedText: null,
    reviewedAt: null,
    speakerId: 'speaker-1',
    speakerName: 'Mary Speaker',
    reviewerName: null,
    ...overrides,
  };
}
