import type { SentenceFilter } from "../src/types.js";

// Return all sentences for a language, shuffled randomly.
export const filterAllRandomized: SentenceFilter = {
  languageId: "xyz",
  randomized: true,
};

// Return only conversational sentences in order (useful for structured sessions).
export const filterConversationalOrdered: SentenceFilter = {
  languageId: "xyz",
  randomized: false,
  domain: "conversational",
};

// Return a small randomized batch — matches the 5-sentence batch size in the UI.
export const filterBatchOfFive: SentenceFilter = {
  languageId: "xyz",
  randomized: true,
  limit: 5,
};
