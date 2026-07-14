import { Component, inject } from '@angular/core';

import { ConfigService } from '../../core/services/config';

/**
 * Placeholder for community configuration + usage dashboard (PRD 6.6).
 * Shows the active config as a starting point; deferred beyond that for
 * this first pass -- see Docs/implementation-plan.md section 3.
 * TODO: usage stats (clips recorded today, total clips, sentences complete).
 */
@Component({
  selector: 'app-admin-page',
  imports: [],
  template: `
    <section class="placeholder">
      <h1>Admin</h1>
      <p>Community: {{ config.community.name }} ({{ config.community.languageCode }})</p>
      <p>Coming soon: usage dashboard (clips recorded today, total clips, sentences complete).</p>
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
export class AdminPage {
  protected readonly config = inject(ConfigService).getConfig();
}
