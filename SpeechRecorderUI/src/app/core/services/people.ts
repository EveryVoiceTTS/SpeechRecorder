import { DOCUMENT } from '@angular/common';
import { inject, Service } from '@angular/core';
import type { UserRole } from '@speech-recorder/storage-adaptor/auth';
import type { SupabaseClient } from '@supabase/supabase-js';

import { AccountStatus, Invite, InviteState, Person } from '../models/person';
import { injectSupabaseClientIfConfigured } from '../supabase/inject-supabase-client';

/** A row from the `profile` table. */
interface ProfileRow {
  id: string;
  username: string;
  display_name: string;
  roles: UserRole[];
  status: AccountStatus;
}

/** A row from the `invite` table, with the profile of whoever used it. */
interface InviteRow {
  id: string;
  display_name: string;
  roles: UserRole[];
  created_at: string;
  expires_at: string;
  redeemed_at: string | null;
  revoked_at: string | null;
  used_by: { username: string } | null;
}

/** The `accounts` Edge Function's actions (see supabase/functions/accounts). */
type AccountsRequest =
  | { action: 'redeem'; code: string; username: string; password: string }
  | { action: 'reset'; code: string; password: string }
  | { action: 'approve' | 'disable' | 'enable'; profileId: string };

/** An error from the `accounts` Edge Function, with its stable code. */
export class AccountsError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Manages accounts without email (decided 2026-10-29): coordinators invite
 * people with one-time links, approve, disable, or re-enable accounts, and
 * create password reset links. Creating accounts and changing their status
 * goes through the `accounts` Edge Function, which holds the service-role key.
 */
@Service()
export class PeopleService {
  private readonly supabase = injectSupabaseClientIfConfigured();
  /** The app's own address (its <base href>), which may include a path. */
  private readonly appUrl = inject(DOCUMENT).baseURI;

  /** Accounts need Supabase. */
  readonly available = this.supabase !== null;

  async listPeople(): Promise<Person[]> {
    const { data, error } = await this.client()
      .from('profile')
      .select('id, username, display_name, roles, status')
      .order('display_name');
    if (error) {
      throw new Error(`Couldn't load people: ${error.message}`);
    }
    return (data as ProfileRow[]).map((row) => ({
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      roles: row.roles,
      status: row.status,
    }));
  }

  /** Changes someone's display name and roles. */
  async updatePerson(id: string, displayName: string, roles: UserRole[]): Promise<void> {
    const { error } = await this.client()
      .from('profile')
      .update({ display_name: displayName, roles })
      .eq('id', id);
    if (error) {
      throw new Error(error.message);
    }
  }

  async approve(id: string): Promise<void> {
    await this.callAccounts({ action: 'approve', profileId: id });
  }

  async disable(id: string): Promise<void> {
    await this.callAccounts({ action: 'disable', profileId: id });
  }

  async enable(id: string): Promise<void> {
    await this.callAccounts({ action: 'enable', profileId: id });
  }

  async listInvites(): Promise<Invite[]> {
    const { data, error } = await this.client()
      .from('invite')
      .select(
        'id, display_name, roles, created_at, expires_at, redeemed_at, revoked_at, used_by:profile!invite_redeemed_by_fkey(username)',
      )
      .order('created_at', { ascending: false });
    if (error) {
      throw new Error(`Couldn't load invites: ${error.message}`);
    }
    return (data as unknown as InviteRow[]).map((row) => ({
      id: row.id,
      displayName: row.display_name,
      roles: row.roles,
      createdAt: new Date(row.created_at),
      expiresAt: new Date(row.expires_at),
      state: inviteState(row),
      usedBy: row.used_by?.username ?? null,
    }));
  }

  /** Creates an invite and returns its link. The link is never shown again. */
  async createInvite(displayName: string, roles: UserRole[], validDays: number): Promise<string> {
    const { data, error } = await this.client().rpc('create_invite', {
      p_display_name: displayName,
      p_roles: roles,
      p_valid_days: validDays,
    });
    if (error) {
      throw new Error(error.message);
    }
    return new URL(`join?code=${data as string}`, this.appUrl).toString();
  }

  async revokeInvite(id: string): Promise<void> {
    const { error } = await this.client()
      .from('invite')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      throw new Error(error.message);
    }
  }

  /** Creates a one-time password reset for someone and returns its link. */
  async createResetLink(id: string): Promise<string> {
    const { data, error } = await this.client().rpc('create_password_reset', {
      p_profile_id: id,
    });
    if (error) {
      throw new Error(error.message);
    }
    return new URL(`reset?code=${data as string}`, this.appUrl).toString();
  }

  /** Creates a pending account from an invite code (used by the join page). */
  async redeemInvite(code: string, username: string, password: string): Promise<void> {
    await this.callAccounts({ action: 'redeem', code, username, password });
  }

  /** Sets a new password from a reset code (used by the reset page). */
  async resetPassword(code: string, password: string): Promise<void> {
    await this.callAccounts({ action: 'reset', code, password });
  }

  private async callAccounts(body: AccountsRequest): Promise<void> {
    const { error } = await this.client().functions.invoke('accounts', { body });
    if (!error) {
      return;
    }
    // The function answers errors with { error: code, message }.
    const response = (error as { context?: Response }).context;
    const details = response ? await response.json().catch(() => null) : null;
    throw new AccountsError(
      details?.error ?? 'unknown',
      details?.message ?? "Couldn't reach the accounts service. Please try again.",
    );
  }

  private client(): SupabaseClient {
    if (!this.supabase) {
      throw new Error('Accounts need a Supabase project.');
    }
    return this.supabase;
  }
}

function inviteState(row: InviteRow): InviteState {
  if (row.revoked_at) {
    return 'revoked';
  }
  if (row.redeemed_at) {
    return 'used';
  }
  return new Date(row.expires_at) < new Date() ? 'expired' : 'pending';
}
