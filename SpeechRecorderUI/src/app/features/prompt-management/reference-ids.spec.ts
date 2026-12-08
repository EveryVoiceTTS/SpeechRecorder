import { describe, expect, it } from 'vitest';

import { idFromName, nameExistsError } from './reference-ids';

describe('idFromName', () => {
  it('makes a lowercase id with dashes, without accents', () => {
    expect(idFromName('Sample Animals', [])).toBe('sample-animals');
    expect(idFromName('  Numbers: 1–10! ', [])).toBe('numbers-1-10');
    expect(idFromName('Ébauche à côté', [])).toBe('ebauche-a-cote');
  });

  it('adds a number when the id is taken', () => {
    const taken = [
      { id: 'animals', displayName: 'Old animals' },
      { id: 'animals-2', displayName: 'Other animals' },
    ];
    expect(idFromName('Animals', taken)).toBe('animals-3');
  });

  it('is empty when the name has no Latin letters or digits', () => {
    expect(idFromName('ᓀᐦᐃᔭᐍᐏᐣ', [])).toBe('');
  });
});

describe('nameExistsError', () => {
  it('finds a name already in use, ignoring case', () => {
    const options = [{ id: 'animals', displayName: 'Animals' }];
    expect(nameExistsError(options, ' animals ', 'That dataset')?.kind).toBe('nameExists');
    expect(nameExistsError(options, 'Birds', 'That dataset')).toBeNull();
  });
});
