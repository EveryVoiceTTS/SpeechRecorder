import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  pattern,
  required,
  validate,
  type ValidationError,
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';

import { PromptFilterOptions, PromptUpload } from '../../../core/models/prompt';
import { PromptImportService } from '../../../core/services/prompt-import';
import { ACCEPTED_FILE_TYPES, ParsedPromptFile, parsePromptFile } from '../parse-prompt-file';
import { alreadyExistsError, CREATE_NEW, ID_PATTERN, ID_PATTERN_MESSAGE } from '../reference-ids';

/** How many prompts the preview shows. */
const PREVIEW_COUNT = 5;

interface UploadFormModel {
  languageId: string;
  newLanguageId: string;
  newLanguageName: string;
  datasetId: string;
  newDatasetId: string;
  newDatasetName: string;
  newDatasetSource: string;
  /** Empty for "no category". */
  categoryId: string;
  newCategoryId: string;
  newCategoryName: string;
}

const EMPTY_FORM: UploadFormModel = {
  languageId: '',
  newLanguageId: '',
  newLanguageName: '',
  datasetId: CREATE_NEW,
  newDatasetId: '',
  newDatasetName: '',
  newDatasetSource: '',
  categoryId: '',
  newCategoryId: '',
  newCategoryName: '',
};

/**
 * Lets coordinators upload a CSV or plain-text file of prompts, with the
 * language, dataset, and category they belong to (PRD 5.2 Option A, 6.2).
 * Uploaded prompts are offered to speakers straight away.
 */
@Component({
  selector: 'app-prompt-upload',
  imports: [
    FormField,
    FormRoot,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './prompt-upload.html',
  styleUrl: './prompt-upload.scss',
})
export class PromptUploadForm {
  private readonly importService = inject(PromptImportService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  protected readonly createNew = CREATE_NEW;
  readonly options = input.required<PromptFilterOptions>();
  /** Emits how many prompts were added. */
  readonly uploaded = output<number>();
  protected readonly acceptedFileTypes = ACCEPTED_FILE_TYPES;
  /** Prompts can't be added to a retired dataset. */
  protected readonly activeDatasets = computed(() =>
    this.options().datasets.filter((dataset) => !dataset.retired),
  );
  protected readonly fileName = signal<string | null>(null);
  protected readonly parsedFile = signal<ParsedPromptFile | null>(null);

  protected readonly previewPrompts = computed(
    () => this.parsedFile()?.prompts.slice(0, PREVIEW_COUNT) ?? [],
  );
  protected readonly promptCount = computed(() => this.parsedFile()?.prompts.length ?? 0);
  protected readonly fileIsReady = computed(
    () => this.promptCount() > 0 && this.parsedFile()?.problems.length === 0,
  );

  private readonly model = signal<UploadFormModel>({ ...EMPTY_FORM });

  protected readonly uploadForm = form(
    this.model,
    (path) => {
      required(path.languageId, { message: 'Choose a language.' });
      required(path.newLanguageId, {
        message: 'Enter a language code.',
        when: ({ valueOf }) => valueOf(path.languageId) === CREATE_NEW,
      });
      pattern(path.newLanguageId, ID_PATTERN, { message: ID_PATTERN_MESSAGE });
      validate(path.newLanguageId, ({ value }) =>
        this.alreadyExists('languages', value(), 'That language'),
      );
      required(path.newLanguageName, {
        message: 'Enter the language name.',
        when: ({ valueOf }) => valueOf(path.languageId) === CREATE_NEW,
      });

      required(path.datasetId, { message: 'Choose a dataset.' });
      required(path.newDatasetId, {
        message: 'Enter a dataset id.',
        when: ({ valueOf }) => valueOf(path.datasetId) === CREATE_NEW,
      });
      pattern(path.newDatasetId, ID_PATTERN, { message: ID_PATTERN_MESSAGE });
      validate(path.newDatasetId, ({ value }) =>
        this.alreadyExists('datasets', value(), 'That dataset'),
      );

      required(path.newCategoryId, {
        message: 'Enter a category id.',
        when: ({ valueOf }) => valueOf(path.categoryId) === CREATE_NEW,
      });
      pattern(path.newCategoryId, ID_PATTERN, { message: ID_PATTERN_MESSAGE });
      validate(path.newCategoryId, ({ value }) =>
        this.alreadyExists('categories', value(), 'That category'),
      );
      required(path.newCategoryName, {
        message: 'Enter the category name.',
        when: ({ valueOf }) => valueOf(path.categoryId) === CREATE_NEW,
      });
    },
    { submission: { action: () => this.upload() } },
  );

  protected async onFileSelected(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }
    this.fileName.set(file.name);
    this.parsedFile.set(parsePromptFile(file.name, await file.text()));

    // Suggest a new dataset named after the file, unless one was already entered.
    const baseName = file.name.replace(/\.[^.]+$/, '');
    this.model.update((model) => ({
      ...model,
      newDatasetId: model.newDatasetId || baseName.replace(/[^A-Za-z0-9_-]+/g, '-'),
      newDatasetName: model.newDatasetName || baseName,
      newDatasetSource: model.newDatasetSource || file.name,
    }));
  }

  private async upload(): Promise<ValidationError | undefined> {
    const parsedFile = this.parsedFile();
    if (!parsedFile || !this.fileIsReady()) {
      return { kind: 'noFile', message: 'Choose a file of prompts first.' };
    }

    let count: number;
    try {
      count = await this.importService.importPrompts(toUpload(this.model(), parsedFile));
    } catch (error) {
      return {
        kind: 'saveFailed',
        message: error instanceof Error ? error.message : String(error),
      };
    }

    this.snackBar.open(`Added ${count} prompt${count === 1 ? '' : 's'}`, undefined, {
      duration: 4000,
    });
    this.clearFile();
    this.uploadForm().reset({ ...EMPTY_FORM });
    this.uploaded.emit(count);
    return undefined;
  }

  private alreadyExists(
    list: keyof PromptFilterOptions,
    id: string,
    label: string,
  ): ValidationError | null {
    return alreadyExistsError(this.options()[list], id, label);
  }

  private clearFile(): void {
    this.fileName.set(null);
    this.parsedFile.set(null);
    const input = this.fileInput()?.nativeElement;
    if (input) {
      input.value = '';
    }
  }
}

/** Turns the form's choices into what PromptImportService saves. */
function toUpload(model: UploadFormModel, parsedFile: ParsedPromptFile): PromptUpload {
  const newLanguage = model.languageId === CREATE_NEW;
  const newDataset = model.datasetId === CREATE_NEW;
  const newCategory = model.categoryId === CREATE_NEW;
  return {
    languageId: newLanguage ? model.newLanguageId.trim() : model.languageId,
    newLanguageName: newLanguage ? model.newLanguageName.trim() : null,
    datasetId: newDataset ? model.newDatasetId.trim() : model.datasetId,
    newDataset: newDataset
      ? {
          name: model.newDatasetName.trim() || null,
          source: model.newDatasetSource.trim() || null,
        }
      : null,
    categoryId: newCategory ? model.newCategoryId.trim() : model.categoryId || null,
    newCategoryName: newCategory ? model.newCategoryName.trim() : null,
    prompts: parsedFile.prompts,
  };
}
