import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { AuthenticationStateService } from '../../../core/auth/authentication-state.service';
import { Person } from '../../../core/models/person';
import { PeopleService } from '../../../core/services/people';
import { PeopleAdmin } from './people-admin';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

const PEOPLE: Person[] = [
  { id: 'me', username: 'coord', displayName: 'Cora', roles: ['coordinator'], status: 'active' },
  { id: 'p1', username: 'mary', displayName: 'Mary', roles: ['speaker'], status: 'pending' },
];

describe('PeopleAdmin', () => {
  let fixture: ComponentFixture<PeopleAdmin>;
  let service: Record<string, ReturnType<typeof vi.fn> | boolean>;
  let dialogOpen: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    service = {
      available: true,
      listPeople: vi.fn(async () => PEOPLE),
      listInvites: vi.fn(async () => [
        {
          id: 'i1',
          displayName: 'Sam',
          roles: ['speaker'],
          createdAt: new Date(),
          expiresAt: new Date(Date.now() + 86_400_000),
          state: 'pending',
          usedBy: null,
        },
      ]),
      approve: vi.fn(async () => undefined),
      createInvite: vi.fn(async () => 'https://example.org/join?code=ABCD'),
    };
    // The person dialog answers with an invite for Sam; any other dialog just opens.
    dialogOpen = vi.fn(() => ({
      afterClosed: () => of({ displayName: 'Sam', roles: ['speaker'], validDays: 7 }),
    }));

    await TestBed.configureTestingModule({
      imports: [PeopleAdmin],
      providers: [
        { provide: PeopleService, useValue: service },
        { provide: MatDialog, useValue: { open: dialogOpen } },
        {
          provide: AuthenticationStateService,
          useValue: {
            authenticationState: signal({
              status: 'authenticated',
              session: { user: { id: 'me' } },
            }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PeopleAdmin);
    await settle();
    await fixture.whenStable();
  });

  it('lists people, marking who is waiting for approval', () => {
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Cora');
    expect(text).toContain('(you)');
    expect(text).toContain('Waiting for approval');
    expect(text).toContain('People (1 waiting)');
  });

  it('approves a pending account', async () => {
    const approve = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.textContent?.trim() === 'Approve');
    approve!.click();
    await settle();
    expect(service['approve']).toHaveBeenCalledWith('p1');
  });

  it('creates an invite and shows its link once', async () => {
    const invite = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.textContent?.includes('Invite someone'));
    invite!.click();
    await settle();

    expect(service['createInvite']).toHaveBeenCalledWith('Sam', ['speaker'], 7);
    const shareCall = dialogOpen.mock.calls.at(-1)!;
    expect(shareCall[1].data.link).toBe('https://example.org/join?code=ABCD');
  });
});
