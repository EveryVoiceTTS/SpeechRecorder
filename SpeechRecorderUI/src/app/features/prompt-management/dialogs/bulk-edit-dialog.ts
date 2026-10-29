import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';

import { PromptFilterOptions, PromptMetadataChanges } from '../../../core/models/prompt';

export interface BulkEditDialogData {
  count: number;
  options: PromptFilterOptions;
}

/** Leaves a field as it is on each prompt. */
const KEEP = '';
/** Removes the category. */
const NO_CATEGORY = '+none';

/**
 * Chooses metadata to set on several prompts at once (language, dataset, or
 * category). Closes with only the fields that should change.
 */
@Component({
  selector: 'app-bulk-edit-dialog',
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>Change {{ data.count }} prompt{{ data.count === 1 ? '' : 's' }}</h2>
    <mat-dialog-content>
      <div class="dialog__form">
        <p class="dialog__hint">
          Only the fields you change are updated. The text of the prompts stays the same.
        </p>
        <mat-form-field appearance="outline">
          <mat-label>Language</mat-label>
          <mat-select [value]="languageId()" (selectionChange)="languageId.set($event.value)">
            <mat-option [value]="keep">Don't change</mat-option>
            @for (language of data.options.languages; track language.id) {
              <mat-option [value]="language.id">{{ language.displayName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Dataset</mat-label>
          <mat-select [value]="datasetId()" (selectionChange)="datasetId.set($event.value)">
            <mat-option [value]="keep">Don't change</mat-option>
            @for (dataset of data.options.datasets; track dataset.id) {
              <mat-option [value]="dataset.id">{{ dataset.displayName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Category</mat-label>
          <mat-select [value]="categoryId()" (selectionChange)="categoryId.set($event.value)">
            <mat-option [value]="keep">Don't change</mat-option>
            <mat-option [value]="noCategory">No category</mat-option>
            @for (category of data.options.categories; track category.id) {
              <mat-option [value]="category.id">{{ category.displayName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button type="button" matButton mat-dialog-close>Cancel</button>
      <button type="button" matButton="filled" [disabled]="!hasChanges()" (click)="apply()">
        Apply
      </button>
    </mat-dialog-actions>
  `,
  styleUrl: './dialogs.scss',
})
export class BulkEditDialog {
  private readonly dialogRef =
    inject<MatDialogRef<BulkEditDialog, PromptMetadataChanges>>(MatDialogRef);
  protected readonly data = inject<BulkEditDialogData>(MAT_DIALOG_DATA);
  protected readonly keep = KEEP;
  protected readonly noCategory = NO_CATEGORY;

  protected readonly languageId = signal(KEEP);
  protected readonly datasetId = signal(KEEP);
  protected readonly categoryId = signal(KEEP);
  protected readonly hasChanges = computed(
    () => this.languageId() !== KEEP || this.datasetId() !== KEEP || this.categoryId() !== KEEP,
  );

  protected apply(): void {
    const changes: PromptMetadataChanges = {};
    if (this.languageId() !== KEEP) {
      changes.languageId = this.languageId();
    }
    if (this.datasetId() !== KEEP) {
      changes.datasetId = this.datasetId();
    }
    if (this.categoryId() !== KEEP) {
      changes.categoryId = this.categoryId() === NO_CATEGORY ? null : this.categoryId();
    }
    this.dialogRef.close(changes);
  }
}
