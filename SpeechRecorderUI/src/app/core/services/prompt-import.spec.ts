import { describe, expect, it } from 'vitest';

import { compareWithExisting } from './prompt-import';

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
