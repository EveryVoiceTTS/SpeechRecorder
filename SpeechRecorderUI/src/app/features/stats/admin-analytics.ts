import { Component, computed, inject, input, resource, signal } from '@angular/core';
import type { ResourceRef } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';

import { UsageStatsService } from '../../core/services/usage-stats';
import { AnalyticsSection, SectionState, SectionView } from './analytics/analytics-section';
import { formatCount, formatCountAndPercent, formatHoursMinutes } from './analytics/format';
import {
  ProgressSort,
  progressTotals,
  SEGMENT_LABELS,
  sortProgress,
} from './analytics/progress-chart-options';
import { ProgressTable } from './analytics/progress-table';
import { RankedBarChart } from './analytics/ranked-bar-chart';
import { RankedItem } from './analytics/ranked-chart-options';
import { RankedTable } from './analytics/ranked-table';
import { SegmentedBarChart } from './analytics/segmented-bar-chart';
import { StatTile, StatTiles } from './stat-tiles';

/**
 * The Admin page's analytics (PRD 6.6): summary tiles, then one tab each for
 * progress per language and per dataset, and, for coordinators, recorded audio per speaker and
 * reviews per reviewer. Operators don't see the per-person sections, and the
 * database enforces the same rule.
 */
@Component({
  selector: 'app-admin-analytics',
  imports: [
    AnalyticsSection,
    MatFormFieldModule,
    MatSelectModule,
    MatTabsModule,
    NgTemplateOutlet,
    ProgressTable,
    RankedBarChart,
    RankedTable,
    SegmentedBarChart,
    StatTiles,
  ],
  templateUrl: './admin-analytics.html',
  styleUrl: './stats.scss',
})
export class AdminAnalytics {
  private readonly stats = inject(UsageStatsService);

  /** Whether to show the speaker and reviewer sections (coordinators only). */
  readonly showPeople = input(false);

  protected readonly available = this.stats.available;
  protected readonly segmentLabels = SEGMENT_LABELS;
  protected readonly formatCount = formatCount;
  protected readonly formatHoursMinutes = formatHoursMinutes;

  private readonly languages = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.stats.languageProgress(),
  });
  private readonly datasets = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.stats.datasetProgress(),
  });
  private readonly speakers = resource({
    params: () => (this.available && this.showPeople() ? true : undefined),
    loader: () => this.stats.speakerStats(),
  });
  private readonly reviewers = resource({
    params: () => (this.available && this.showPeople() ? true : undefined),
    loader: () => this.stats.reviewerStats(),
  });
  // The spec asked for "reviewed / assigned" per reviewer, but clips aren't
  // assigned; everyone reviews from one shared queue. Decided (2026-10-30,
  // confirmed 2026-12-09) to rank reviewers by reviews submitted and show the
  // shared backlog once. Revisit only if a community asks for assignments.
  private readonly backlog = resource({
    params: () => (this.available && this.showPeople() ? true : undefined),
    loader: () => this.stats.reviewBacklog(),
  });

  protected readonly languageSort = signal<ProgressSort>('name');
  protected readonly datasetSort = signal<ProgressSort>('name');
  protected readonly languageView = signal<SectionView>('chart');
  protected readonly datasetView = signal<SectionView>('chart');
  protected readonly speakerView = signal<SectionView>('chart');
  protected readonly reviewerView = signal<SectionView>('chart');

  protected readonly languageState = computed(() => sectionState(this.languages));
  protected readonly datasetState = computed(() => sectionState(this.datasets));
  protected readonly speakerState = computed(() => sectionState(this.speakers));
  protected readonly reviewerState = computed(() => sectionState(this.reviewers));

  protected readonly languageRows = computed(() =>
    sortProgress(valueOf(this.languages), this.languageSort()),
  );
  protected readonly datasetRows = computed(() =>
    sortProgress(valueOf(this.datasets), this.datasetSort()),
  );
  protected readonly speakerItems = computed<RankedItem[]>(() =>
    valueOf(this.speakers).map((s) => ({ name: s.displayName, value: s.recordedSeconds })),
  );
  protected readonly reviewerItems = computed<RankedItem[]>(() =>
    valueOf(this.reviewers).map((r) => ({ name: r.displayName, value: r.reviews })),
  );

  /** The summary tiles: totals across all languages. */
  protected readonly tiles = computed<StatTile[]>(() => {
    const total = progressTotals(valueOf(this.languages));
    return [
      { label: 'Available prompts', value: formatCount(total.available) },
      { label: 'Recorded', value: formatCountAndPercent(total.recorded, total.available) },
      {
        label: 'Reviewed and validated',
        value: formatCountAndPercent(total.reviewed, total.available),
      },
      { label: 'Validated audio', value: formatHoursMinutes(total.reviewedSeconds) },
    ];
  });

  /** e.g. "16 clips waiting for review", once the backlog has loaded. */
  protected readonly backlogNote = computed(() => {
    if (!this.backlog.hasValue()) {
      return undefined;
    }
    const clips = this.backlog.value();
    return `${formatCount(clips)} ${clips === 1 ? 'clip' : 'clips'} waiting for review`;
  });

  protected errorMessage(ref: ResourceRef<unknown>): string {
    const error = ref.error();
    return error instanceof Error ? error.message : "Couldn't load these numbers.";
  }

  protected readonly languageError = computed(() => this.errorMessage(this.languages));
  protected readonly datasetError = computed(() => this.errorMessage(this.datasets));
  protected readonly speakerError = computed(() => this.errorMessage(this.speakers));
  protected readonly reviewerError = computed(() => this.errorMessage(this.reviewers));
}

/** A resource's rows, or none while it's loading or after it failed (when value() throws). */
function valueOf<T>(ref: ResourceRef<T[] | undefined>): T[] {
  return (ref.hasValue() && ref.value()) || [];
}

function sectionState(ref: ResourceRef<unknown[] | undefined>): SectionState {
  if (ref.error()) {
    return 'error';
  }
  if (!ref.hasValue()) {
    return 'loading';
  }
  return ref.value().length === 0 ? 'empty' : 'ready';
}
