import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PromptManagementPage } from './prompt-management-page';

describe('PromptManagementPage', () => {
  let component: PromptManagementPage;
  let fixture: ComponentFixture<PromptManagementPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PromptManagementPage],
    }).compileComponents();

    fixture = TestBed.createComponent(PromptManagementPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
