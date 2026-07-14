import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ExportPage } from './export-page';

describe('ExportPage', () => {
  let component: ExportPage;
  let fixture: ComponentFixture<ExportPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExportPage],
    }).compileComponents();

    fixture = TestBed.createComponent(ExportPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
