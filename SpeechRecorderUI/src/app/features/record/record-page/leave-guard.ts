import type { CanDeactivateFn } from '@angular/router';

/** A page that may hold work the speaker would lose by leaving. */
export interface ConfirmsLeaving {
  /** Whether the speaker may leave (asking them first if needed). */
  confirmLeave(): boolean | Promise<boolean>;
}

/**
 * Asks before leaving a page with unsaved work (used by the Record page,
 * 2026-12-08). Closing the tab or reloading is covered separately, by the
 * browser's own "Leave site?" prompt (see `RecordPage.onBeforeUnload`).
 */
export const confirmLeaving: CanDeactivateFn<ConfirmsLeaving> = (page) => page.confirmLeave();
