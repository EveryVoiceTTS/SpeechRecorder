import { InjectionToken } from '@angular/core';

import { AuthenticationProvider } from '@speech-recorder/storage-adaptor/auth';

export const AUTHENTICATION_PROVIDER = new InjectionToken<AuthenticationProvider>(
  'AUTHENTICATION_PROVIDER',
);
