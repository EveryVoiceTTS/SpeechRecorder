import { FilterOption } from '../../core/models/prompt';

/** Choosing this in a dropdown shows fields for creating a new entry instead. */
export const CREATE_NEW = '+new';

/** Language, dataset, and category ids: letters, numbers, `-`, and `_`. */
export const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
export const ID_PATTERN_MESSAGE = 'Use only letters, numbers, - and _.';

/**
 * A validation error if `id` is already one of `options`, for fields that
 * create a new language, dataset, or category.
 */
export function alreadyExistsError(
  options: FilterOption[],
  id: string,
  label: string,
): { kind: string; message: string } | null {
  return options.some((option) => option.id === id.trim())
    ? { kind: 'exists', message: `${label} already exists. Choose it from the list instead.` }
    : null;
}

/** Ids made from names are cut to this length, so they stay readable in exports. */
const MAX_ID_LENGTH = 60;

/**
 * The id for a new dataset or category, made from its name (decided
 * 2026-12-08), so coordinators only type the name: "Sample Animals" becomes
 * `sample-animals`, with `-2`, `-3`, ... added if that's taken. Accents are
 * dropped. Empty if the name has no Latin letters or digits (syllabics, for
 * example): then the id has to be typed. The id never changes after it's
 * created, even if the name does, so exports stay stable.
 */
export function idFromName(name: string, taken: FilterOption[]): string {
  const base = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_ID_LENGTH)
    .replace(/^-+|-+$/g, '');
  if (!base) {
    return '';
  }
  let id = base;
  for (let n = 2; taken.some((option) => option.id === id); n++) {
    id = `${base}-${n}`;
  }
  return id;
}

/**
 * A validation error if a new dataset or category is given the name of one
 * that exists (ignoring case), which is most likely meant to be chosen instead.
 */
export function nameExistsError(
  options: FilterOption[],
  name: string,
  label: string,
): { kind: string; message: string } | null {
  const wanted = name.trim().toLowerCase();
  return wanted && options.some((option) => option.displayName.toLowerCase() === wanted)
    ? { kind: 'nameExists', message: `${label} already exists. Choose it from the list instead.` }
    : null;
}

/**
 * A validation error for an id typed in for a new dataset or category, which
 * is only asked for when the name has nothing to make one from.
 */
export function typedIdError(
  options: FilterOption[],
  id: string,
  label: string,
): { kind: string; message: string } | null {
  if (!id.trim()) {
    return null;
  }
  if (!ID_PATTERN.test(id.trim())) {
    return { kind: 'pattern', message: ID_PATTERN_MESSAGE };
  }
  return alreadyExistsError(options, id, label);
}
