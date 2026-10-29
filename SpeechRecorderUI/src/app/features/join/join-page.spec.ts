import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { AccountsError, PeopleService } from '../../core/services/people';
import { JoinPage } from './join-page';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('JoinPage', () => {
  let fixture: ComponentFixture<JoinPage>;
  let redeemInvite: ReturnType<typeof vi.fn>;

  async function createPage(code: string | null): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [JoinPage],
      providers: [
        provideRouter([]),
        { provide: PeopleService, useValue: { available: true, redeemInvite } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(code ? { code } : {}) } },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(JoinPage);
    await fixture.whenStable();
  }

  async function fillAndSubmit(username: string, password: string, confirm: string) {
    fixture.componentInstance['model'].set({ username, password, confirmPassword: confirm });
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    await settle();
    await fixture.whenStable();
  }

  beforeEach(() => {
    redeemInvite = vi.fn(async () => undefined);
  });

  it('asks for the invite link when there is no code', async () => {
    await createPage(null);
    expect(fixture.nativeElement.textContent).toContain('needs the invite link');
  });

  it('creates the account and says it is waiting for approval', async () => {
    await createPage('ABCD-EFGH');
    await fillAndSubmit(' mary ', 'long-enough', 'long-enough');

    expect(redeemInvite).toHaveBeenCalledWith('ABCD-EFGH', 'mary', 'long-enough');
    expect(fixture.nativeElement.textContent).toContain('waiting for your coordinator');
  });

  it("doesn't submit when the passwords don't match", async () => {
    await createPage('ABCD-EFGH');
    await fillAndSubmit('mary', 'long-enough', 'different!');
    expect(redeemInvite).not.toHaveBeenCalled();
  });

  it('shows why an invite was refused', async () => {
    redeemInvite = vi.fn(async () => {
      throw new AccountsError('expired', 'This invite has expired.');
    });
    await createPage('ABCD-EFGH');
    await fillAndSubmit('mary', 'long-enough', 'long-enough');
    expect(fixture.nativeElement.textContent).toContain('This invite has expired.');
  });
});
