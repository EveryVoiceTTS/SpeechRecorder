import { computed, inject, Service, signal } from '@angular/core';

import { ConfigService } from '../services/config';

const PREFERENCE_KEY = 'speechrecorder.deviceCopy';

/**
 * Whether recordings are also saved to a folder on this device, as set by
 * `storage.device_copy` in the community config:
 * - `off`: never.
 * - `optional`: the speaker chooses, and this device remembers the choice.
 * - `always`: always, where the browser supports it.
 *
 * Saving to a folder needs the File System Access API, which only Chromium
 * browsers (Chrome, Edge) have.
 */
@Service()
export class DeviceCopyService {
  readonly mode = inject(ConfigService).getStorageConfig().deviceCopy;
  readonly supported = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

  private readonly chosen = signal(readPreference());

  /** Whether the speaker has turned the copy on (only meaningful when `optional`). */
  readonly enabled = this.chosen.asReadonly();

  /** Whether the next save also writes to this device. */
  readonly active = computed(
    () => this.supported && (this.mode === 'always' || (this.mode === 'optional' && this.chosen())),
  );

  setEnabled(enabled: boolean): void {
    this.chosen.set(enabled);
    localStorage.setItem(PREFERENCE_KEY, String(enabled));
  }
}

function readPreference(): boolean {
  try {
    return localStorage.getItem(PREFERENCE_KEY) === 'true';
  } catch {
    return false;
  }
}
