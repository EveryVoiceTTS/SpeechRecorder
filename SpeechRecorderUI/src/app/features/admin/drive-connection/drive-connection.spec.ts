import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import {
  StorageConnectionService,
  type StorageStatus,
} from '../../../core/services/storage-connection';
import { DriveConnection } from './drive-connection';

describe('DriveConnection', () => {
  let fixture: ComponentFixture<DriveConnection>;
  let driveSignInUrl: ReturnType<typeof vi.fn>;

  async function create(status: StorageStatus, url = '/admin'): Promise<HTMLElement> {
    driveSignInUrl = vi.fn().mockRejectedValue(new Error('Only coordinators can do this.'));
    TestBed.configureTestingModule({
      imports: [DriveConnection],
      providers: [
        provideRouter([{ path: 'admin', component: DriveConnection }]),
        {
          provide: StorageConnectionService,
          useValue: { available: true, status: async () => status, driveSignInUrl },
        },
      ],
    });
    await TestBed.inject(Router).navigateByUrl(url);
    fixture = TestBed.createComponent(DriveConnection);
    await fixture.whenStable();
    return fixture.nativeElement;
  }

  it('shows nothing when recordings are not stored in Google Drive', async () => {
    const page = await create({ backend: 'supabase' });
    expect(page.textContent?.trim()).toBe('');
  });

  it('warns that recordings cannot be saved until Drive is connected', async () => {
    const page = await create({ backend: 'drive', connection: null });
    expect(page.textContent).toContain("Speakers can't save recordings");
    expect(page.querySelector('button')?.textContent).toContain('Connect Google Drive');
  });

  it('names the connected account, and says how sign-in went', async () => {
    const page = await create(
      {
        backend: 'drive',
        connection: {
          accountEmail: 'coordinator@example.org',
          connectedAt: '2026-12-02T10:00:00Z',
          problem: null,
        },
      },
      '/admin?drive=connected',
    );
    expect(page.textContent).toContain('coordinator@example.org');
    expect(page.textContent).toContain('Google Drive is connected.');
    expect(page.querySelector('button')?.textContent).toContain('Connect a different account');
  });

  it('says when a saved connection has stopped working', async () => {
    const page = await create({
      backend: 'drive',
      connection: {
        accountEmail: 'coordinator@example.org',
        connectedAt: '2026-12-02T10:00:00Z',
        problem: 'The Google Drive connection has expired or was removed.',
      },
    });
    expect(page.querySelector('[role="alert"]')?.textContent).toContain(
      'has expired or was removed',
    );
  });

  it('shows why connecting failed', async () => {
    const page = await create({ backend: 'drive', connection: null });
    page.querySelector('button')!.click();
    await fixture.whenStable();
    expect(driveSignInUrl).toHaveBeenCalled();
    expect(page.querySelector('[role="alert"]')?.textContent).toContain(
      'Only coordinators can do this.',
    );
  });
});
