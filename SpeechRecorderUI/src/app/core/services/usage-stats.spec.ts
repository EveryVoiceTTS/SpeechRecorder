import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { SUPABASE_CLIENT } from '../supabase/supabase-client.token';
import { ConfigService } from './config';
import { UsageStatsService } from './usage-stats';

describe('UsageStatsService', () => {
  let rpc: ReturnType<typeof vi.fn>;
  let service: UsageStatsService;

  beforeEach(() => {
    rpc = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ConfigService,
          useValue: {
            getAuthConfig: () => ({ type: 'supabase', url: 'https://x', publishableKey: 'k' }),
          },
        },
        { provide: SUPABASE_CLIENT, useValue: { rpc } },
      ],
    });
    service = TestBed.inject(UsageStatsService);
  });

  it('maps language progress, turning bigint strings into numbers and ms into seconds', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          language_id: 'git',
          language_name: 'Gitxsan',
          available: '312',
          recorded: '2',
          reviewed: '1',
          recorded_ms: '33400',
          reviewed_ms: '3340',
        },
        {
          language_id: 'xx',
          language_name: null,
          available: 0,
          recorded: 0,
          reviewed: 0,
          recorded_ms: 0,
          reviewed_ms: 0,
        },
      ],
      error: null,
    });

    const rows = await service.languageProgress();

    expect(rpc).toHaveBeenCalledWith('language_progress', undefined);
    expect(rows).toEqual([
      {
        id: 'git',
        name: 'Gitxsan',
        available: 312,
        recorded: 2,
        reviewed: 1,
        recordedSeconds: 33.4,
        reviewedSeconds: 3.34,
      },
      expect.objectContaining({ id: 'xx', name: 'xx', available: 0 }),
    ]);
  });

  it("maps the signed-in person's numbers", async () => {
    rpc.mockResolvedValue({
      data: [
        {
          clips_today: 1,
          clips_last_7_days: 4,
          total_clips: 9,
          recorded_ms: 30000,
          reviews_today: 0,
          total_reviews: 2,
          valid_reviews: 1,
          invalid_reviews: 1,
          corrected_reviews: 0,
        },
      ],
      error: null,
    });

    expect(await service.myUsage()).toEqual({
      clipsToday: 1,
      clipsLast7Days: 4,
      totalClips: 9,
      recordedMs: 30000,
      reviewsToday: 0,
      totalReviews: 2,
      validReviews: 1,
      invalidReviews: 1,
      correctedReviews: 0,
    });
  });

  it('asks for 30 days of personal activity', async () => {
    rpc.mockResolvedValueOnce({ data: [], error: null });
    await service.myDailyActivity();
    expect(rpc).toHaveBeenCalledWith('my_daily_activity', expect.objectContaining({ p_days: 30 }));
  });

  it('maps speakers, reviewers and the review backlog', async () => {
    rpc.mockResolvedValueOnce({
      data: [{ speaker_id: 's1', display_name: 'Sam', clips: '3', recorded_ms: '2500' }],
      error: null,
    });
    expect(await service.speakerStats()).toEqual([
      { speakerId: 's1', displayName: 'Sam', clips: 3, recordedSeconds: 2.5 },
    ]);

    rpc.mockResolvedValueOnce({
      data: [{ reviewer_id: 'r1', display_name: 'Rae', reviews: '4' }],
      error: null,
    });
    expect(await service.reviewerStats()).toEqual([
      { reviewerId: 'r1', displayName: 'Rae', reviews: 4 },
    ]);

    rpc.mockResolvedValueOnce({ data: '16', error: null });
    expect(await service.reviewBacklog()).toBe(16);
  });

  it('marks retired datasets, which stay in the numbers', async () => {
    const row = { available: 1, recorded: 1, reviewed: 0, recorded_ms: 0, reviewed_ms: 0 };
    rpc.mockResolvedValue({
      data: [
        { ...row, dataset_id: 'animals', dataset_name: 'Animals', retired: false },
        { ...row, dataset_id: 'old', dataset_name: 'Old wording', retired: true },
      ],
      error: null,
    });

    const names = (await service.datasetProgress()).map((stats) => stats.name);

    expect(names).toEqual(['Animals', 'Old wording (retired)']);
  });

  it('reports database errors', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    await expect(service.datasetProgress()).rejects.toThrow(
      "Couldn't load usage statistics: permission denied",
    );
  });
});
