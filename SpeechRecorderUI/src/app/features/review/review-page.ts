import { Component } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

/**
 * Placeholder for the reviewer valid/invalid clip workflow (PRD 5.3, 6.4).
 * Deferred for this first pass -- see internal_documentation/implementation-plan.md section 3.
 * TODO: audio playback + waveform, single-click valid/invalid, filters by
 * sentence/contributor/status/date.
 */
@Component({
  selector: 'app-review-page',
  imports: [MatCardModule],
  template: `
    <div class="placeholder">
      <mat-card appearance="outlined">
        <mat-card-header>
          <mat-card-title>Review</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p>Coming soon: listen to recorded clips and mark them valid or invalid.</p>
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
export class ReviewPage {}
