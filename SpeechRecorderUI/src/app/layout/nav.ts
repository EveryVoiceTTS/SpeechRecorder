import { Component, computed, effect, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import type { UserRole } from '@speech-recorder/storage-adaptor/auth';

import { AuthenticationStateService } from '../core/auth/authentication-state.service';
import { hasRequiredRole, ROUTE_ROLES } from '../core/auth/authorization-policy';
import { ConfigService } from '../core/services/config';
import { StorageStatus } from './storage-status';

interface NavigationItem {
  path: string;
  label: string;
  requiredRoles: readonly UserRole[];
}

const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  { path: '/record', label: 'Record', requiredRoles: ROUTE_ROLES.record },
  { path: '/prompts', label: 'Prompts', requiredRoles: ROUTE_ROLES.prompts },
  { path: '/review', label: 'Review', requiredRoles: ROUTE_ROLES.review },
  { path: '/export', label: 'Export', requiredRoles: ROUTE_ROLES.export },
  { path: '/admin', label: 'Admin', requiredRoles: ROUTE_ROLES.admin },
];

/** App-wide header and navigation between the top-level routes. */
@Component({
  selector: 'app-nav',
  imports: [
    RouterLink,
    RouterLinkActive,
    MatToolbarModule,
    MatButtonModule,
    MatDividerModule,
    MatIconModule,
    MatMenuModule,
    StorageStatus,
  ],
  templateUrl: './nav.html',
  styleUrl: './nav.scss',
})
export class Nav {
  protected readonly communityName = inject(ConfigService).getConfig().community.name;
  private readonly authentication = inject(AuthenticationStateService);
  private readonly router = inject(Router);

  protected readonly authenticationState = this.authentication.authenticationState;
  protected readonly navigationItems = computed(() => {
    const state = this.authenticationState();
    return state.status === 'authenticated'
      ? NAVIGATION_ITEMS.filter((item) =>
          hasRequiredRole(state.session.user.roles, item.requiredRoles),
        )
      : [];
  });

  constructor() {
    // A disabled account is signed out by the auth provider (see
    // SupabaseAuthenticationProvider); take the person to the sign-in page,
    // which explains why.
    effect(() => {
      const state = this.authenticationState();
      if (state.status === 'anonymous' && state.reason) {
        void this.router.navigate(['/login'], { queryParams: { reason: state.reason } });
      }
    });
  }

  async signOut(): Promise<void> {
    await this.authentication.signOut();
    await this.router.navigateByUrl('/login');
  }
}
