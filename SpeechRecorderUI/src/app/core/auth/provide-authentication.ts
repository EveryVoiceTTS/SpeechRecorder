import { EnvironmentProviders, inject, makeEnvironmentProviders } from '@angular/core';
import type { AuthenticationProvider } from '@speech-recorder/storage-adaptor/auth';
import {
  NoOpAuthenticationProvider,
  SupabaseAuthenticationProvider,
} from '@speech-recorder/storage-adaptor/auth';
import { AUTHENTICATION_PROVIDER } from './authentication-provider.token';
import { ConfigService } from '../services/config';
import { SUPABASE_CLIENT } from '../supabase/supabase-client.token';

export function provideAuthentication(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: AUTHENTICATION_PROVIDER,
      useFactory: (): AuthenticationProvider => {
        const authConfig = inject(ConfigService).getAuthConfig();
        const authType = authConfig.type;
        switch (authType) {
          case 'auth0':
            break;

          case 'google':
            break;

          case 'none':
            return new NoOpAuthenticationProvider();

          case 'supabase':
            return new SupabaseAuthenticationProvider(inject(SUPABASE_CLIENT));

          default:
            const exhaustiveCheck: never = authType;
            throw new Error(`Unhandled authentication type: ${exhaustiveCheck}`);
        }

        throw new Error(`Authentication not implemented: ${authType}`);
      },
    },
  ]);
}
