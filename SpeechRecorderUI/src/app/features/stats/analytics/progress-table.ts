import { Component, input } from '@angular/core';
import { MatTableModule } from '@angular/material/table';

import { ProgressStats } from '../../../core/models/usage-stats';
import { formatCount, formatHoursMinutes, formatPercent } from './format';

/** The numbers behind a segmented bar chart, as a table. */
@Component({
  selector: 'app-progress-table',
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
        <ng-container matColumnDef="available">
          <th mat-header-cell *matHeaderCellDef scope="col">Available prompts</th>
          <td mat-cell *matCellDef="let row">{{ count(row.available) }}</td>
        </ng-container>
        <ng-container matColumnDef="recorded">
          <th mat-header-cell *matHeaderCellDef scope="col">Recorded</th>
          <td mat-cell *matCellDef="let row">
            {{ count(row.recorded) }} ({{ percent(row.recorded, row.available) }}) ·
            {{ duration(row.recordedSeconds) }}
          </td>
        </ng-container>
        <ng-container matColumnDef="reviewed">
          <th mat-header-cell *matHeaderCellDef scope="col">Reviewed and validated</th>
          <td mat-cell *matCellDef="let row">
            {{ count(row.reviewed) }} ({{ percent(row.reviewed, row.available) }}) ·
            {{ duration(row.reviewedSeconds) }}
          </td>
        </ng-container>

        <tr mat-header-row *matHeaderRowDef="columns"></tr>
        <tr mat-row *matRowDef="let row; columns: columns"></tr>
      </table>
    </div>
  `,
  styleUrl: '../stats.scss',
})
export class ProgressTable {
  /** Describes the table, e.g. "Progress per language". */
  readonly label = input.required<string>();
  /** e.g. "Language". */
  readonly nameHeader = input.required<string>();
  readonly rows = input.required<readonly ProgressStats[]>();

  protected readonly columns = ['name', 'available', 'recorded', 'reviewed'];
  protected readonly count = formatCount;
  protected readonly percent = formatPercent;
  protected readonly duration = formatHoursMinutes;
}
