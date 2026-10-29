export type ReviewStatus = 'valid' | 'invalid';

/**
 * A recorded clip and its review, as shown on the Review page. Mirrors the
 * Supabase `clip_overview` view.
 */
export interface ReviewableClip {
  clipId: string;
  promptId: number;
  /** The text the speaker was shown. */
  textRecorded: string;
  /** The prompt's current text; differs if it was edited after recording. */
  promptText: string;
  languageId: string;
  datasetId: string;
  durationMs: number;
  recordedAt: Date;
  storagePath: string;
  /** Null until the clip is reviewed. */
  status: ReviewStatus | null;
  reason: string | null;
  /** The reviewer's correction of what was actually said, if any. */
  correctedText: string | null;
  reviewedAt: Date | null;
  speakerId: string;
  /** Who recorded the clip (their display name). */
  speakerName: string | null;
  /** Who reviewed the clip (their display name), if it's been reviewed. */
  reviewerName: string | null;
}

/** Someone who has recorded clips, for the speaker filter. */
export interface ClipSpeaker {
  id: string;
  displayName: string;
}

/** Which clips the Review page lists, and which page of them. */
export interface ReviewQuery {
  status: ReviewStatus | 'unreviewed' | 'all';
  search: string;
  languageId: string | null;
  speakerId: string | null;
  /** Recorded on or after this day. */
  from: Date | null;
  /** Recorded on or before this day. */
  to: Date | null;
  pageIndex: number;
  pageSize: number;
}

/** One page of clips, and how many match the query in total. */
export interface ReviewPage {
  clips: ReviewableClip[];
  total: number;
}

/**
 * A reviewer's decision on a clip (PRD 5.3). A correction is only allowed
 * with `valid`.
 */
export interface ReviewInput {
  status: ReviewStatus;
  reason: string | null;
  correctedText: string | null;
}
