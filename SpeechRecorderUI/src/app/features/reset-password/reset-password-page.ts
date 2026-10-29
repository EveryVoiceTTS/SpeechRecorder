import { Component, inject, signal } from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  minLength,
  required,
  validate,
  type ValidationError,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { MIN_PASSWORD_LENGTH } from '../../core/models/person';
import { PeopleService } from '../../core/services/people';

/**
 * Where someone lands from a coordinator's reset link (`/reset?code=...`).
 * They choose a new password; the coordinator never sees it.
 */
@Component({
  selector: 'app-reset-password-page',
  imports: [
    FormField,
    FormRoot,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    RouterLink,
  ],
  templateUrl: './reset-password-page.html',
  styleUrl: '../login/login-page.scss',
})
export class ResetPasswordPage {
  private readonly people = inject(PeopleService);

  protected readonly available = this.people.available;
  protected readonly code = inject(ActivatedRoute).snapshot.queryParamMap.get('code');
  protected readonly done = signal(false);
  protected readonly minPasswordLength = MIN_PASSWORD_LENGTH;

  private readonly model = signal({ password: '', confirmPassword: '' });

  protected readonly resetForm = form(
    this.model,
    (path) => {
      required(path.password, { message: 'Choose a new password.' });
      minLength(path.password, MIN_PASSWORD_LENGTH, {
        message: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
      });
      validate(path.confirmPassword, ({ value, valueOf }) =>
        value() === valueOf(path.password)
          ? null
          : { kind: 'mismatch', message: "The passwords don't match." },
      );
    },
    { submission: { action: () => this.reset() } },
  );

  private async reset(): Promise<ValidationError | undefined> {
    try {
      await this.people.resetPassword(this.code ?? '', this.model().password);
      this.done.set(true);
      return undefined;
    } catch (error) {
      return {
        kind: 'resetFailed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
