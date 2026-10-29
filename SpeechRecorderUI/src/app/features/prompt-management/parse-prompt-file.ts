import { NewPrompt } from '../../core/models/prompt';

/** The result of reading an uploaded prompt file. */
export interface ParsedPromptFile {
  prompts: NewPrompt[];
  /** Problems that must be fixed in the file before it can be uploaded. */
  problems: string[];
  /** How many repeated prompts were left out. */
  duplicatesRemoved: number;
}

/** File extensions read as tables, and the character separating their columns. */
const DELIMITERS: Record<string, string> = {
  tsv: '\t',
  psv: '|',
};

/** The file types the upload form accepts. */
export const ACCEPTED_FILE_TYPES = '.tsv,.psv,.txt,text/tab-separated-values,text/plain';

/**
 * Reads prompts from an uploaded file (PRD 6.2):
 * - `.tsv` (tab-separated) or `.psv` (pipe-separated): one prompt per row.
 *   The first row is a header and must include a `text` column;
 *   `secondary_text` and `external_id` columns are optional. There's no
 *   quoting, so prompts can contain commas and quotes, but not the separator.
 * - `.txt`: one prompt per line.
 *
 * Blank lines are ignored, and exact repeats within the file are removed.
 */
export function parsePromptFile(fileName: string, content: string): ParsedPromptFile {
  const withoutBom = content.replace(/^﻿/, '');
  const extension = fileName.toLowerCase().split('.').pop() ?? '';

  let result: { prompts: NewPrompt[]; problems: string[] };
  if (extension in DELIMITERS) {
    result = parseTablePrompts(withoutBom, DELIMITERS[extension]);
  } else if (extension === 'txt') {
    result = { prompts: parseTextPrompts(withoutBom), problems: [] };
  } else {
    return {
      prompts: [],
      problems: [
        "Choose a .tsv, .psv, or .txt file. CSV files aren't supported; save as TSV instead.",
      ],
      duplicatesRemoved: 0,
    };
  }

  const unique = removeDuplicates(result.prompts);
  const problems = [...result.problems, ...duplicateExternalIdProblems(unique)];
  if (unique.length === 0 && problems.length === 0) {
    problems.push('The file has no prompts in it.');
  }
  return {
    prompts: unique,
    problems,
    duplicatesRemoved: result.prompts.length - unique.length,
  };
}

function parseTextPrompts(content: string): NewPrompt[] {
  return splitLines(content)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((text) => ({ text, secondaryText: null, externalId: null }));
}

function parseTablePrompts(
  content: string,
  delimiter: string,
): { prompts: NewPrompt[]; problems: string[] } {
  const [header = [], ...rows] = splitLines(content).map((line) => line.split(delimiter));
  const columns = header.map((name) => name.trim().toLowerCase());
  const textColumn = columns.indexOf('text');
  if (textColumn < 0) {
    return {
      prompts: [],
      problems: ['The first row must be a header with a "text" column.'],
    };
  }
  const secondaryColumn = columns.indexOf('secondary_text');
  const externalIdColumn = columns.indexOf('external_id');

  const prompts: NewPrompt[] = [];
  const problems: string[] = [];
  rows.forEach((row, i) => {
    if (row.every((cell) => cell.trim() === '')) {
      return;
    }
    const text = cellAt(row, textColumn);
    if (!text) {
      // +2: rows are numbered from 1, and the header is row 1.
      problems.push(`Row ${i + 2} has no text.`);
      return;
    }
    prompts.push({
      text,
      secondaryText: cellAt(row, secondaryColumn),
      externalId: cellAt(row, externalIdColumn),
    });
  });
  return { prompts, problems };
}

function splitLines(content: string): string[] {
  return content.split(/\r?\n/);
}

/** The trimmed cell in `column`, or null if the column is missing or the cell is empty. */
function cellAt(row: string[], column: number): string | null {
  const value = column >= 0 ? row[column]?.trim() : '';
  return value ? value : null;
}

function removeDuplicates(prompts: NewPrompt[]): NewPrompt[] {
  const seen = new Set<string>();
  return prompts.filter((prompt) => {
    const key = JSON.stringify([prompt.text, prompt.secondaryText, prompt.externalId]);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

/** External ids must be unique among a dataset's active prompts (see the `prompt` table). */
function duplicateExternalIdProblems(prompts: NewPrompt[]): string[] {
  const counts = new Map<string, number>();
  for (const { externalId } of prompts) {
    if (externalId) {
      counts.set(externalId, (counts.get(externalId) ?? 0) + 1);
    }
  }
  return [...counts]
    .filter(([, count]) => count > 1)
    .map(([externalId]) => `The external id "${externalId}" is used by more than one prompt.`);
}
