import { Component } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

/**
 * Placeholder for coordinator sentence uploads (PRD 5.2, 6.2). Deferred for
 * this first pass -- see internal_documentation/implementation-plan.md section 3.
 * TODO: CSV/text upload with language/dataset/domain metadata.
 */
@Component({
  selector: 'app-sentence-management-page',
  imports: [MatCardModule],
  template: `
    <div class="placeholder">
      <mat-card appearance="outlined">
        <mat-card-header>
          <mat-card-title>Sentence Management</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p>Coming soon: upload a CSV or text file of sentences for speakers to record.</p>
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
export class SentenceManagementPage {}
