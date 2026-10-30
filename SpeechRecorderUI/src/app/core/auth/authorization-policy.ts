// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-20.

import type { UserRole } from '@speech-recorder/storage-adaptor/auth';

/** Roles permitted to open each protected top-level feature. */
export const ROUTE_ROLES = {
  record: ['speaker'] as const,
  prompts: ['coordinator'] as const,
  review: ['reviewer'] as const,
  export: ['coordinator'] as const,
  admin: ['coordinator', 'operator'] as const,
  /** Everyone's own My activity page. */
  me: ['speaker', 'reviewer', 'coordinator', 'operator'] as const,
};

/**
 * Chooses the initial page for an authenticated user.
 *
 * The ordering deliberately favours the recording workflow for speakers, then
 * gives non-speaker roles a page they are permitted to use.
 */
export function defaultRouteForRoles(userRoles: readonly UserRole[]): string {
  if (hasRequiredRole(userRoles, ROUTE_ROLES.record)) {
    return '/record';
  }

  if (hasRequiredRole(userRoles, ROUTE_ROLES.prompts)) {
    return '/prompts';
  }

  if (hasRequiredRole(userRoles, ROUTE_ROLES.review)) {
    return '/review';
  }

  if (hasRequiredRole(userRoles, ROUTE_ROLES.admin)) {
    return '/admin';
  }

  return '/access-denied';
}

/** Returns whether the user holds at least one role required by a feature. */
export function hasRequiredRole(
  userRoles: readonly UserRole[],
  requiredRoles: readonly UserRole[],
): boolean {
  return requiredRoles.some((role) => userRoles.includes(role));
}
