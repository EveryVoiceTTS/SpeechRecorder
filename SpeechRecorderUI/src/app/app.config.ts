import {
  ApplicationConfig,
  EnvironmentInjector,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideStorageAdaptor } from './core/storage/provide-storage-adaptor';
import { routes } from './app.routes';
import { ConfigService } from '@/app/core/services/config';
import { provideSupabaseClient } from './core/supabase/provide-supabase-client';
import { provideAuthentication } from './core/auth/provide-authentication';
import { AuthenticationStateService } from './core/auth/authentication-state.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideAppInitializer(() => {
      const injector = inject(EnvironmentInjector);
      const configService = injector.get(ConfigService);

      return configService.load().then(() => injector.get(AuthenticationStateService).initialize());
    }),
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideStorageAdaptor(),
    provideSupabaseClient(),
    provideAuthentication(),
  ],
};
