import { Component, input } from '@angular/core';

import { SUPABASE_SETUP_DOCS_URL } from '../../core/docs';

/**
 * Says a page needs a Supabase project, which this community doesn't have,
 * and links to the setup guide.
 */
@Component({
  selector: 'app-needs-supabase',
  template: `
    <p>
      {{ feature() }} needs a Supabase project, and this community isn't set up with one. See
      <a [href]="setupGuide">Setting up Supabase</a> in the documentation.
    </p>
  `,
})
export class NeedsSupabase {
  /** What needs Supabase, starting with a capital: "Exporting". */
  readonly feature = input.required<string>();

  protected readonly setupGuide = SUPABASE_SETUP_DOCS_URL;
}
