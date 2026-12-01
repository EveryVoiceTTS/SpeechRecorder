import { Component, computed, input } from '@angular/core';
import { MatTableModule } from '@angular/material/table';

import { formatPercent } from './format';
import { RankedItem, sortRanked } from './ranked-chart-options';

/**
 * The numbers behind a ranked bar chart, as a table. Lists everyone, including
 * the people the chart folds into "+ M others".
 */
@Component({
  selector: 'app-ranked-table',
  imports: [MatTableModule],
  template: `
    <div class="stats__scroll">
      <table mat-table [dataSource]="rows()">
        <caption class="cdk-visually-hidden">
          {{
            label()
          }}
        </caption>
        <ng-container matColumnDef="name">
          <th mat-header-cell *matHeaderCellDef scope="col">{{ nameHeader() }}</th>
          <th mat-cell *matCellDef="let row" scope="row">{{ row.name }}</th>
        </ng-container>
        <ng-container matColumnDef="value">
          <th mat-header-cell *matHeaderCellDef scope="col">{{ valueHeader() }}</th>
          <td mat-cell *matCellDef="let row">{{ formatValue()(row.value) }}</td>
        </ng-container>
        <ng-container matColumnDef="share">
          <th mat-header-cell *matHeaderCellDef scope="col">Share</th>
          <td mat-cell *matCellDef="let row">{{ share(row.value) }}</td>
        </ng-container>

        <tr mat-header-row *matHeaderRowDef="columns()"></tr>
        <tr mat-row *matRowDef="let row; columns: columns()"></tr>
      </table>
    </div>
  `,
  styleUrl: '../stats.scss',
})
export class RankedTable {
  /** Describes the table, e.g. "Recorded audio per speaker". */
  readonly label = input.required<string>();
  /** e.g. "Speaker". */
  readonly nameHeader = input.required<string>();
  /** e.g. "Recorded audio". */
  readonly valueHeader = input.required<string>();
  readonly items = input.required<readonly RankedItem[]>();
  readonly formatValue = input.required<(value: number) => string>();
  /** Whether to add a column with each person's share of the total. */
  readonly showShare = input(false);

  protected readonly rows = computed(() => sortRanked(this.items()));
  protected readonly columns = computed(() =>
    this.showShare() ? ['name', 'value', 'share'] : ['name', 'value'],
  );
  private readonly total = computed(() => this.items().reduce((sum, item) => sum + item.value, 0));

  protected share(value: number): string {
    return formatPercent(value, this.total());
  }
}
