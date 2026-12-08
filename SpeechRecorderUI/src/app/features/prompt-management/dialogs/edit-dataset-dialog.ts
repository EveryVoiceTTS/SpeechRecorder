import { Component, inject, signal } from '@angular/core';
import {
  applyEach,
  form,
  FormField,
  FormRoot,
  pattern,
  required,
  validate,
  type ValidationError,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import {
  DatasetSummary,
  DatasetUpdate,
  FilterOption,
  PromptFilterOptions,
} from '../../../core/models/prompt';
import { PromptAdminService } from '../../../core/services/prompt-admin';
import {
  alreadyExistsError,
  CREATE_NEW,
  ID_PATTERN,
  ID_PATTERN_MESSAGE,
  idFromName,
  nameExistsError,
  typedIdError,
} from '../reference-ids';

export interface EditDatasetDialogData {
  dataset: DatasetSummary;
  options: PromptFilterOptions;
}

/** Leaves this dataset's prompts on their current language or category. */
const KEEP = '';
/** Removes the category from this dataset's prompts. */
const NO_CATEGORY = '+none';

/**
 * What to do with this dataset's prompts in one language or category: keep
 * it, move them to another existing one, or create a new one for this dataset.
 */
interface ReferenceChoice {
  /** The language or category the prompts use now; null means no category. */
  fromId: string | null;
  choice: string;
  newId: string;
  newName: string;
}

interface EditDatasetModel {
  name: string;
  source: string;
  languages: ReferenceChoice[];
  categories: ReferenceChoice[];
}

/**
 * Edits one dataset: its name and source, and which languages and categories
 * its prompts use. Moving prompts to another language or category, or to a
 * new one, only changes this dataset; other datasets keep theirs.
 */
@Component({
  selector: 'app-edit-dataset-dialog',
  imports: [
    FormField,
    FormRoot,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './edit-dataset-dialog.html',
  styleUrl: './dialogs.scss',
})
export class EditDatasetDialog {
  private readonly data = inject<EditDatasetDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<EditDatasetDialog, boolean>>(MatDialogRef);
  private readonly admin = inject(PromptAdminService);

  protected readonly dataset = this.data.dataset;
  protected readonly options = this.data.options;
  protected readonly keep = KEEP;
  protected readonly noCategory = NO_CATEGORY;
  protected readonly createNew = CREATE_NEW;

  private readonly model = signal<EditDatasetModel>({
    name: this.dataset.name ?? '',
    source: this.dataset.source ?? '',
    languages: this.dataset.languageIds.map(keepChoice),
    categories: this.dataset.categoryIds.map(keepChoice),
  });

  protected readonly editForm = form(
    this.model,
    (path) => {
      applyEach(path.languages, (row) => {
        required(row.newId, {
          message: 'Enter a language code.',
          when: ({ valueOf }) => valueOf(row.choice) === CREATE_NEW,
        });
        pattern(row.newId, ID_PATTERN, { message: ID_PATTERN_MESSAGE });
        validate(row.newId, ({ value }) =>
          alreadyExistsError(this.options.languages, value(), 'That language'),
        );
        required(row.newName, {
          message: 'Enter the language name.',
          when: ({ valueOf }) => valueOf(row.choice) === CREATE_NEW,
        });
      });
      // A new category's id is made from its name, and only typed in when
      // the name has nothing to make one from (see idFromName).
      applyEach(path.categories, (row) => {
        required(row.newName, {
          message: 'Enter the category name.',
          when: ({ valueOf }) => valueOf(row.choice) === CREATE_NEW,
        });
        validate(row.newName, ({ value, valueOf }) =>
          valueOf(row.choice) === CREATE_NEW
            ? nameExistsError(this.options.categories, value(), 'A category with that name')
            : null,
        );
        required(row.newId, {
          message: 'Enter a category id.',
          when: ({ valueOf }) =>
            valueOf(row.choice) === CREATE_NEW &&
            this.categoryIdFromName(valueOf(row.newName)) === '',
        });
        validate(row.newId, ({ value, valueOf }) =>
          this.categoryIdFromName(valueOf(row.newName))
            ? null
            : typedIdError(this.options.categories, value(), 'That id'),
        );
      });
    },
    { submission: { action: () => this.save() } },
  );

  /** The id a new category with this name gets, or '' if it has to be typed in. */
  protected categoryIdFromName(name: string): string {
    return idFromName(name, this.options.categories);
  }

  /** "Plains Cree (crk)", or "No category". */
  protected describe(options: FilterOption[], id: string | null): string {
    if (id === null) {
      return 'No category';
    }
    const name = options.find((option) => option.id === id)?.displayName;
    return name ? `${name} (${id})` : id;
  }

  private async save(): Promise<ValidationError | undefined> {
    try {
      await this.admin.updateDataset(
        this.dataset.id,
        toUpdate(this.model(), (name) => this.categoryIdFromName(name)),
      );
      this.dialogRef.close(true);
      return undefined;
    } catch (error) {
      return {
        kind: 'saveFailed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

function keepChoice(fromId: string | null): ReferenceChoice {
  return { fromId, choice: KEEP, newId: '', newName: '' };
}

/** Turns the form's choices into what PromptAdminService saves. */
function toUpdate(
  model: EditDatasetModel,
  categoryIdFromName: (name: string) => string,
): DatasetUpdate {
  const update: DatasetUpdate = {
    name: model.name.trim() || null,
    source: model.source.trim() || null,
    languageMap: {},
    categoryMap: {},
    newLanguages: [],
    newCategories: [],
  };

  for (const row of model.languages) {
    if (row.choice === KEEP || row.fromId === null) {
      continue;
    }
    update.languageMap[row.fromId] = targetId(row, row.newId.trim(), update.newLanguages);
  }
  for (const row of model.categories) {
    if (row.choice === KEEP) {
      continue;
    }
    update.categoryMap[row.fromId ?? ''] =
      row.choice === NO_CATEGORY
        ? null
        : targetId(row, categoryIdFromName(row.newName) || row.newId.trim(), update.newCategories);
  }
  return update;
}

/**
 * The id a row's prompts move to. Records a new language or category to
 * create, once even if several rows move to it.
 */
function targetId(row: ReferenceChoice, newId: string, toCreate: FilterOption[]): string {
  if (row.choice !== CREATE_NEW) {
    return row.choice;
  }
  const id = newId;
  if (!toCreate.some((option) => option.id === id)) {
    toCreate.push({ id, displayName: row.newName.trim() });
  }
  return id;
}
