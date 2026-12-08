import { Service } from '@angular/core';

import { injectSupabaseClientIfConfigured } from '../supabase/inject-supabase-client';

/** Which storage the broker uses and, for Google Drive, who connected it. */
export interface StorageStatus {
  /** The broker's STORAGE_BACKEND secret: supabase, s3, webdav or drive. */
  backend: string;
  /** Only for drive: null until a coordinator connects it. */
  connection?: {
    accountEmail: string;
    connectedAt: string;
    /** Why the connection isn't working (e.g. access was removed), or null. */
    problem: string | null;
  } | null;
}

/**
 * The storage broker's connection to Google Drive, for the Admin page
 * (decided 2026-12-02: a coordinator connects Google Drive once and the
 * server keeps the token). See
 * supabase/functions/storage/backends/google-drive-connection.ts.
 */
@Service()
export class StorageConnectionService {
  private readonly supabase = injectSupabaseClientIfConfigured();
  readonly available = this.supabase !== null;

  status(): Promise<StorageStatus> {
    return this.callBroker<StorageStatus>({ action: 'drive_status' });
  }

  /**
   * Google's sign-in address. Google sends the coordinator back to `returnTo`
   * afterwards, with `?drive=connected`, `cancelled` or `failed`.
   */
  async driveSignInUrl(returnTo: string): Promise<string> {
    const { url } = await this.callBroker<{ url: string }>({ action: 'drive_connect', returnTo });
    return url;
  }

  private async callBroker<T>(body: object): Promise<T> {
    if (!this.supabase) {
      throw new Error('Storage settings need a Supabase project.');
    }
    const { data, error } = await this.supabase.functions.invoke('storage', { body });
    if (!error) {
      return data as T;
    }
    // The broker answers errors with { error: message }.
    const response = (error as { context?: Response }).context;
    const details = response ? await response.json().catch(() => null) : null;
    throw new Error(details?.error ?? "Couldn't reach the storage broker. Please try again.");
  }
}
