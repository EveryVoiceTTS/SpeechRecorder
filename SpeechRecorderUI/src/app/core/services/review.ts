import { inject, Service } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';

import { AuthenticationStateService } from '../auth/authentication-state.service';
import {
  ClipSpeaker,
  ReviewableClip,
  ReviewInput,
  ReviewPage,
  ReviewQuery,
} from '../models/review';
import { injectSupabaseClientIfConfigured } from '../supabase/inject-supabase-client';

/** A row from the Supabase `clip_overview` view. */
interface ClipOverviewRow {
  clip_id: string;
  prompt_id: number;
  text_recorded: string;
  prompt_text: string;
  language_id: string;
  dataset_id: string;
  duration_ms: number;
  recorded_at: string;
  storage_path: string;
  status: 'valid' | 'invalid' | null;
  reason: string | null;
  corrected_text: string | null;
  reviewed_at: string | null;
  speaker_id: string;
  speaker_name: string | null;
  reviewer_name: string | null;
}

/**
 * Lists clips for review and saves reviewers' decisions (PRD 5.3). An invalid
 * clip sends its prompt back to the speaker; see `next_prompts` in
 * supabase/migrations/20261031120000_dataset_management.sql.
 */
@Service()
export class ReviewService {
  private readonly supabase = injectSupabaseClientIfConfigured();
  private readonly authentication = inject(AuthenticationStateService);

  /** Reviewing needs Supabase; nothing is saved without it. */
  readonly available = this.supabase !== null;

  async listClips(query: ReviewQuery): Promise<ReviewPage> {
    let request = this.client().from('clip_overview').select('*', { count: 'exact' });

    if (query.status === 'unreviewed') {
      request = request.is('status', null);
    } else if (query.status !== 'all') {
      request = request.eq('status', query.status);
    }
    if (query.languageId) {
      request = request.eq('language_id', query.languageId);
    }
    if (query.speakerId) {
      request = request.eq('speaker_id', query.speakerId);
    }
    const search = query.search.trim();
    if (search) {
      // Escape LIKE wildcards so they match literally.
      request = request.ilike('text_recorded', `%${search.replace(/[\\%_]/g, '\\$&')}%`);
    }
    if (query.from) {
      request = request.gte('recorded_at', startOfDay(query.from).toISOString());
    }
    if (query.to) {
      request = request.lt('recorded_at', startOfNextDay(query.to).toISOString());
    }

    const from = query.pageIndex * query.pageSize;
    const { data, count, error } = await request
      .order('recorded_at', { ascending: true })
      .range(from, from + query.pageSize - 1);
    if (error) {
      throw new Error(`Couldn't load clips: ${error.message}`);
    }
    return { clips: (data as ClipOverviewRow[]).map(toReviewableClip), total: count ?? 0 };
  }

  /** Everyone who has recorded clips, for the speaker filter. */
  async speakers(): Promise<ClipSpeaker[]> {
    const { data, error } = await this.client().rpc('clip_speakers');
    if (error) {
      throw new Error(`Couldn't load speakers: ${error.message}`);
    }
    return (data as { id: string; display_name: string }[]).map((row) => ({
      id: row.id,
      displayName: row.display_name,
    }));
  }

  /** Saves (or changes) the signed-in reviewer's decision on a clip. */
  async review(clipId: string, input: ReviewInput): Promise<void> {
    const state = this.authentication.authenticationState();
    if (state.status !== 'authenticated') {
      throw new Error('Sign in to review clips.');
    }

    const { error } = await this.client().from('review_decision').upsert(
      {
        clip_id: clipId,
        reviewer_id: state.session.user.id,
        status: input.status,
        reason: input.reason,
        corrected_text: input.correctedText,
        reviewed_at: new Date().toISOString(),
      },
      { onConflict: 'clip_id' },
    );
    if (error) {
      throw new Error(`Couldn't save the review: ${error.message}`);
    }
  }

  private client(): SupabaseClient {
    if (!this.supabase) {
      throw new Error('Reviewing clips needs a Supabase project.');
    }
    return this.supabase;
  }
}

function toReviewableClip(row: ClipOverviewRow): ReviewableClip {
  return {
    clipId: row.clip_id,
    promptId: row.prompt_id,
    textRecorded: row.text_recorded,
    promptText: row.prompt_text,
    languageId: row.language_id,
    datasetId: row.dataset_id,
    durationMs: row.duration_ms,
    recordedAt: new Date(row.recorded_at),
    storagePath: row.storage_path,
    status: row.status,
    reason: row.reason,
    correctedText: row.corrected_text,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at) : null,
    speakerId: row.speaker_id,
    speakerName: row.speaker_name,
    reviewerName: row.reviewer_name,
  };
}

function startOfDay(day: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate());
}

function startOfNextDay(day: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
}
