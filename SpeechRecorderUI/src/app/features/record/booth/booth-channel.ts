/**
 * The messages between the Record page and its booth display: a second
 * window, shown on a monitor in the recording booth, with only the prompt
 * (decided 2026-12-08). The two windows talk over a `BroadcastChannel`, which
 * connects windows of the same site in the same browser, and keeps working
 * when either one is reloaded.
 *
 * A Record page tab has an operator id, and the booth window it opens has
 * that id in its URL, so a booth display follows only the tab that opened it,
 * even with two Record tabs open.
 */

export const BOOTH_CHANNEL = 'speechrecorder-booth';

/** The query parameter that tells a booth display which Record page to follow. */
export const OPERATOR_PARAM = 'operator';

/** What the speaker in the booth sees. */
export interface BoothState {
  /** The current prompt, or null between batches (nothing to read yet). */
  prompt: {
    text: string;
    secondaryText: string | null;
    /** Its place in the batch, counting from 1. */
    number: number;
    total: number;
  } | null;
  recording: boolean;
}

export const WAITING: BoothState = { prompt: null, recording: false };

export type BoothMessage =
  /** From the Record page: what to show now. */
  | { kind: 'state'; operator: string; state: BoothState }
  /** From a booth display that has just opened: please send the current state. */
  | { kind: 'hello'; operator: string };
