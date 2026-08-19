import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MemoryStorageAdaptor } from '@speech-recorder/storage-adaptor';

import { STORAGE_ADAPTOR } from '../../../core/storage/storage-adaptor.token';
import { RecordPage } from './record-page';

describe('RecordPage', () => {
  let component: RecordPage;
  let fixture: ComponentFixture<RecordPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecordPage],
      providers: [{ provide: STORAGE_ADAPTOR, useValue: new MemoryStorageAdaptor() }],
    }).compileComponents();

    fixture = TestBed.createComponent(RecordPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads a batch of sentences on init', () => {
    expect(component['batch']().length).toBeGreaterThan(0);
  });

  it('shows the first sentence once loaded', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-sentence-prompt')).toBeTruthy();
  });
});
