import { Component } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

/**
 * Placeholder for dataset export (PRD 5.4, 6.5). Deferred for this first
 * pass -- see internal_documentation/implementation-plan.md section 3.
 * Decided 2026-12-02: export happens in the app (PRD 5.4 Option A).
 * TODO: build it. It needs a way to read recordings back through the StorageAdaptor.
 */
@Component({
  selector: 'app-export-page',
  imports: [MatCardModule],
  template: `
    <div class="placeholder">
      <mat-card appearance="outlined" class="app-page-card">
        <mat-card-header>
          <h1 mat-card-title>Export</h1>
        </mat-card-header>
        <mat-card-content>
          <p>Coming soon: generate an EveryVoice-format export of validated clips.</p>
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: `
    .placeholder {
      max-width: 40rem;
      margin: 0 auto;
      padding: 2rem 1rem;
    }
  `,
})
export class ExportPage {}
