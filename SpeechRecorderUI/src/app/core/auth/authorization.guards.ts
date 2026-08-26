// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-20.

import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';
import type { UserRole } from '@speech-recorder/speech-recorder-api/auth';

import { AuthenticationStateService } from './authentication-state.service';
import { defaultRouteForRoles, hasRequiredRole } from './authorization-policy';

/** Protects a route and refreshes the authenticated profile before granting access. */
export function requireRoles(...requiredRoles: readonly UserRole[]): CanActivateFn {
  return async (_route, state) => {
    const authentication = inject(AuthenticationStateService);
    const router = inject(Router);
    const session = await authentication.refreshSession();

    if (!session) {
      return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    }

    return hasRequiredRole(session.user.roles, requiredRoles)
      ? true
      : router.createUrlTree(['/access-denied']);
  };
}

/** Keeps authenticated users out of the sign-in page. */
export const anonymousOnly: CanActivateFn = async () => {
  const authentication = inject(AuthenticationStateService);
  const router = inject(Router);
  const session = await authentication.refreshSession();

  return session ? router.createUrlTree([defaultRouteForRoles(session.user.roles)]) : true;
};
