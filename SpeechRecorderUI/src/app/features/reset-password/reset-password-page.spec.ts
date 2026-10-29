import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { PeopleService } from '../../core/services/people';
import { ResetPasswordPage } from './reset-password-page';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('ResetPasswordPage', () => {
  let fixture: ComponentFixture<ResetPasswordPage>;
  let resetPassword: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    resetPassword = vi.fn(async () => undefined);
    await TestBed.configureTestingModule({
      imports: [ResetPasswordPage],
      providers: [
        provideRouter([]),
        { provide: PeopleService, useValue: { available: true, resetPassword } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ code: 'WXYZ' }) } },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ResetPasswordPage);
    await fixture.whenStable();
  });

  it('sets the new password and offers sign-in', async () => {
    fixture.componentInstance['model'].set({
      password: 'new-password',
      confirmPassword: 'new-password',
    });
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    await settle();
    await fixture.whenStable();

    expect(resetPassword).toHaveBeenCalledWith('WXYZ', 'new-password');
    expect(fixture.nativeElement.textContent).toContain('Your password has been changed');
  });

  it('needs a password long enough', async () => {
    fixture.componentInstance['model'].set({ password: 'short', confirmPassword: 'short' });
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    await settle();
    expect(resetPassword).not.toHaveBeenCalled();
  });
});
