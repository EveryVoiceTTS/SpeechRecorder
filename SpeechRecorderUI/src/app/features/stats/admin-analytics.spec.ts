import { TestBed } from '@angular/core/testing';
import { MAT_TABS_CONFIG } from '@angular/material/tabs';

import { ProgressStats } from '../../core/models/usage-stats';
import { UsageStatsService } from '../../core/services/usage-stats';
import { AdminAnalytics } from './admin-analytics';
import { RankedBarChart } from './analytics/ranked-bar-chart';
import { SegmentedBarChart } from './analytics/segmented-bar-chart';

const gitxsan: ProgressStats = {
  id: 'git',
  name: 'Gitxsan',
  available: 312,
  recorded: 3,
  reviewed: 1,
  recordedSeconds: 33.4,
  reviewedSeconds: 3.3,
};

describe('AdminAnalytics', () => {
  let openTab: (label: string) => Promise<void>;

  async function create(showPeople: boolean, overrides: Partial<UsageStatsService> = {}) {
    TestBed.configureTestingModule({
      providers: [
        // The test DOM never finishes CSS transitions, so switch tabs without one.
        { provide: MAT_TABS_CONFIG, useValue: { animationDuration: '0ms' } },
        {
          provide: UsageStatsService,
          useValue: {
            available: true,
            languageProgress: async () => [gitxsan],
            datasetProgress: async () => [],
            speakerStats: async () => [
              { speakerId: 's1', displayName: 'Sam', clips: 15, recordedSeconds: 3600 },
            ],
            reviewerStats: async () => [{ reviewerId: 'r1', displayName: 'Rae', reviews: 1 }],
            reviewBacklog: async () => 16,
            ...overrides,
          },
        },
      ],
    });
    // ECharts needs a real canvas, which the test DOM doesn't have.
    for (const chart of [SegmentedBarChart, RankedBarChart]) {
      TestBed.overrideComponent(chart, { set: { template: '', imports: [], providers: [] } });
    }
    const fixture = TestBed.createComponent(AdminAnalytics);
    openTab = async (label: string) => {
      const tab = [...fixture.nativeElement.querySelectorAll('[role="tab"]')].find(
        (element: HTMLElement) => element.textContent?.trim() === label,
      ) as HTMLElement;
      tab.click();
      await fixture.whenStable();
    };
    fixture.componentRef.setInput('showPeople', showPeople);
    await fixture.whenStable();
    return fixture;
  }

  it('shows totals, then one view at a time in tabs, starting with languages', async () => {
    const fixture = await create(false);
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('Available prompts312');
    expect(element.textContent).toContain('Validated audio3s');
    expect(element.textContent).toContain('Recorded3 (1%)');
    expect(element.textContent).toContain('Reviewed and validated1 (0%)');
    expect(element.textContent).toContain('Reviewed and validated');
    expect(element.querySelector('app-segmented-bar-chart')).toBeTruthy();
    expect(element.textContent).not.toContain('No active datasets.');

    await openTab('Datasets');
    expect(element.textContent).toContain('No active datasets.');
  });

  it('hides the speaker and reviewer sections unless asked to show people', async () => {
    const operator = await create(false);
    const tabs = () =>
      [...operator.nativeElement.querySelectorAll('[role="tab"]')].map((tab: HTMLElement) =>
        tab.textContent?.trim(),
      );
    expect(tabs()).toEqual(['Languages', 'Datasets']);
    TestBed.resetTestingModule();

    const coordinator = await create(true);
    expect(coordinator.nativeElement.textContent).toContain('Speakers');
    await openTab('Reviewers');
    expect(coordinator.nativeElement.textContent).toContain('16 clips waiting for review');
  });

  it('shows the same numbers as a table', async () => {
    const fixture = await create(false);
    const element: HTMLElement = fixture.nativeElement;
    const tableButton = [...element.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Table',
    );
    tableButton?.click();
    await fixture.whenStable();
    const table = element.querySelector('app-progress-table table');
    expect(table?.textContent).toContain('Gitxsan');
    expect(table?.textContent).toContain('1 (0%)');
    expect(element.querySelector('.analytics__legend')).toBeNull();
  });

  it('shows an error in the section that failed', async () => {
    const fixture = await create(false, {
      languageProgress: async () => {
        throw new Error('permission denied');
      },
    });
    const alert = fixture.nativeElement.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('permission denied');
    expect(fixture.nativeElement.querySelector('app-stat-tiles')).toBeNull();
  });

  it('offers sorting only when there is more than one row', async () => {
    const one = await create(false);
    expect(one.nativeElement.textContent).not.toContain('Sort by');
    TestBed.resetTestingModule();

    const two = await create(false, {
      languageProgress: async () => [gitxsan, { ...gitxsan, id: 'nis', name: "Nisga'a" }],
    });
    expect(two.nativeElement.textContent).toContain('Sort by');
  });
});
