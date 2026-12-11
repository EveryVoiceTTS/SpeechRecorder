import { Service } from '@angular/core';

import { MyDay, MyUsage, ProgressStats, ReviewerStats, SpeakerStats } from '../models/usage-stats';
import { injectSupabaseClientIfConfigured } from '../supabase/inject-supabase-client';

/** A row from the Supabase `language_progress` or `dataset_progress` function. */
interface ProgressRow {
  available: number;
  recorded: number;
  reviewed: number;
  recorded_ms: number;
  reviewed_ms: number;
}

interface LanguageProgressRow extends ProgressRow {
  language_id: string;
  language_name: string | null;
}

interface DatasetProgressRow extends ProgressRow {
  dataset_id: string;
  dataset_name: string | null;
  retired: boolean;
}

interface SpeakerStatsRow {
  speaker_id: string;
  display_name: string;
  clips: number;
  recorded_ms: number;
}

interface ReviewerStatsRow {
  reviewer_id: string;
  display_name: string;
  reviews: number;
}

interface MyUsageRow {
  clips_today: number;
  clips_last_7_days: number;
  total_clips: number;
  recorded_ms: number;
  reviews_today: number;
  total_reviews: number;
  valid_reviews: number;
  invalid_reviews: number;
  corrected_reviews: number;
}

/** How many days the activity charts cover. */
export const ACTIVITY_DAYS = 30;

/**
 * Usage statistics (PRD 6.6): progress and per-person numbers for the Admin page, and
 * each person's own numbers for My activity. The database decides who can
 * see what; see supabase/migrations/20261106120000_usage_stats.sql.
 */
@Service()
export class UsageStatsService {
  private readonly supabase = injectSupabaseClientIfConfigured();

  /** Statistics come from Supabase; there are none without it. */
  readonly available = this.supabase !== null;

  async languageProgress(): Promise<ProgressStats[]> {
    const rows = await this.call<LanguageProgressRow[]>('language_progress');
    return rows.map((row) => toProgressStats(row.language_id, row.language_name, row));
  }

  async datasetProgress(): Promise<ProgressStats[]> {
    const rows = await this.call<DatasetProgressRow[]>('dataset_progress');
    return rows.map((row) => {
      const stats = toProgressStats(row.dataset_id, row.dataset_name, row);
      return row.retired ? { ...stats, name: `${stats.name} (retired)` } : stats;
    });
  }

  /** How many clips are waiting for a review decision. */
  async reviewBacklog(): Promise<number> {
    return Number(await this.call<number>('review_backlog'));
  }

  /** Coordinators only. */
  async speakerStats(): Promise<SpeakerStats[]> {
    const rows = await this.call<SpeakerStatsRow[]>('speaker_stats');
    return rows.map((row) => ({
      speakerId: row.speaker_id,
      displayName: row.display_name,
      clips: Number(row.clips),
      recordedSeconds: Number(row.recorded_ms) / 1000,
    }));
  }

  /** Coordinators only. */
  async reviewerStats(): Promise<ReviewerStats[]> {
    const rows = await this.call<ReviewerStatsRow[]>('reviewer_stats');
    return rows.map((row) => ({
      reviewerId: row.reviewer_id,
      displayName: row.display_name,
      reviews: Number(row.reviews),
    }));
  }

  async myUsage(): Promise<MyUsage> {
    const [row] = await this.call<MyUsageRow[]>('my_usage', { p_time_zone: browserTimeZone() });
    return {
      clipsToday: Number(row.clips_today),
      clipsLast7Days: Number(row.clips_last_7_days),
      totalClips: Number(row.total_clips),
      recordedMs: Number(row.recorded_ms),
      reviewsToday: Number(row.reviews_today),
      totalReviews: Number(row.total_reviews),
      validReviews: Number(row.valid_reviews),
      invalidReviews: Number(row.invalid_reviews),
      correctedReviews: Number(row.corrected_reviews),
    };
  }

  async myDailyActivity(): Promise<MyDay[]> {
    const rows = await this.call<{ day: string; clips: number; reviews: number }[]>(
      'my_daily_activity',
      { p_time_zone: browserTimeZone(), p_days: ACTIVITY_DAYS },
    );
    return rows.map((row) => ({
      day: row.day,
      clips: Number(row.clips),
      reviews: Number(row.reviews),
    }));
  }

  private async call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    if (!this.supabase) {
      throw new Error('Usage statistics need a Supabase project.');
    }
    const { data, error } = await this.supabase.rpc(fn, args);
    if (error) {
      throw new Error(`Couldn't load usage statistics: ${error.message}`);
    }
    return data as T;
  }
}

/** The browser's time zone, e.g. "America/Vancouver", so "today" means the person's today. */
function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Postgres bigints can arrive as strings, so every count goes through Number(). */
function toProgressStats(id: string, name: string | null, row: ProgressRow): ProgressStats {
  return {
    id,
    name: name ?? id,
    available: Number(row.available),
    recorded: Number(row.recorded),
    reviewed: Number(row.reviewed),
    recordedSeconds: Number(row.recorded_ms) / 1000,
    reviewedSeconds: Number(row.reviewed_ms) / 1000,
  };
}
