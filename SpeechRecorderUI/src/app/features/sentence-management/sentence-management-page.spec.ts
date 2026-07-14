import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SentenceManagementPage } from './sentence-management-page';

describe('SentenceManagementPage', () => {
  let component: SentenceManagementPage;
  let fixture: ComponentFixture<SentenceManagementPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SentenceManagementPage],
    }).compileComponents();

    fixture = TestBed.createComponent(SentenceManagementPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
