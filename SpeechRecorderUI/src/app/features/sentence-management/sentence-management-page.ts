import { Component } from '@angular/core';

/**
 * Placeholder for coordinator sentence uploads (PRD 5.2, 6.2). Deferred for
 * this first pass -- see Docs/implementation-plan.md section 3.
 * TODO: CSV/text upload with language/dataset/domain metadata.
 */
@Component({
  selector: 'app-sentence-management-page',
  imports: [],
  template: `
    <section class="placeholder">
      <h1>Sentence Management</h1>
      <p>Coming soon: upload a CSV or text file of sentences for speakers to record.</p>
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
export class SentenceManagementPage {}
