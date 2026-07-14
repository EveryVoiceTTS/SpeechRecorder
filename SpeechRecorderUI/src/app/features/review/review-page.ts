import { Component } from '@angular/core';

/**
 * Placeholder for the reviewer valid/invalid clip workflow (PRD 5.3, 6.4).
 * Deferred for this first pass -- see Docs/implementation-plan.md section 3.
 * TODO: audio playback + waveform, single-click valid/invalid, filters by
 * sentence/contributor/status/date.
 */
@Component({
  selector: 'app-review-page',
  imports: [],
  template: `
    <section class="placeholder">
      <h1>Review</h1>
      <p>Coming soon: listen to recorded clips and mark them valid or invalid.</p>
    </section>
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
