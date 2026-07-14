export type ReviewStatus = 'valid' | 'invalid';

/** A reviewer's judgement on a recorded clip (PRD 5.3). */
export interface ReviewDecision {
  clipId: string;
  reviewerId: string;
  status: ReviewStatus;
  reason?: string;
  reviewedAt: Date;
}
