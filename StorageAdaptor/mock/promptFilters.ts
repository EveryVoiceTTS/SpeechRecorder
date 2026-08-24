import type { PromptFilter } from "../src/types.js";

// Return all prompts for a language, shuffled randomly.
export const filterAllRandomized: PromptFilter = {
  languageId: "xyz",
  randomized: true,
};

// Return only conversational prompts in order (useful for structured sessions).
export const filterConversationalOrdered: PromptFilter = {
  languageId: "xyz",
  randomized: false,
  domain: "conversational",
};

// Return a small randomized batch — matches the 5-prompt batch size in the UI.
export const filterBatchOfFive: PromptFilter = {
  languageId: "xyz",
  randomized: true,
  limit: 5,
};
