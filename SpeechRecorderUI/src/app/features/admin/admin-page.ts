import { Component, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

import { ConfigService } from '../../core/services/config';

/**
 * Placeholder for community configuration + usage dashboard (PRD 6.6).
 * Shows the active config as a starting point; deferred beyond that for
 * this first pass -- see internal_documentation/implementation-plan.md section 3.
 * TODO: usage stats (clips recorded today, total clips, sentences complete).
 */
@Component({
  selector: 'app-admin-page',
  imports: [MatCardModule],
  template: `
    <div class="placeholder">
      <mat-card appearance="outlined">
        <mat-card-header>
          <mat-card-title>Admin</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p>Community: {{ config.community.name }} ({{ config.community.languageCode }})</p>
          <p>Coming soon: usage dashboard (clips recorded today, total clips, sentences complete).</p>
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
export class AdminPage {
  protected readonly config = inject(ConfigService).getConfig();
}
