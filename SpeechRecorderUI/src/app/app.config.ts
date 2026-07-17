import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideStorageAdaptor } from './core/storage/provide-storage-adaptor';
import { routes } from './app.routes';
import { ConfigService } from '@/app/core/services/config';

export const appConfig: ApplicationConfig = {
  providers: [
    provideAppInitializer(() => inject(ConfigService).load()),
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideStorageAdaptor(),
  ],
};
