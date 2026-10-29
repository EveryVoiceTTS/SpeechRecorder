import { Component, computed, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

import { AuthenticationStateService } from '../../core/auth/authentication-state.service';
import { ConfigService } from '../../core/services/config';
import { PeopleAdmin } from './people-admin/people-admin';

/**
 * Community administration (PRD 6.6). Coordinators and operators can open
 * it; only coordinators see the people section (invites, approvals, roles,
 * password resets), and the database enforces the same rule.
 * TODO: usage stats (clips recorded today, total clips, prompts complete).
 */
@Component({
  selector: 'app-admin-page',
  imports: [MatCardModule, PeopleAdmin],
  template: `
    <div class="admin-page">
      <mat-card appearance="outlined">
        <mat-card-header>
          <mat-card-title>Admin</mat-card-title>
          <mat-card-subtitle>
            {{ config.community.name }} ({{ config.community.languageCode }})
          </mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (isCoordinator()) {
            <app-people-admin />
          }
          <p class="admin-page__hint">
            Coming soon: usage dashboard (clips recorded today, total clips, prompts complete).
          </p>
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: `
    .admin-page {
      max-width: 72rem;
      margin: 0 auto;
      padding: 2rem 1rem;
    }

    .admin-page__hint {
      margin-top: 1.5rem;
      font-size: 0.875rem;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class AdminPage {
  private readonly authentication = inject(AuthenticationStateService);
  protected readonly config = inject(ConfigService).getConfig();

  protected readonly isCoordinator = computed(() => {
    const state = this.authentication.authenticationState();
    return state.status === 'authenticated' && state.session.user.roles.includes('coordinator');
  });
}
