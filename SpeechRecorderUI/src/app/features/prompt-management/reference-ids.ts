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
