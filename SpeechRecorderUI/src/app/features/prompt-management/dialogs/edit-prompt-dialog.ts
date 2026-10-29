import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, required, type ValidationError } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { ManagedPrompt, PromptFilterOptions } from '../../../core/models/prompt';
import { PromptAdminService } from '../../../core/services/prompt-admin';

export interface EditPromptDialogData {
  prompt: ManagedPrompt;
  options: PromptFilterOptions;
  /** Text to start with instead of the prompt's own, e.g. a speaker's suggestion. */
  suggestedText?: string;
}

/** The prompt that now holds the edit, and whether it's a new version. */
export interface EditPromptDialogResult {
  id: number;
  replaced: boolean;
}

/**
 * Edits one prompt's text and metadata. Changing the text of a prompt that
 * has been recorded or skipped saves it as a new version and retires the old
 * one; the dialog warns before that happens.
 */
@Component({
  selector: 'app-edit-prompt-dialog',
  imports: [
    FormField,
    FormRoot,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './edit-prompt-dialog.html',
  styleUrl: './dialogs.scss',
})
export class EditPromptDialog {
  private readonly data = inject<EditPromptDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<EditPromptDialog, EditPromptDialogResult>>(MatDialogRef);
  private readonly admin = inject(PromptAdminService);

  protected readonly prompt = this.data.prompt;
  protected readonly options = this.data.options;

  private readonly model = signal({
    text: this.data.suggestedText ?? this.prompt.text,
    secondaryText: this.prompt.secondaryText ?? '',
    languageId: this.prompt.languageId,
    datasetId: this.prompt.datasetId,
    /** Empty for "no category". */
    categoryId: this.prompt.categoryId ?? '',
    externalId: this.prompt.externalId ?? '',
  });

  protected readonly editForm = form(
    this.model,
    (path) => {
      required(path.text, { message: 'Enter the prompt text.' });
      required(path.languageId, { message: 'Choose a language.' });
      required(path.datasetId, { message: 'Choose a dataset.' });
    },
    { submission: { action: () => this.save() } },
  );

  /** "recorded 3 times and skipped once", or empty if the prompt is unused. */
  protected readonly usage = describeUsage(this.prompt);

  protected readonly createsNewVersion = computed(
    () => this.usage !== '' && this.model().text.trim() !== this.prompt.text,
  );

  private async save(): Promise<ValidationError | undefined> {
    const model = this.model();
    try {
      const result = await this.admin.editPrompt(this.prompt.id, {
        text: model.text.trim(),
        secondaryText: model.secondaryText.trim() || null,
        languageId: model.languageId,
        datasetId: model.datasetId,
        categoryId: model.categoryId || null,
        externalId: model.externalId.trim() || null,
      });
      this.dialogRef.close(result);
      return undefined;
    } catch (error) {
      return {
        kind: 'saveFailed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

function describeUsage(prompt: ManagedPrompt): string {
  const parts = [];
  if (prompt.clipCount > 0) {
    parts.push(`recorded ${times(prompt.clipCount)}`);
  }
  if (prompt.skipCount > 0) {
    parts.push(`skipped ${times(prompt.skipCount)}`);
  }
  return parts.join(' and ');
}

function times(count: number): string {
  return count === 1 ? 'once' : `${count} times`;
}
