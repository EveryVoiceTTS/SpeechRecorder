import { Component, computed, inject, input, output, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSlideToggleChange, MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { firstValueFrom } from 'rxjs';

import { DatasetSummary, FilterOption, PromptFilterOptions } from '../../../core/models/prompt';
import { PromptAdminService } from '../../../core/services/prompt-admin';
import { EditDatasetDialog, EditDatasetDialogData } from '../dialogs/edit-dataset-dialog';
import { RetireDialog, RetireDialogData } from '../dialogs/retire-dialog';

/**
 * Lists datasets for coordinators, with actions to edit one (name, source,
 * and its prompts' languages and categories) and to retire or reactivate one
 * or several at once. A retired dataset's prompts aren't offered to speakers.
 */
@Component({
  selector: 'app-dataset-table',
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    MatProgressBarModule,
    MatSlideToggleModule,
    MatTableModule,
  ],
  templateUrl: './dataset-table.html',
  styleUrl: './dataset-table.scss',
})
export class DatasetTable {
  private readonly admin = inject(PromptAdminService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly options = input.required<PromptFilterOptions>();
  /** Emits after a change, so the page can reload names and prompts. */
  readonly changed = output<void>();
  /** Asks to list a dataset's prompts. */
  readonly showPrompts = output<string>();

  protected readonly columns = [
    'select',
    'dataset',
    'source',
    'languages',
    'categories',
    'prompts',
    'recordings',
    'active',
    'actions',
  ];

  protected readonly datasets = resource({
    loader: () => this.admin.listDatasets(),
    defaultValue: [],
  });
  protected readonly selectedIds = signal<ReadonlySet<string>>(new Set());
  protected readonly allSelected = computed(
    () =>
      this.datasets.value().length > 0 &&
      this.datasets.value().every((d) => this.selectedIds().has(d.id)),
  );
  protected readonly someSelected = computed(
    () => !this.allSelected() && this.datasets.value().some((d) => this.selectedIds().has(d.id)),
  );

  /** Reloads the list, e.g. after an upload. */
  refresh(): void {
    this.selectedIds.set(new Set());
    this.datasets.reload();
  }

  protected toggleSelected(id: string): void {
    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  protected toggleAll(): void {
    this.selectedIds.set(
      this.allSelected() ? new Set() : new Set(this.datasets.value().map((d) => d.id)),
    );
  }

  protected clearSelection(): void {
    this.selectedIds.set(new Set());
  }

  protected async edit(dataset: DatasetSummary): Promise<void> {
    const saved = await firstValueFrom(
      this.dialog
        .open<EditDatasetDialog, EditDatasetDialogData, boolean>(EditDatasetDialog, {
          data: { dataset, options: this.options() },
        })
        .afterClosed(),
    );
    if (saved) {
      this.snackBar.open(`Dataset ${dataset.id} updated`, undefined, { duration: 3000 });
      this.afterChange();
    }
  }

  protected async toggleActive(
    dataset: DatasetSummary,
    event: MatSlideToggleChange,
  ): Promise<void> {
    const changed = event.checked
      ? await this.setRetired([dataset.id], false)
      : await this.setRetired([dataset.id], true);
    if (!changed) {
      // Cancelled or failed: put the toggle back.
      event.source.checked = !event.checked;
    }
  }

  protected async retireSelected(): Promise<void> {
    await this.setRetired([...this.selectedIds()], true);
  }

  protected async reactivateSelected(): Promise<void> {
    await this.setRetired([...this.selectedIds()], false);
  }

  /** E.g. "Greetings, Numbers". Prompts with no category aren't named. */
  protected namesOf(options: FilterOption[], ids: (string | null)[]): string {
    return (
      ids
        .filter((id) => id !== null)
        .map((id) => options.find((option) => option.id === id)?.displayName ?? id)
        .join(', ') || '—'
    );
  }

  protected errorMessage(): string {
    const error = this.datasets.error();
    return error instanceof Error ? error.message : String(error);
  }

  /**
   * Retires (asking for a reason first) or reactivates datasets. Resolves to
   * whether anything was saved.
   */
  private async setRetired(ids: string[], retired: boolean): Promise<boolean> {
    let reason: string | null = null;
    if (retired) {
      reason =
        (await firstValueFrom(
          this.dialog
            .open<RetireDialog, RetireDialogData, string>(RetireDialog, {
              data: {
                title:
                  ids.length === 1 ? `Retire dataset ${ids[0]}` : `Retire ${ids.length} datasets`,
                description:
                  "Speakers won't be offered any prompts from a retired dataset. Each prompt keeps " +
                  'its own status, so making the dataset active again brings them back.',
              },
            })
            .afterClosed(),
        )) ?? null;
      if (!reason) {
        return false;
      }
    }

    try {
      const count = await this.admin.setDatasetsRetired(ids, retired, reason);
      const datasets = `${count} dataset${count === 1 ? '' : 's'}`;
      this.snackBar.open(retired ? `Retired ${datasets}` : `Reactivated ${datasets}`, undefined, {
        duration: 3000,
      });
      this.afterChange();
      return true;
    } catch (error) {
      this.snackBar.open(error instanceof Error ? error.message : String(error), 'Dismiss');
      return false;
    }
  }

  private afterChange(): void {
    this.refresh();
    this.changed.emit();
  }
}
