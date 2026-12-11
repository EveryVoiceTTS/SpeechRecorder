import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { firstValueFrom } from 'rxjs';

import {
  FilterOption,
  ManagedPrompt,
  PromptFilterOptions,
  PromptQuery,
} from '../../../core/models/prompt';
import { PromptAdminService } from '../../../core/services/prompt-admin';
import { BulkEditDialog, BulkEditDialogData } from '../dialogs/bulk-edit-dialog';
import {
  EditPromptDialog,
  EditPromptDialogData,
  EditPromptDialogResult,
} from '../dialogs/edit-prompt-dialog';
import { PromptHistoryDialog } from '../dialogs/prompt-history-dialog';
import { PromptSkipsDialog } from '../dialogs/prompt-skips-dialog';
import { RetireDialog, RetireDialogData } from '../dialogs/retire-dialog';

type PromptTableFilters = Pick<
  PromptQuery,
  'languageId' | 'datasetId' | 'categoryId' | 'status' | 'skippedOnly'
>;

/** How long to wait after typing before searching. */
const SEARCH_DELAY_MS = 300;

/**
 * Lists existing prompts for coordinators, with filters, paging, and actions:
 * edit, retire or make active again, bulk metadata changes, skip suggestions,
 * and version history. Each row shows the prompt, how it's been used, and its
 * status; the rest (language, dataset, ids) is in a details row under it.
 */
@Component({
  selector: 'app-prompt-table',
  imports: [
    DatePipe,
    MatButtonModule,
    MatButtonToggleModule,
    MatCheckboxModule,
    MatChipsModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './prompt-table.html',
  styleUrl: './prompt-table.scss',
})
export class PromptTable {
  private readonly admin = inject(PromptAdminService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly options = input.required<PromptFilterOptions>();

  protected readonly columns = ['select', 'text', 'recordings', 'skips', 'status', 'actions'];

  /** The prompt whose details row is open, if any. */
  protected readonly detailsId = signal<number | null>(null);

  /** What's typed in the search box; `search` follows it after a short pause. */
  protected readonly searchText = signal('');
  private readonly search = signal('');
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly filters = signal<PromptTableFilters>({
    languageId: null,
    datasetId: null,
    categoryId: null,
    status: 'active',
    skippedOnly: false,
  });
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(25);
  protected readonly selectedIds = signal<ReadonlySet<number>>(new Set());

  protected readonly page = resource({
    params: (): PromptQuery => ({
      search: this.search(),
      ...this.filters(),
      pageIndex: this.pageIndex(),
      pageSize: this.pageSize(),
    }),
    loader: ({ params }) => this.admin.listPrompts(params),
    defaultValue: { prompts: [], total: 0 },
  });

  protected readonly prompts = computed(() => this.page.value().prompts);
  protected readonly allSelected = computed(
    () => this.prompts().length > 0 && this.prompts().every((p) => this.selectedIds().has(p.id)),
  );
  protected readonly someSelected = computed(
    () => !this.allSelected() && this.prompts().some((p) => this.selectedIds().has(p.id)),
  );

  /**
   * Only offer a filter when there's something to choose between, or it's
   * already set (e.g. from the Datasets tab).
   */
  protected readonly showLanguageFilter = computed(
    () => this.options().languages.length > 1 || this.filters().languageId !== null,
  );
  protected readonly showDatasetFilter = computed(
    () => this.options().datasets.length > 1 || this.filters().datasetId !== null,
  );
  protected readonly showCategoryFilter = computed(
    () => this.options().categories.length > 0 || this.filters().categoryId !== null,
  );

  /** Lists one dataset's prompts, clearing the other filters and the search. */
  showDataset(datasetId: string): void {
    clearTimeout(this.searchTimer);
    this.searchText.set('');
    this.search.set('');
    this.updateFilters({ languageId: null, datasetId, categoryId: null });
  }

  /** Reloads the current page, e.g. after an upload. */
  refresh(): void {
    this.clearSelection();
    this.page.reload();
  }

  protected onSearchInput(text: string): void {
    this.searchText.set(text);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.search.set(text);
      this.pageIndex.set(0);
      this.clearSelection();
    }, SEARCH_DELAY_MS);
  }

  protected updateFilters(change: Partial<PromptTableFilters>): void {
    this.filters.update((filters) => ({ ...filters, ...change }));
    this.pageIndex.set(0);
    this.clearSelection();
  }

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.clearSelection();
  }

  protected toggleSelected(id: number): void {
    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  protected toggleAll(): void {
    this.selectedIds.set(this.allSelected() ? new Set() : new Set(this.prompts().map((p) => p.id)));
  }

  protected toggleDetails(prompt: ManagedPrompt): void {
    this.detailsId.update((id) => (id === prompt.id ? null : prompt.id));
  }

  protected clearSelection(): void {
    this.selectedIds.set(new Set());
  }

  protected async edit(prompt: ManagedPrompt, suggestedText?: string): Promise<void> {
    const result = await firstValueFrom(
      this.dialog
        .open<EditPromptDialog, EditPromptDialogData, EditPromptDialogResult>(EditPromptDialog, {
          data: { prompt, options: this.options(), suggestedText },
        })
        .afterClosed(),
    );
    if (!result) {
      return;
    }
    this.snackBar.open(
      result.replaced
        ? `Saved as new prompt #${result.id}. Prompt #${prompt.id} was retired.`
        : 'Prompt updated',
      undefined,
      { duration: 4000 },
    );
    this.refresh();
  }

  protected async retire(prompt: ManagedPrompt): Promise<void> {
    await this.setRetired(
      [prompt],
      true,
      `Retire prompt #${prompt.id}`,
      `Speakers won't be offered "${prompt.text}" while it's retired.`,
    );
  }

  protected async reactivate(prompt: ManagedPrompt): Promise<void> {
    await this.setRetired([prompt], false);
  }

  protected async retireSelected(): Promise<void> {
    const prompts = this.selectedPrompts();
    await this.setRetired(
      prompts,
      true,
      `Retire ${prompts.length} prompt${prompts.length === 1 ? '' : 's'}`,
      "Speakers won't be offered these prompts while they're retired. The reason applies to all of them.",
    );
  }

  protected async reactivateSelected(): Promise<void> {
    await this.setRetired(this.selectedPrompts(), false);
  }

  protected async showSkips(prompt: ManagedPrompt): Promise<void> {
    const suggestion = await firstValueFrom(
      this.dialog.open(PromptSkipsDialog, { data: { prompt } }).afterClosed(),
    );
    if (suggestion) {
      await this.edit(prompt, suggestion);
    }
  }

  protected showHistory(prompt: ManagedPrompt): void {
    this.dialog.open(PromptHistoryDialog, { data: { prompt } });
  }

  protected async bulkEdit(): Promise<void> {
    const ids = [...this.selectedIds()];
    const changes = await firstValueFrom(
      this.dialog
        .open<BulkEditDialog, BulkEditDialogData>(BulkEditDialog, {
          data: { count: ids.length, options: this.options() },
        })
        .afterClosed(),
    );
    if (!changes) {
      return;
    }
    await this.runAndRefresh(async () => {
      const count = await this.admin.bulkUpdate(ids, changes);
      return `Updated ${count} prompt${count === 1 ? '' : 's'}`;
    });
  }

  /**
   * Retires prompts (asking for one reason first, using `title` and
   * `description`) or reactivates them.
   */
  private async setRetired(
    prompts: ManagedPrompt[],
    retired: boolean,
    title = '',
    description = '',
  ): Promise<void> {
    let reason: string | null = null;
    if (retired) {
      reason =
        (await firstValueFrom(
          this.dialog
            .open<RetireDialog, RetireDialogData, string>(RetireDialog, {
              data: { title, description },
            })
            .afterClosed(),
        )) ?? null;
      if (!reason) {
        return;
      }
    }

    const ids = prompts.map((p) => p.id);
    try {
      const count = await this.admin.setRetired(ids, retired, reason);
      this.snackBar.open(retirementMessage(count, ids.length, retired), undefined, {
        duration: 4000,
      });
      this.refresh();
    } catch (error) {
      this.snackBar.open(error instanceof Error ? error.message : String(error), 'Dismiss');
    }
  }

  /** The selected prompts on the current page. */
  private selectedPrompts(): ManagedPrompt[] {
    return this.prompts().filter((p) => this.selectedIds().has(p.id));
  }

  protected nameOf(options: FilterOption[], id: string | null): string {
    if (id === null) {
      return '—';
    }
    const option = options.find((o) => o.id === id);
    if (!option) {
      return id;
    }
    return option.retired ? `${option.displayName} (retired)` : option.displayName;
  }

  protected errorMessage(): string {
    const error = this.page.error();
    return error instanceof Error ? error.message : String(error);
  }

  /**
   * Runs a change, then shows `message` (or the message the change returns)
   * and reloads. Shows the error instead if the change fails.
   */
  private async runAndRefresh(
    change: () => Promise<string | void>,
    message?: string,
  ): Promise<void> {
    try {
      const result = await change();
      this.snackBar.open(result || message || 'Saved', undefined, { duration: 3000 });
    } catch (error) {
      this.snackBar.open(error instanceof Error ? error.message : String(error), 'Dismiss');
    }
    this.refresh();
  }
}

/** E.g. "Retired 3 prompts. 1 was already retired." */
function retirementMessage(changed: number, requested: number, retired: boolean): string {
  const prompts = `${changed} prompt${changed === 1 ? '' : 's'}`;
  const message = retired ? `Retired ${prompts}.` : `Made ${prompts} active.`;
  const skipped = requested - changed;
  if (skipped === 0) {
    return message;
  }
  const reason = retired ? 'already retired' : 'already active, or replaced by an edited version';
  return `${message} ${skipped} ${skipped === 1 ? 'was' : 'were'} skipped (${reason}).`;
}
