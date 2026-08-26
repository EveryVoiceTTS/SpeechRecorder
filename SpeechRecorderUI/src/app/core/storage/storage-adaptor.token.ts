import { InjectionToken } from '@angular/core';

import { StorageAdaptor } from '@speech-recorder/speech-recorder-api';

export const STORAGE_ADAPTOR = new InjectionToken<StorageAdaptor>('STORAGE_ADAPTOR');
