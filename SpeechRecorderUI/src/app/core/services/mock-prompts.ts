import { Prompt, PromptFilter, PromptFilterOptions } from '../models/prompt';

/**
 * Sample prompts for running the app without Supabase (`authentication:
 * { type: none }`), shaped like rows from the `next_prompts` function.
 *
 * TODO: the mock has no recording history, so prompts a speaker recorded or
 * skipped are offered again in later batches. Supabase deployments don't have
 * this problem; `next_prompts` leaves them out.
 */
const MOCK_PROMPTS: Prompt[] = [
  mockPrompt(1, 'The sun rises over the mountains in the morning.', 'dataset-alpha', 'nature'),
  mockPrompt(2, 'We gather near the river every summer.', 'dataset-alpha', 'conversational'),
  mockPrompt(3, 'The children are learning the old songs.', 'dataset-alpha', 'conversational'),
  mockPrompt(4, 'Fresh berries grow along the northern path.', 'dataset-alpha', 'nature'),
  mockPrompt(5, 'Our elders share stories by the fire.', 'dataset-alpha', 'conversational'),
  mockPrompt(6, 'The wind carries the sound of the water.', 'dataset-alpha', 'nature'),
  mockPrompt(7, 'Spring brings new life to the valley.', 'dataset-beta', 'nature'),
  mockPrompt(8, 'She walks slowly through the tall grass.', 'dataset-beta', 'conversational'),
  mockPrompt(9, 'Count the stars visible on a clear night.', 'dataset-beta', 'numbers'),
  mockPrompt(10, 'The river runs deep beneath the old bridge.', 'dataset-beta', 'nature'),
];

export const MOCK_FILTER_OPTIONS: PromptFilterOptions = {
  languages: [{ id: 'xyz', displayName: 'Test language (xyz)' }],
  datasets: [
    { id: 'dataset-alpha', displayName: 'Dataset alpha' },
    { id: 'dataset-beta', displayName: 'Dataset beta' },
  ],
  categories: [
    { id: 'conversational', displayName: 'Conversational' },
    { id: 'nature', displayName: 'Nature' },
    { id: 'numbers', displayName: 'Numbers' },
  ],
};

/** The mock prompts matching `filter`, shuffled if it asks for random order. */
export function mockNextPrompts(filter: PromptFilter): Prompt[] {
  const matching = MOCK_PROMPTS.filter(
    (prompt) =>
      (filter.languageId === null || prompt.languageId === filter.languageId) &&
      (filter.datasetId === null || prompt.datasetId === filter.datasetId) &&
      (filter.categoryId === null || prompt.categoryId === filter.categoryId),
  );
  return filter.randomized ? shuffled(matching) : matching;
}

function mockPrompt(id: number, text: string, datasetId: string, categoryId: string): Prompt {
  return {
    id,
    text,
    secondaryText: null,
    languageId: 'xyz',
    datasetId,
    categoryId,
    externalId: null,
    previouslyRecorded: false,
  };
}

/** Fisher-Yates shuffle. Returns a new array; leaves the input untouched. */
function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
