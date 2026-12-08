import type { ExportManifest } from '../../../core/models/export';

type ManifestFilters = ExportManifest['filters'];

/** Display names by id, for the languages, datasets and speakers in a filter. */
export type NameLookup = ReadonlyMap<string, string>;

const STATUS_NAMES = { valid: 'valid', unreviewed: 'unreviewed', invalid: 'invalid' };

/**
 * An export's choices in one line, e.g. "Valid and unreviewed clips ·
 * Languages: Cree · All datasets · All speakers · Recorded 1 Mar 2026 – 31 Mar 2026".
 * Ids without a name (e.g. something since deleted) are shown as they are.
 */
export function describeFilters(filters: ManifestFilters, names: NameLookup): string {
  const statuses = filters.review_statuses.map((status) => STATUS_NAMES[status]);
  const clips = `${capitalize(joinWithAnd(statuses))} clips`;
  const list = (label: string, ids: string[] | null) =>
    ids?.length ? `${label}: ${ids.map((id) => names.get(id) ?? id).join(', ')}` : null;

  return [
    clips,
    list('Languages', filters.language_ids) ?? 'All languages',
    list('Datasets', filters.dataset_ids) ?? 'All datasets',
    list('Speakers', filters.speaker_ids) ?? 'All speakers',
    dateRange(filters.recorded_from, filters.recorded_before),
  ]
    .filter((part) => part !== null)
    .join(' · ');
}

/**
 * The recording dates, as chosen: `recorded_before` is midnight after the
 * last day, so the last day shown is the one before it.
 */
function dateRange(from: string | null, before: string | null): string | null {
  if (!from && !before) return null;
  const day = (date: Date) =>
    date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const start = from ? day(new Date(from)) : 'the start';
  const end = before ? day(new Date(new Date(before).getTime() - 1)) : 'now';
  return `Recorded ${start} – ${end}`;
}

function joinWithAnd(words: string[]): string {
  return words.length < 2
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
