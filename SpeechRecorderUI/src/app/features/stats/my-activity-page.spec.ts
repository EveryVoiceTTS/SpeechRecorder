import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { UserRole } from '@speech-recorder/storage-adaptor/auth';

import { AuthenticationStateService } from '../../core/auth/authentication-state.service';
import { UsageStatsService } from '../../core/services/usage-stats';
import { ActivityChart } from './activity-chart';
import { MyActivityPage } from './my-activity-page';

describe('MyActivityPage', () => {
  async function create(roles: UserRole[]): Promise<string> {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthenticationStateService,
          useValue: {
            authenticationState: signal({
              status: 'authenticated',
              session: { user: { id: 'me', roles } },
            }),
          },
        },
        {
          provide: UsageStatsService,
          useValue: {
            available: true,
            myUsage: async () => ({
              clipsToday: 2,
              clipsLast7Days: 5,
              totalClips: 8,
              recordedMs: 120_000,
              reviewsToday: 1,
              totalReviews: 6,
              validReviews: 4,
              invalidReviews: 2,
              correctedReviews: 1,
            }),
            myDailyActivity: async () => [],
          },
        },
      ],
    });
    // ECharts needs a real canvas, which the test DOM doesn't have.
    TestBed.overrideComponent(ActivityChart, {
      set: { template: '', imports: [], providers: [] },
    });
    const fixture = TestBed.createComponent(MyActivityPage);
    await fixture.whenStable();
    return fixture.nativeElement.textContent ?? '';
  }

  it('shows speakers how much they recorded, without review outcomes', async () => {
    const text = await create(['speaker']);
    expect(text).toContain('Recording');
    expect(text).toContain('2 min');
    expect(text).not.toContain('Reviewing');
    expect(text).not.toContain('Marked invalid');
  });

  it('shows reviewers their own decisions', async () => {
    const text = await create(['reviewer']);
    expect(text).toContain('Reviewing');
    expect(text).toContain('Marked invalid');
    expect(text).not.toContain('Time recorded');
  });

  it('explains when there is nothing to show', async () => {
    expect(await create(['operator'])).toContain("There's no activity to show");
  });
});
