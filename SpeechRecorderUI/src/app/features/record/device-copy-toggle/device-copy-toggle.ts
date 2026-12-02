import { Component, inject } from '@angular/core';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import { DeviceCopyService } from '../../../core/storage/device-copy';

/**
 * Tells the speaker whether recordings are also saved on this computer, and
 * lets them choose when the community allows it (`storage.device_copy`).
 */
@Component({
  selector: 'app-device-copy-toggle',
  imports: [MatSlideToggleModule],
  template: `
    @if (deviceCopy.mode !== 'off') {
      @if (!deviceCopy.supported) {
        <p class="device-copy__note">
          This browser can't keep a copy of your recordings on this computer. Use Chrome or Edge for
          that.
        </p>
      } @else if (deviceCopy.mode === 'always') {
        <p class="device-copy__note">A copy of each recording is also saved on this computer.</p>
      } @else {
        <mat-slide-toggle
          [checked]="deviceCopy.enabled()"
          (change)="deviceCopy.setEnabled($event.checked)"
        >
          Also save a copy on this computer
        </mat-slide-toggle>
      }
    }
  `,
  styles: `
    .device-copy__note {
      margin: 0;
      font-size: 0.875rem;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class DeviceCopyToggle {
  protected readonly deviceCopy = inject(DeviceCopyService);
}
