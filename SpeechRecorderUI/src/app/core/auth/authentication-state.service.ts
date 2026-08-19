// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

import { Service, inject, signal } from '@angular/core';
import type { AuthSession, AuthenticationState, PasswordCredentials } from '@speech-recorder/storage-adaptor';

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

  private async restoreAndSubscribe(): Promise<void> {
    this.provider.subscribe((state) => this.state.set(state));

    try {
      const session = await this.provider.restoreSession();
      this.state.set(session ? { status: 'authenticated', session } : { status: 'anonymous' });
    } catch {
      // Authentication errors are surfaced during an explicit sign-in attempt.
      this.state.set({ status: 'anonymous' });
    }
  }
}