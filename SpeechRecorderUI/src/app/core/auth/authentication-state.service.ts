// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

import { Service, inject, signal } from '@angular/core';
import {
  AuthenticationError,
  type AuthSession,
  type AuthenticationState,
  type PasswordCredentials,
} from '@speech-recorder/storage-adaptor/auth';

import { AUTHENTICATION_PROVIDER } from './authentication-provider.token';

/** Keeps the browser's current authentication state available to Angular UI. */
@Service()
export class AuthenticationStateService {
  private readonly provider = inject(AUTHENTICATION_PROVIDER);
  private readonly state = signal<AuthenticationState>({ status: 'loading' });
  private initialization: Promise<void> | undefined;

  readonly authenticationState = this.state.asReadonly();

  initialize(): Promise<void> {
    if (this.initialization) {
      return this.initialization;
    }

    this.initialization = this.restoreAndSubscribe();
    return this.initialization;
  }

  async signInWithPassword(credentials: PasswordCredentials): Promise<AuthSession> {
    const session = await this.provider.signInWithPassword(credentials);
    this.state.set({ status: 'authenticated', session });
    return session;
  }

  async signOut(): Promise<void> {
    await this.provider.signOut();
    this.state.set({ status: 'anonymous' });
  }

  /**
   * Reloads the provider session and profile so route checks observe current roles.
   * Client-side checks are for navigation only; data access must still enforce RLS.
   */
  async refreshSession(): Promise<AuthSession | null> {
    try {
      const session = await this.provider.restoreSession();
      this.state.set(session ? { status: 'authenticated', session } : { status: 'anonymous' });
      return session;
    } catch (error) {
      const notActive = error instanceof AuthenticationError && error.code === 'account-not-active';
      this.state.set(
        notActive ? { status: 'anonymous', reason: 'account-not-active' } : { status: 'anonymous' },
      );
      return null;
    }
  }

  private async restoreAndSubscribe(): Promise<void> {
    this.provider.subscribe((state) => this.state.set(state));

    await this.refreshSession();
  }
}
