import { Component } from '@angular/core';

/**
 * Placeholder for dataset export (PRD 5.4, 6.5). Deferred for this first
 * pass -- see Docs/implementation-plan.md section 3.
 * QUESTION: whether export should happen inside the app at all is still
 * unresolved -- see Docs/implementation-plan.md open question 6.
 */
@Component({
  selector: 'app-export-page',
  imports: [],
  template: `
    <section class="placeholder">
      <h1>Export</h1>
      <p>Coming soon: generate an EveryVoice-format export of validated clips.</p>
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
export class ExportPage {}
