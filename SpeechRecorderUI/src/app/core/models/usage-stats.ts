/**
 * How far through its prompts a language or dataset is. Mirrors the
 * Supabase `language_progress` and `dataset_progress` functions. Always
 * available >= recorded >= reviewed.
 */
export interface ProgressStats {
  /** The language or dataset id. */
  id: string;
  /** Its display name, or the id when it has none; "(retired)" follows a retired dataset's. */
  name: string;
  /**
   * Prompts that aren't retired, including those in retired datasets, so
   * retiring a dataset doesn't take its work out of the numbers (issue #29).
   */
  available: number;
  /** Of those, prompts with a clip that isn't marked invalid. */
  recorded: number;
  /** Of those, prompts with a clip reviewed as valid. */
  reviewed: number;
  /** Length of every clip of these prompts. */
  recordedSeconds: number;
  /** Length of the clips reviewed as valid. */
  reviewedSeconds: number;
}

/** How much one person has recorded, for coordinators. */
export interface SpeakerStats {
  speakerId: string;
  displayName: string;
  clips: number;
  recordedSeconds: number;
}

/** How many review decisions one person has made, for coordinators. */
export interface ReviewerStats {
  reviewerId: string;
  displayName: string;
  reviews: number;
}

/**
 * The signed-in person's own numbers. Recording numbers leave out review
 * outcomes; review numbers are the decisions they made.
 */
export interface MyUsage {
  clipsToday: number;
  clipsLast7Days: number;
  totalClips: number;
  recordedMs: number;
  reviewsToday: number;
  totalReviews: number;
  validReviews: number;
  invalidReviews: number;
  correctedReviews: number;
}

/** The signed-in person's clips and reviews on one day. */
export interface MyDay {
  /** The day in the browser's time zone, as YYYY-MM-DD. */
  day: string;
  clips: number;
  reviews: number;
}
