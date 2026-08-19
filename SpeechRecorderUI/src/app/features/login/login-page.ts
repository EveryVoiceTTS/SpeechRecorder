// AI-assisted: Code in this file was generated with help from GitHub Copilot
// (model: Azure GPT 5.6 Terra) on 2026-08-19.

import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthenticationError } from '@speech-recorder/storage-adaptor';

import { AuthenticationStateService } from '../../core/auth/authentication-state.service';

/** A temporary password sign-in screen for validating the Supabase setup. */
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

  protected readonly authenticationState = this.authentication.authenticationState;
  protected readonly isSubmitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly form = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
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
      await this.authentication.signInWithPassword({
        username: this.form.controls.email.value,
        password: this.form.controls.password.value,
      });
    } catch (error) {
      this.errorMessage.set(loginErrorMessage(error));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async signOut(): Promise<void> {
    this.errorMessage.set(null);
    try {
      await this.authentication.signOut();
      this.form.reset();
    } catch (error) {
      this.errorMessage.set(loginErrorMessage(error));
    }
  }
}

function loginErrorMessage(error: unknown): string {
  if (!(error instanceof AuthenticationError)) {
    return 'Unable to sign in. Please try again.';
  }

  switch (error.code) {
    case 'invalid-credentials':
      return 'The email address or password is incorrect.';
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
