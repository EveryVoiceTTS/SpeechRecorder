import { Component, computed, inject, resource } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import type { UserRole } from '@speech-recorder/storage-adaptor/auth';

import { AuthenticationStateService } from '../../core/auth/authentication-state.service';
import { UsageStatsService } from '../../core/services/usage-stats';
import { ActivityChart, ChartSeries } from './activity-chart';
import { formatDuration } from './format-duration';
import { StatTile, StatTiles } from './stat-tiles';
import { NeedsSupabase } from '../../shared/needs-supabase/needs-supabase';

/**
 * The signed-in person's own numbers, opened from the account menu. Speakers
 * see how much they've recorded (not how their clips were reviewed);
 * reviewers see the decisions they've made. Nobody sees anyone else's
 * numbers here (PRD 9: no leaderboards).
 */
@Component({
  selector: 'app-my-activity-page',
  imports: [NeedsSupabase, ActivityChart, MatCardModule, MatProgressBarModule, StatTiles],
  templateUrl: './my-activity-page.html',
  styleUrl: './stats.scss',
})
export class MyActivityPage {
  private readonly stats = inject(UsageStatsService);
  private readonly authentication = inject(AuthenticationStateService);

  protected readonly available = this.stats.available;

  private readonly roles = computed<readonly UserRole[]>(() => {
    const state = this.authentication.authenticationState();
    return state.status === 'authenticated' ? state.session.user.roles : [];
  });
  protected readonly isSpeaker = computed(() => this.roles().includes('speaker'));
  protected readonly isReviewer = computed(() => this.roles().includes('reviewer'));

  private readonly usage = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.stats.myUsage(),
  });
  private readonly daily = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.stats.myDailyActivity(),
    defaultValue: [],
  });

  protected readonly isLoading = computed(() => this.usage.isLoading() || this.daily.isLoading());
  protected readonly errorMessage = computed(() => {
    const error = this.usage.error() ?? this.daily.error();
    if (!error) {
      return null;
    }
    return error instanceof Error ? error.message : "Couldn't load your activity.";
  });

  // A resource's value() throws after a failed load, so read it only when it has one.
  private readonly usageValue = computed(() =>
    this.usage.hasValue() ? this.usage.value() : undefined,
  );
  private readonly dailyRows = computed(() => (this.daily.hasValue() ? this.daily.value() : []));

  protected readonly days = computed(() => this.dailyRows().map((day) => day.day));

  protected readonly recordingTiles = computed<StatTile[]>(() => {
    const usage = this.usageValue();
    if (!usage) {
      return [];
    }
    return [
      { label: 'Clips today', value: String(usage.clipsToday) },
      { label: 'Last 7 days', value: String(usage.clipsLast7Days) },
      { label: 'Total clips', value: String(usage.totalClips) },
      { label: 'Time recorded', value: formatDuration(usage.recordedMs) },
    ];
  });

  protected readonly reviewingTiles = computed<StatTile[]>(() => {
    const usage = this.usageValue();
    if (!usage) {
      return [];
    }
    return [
      { label: 'Reviews today', value: String(usage.reviewsToday) },
      { label: 'Total reviews', value: String(usage.totalReviews) },
      { label: 'Marked valid', value: String(usage.validReviews) },
      { label: 'Marked invalid', value: String(usage.invalidReviews) },
      { label: 'Text corrected', value: String(usage.correctedReviews) },
    ];
  });

  protected readonly clipSeries = computed<ChartSeries[]>(() => [
    {
      name: 'Clips',
      kind: 'bar',
      colorToken: '--mat-sys-primary',
      values: this.dailyRows().map((day) => day.clips),
    },
  ]);

  protected readonly reviewSeries = computed<ChartSeries[]>(() => [
    {
      name: 'Reviews',
      kind: 'bar',
      colorToken: '--mat-sys-tertiary',
      values: this.dailyRows().map((day) => day.reviews),
    },
  ]);
}
