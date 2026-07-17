import { InjectionToken } from '@angular/core';

import { StorageAdaptor } from '@speech-recorder/storage-adaptor';

export const STORAGE_ADAPTOR = new InjectionToken<StorageAdaptor>('STORAGE_ADAPTOR');
