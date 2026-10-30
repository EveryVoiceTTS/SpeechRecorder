import { Component, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

/** One summary number, e.g. { label: 'Clips today', value: '12' }. */
export interface StatTile {
  label: string;
  value: string;
}

/** A row of summary numbers, wrapping onto more rows on narrow screens. */
@Component({
  selector: 'app-stat-tiles',
  imports: [MatCardModule],
  template: `
    <ul class="stat-tiles" [attr.aria-label]="label()">
      @for (tile of tiles(); track tile.label) {
        <li>
          <mat-card appearance="outlined" class="stat-tiles__tile">
            <mat-card-content>
              <span class="stat-tiles__label">{{ tile.label }}</span>
              <span class="stat-tiles__value">{{ tile.value }}</span>
            </mat-card-content>
          </mat-card>
        </li>
      }
    </ul>
  `,
  styles: `
    .stat-tiles {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .stat-tiles__tile {
      height: 100%;
    }

    .stat-tiles__label {
      display: block;
      font: var(--mat-sys-label-large);
      color: var(--mat-sys-on-surface-variant);
    }

    .stat-tiles__value {
      display: block;
      margin-top: 0.25rem;
      font: var(--mat-sys-headline-small);
    }
  `,
})
export class StatTiles {
  /** Describes the group for screen readers, e.g. "Community totals". */
  readonly label = input.required<string>();
  readonly tiles = input.required<readonly StatTile[]>();
}
