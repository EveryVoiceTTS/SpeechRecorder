import { refuseNoSignInInProduction, showStartupError, StartupError } from './startup-error';

describe('refuseNoSignInInProduction', () => {
  it('refuses a config without sign-in in production builds', () => {
    expect(() => refuseNoSignInInProduction('none', true)).toThrow(StartupError);
  });

  it('allows it in development and QAT builds', () => {
    expect(() => refuseNoSignInInProduction('none', false)).not.toThrow();
  });

  it('allows Supabase sign-in in production', () => {
    expect(() => refuseNoSignInInProduction('supabase', true)).not.toThrow();
  });
});

describe('showStartupError', () => {
  it('shows the message and a link to the docs in place of the app', () => {
    const root = document.createElement('app-root');

    showStartupError(
      new StartupError('Sign-in is not set up.', 'https://docs.example/setup'),
      root,
    );

    expect(root.querySelector('h1')?.textContent).toBe("The app couldn't start");
    expect(root.textContent).toContain('Sign-in is not set up.');
    expect(root.querySelector('a')?.getAttribute('href')).toBe('https://docs.example/setup');
  });

  it('shows other errors without a link', () => {
    const root = document.createElement('app-root');

    showStartupError(new Error('Invalid YAML'), root);

    expect(root.textContent).toContain('Invalid YAML');
    expect(root.querySelector('a')).toBeNull();
  });
});
