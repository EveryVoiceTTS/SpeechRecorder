import { Provider } from '@angular/core';
import { vi } from 'vitest';

import { ConfigService } from '@/app/core/services/config';
import { SUPABASE_CLIENT } from '@/app/core/supabase/supabase-client.token';

/**
 * A stand-in for a Supabase query: records each builder call (`select`, `eq`,
 * `insert`, ...), and resolves to `result` when awaited.
 */
export function fakeQuery(result: unknown) {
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

/**
 * A fake Supabase client for service tests. `from(table)` returns the query
 * set for that table in `tables` (or one resolving to no error), and `rpc` is
 * a mock that resolves to `rpcData` for each function name.
 */
export function fakeSupabase(
  tables: Record<string, unknown> = {},
  rpcData: Record<string, unknown> = {},
) {
  const queries: Record<string, ReturnType<typeof fakeQuery>> = {};
  const from = vi.fn((table: string) => {
    queries[table] ??= fakeQuery(tables[table] ?? { data: null, error: null });
    return queries[table].builder;
  });
  const rpc = vi.fn(async (name: string) => ({ data: rpcData[name] ?? null, error: null }));
  return { client: { from, rpc }, queries, from, rpc };
}

/** Configures Supabase sign-in and provides `client` as the Supabase client. */
export function provideFakeSupabase(client: object): Provider[] {
  return [
    {
      provide: ConfigService,
      useValue: {
        getAuthConfig: () => ({ type: 'supabase', url: 'https://x', publishableKey: 'k' }),
      },
    },
    { provide: SUPABASE_CLIENT, useValue: client },
  ];
}
