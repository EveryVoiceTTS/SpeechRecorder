import { SUPABASE_SETUP_DOCS_URL } from './docs';

/**
 * A reason the app can't start, with an optional page in the docs that explains
 * how to fix it. `showStartupError` links to that page.
 */
export class StartupError extends Error {
  constructor(
    message: string,
    readonly helpUrl?: string,
  ) {
    super(message);
    this.name = 'StartupError';
  }
}

/**
 * Production builds refuse `authentication: { type: none }` (decided 2026-12-09):
 * without sign-in everyone gets every role and recordings stay in the browser's
 * memory, so a community could record a whole session and lose it on reload.
 * Development and QAT builds still allow it, for local work and screenshots.
 */
export function refuseNoSignInInProduction(authType: string, production: boolean): void {
  if (production && authType === 'none') {
    throw new StartupError(
      "This site's sign-in isn't set up yet, so recordings couldn't be saved. " +
        'Whoever runs the site needs to connect it to a Supabase project.',
      SUPABASE_SETUP_DOCS_URL,
    );
  }
}

/**
 * Shows why the app couldn't start, in place of the app. Angular isn't running
 * at this point, so this is plain HTML, styled by `.startup-error` in styles.scss.
 */
export function showStartupError(error: unknown, root: Element | null): void {
  if (!root) {
    return;
  }
  const heading = document.createElement('h1');
  heading.textContent = "The app couldn't start";

  const message = document.createElement('p');
  message.textContent = error instanceof Error ? error.message : String(error);

  const section = document.createElement('section');
  section.className = 'startup-error';
  section.setAttribute('role', 'alert');
  section.append(heading, message);

  if (error instanceof StartupError && error.helpUrl) {
    const link = document.createElement('a');
    link.href = error.helpUrl;
    link.textContent = 'How to set it up';
    const help = document.createElement('p');
    help.append(link);
    section.append(help);
  }
  root.replaceChildren(section);
}
