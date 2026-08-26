import { InjectionToken } from '@angular/core';

import { AuthenticationProvider } from '@speech-recorder/speech-recorder-api/auth';

export const AUTHENTICATION_PROVIDER = new InjectionToken<AuthenticationProvider>(
  'AUTHENTICATION_PROVIDER',
);
