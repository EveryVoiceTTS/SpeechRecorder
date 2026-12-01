import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { UserRole } from '@speech-recorder/storage-adaptor/auth';

import { provideTestConfigService } from '../../../testing/config-service.testing';
import { AuthenticationStateService } from '../../core/auth/authentication-state.service';
import { PeopleService } from '../../core/services/people';
import { UsageStatsService } from '../../core/services/usage-stats';
import { AdminPage } from './admin-page';

describe('AdminPage', () => {
  let fixture: ComponentFixture<AdminPage>;

  async function createPage(roles: UserRole[]): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [AdminPage],
      providers: [
        provideTestConfigService(),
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
          provide: PeopleService,
          useValue: { available: true, listPeople: async () => [], listInvites: async () => [] },
        },
        // The analytics section has its own spec (features/stats/admin-analytics.spec.ts).
        { provide: UsageStatsService, useValue: { available: false } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminPage);
    await fixture.whenStable();
  }

  it('shows the people section to coordinators', async () => {
    await createPage(['coordinator']);
    expect(fixture.nativeElement.querySelector('app-people-admin')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Invite someone');
  });

  it('hides the people section from operators', async () => {
    await createPage(['operator']);
    expect(fixture.nativeElement.querySelector('app-people-admin')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Test Community');
  });
});
