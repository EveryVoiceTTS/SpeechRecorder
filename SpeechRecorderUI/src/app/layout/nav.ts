import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { ConfigService } from '../core/services/config';

/** App-wide header and navigation between the top-level routes. */
@Component({
  selector: 'app-nav',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './nav.html',
  styleUrl: './nav.scss',
})
export class Nav {
  protected readonly communityName = inject(ConfigService).getConfig().community.name;
}
