import { afterEach, describe, expect, it } from 'vitest';

import { applyPromptFont } from './prompt-font';

describe('applyPromptFont', () => {
  const configUrl = new URL('https://example.org/config/community-config.yaml');

  afterEach(() => document.documentElement.style.removeProperty('--app-prompt-font'));

  it('leaves BC Sans in place when the config names no font', () => {
    applyPromptFont(undefined, configUrl);

    expect(document.documentElement.style.getPropertyValue('--app-prompt-font')).toBe('');
  });

  it("sets the prompt font to the community's font", () => {
    applyPromptFont({ family: 'Noto Sans Canadian Aboriginal', url: 'fonts/x.woff2' }, configUrl);

    expect(document.documentElement.style.getPropertyValue('--app-prompt-font')).toBe(
      '"Noto Sans Canadian Aboriginal"',
    );
  });
});
