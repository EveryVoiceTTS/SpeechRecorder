import type { UserRole } from '@speech-recorder/storage-adaptor/auth';

/**
 * pending: used an invite, waiting for a coordinator's approval
 * active: can sign in
 * disabled: a coordinator turned the account off
 */
export type AccountStatus = 'pending' | 'active' | 'disabled';

/** Someone with an account, as listed on the Admin page. */
export interface Person {
  id: string;
  username: string;
  displayName: string;
  roles: UserRole[];
  status: AccountStatus;
}

/** Where an invite is up to. */
export type InviteState = 'pending' | 'used' | 'expired' | 'revoked';

/** An invite link a coordinator created (its code is never stored). */
export interface Invite {
  id: string;
  displayName: string;
  roles: UserRole[];
  createdAt: Date;
  expiresAt: Date;
  state: InviteState;
  /** The username chosen by whoever used the invite. */
  usedBy: string | null;
}

/**
 * Usernames: 3 to 32 letters, numbers, dots, dashes, and underscores (stored
 * in lower case; spaces around them are ignored). Must match
 * supabase/functions/accounts/index.ts.
 */
export const USERNAME_PATTERN = /^\s*[A-Za-z0-9._-]{3,32}\s*$/;
export const USERNAME_RULES = 'Use 3 to 32 letters, numbers, dots, dashes, or underscores.';

/** Must match supabase/functions/accounts/index.ts. */
export const MIN_PASSWORD_LENGTH = 8;
