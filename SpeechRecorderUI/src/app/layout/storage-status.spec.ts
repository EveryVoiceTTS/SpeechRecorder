import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { HealthStatus } from '@speech-recorder/storage-adaptor';
import { vi } from 'vitest';

import { ClipService } from '../core/services/clip';
import { StorageStatus } from './storage-status';

// TODO: expand tests (tooltip display, loading spinner).
describe('StorageStatus', () => {
  /** Stands in for ClipService: a health check plus the last-save-error signal. */
  function fakeClipService(healthCheck: () => Promise<HealthStatus>) {
    const lastSaveError = signal<string | null>(null);
    return {
      healthCheck: vi.fn(healthCheck),
      lastSaveError,
      clearSaveError: vi.fn(() => lastSaveError.set(null)),
    };
  }

  async function render(healthCheck: () => Promise<HealthStatus>) {
    const clipService = fakeClipService(healthCheck);
    await TestBed.configureTestingModule({
      imports: [StorageStatus],
      providers: [{ provide: ClipService, useValue: clipService }],
    }).compileComponents();

    const fixture = TestBed.createComponent(StorageStatus);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    return { fixture, button, clipService };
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
    const { fixture, button, clipService } = await render(async () => ({ ok: true }));

    button.click();
    await fixture.whenStable();

    expect(clipService.healthCheck).toHaveBeenCalledTimes(2);
  });

  it('shows offline while the browser is offline, and re-checks when it comes back', async () => {
    const { fixture, button, clipService } = await render(async () => ({ ok: true }));

    window.dispatchEvent(new Event('offline'));
    await fixture.whenStable();
    expect(button.textContent).toContain('cloud_off');
    expect(button.getAttribute('aria-label')).toContain('offline');

    window.dispatchEvent(new Event('online'));
    await fixture.whenStable();
    expect(button.textContent).toContain('cloud_done');
    expect(clipService.healthCheck).toHaveBeenCalledTimes(3);
  });

  it('shows a failed save until the speaker re-checks', async () => {
    const { fixture, button, clipService } = await render(async () => ({ ok: true }));

    clipService.lastSaveError.set('Failed to fetch');
    await fixture.whenStable();
    expect(button.textContent).toContain('cloud_off');
    expect(button.getAttribute('aria-label')).toBe(
      'Storage: last save failed (Failed to fetch). Click to re-check.',
    );

    button.click();
    await fixture.whenStable();
    expect(clipService.clearSaveError).toHaveBeenCalled();
    expect(button.textContent).toContain('cloud_done');
  });

  it("explains a failed save with the adaptor's status when it has one", async () => {
    const { fixture, button, clipService } = await render(async () => ({ ok: true }));

    clipService.healthCheck.mockResolvedValue({ ok: false, message: 'connection failed' });
    clipService.lastSaveError.set('Failed to save 1 of 1 recordings');
    await fixture.whenStable();

    expect(button.getAttribute('aria-label')).toContain('last save failed (connection failed)');
  });
});
