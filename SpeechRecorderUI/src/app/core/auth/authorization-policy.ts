// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-20.

import type { UserRole } from '@speech-recorder/storage-adaptor';

/** Roles permitted to open each protected top-level feature. */
export const ROUTE_ROLES = {
  record: ['speaker'] as const,
  sentences: ['coordinator'] as const,
  review: ['reviewer', 'coordinator'] as const,
  export: ['coordinator'] as const,
  admin: ['coordinator', 'operator'] as const,
};

/** Returns whether the user holds at least one role required by a feature. */
export function hasRequiredRole(
  userRoles: readonly UserRole[],
  requiredRoles: readonly UserRole[],
): boolean {
  return requiredRoles.some((role) => userRoles.includes(role));
}
