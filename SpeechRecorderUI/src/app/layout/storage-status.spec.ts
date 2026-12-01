import { TestBed } from '@angular/core/testing';
import type { HealthStatus } from '@speech-recorder/storage-adaptor';
import { vi } from 'vitest';

import { ClipService } from '../core/services/clip';
import { StorageStatus } from './storage-status';

// TODO: expand tests (tooltip display, loading spinner).
describe('StorageStatus', () => {
  async function render(healthCheck: () => Promise<HealthStatus>) {
    await TestBed.configureTestingModule({
      imports: [StorageStatus],
      providers: [{ provide: ClipService, useValue: { healthCheck: vi.fn(healthCheck) } }],
    }).compileComponents();

    const fixture = TestBed.createComponent(StorageStatus);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    return { fixture, button };
  }

  it('shows a healthy icon when the backend is ok', async () => {
    const { button } = await render(async () => ({ ok: true, message: 'ready' }));

    expect(button.textContent).toContain('cloud_done');
    expect(button.getAttribute('aria-label')).toBe('Storage: ready. Click to re-check.');
  });

  it('shows an error icon with the adaptor message when the backend is not ok', async () => {
    const { button } = await render(async () => ({
      ok: false,
      message: 'authentication failed',
    }));

    expect(button.textContent).toContain('cloud_off');
    expect(button.getAttribute('aria-label')).toBe(
      'Storage: authentication failed. Click to re-check.',
    );
  });

  it('treats a thrown health check as unreachable', async () => {
    const { button } = await render(async () => {
      throw new Error('network down');
    });

    expect(button.textContent).toContain('cloud_off');
    expect(button.getAttribute('aria-label')).toContain('unreachable (network down)');
  });

  it('re-runs the health check when clicked', async () => {
    const { fixture, button } = await render(async () => ({ ok: true }));
    const clipService = TestBed.inject(ClipService);

    button.click();
    await fixture.whenStable();

    expect(clipService.healthCheck).toHaveBeenCalledTimes(2);
  });
});
