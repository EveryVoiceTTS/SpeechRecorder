import { TestBed } from '@angular/core/testing';

import { AudioRecorderService } from './audio-recorder';

describe('AudioRecorderService', () => {
  let service: AudioRecorderService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AudioRecorderService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('starts idle', () => {
    expect(service.state()).toBe('idle');
  });
});
