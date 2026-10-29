import { Component, inject, signal } from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  minLength,
  pattern,
  required,
  validate,
  type ValidationError,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { MIN_PASSWORD_LENGTH, USERNAME_PATTERN, USERNAME_RULES } from '../../core/models/person';
import { PeopleService } from '../../core/services/people';

/**
 * Where someone lands from a coordinator's invite link (`/join?code=...`).
 * They choose a username and password; their account then waits for the
 * coordinator's approval. No email is involved.
 */
@Component({
  selector: 'app-join-page',
  imports: [
    FormField,
    FormRoot,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    RouterLink,
  ],
  templateUrl: './join-page.html',
  styleUrl: '../login/login-page.scss',
})
export class JoinPage {
  private readonly people = inject(PeopleService);

  protected readonly available = this.people.available;
  protected readonly code = inject(ActivatedRoute).snapshot.queryParamMap.get('code');
  protected readonly joined = signal(false);
  protected readonly minPasswordLength = MIN_PASSWORD_LENGTH;

  private readonly model = signal({ username: '', password: '', confirmPassword: '' });

  protected readonly joinForm = form(
    this.model,
    (path) => {
      required(path.username, { message: 'Choose a username.' });
      pattern(path.username, USERNAME_PATTERN, { message: USERNAME_RULES });
      required(path.password, { message: 'Choose a password.' });
      minLength(path.password, MIN_PASSWORD_LENGTH, {
        message: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
      });
      validate(path.confirmPassword, ({ value, valueOf }) =>
        value() === valueOf(path.password)
          ? null
          : { kind: 'mismatch', message: "The passwords don't match." },
      );
    },
    { submission: { action: () => this.join() } },
  );

  private async join(): Promise<ValidationError | undefined> {
    const { username, password } = this.model();
    try {
      await this.people.redeemInvite(this.code ?? '', username.trim(), password);
      this.joined.set(true);
      return undefined;
    } catch (error) {
      return {
        kind: 'joinFailed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
