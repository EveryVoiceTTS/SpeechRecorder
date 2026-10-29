import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ConfigService } from './config';
import { PromptAdminService } from './prompt-admin';
import { SUPABASE_CLIENT } from '../supabase/supabase-client.token';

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

describe('PromptAdminService', () => {
  let service: PromptAdminService;
  let query: ReturnType<typeof fakeQuery>;
  let rpc: ReturnType<typeof vi.fn>;

  function setUp(result: unknown, rpcData: unknown = null): void {
    query = fakeQuery(result);
    rpc = vi.fn(async () => ({ data: rpcData, error: null }));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ConfigService,
          useValue: {
            getAuthConfig: () => ({ type: 'supabase', url: 'https://x', publishableKey: 'k' }),
          },
        },
        { provide: SUPABASE_CLIENT, useValue: { from: () => query.builder, rpc } },
      ],
    });
    service = TestBed.inject(PromptAdminService);
  }

  it('turns a query into filters and a page range', async () => {
    setUp({ data: [], count: 0, error: null });

    await service.listPrompts({
      search: '50%_off',
      languageId: 'crk',
      datasetId: null,
      categoryId: null,
      status: 'active',
      skippedOnly: true,
      pageIndex: 1,
      pageSize: 25,
    });

    expect(query.calls).toEqual(
      expect.arrayContaining([
        ['is', ['retired_at', null]],
        ['gt', ['skip_count', 0]],
        ['eq', ['language_id', 'crk']],
        ['ilike', ['text', '%50\\%\\_off%']],
        ['range', [25, 49]],
      ]),
    );
  });

  it('reports when an edit created a new version', async () => {
    setUp(null, 12);

    const result = await service.editPrompt(5, {
      text: 'New text',
      secondaryText: null,
      languageId: 'crk',
      datasetId: 'animals',
      categoryId: null,
      externalId: null,
    });

    expect(rpc).toHaveBeenCalledWith('edit_prompt', expect.objectContaining({ p_id: 5 }));
    expect(result).toEqual({ id: 12, replaced: true });
  });

  it('only sends the metadata fields being changed', async () => {
    setUp({ data: [{ id: 1 }, { id: 2 }], error: null });

    const count = await service.bulkUpdate([1, 2], { categoryId: null });

    expect(query.calls).toContainEqual(['update', [{ category_id: null }]]);
    expect(count).toBe(2);
  });
});
