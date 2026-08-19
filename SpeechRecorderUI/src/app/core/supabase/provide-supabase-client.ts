import { EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';
import { SUPABASE_CLIENT } from './supabase-client.token';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { ConfigService } from '../services/config';

export function provideSupabaseClient(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: SUPABASE_CLIENT,
      useFactory: (): SupabaseClient => {
        const authConfig = inject(ConfigService).getAuthConfig();
        if (authConfig.type !== 'supabase') {
          throw new Error(
            `${SUPABASE_CLIENT.toString()} was requested, but this community does not configure Supabase.`,
          );
        }
        return createClient(authConfig.url, authConfig.publishableKey);
      },
    },
  ]);
}
