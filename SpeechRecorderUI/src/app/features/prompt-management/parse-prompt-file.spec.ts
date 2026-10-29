import { parsePromptFile } from './parse-prompt-file';

describe('parsePromptFile', () => {
  it('reads one prompt per line from a text file, skipping blank lines', () => {
    const result = parsePromptFile('prompts.txt', 'First prompt\n\n  Second prompt  \r\nThird\n');

    expect(result.prompts.map((p) => p.text)).toEqual(['First prompt', 'Second prompt', 'Third']);
    expect(result.problems).toEqual([]);
  });

  it('reads text, secondary text, and external ids from a TSV file', () => {
    const tsv =
      'external_id\ttext\tsecondary_text\nA-1\tHello, "friend"\tBonjour\nA-2\tGoodbye\t\n';

    const result = parsePromptFile('prompts.tsv', tsv);

    expect(result.prompts).toEqual([
      { text: 'Hello, "friend"', secondaryText: 'Bonjour', externalId: 'A-1' },
      { text: 'Goodbye', secondaryText: null, externalId: 'A-2' },
    ]);
  });

  it('reads a PSV file', () => {
    const result = parsePromptFile('prompts.PSV', 'text|external_id\nOne, two|X\n');
    expect(result.prompts).toEqual([{ text: 'One, two', secondaryText: null, externalId: 'X' }]);
  });

  it('ignores a byte-order mark and header case', () => {
    const result = parsePromptFile('prompts.tsv', '﻿Text\nHello\n');
    expect(result.prompts.map((p) => p.text)).toEqual(['Hello']);
  });

  it('requires a text column in the header', () => {
    const result = parsePromptFile('prompts.tsv', 'prompt\nHello\n');
    expect(result.problems).toEqual(['The first row must be a header with a "text" column.']);
  });

  it('reports rows with no text', () => {
    const result = parsePromptFile('prompts.tsv', 'text\texternal_id\nHello\t1\n\t2\n');
    expect(result.problems).toEqual(['Row 3 has no text.']);
  });

  it('rejects CSV and other file types', () => {
    const result = parsePromptFile('prompts.csv', 'text\nHello\n');
    expect(result.prompts).toEqual([]);
    expect(result.problems[0]).toContain("CSV files aren't supported");
  });

  it('removes repeated prompts', () => {
    const result = parsePromptFile('prompts.txt', 'Hello\nHello\nGoodbye\n');

    expect(result.prompts.map((p) => p.text)).toEqual(['Hello', 'Goodbye']);
    expect(result.duplicatesRemoved).toBe(1);
  });

  it('reports external ids used by more than one prompt', () => {
    const result = parsePromptFile('prompts.tsv', 'text\texternal_id\nHello\tX\nGoodbye\tX\n');
    expect(result.problems).toEqual(['The external id "X" is used by more than one prompt.']);
  });

  it('reports an empty file', () => {
    expect(parsePromptFile('prompts.txt', '\n\n').problems).toEqual([
      'The file has no prompts in it.',
    ]);
  });
});
