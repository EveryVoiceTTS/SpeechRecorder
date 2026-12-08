import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  resource,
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
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';

import {
  PromptFilterOptions,
  PromptUpload,
  PromptUploadResult,
  UploadMatches,
} from '../../../core/models/prompt';
import { PromptImportService } from '../../../core/services/prompt-import';
import { ACCEPTED_FILE_TYPES, ParsedPromptFile, parsePromptFile } from '../parse-prompt-file';
import {
  alreadyExistsError,
  CREATE_NEW,
  ID_PATTERN,
  ID_PATTERN_MESSAGE,
  idFromName,
  nameExistsError,
  typedIdError,
} from '../reference-ids';

/** How many prompts the preview shows. */
const PREVIEW_COUNT = 5;
/** How many examples the preview shows of prompts that are already in the dataset. */
const MATCH_EXAMPLE_COUNT = 3;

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
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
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
  /** Emits how many prompts were added or updated. */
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

  /**
   * The ids of a new dataset and category, made from their names. Empty when
   * the name has nothing to make one from (no Latin letters or digits): then
   * the id field is shown and must be filled in.
   */
  protected readonly datasetIdFromName = computed(() =>
    idFromName(this.model().newDatasetName, this.options().datasets),
  );
  protected readonly categoryIdFromName = computed(() =>
    idFromName(this.model().newCategoryName, this.options().categories),
  );

  /**
   * The file's prompts whose external id is already in the chosen dataset
   * (decided 2026-12-08): unchanged ones are left alone, changed ones are
   * updated only if the coordinator ticks the box. A new dataset has none.
   */
  protected readonly matches = resource({
    params: () => {
      const datasetId = this.model().datasetId;
      const prompts = this.parsedFile()?.prompts;
      if (!this.fileIsReady() || !prompts || !datasetId || datasetId === CREATE_NEW) {
        return undefined;
      }
      return { datasetId, prompts };
    },
    loader: ({ params }) => this.importService.matchExisting(params.datasetId, params.prompts),
  });
  protected readonly unchangedCount = computed(() => this.currentMatches().unchanged.length);
  protected readonly changedCount = computed(() => this.currentMatches().changed.length);
  protected readonly unchangedExamples = computed(() =>
    this.currentMatches().unchanged.slice(0, MATCH_EXAMPLE_COUNT),
  );
  protected readonly changedExamples = computed(() =>
    this.currentMatches().changed.slice(0, MATCH_EXAMPLE_COUNT),
  );
  /** Whether changed prompts are updated to the file's text. */
  protected readonly updateChanged = signal(false);
  /** Prompts the upload adds: those not already in the dataset. */
  protected readonly newCount = computed(
    () => this.promptCount() - this.unchangedCount() - this.changedCount(),
  );
  protected readonly updateCount = computed(() => (this.updateChanged() ? this.changedCount() : 0));
  /** Ready to upload: the file is fine, compared with the dataset, and there's something to save. */
  protected readonly canUpload = computed(
    () =>
      this.fileIsReady() &&
      !this.matches.isLoading() &&
      !this.matches.error() &&
      this.newCount() + this.updateCount() > 0,
  );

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
      required(path.newDatasetName, {
        message: 'Enter the dataset name.',
        when: ({ valueOf }) => valueOf(path.datasetId) === CREATE_NEW,
      });
      validate(path.newDatasetName, ({ value, valueOf }) =>
        valueOf(path.datasetId) === CREATE_NEW
          ? nameExistsError(this.options().datasets, value(), 'A dataset with that name')
          : null,
      );
      required(path.newDatasetId, {
        message: 'Enter a dataset id.',
        when: ({ valueOf }) =>
          valueOf(path.datasetId) === CREATE_NEW && this.datasetIdFromName() === '',
      });
      validate(path.newDatasetId, ({ value }) =>
        this.datasetIdFromName() ? null : typedIdError(this.options().datasets, value(), 'That id'),
      );

      required(path.newCategoryId, {
        message: 'Enter a category id.',
        when: ({ valueOf }) =>
          valueOf(path.categoryId) === CREATE_NEW && this.categoryIdFromName() === '',
      });
      validate(path.newCategoryId, ({ value }) =>
        this.categoryIdFromName()
          ? null
          : typedIdError(this.options().categories, value(), 'That id'),
      );
      required(path.newCategoryName, {
        message: 'Enter the category name.',
        when: ({ valueOf }) => valueOf(path.categoryId) === CREATE_NEW,
      });
      validate(path.newCategoryName, ({ value, valueOf }) =>
        valueOf(path.categoryId) === CREATE_NEW
          ? nameExistsError(this.options().categories, value(), 'A category with that name')
          : null,
      );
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
      newDatasetName: model.newDatasetName || baseName,
      newDatasetSource: model.newDatasetSource || file.name,
    }));
  }

  private async upload(): Promise<ValidationError | undefined> {
    const parsedFile = this.parsedFile();
    if (!parsedFile || !this.fileIsReady()) {
      return { kind: 'noFile', message: 'Choose a file of prompts first.' };
    }

    let result: PromptUploadResult;
    try {
      result = await this.importService.importPrompts(
        toUpload(this.model(), parsedFile, this.updateChanged(), {
          datasetId: this.datasetIdFromName(),
          categoryId: this.categoryIdFromName(),
        }),
      );
    } catch (error) {
      return {
        kind: 'saveFailed',
        message: error instanceof Error ? error.message : String(error),
      };
    }

    this.snackBar.open(describeResult(result), undefined, { duration: 6000 });
    this.clearFile();
    this.uploadForm().reset({ ...EMPTY_FORM });
    this.updateChanged.set(false);
    this.uploaded.emit(result.added + result.updated);
    return undefined;
  }

  private alreadyExists(
    list: keyof PromptFilterOptions,
    id: string,
    label: string,
  ): ValidationError | null {
    return alreadyExistsError(this.options()[list], id, label);
  }

  /** The matches for the chosen file and dataset, or none while they load. */
  private currentMatches(): UploadMatches {
    return (this.matches.hasValue() ? this.matches.value() : undefined) ?? NO_MATCHES;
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

const NO_MATCHES: UploadMatches = { unchanged: [], changed: [] };

/** Turns the form's choices into what PromptImportService saves. */
function toUpload(
  model: UploadFormModel,
  parsedFile: ParsedPromptFile,
  updateChanged: boolean,
  idsFromNames: { datasetId: string; categoryId: string },
): PromptUpload {
  const newLanguage = model.languageId === CREATE_NEW;
  const newDataset = model.datasetId === CREATE_NEW;
  const newCategory = model.categoryId === CREATE_NEW;
  return {
    languageId: newLanguage ? model.newLanguageId.trim() : model.languageId,
    newLanguageName: newLanguage ? model.newLanguageName.trim() : null,
    // The id is typed in only when the name has nothing to make one from.
    datasetId: newDataset ? idsFromNames.datasetId || model.newDatasetId.trim() : model.datasetId,
    newDataset: newDataset
      ? {
          name: model.newDatasetName.trim(),
          source: model.newDatasetSource.trim() || null,
        }
      : null,
    categoryId: newCategory
      ? idsFromNames.categoryId || model.newCategoryId.trim()
      : model.categoryId || null,
    newCategoryName: newCategory ? model.newCategoryName.trim() : null,
    prompts: parsedFile.prompts,
    updateChanged,
  };
}

/** For example "Added 3 prompts and updated 1. 5 were already there." */
export function describeResult(result: PromptUploadResult): string {
  const plural = (count: number) => `${count} prompt${count === 1 ? '' : 's'}`;
  const done =
    result.updated > 0
      ? `Added ${plural(result.added)} and updated ${result.updated}.`
      : `Added ${plural(result.added)}.`;
  const untouched = result.unchanged + result.kept;
  if (untouched === 0) {
    return done;
  }
  return `${done} ${untouched} ${untouched === 1 ? 'was' : 'were'} already there and left as ${untouched === 1 ? 'it was' : 'they were'}.`;
}
