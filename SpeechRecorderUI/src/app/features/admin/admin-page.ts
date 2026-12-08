import { Component, computed, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

import { AuthenticationStateService } from '../../core/auth/authentication-state.service';
import { ConfigService } from '../../core/services/config';
import { AdminAnalytics } from '../stats/admin-analytics';
import { DriveConnection } from './drive-connection/drive-connection';
import { PeopleAdmin } from './people-admin/people-admin';

/**
 * Community administration (PRD 6.6). Coordinators and operators can open
 * it; only coordinators see the Google Drive connection (when recordings go
 * to Google Drive) and the people section (invites, approvals, roles,
 * password resets), and the database enforces the same rule.
 * Both see the analytics; only coordinators see its per-person sections.
 */
@Component({
  selector: 'app-admin-page',
  imports: [AdminAnalytics, DriveConnection, MatCardModule, PeopleAdmin],
  template: `
    <div class="admin-page">
      <mat-card appearance="outlined" class="app-page-card">
        <mat-card-header>
          <h1 mat-card-title>Admin</h1>
          <mat-card-subtitle>
            {{ config.community.name }} ({{ config.community.languageCode }})
          </mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (isCoordinator()) {
            <app-drive-connection />
            <app-people-admin />
          }
          <app-admin-analytics class="admin-page__usage" [showPeople]="isCoordinator()" />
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

    .admin-page__usage {
      display: block;
      margin-top: 2.5rem;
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
