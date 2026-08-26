import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import type { AuthenticationProvider } from '@speech-recorder/speech-recorder-api/auth';

import { AUTHENTICATION_PROVIDER } from '../core/auth/authentication-provider.token';
import { Nav } from './nav';
import { provideTestConfigService } from '../../testing/config-service.testing';

describe('Nav', () => {
  let component: Nav;
  let fixture: ComponentFixture<Nav>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Nav],
      providers: [
        provideRouter([]),
        provideTestConfigService(),
        {
          provide: AUTHENTICATION_PROVIDER,
          useValue: {
            restoreSession: vi.fn(async () => null),
            signInWithPassword: vi.fn(),
            signOut: vi.fn(async () => undefined),
            subscribe: vi.fn(() => () => undefined),
          } satisfies AuthenticationProvider,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Nav);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('only shows the login link while anonymous', () => {
    const hrefs = Array.from(fixture.nativeElement.querySelectorAll('a')).map(
      (a) =>
        (a as HTMLAnchorElement).getAttribute('routerLink') ??
        (a as HTMLAnchorElement).getAttribute('href'),
    );
    expect(hrefs).toEqual(expect.arrayContaining(['/login']));
    expect(hrefs).not.toEqual(
      expect.arrayContaining(['/record', '/prompts', '/review', '/export', '/admin']),
    );
  });
});
