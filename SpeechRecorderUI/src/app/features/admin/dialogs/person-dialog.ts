import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, max, min, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import type { UserRole } from '@speech-recorder/storage-adaptor/auth';

import { ROLE_OPTIONS } from './roles';

export interface PersonDialogData {
  /** "invite" asks how long the invite lasts; "edit" changes an existing account. */
  mode: 'invite' | 'edit';
  displayName?: string;
  roles?: readonly UserRole[];
}

export interface PersonDialogResult {
  displayName: string;
  roles: UserRole[];
  /** Only for invites. */
  validDays: number;
}

/**
 * Asks for someone's display name and roles: when inviting them (plus how
 * long the invite link lasts), or when editing their account. Closes with
 * the answers; the caller saves them.
 */
@Component({
  selector: 'app-person-dialog',
  imports: [
    FormField,
    FormRoot,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.mode === 'invite' ? 'Invite someone' : 'Edit person' }}</h2>
    <mat-dialog-content>
      <form id="person-form" [formRoot]="personForm" class="person-dialog__form">
        <mat-form-field appearance="outline">
          <mat-label>Display name</mat-label>
          <input matInput [formField]="personForm.displayName" />
          <mat-hint>Shown to reviewers and in this list</mat-hint>
          @for (error of personForm.displayName().errors(); track error.kind) {
            <mat-error>{{ error.message }}</mat-error>
          }
        </mat-form-field>

        <fieldset class="person-dialog__roles">
          <legend>Roles</legend>
          @for (option of roleOptions; track option.role) {
            <mat-checkbox [checked]="roles().has(option.role)" (change)="toggleRole(option.role)">
              {{ option.label }} <span class="person-dialog__hint">{{ option.hint }}</span>
            </mat-checkbox>
          }
          @if (roles().size === 0) {
            <p class="person-dialog__error" role="alert">Choose at least one role.</p>
          }
        </fieldset>

        @if (data.mode === 'invite') {
          <mat-form-field appearance="outline">
            <mat-label>Link valid for (days)</mat-label>
            <input matInput type="number" [formField]="personForm.validDays" />
            @for (error of personForm.validDays().errors(); track error.kind) {
              <mat-error>{{ error.message }}</mat-error>
            }
          </mat-form-field>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button type="button" matButton mat-dialog-close>Cancel</button>
      <button type="submit" form="person-form" matButton="filled" [disabled]="roles().size === 0">
        {{ data.mode === 'invite' ? 'Create invite link' : 'Save' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .person-dialog__form {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      min-width: min(28rem, 80vw);
    }

    .person-dialog__roles {
      display: flex;
      flex-direction: column;
      border: none;
      margin: 0 0 1rem;
      padding: 0;
    }

    .person-dialog__hint {
      font-size: 0.8125rem;
      color: var(--mat-sys-on-surface-variant);
    }

    .person-dialog__error {
      margin: 0;
      color: var(--mat-sys-error);
    }
  `,
})
export class PersonDialog {
  private readonly dialogRef = inject<MatDialogRef<PersonDialog, PersonDialogResult>>(MatDialogRef);
  protected readonly data = inject<PersonDialogData>(MAT_DIALOG_DATA);
  protected readonly roleOptions = ROLE_OPTIONS;

  protected readonly roles = signal<ReadonlySet<UserRole>>(new Set(this.data.roles ?? ['speaker']));
  private readonly model = signal({ displayName: this.data.displayName ?? '', validDays: 7 });

  protected readonly personForm = form(
    this.model,
    (path) => {
      required(path.displayName, { message: 'Enter a display name.' });
      min(path.validDays, 1, { message: 'At least 1 day.' });
      max(path.validDays, 90, { message: 'At most 90 days.' });
    },
    {
      submission: {
        action: async () => {
          if (this.roles().size === 0) {
            return { kind: 'noRoles', message: 'Choose at least one role.' };
          }
          this.dialogRef.close({
            displayName: this.model().displayName.trim(),
            // Keep roles in their usual order.
            roles: ROLE_OPTIONS.map((o) => o.role).filter((role) => this.roles().has(role)),
            validDays: this.model().validDays,
          });
          return undefined;
        },
      },
    },
  );

  protected toggleRole(role: UserRole): void {
    this.roles.update((roles) => {
      const next = new Set(roles);
      if (!next.delete(role)) {
        next.add(role);
      }
      return next;
    });
  }
}
