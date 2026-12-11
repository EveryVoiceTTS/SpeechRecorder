// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthenticationError, type UserRole } from '@speech-recorder/storage-adaptor/auth';

import { AuthenticationStateService } from '../../core/auth/authentication-state.service';
import { defaultRouteForRoles } from '../../core/auth/authorization-policy';
import { ConfigService } from '../../core/services/config';

/**
 * Signs people in with their username (or, for accounts made in the Supabase
 * dashboard, their email address) and password. New people get an invite link
 * from a coordinator instead of signing up here.
 */
@Component({
  selector: 'app-login-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './login-page.html',
  styleUrl: './login-page.scss',
})
export class LoginPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authentication = inject(AuthenticationStateService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Who to ask about the site (`community.contact_email`). */
  protected readonly contactEmail = inject(ConfigService).getConfig().community.contactEmail;

  protected readonly isSubmitting = signal(false);
  /** Why the person was signed out, if it wasn't their choice. */
  protected readonly errorMessage = signal<string | null>(
    this.route.snapshot.queryParamMap.get('reason') === 'account-not-active'
      ? loginErrorMessage(new AuthenticationError('account-not-active', ''))
      : null,
  );
  protected readonly form = this.formBuilder.nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  async signIn(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    try {
      const session = await this.authentication.signInWithPassword({
        username: this.form.controls.username.value,
        password: this.form.controls.password.value,
      });
      await this.router.navigateByUrl(this.returnUrl(session.user.roles));
    } catch (error) {
      this.errorMessage.set(loginErrorMessage(error));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  private returnUrl(userRoles: readonly UserRole[]): string {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    return isSafeReturnUrl(returnUrl) ? returnUrl : defaultRouteForRoles(userRoles);
  }
}

function isSafeReturnUrl(value: string | null): value is string {
  return value !== null && value.startsWith('/') && !value.startsWith('//');
}

function loginErrorMessage(error: unknown): string {
  if (!(error instanceof AuthenticationError)) {
    return 'Unable to sign in. Please try again.';
  }

  switch (error.code) {
    case 'invalid-credentials':
      return 'The username or password is incorrect.';
    case 'account-not-active':
      return 'Your account is waiting for approval, or has been disabled. Contact your coordinator.';
    case 'profile-not-found':
      return 'Sign-in succeeded, but this account does not have a recording-app profile.';
    case 'network':
      return 'Unable to reach Supabase. Check the connection and try again.';
    case 'configuration':
      return 'The Supabase authentication configuration is invalid.';
    default:
      return 'Unable to sign in. Please try again.';
  }
}
