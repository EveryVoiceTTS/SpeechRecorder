import { describeFilters } from './describe-filters';

const all = {
  review_statuses: ['valid' as const],
  language_ids: null,
  dataset_ids: null,
  speaker_ids: null,
  recorded_from: null,
  recorded_before: null,
};

describe('describeFilters', () => {
  it('says "all" for lists left empty', () => {
    expect(describeFilters(all, new Map())).toBe(
      'Valid clips · All languages · All datasets · All speakers',
    );
  });

  it('names what was chosen, and keeps ids it has no name for', () => {
    const text = describeFilters(
      {
        ...all,
        review_statuses: ['valid', 'unreviewed', 'invalid'],
        language_ids: ['crk'],
        speaker_ids: ['s1', 'gone'],
      },
      new Map([
        ['crk', 'Plains Cree'],
        ['s1', 'Mary'],
      ]),
    );
    expect(text).toBe(
      'Valid, unreviewed and invalid clips · Languages: Plains Cree · All datasets · Speakers: Mary, gone',
    );
  });

  it('shows the last day chosen, not the midnight after it', () => {
    const text = describeFilters(
      {
        ...all,
        recorded_from: new Date(2026, 2, 1).toISOString(),
        recorded_before: new Date(2026, 3, 1).toISOString(),
      },
      new Map(),
    );
    const day = (date: Date) =>
      date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    expect(text).toContain(`Recorded ${day(new Date(2026, 2, 1))} – ${day(new Date(2026, 2, 31))}`);
  });
});
