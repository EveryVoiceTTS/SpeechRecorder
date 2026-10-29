import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { AuthenticationStateService } from '../auth/authentication-state.service';
import { SUPABASE_CLIENT } from '../supabase/supabase-client.token';
import { ConfigService } from './config';
import { ReviewService } from './review';

/**
 * A stand-in for a Supabase query: records each builder call, and resolves to
 * `result` when awaited.
 */
function fakeQuery(result: unknown) {
  const calls: [string, unknown[]][] = [];
  const builder: object = new Proxy(
    {},
    {
      get: (_, method: string) =>
        method === 'then'
          ? (resolve: (value: unknown) => void) => resolve(result)
          : (...args: unknown[]) => {
              calls.push([method, args]);
              return builder;
            },
    },
  );
  return { builder, calls };
}

describe('ReviewService', () => {
  let service: ReviewService;
  let query: ReturnType<typeof fakeQuery>;

  beforeEach(() => {
    query = fakeQuery({ data: [], count: 0, error: null });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ConfigService,
          useValue: {
            getAuthConfig: () => ({ type: 'supabase', url: 'https://x', publishableKey: 'k' }),
          },
        },
        { provide: SUPABASE_CLIENT, useValue: { from: () => query.builder } },
        {
          provide: AuthenticationStateService,
          useValue: {
            authenticationState: signal({
              status: 'authenticated',
              session: { user: { id: 'reviewer-1' } },
            }),
          },
        },
      ],
    });
    service = TestBed.inject(ReviewService);
  });

  it('lists unreviewed clips in a date range, oldest first', async () => {
    await service.listClips({
      status: 'unreviewed',
      search: '',
      languageId: 'crk',
      speakerId: 'speaker-1',
      from: new Date(2026, 9, 1),
      to: new Date(2026, 9, 31),
      pageIndex: 0,
      pageSize: 25,
    });

    expect(query.calls).toEqual(
      expect.arrayContaining([
        ['is', ['status', null]],
        ['eq', ['language_id', 'crk']],
        ['eq', ['speaker_id', 'speaker-1']],
        ['gte', ['recorded_at', new Date(2026, 9, 1).toISOString()]],
        // The end date includes that whole day.
        ['lt', ['recorded_at', new Date(2026, 10, 1).toISOString()]],
        ['order', ['recorded_at', { ascending: true }]],
        ['range', [0, 24]],
      ]),
    );
  });

  it('saves a review as the signed-in reviewer, replacing any earlier one', async () => {
    query = fakeQuery({ error: null });
    TestBed.inject(SUPABASE_CLIENT).from = vi.fn(() => query.builder) as never;

    await service.review('clip-1', { status: 'valid', reason: null, correctedText: 'Fixed' });

    const [method, [row, options]] = query.calls[0] as [string, [Record<string, unknown>, object]];
    expect(method).toBe('upsert');
    expect(row).toMatchObject({
      clip_id: 'clip-1',
      reviewer_id: 'reviewer-1',
      status: 'valid',
      corrected_text: 'Fixed',
    });
    expect(options).toEqual({ onConflict: 'clip_id' });
  });
});
