import type { CommunityConfig } from './models/config';

type PromptFont = NonNullable<CommunityConfig['community']['promptFont']>;

/**
 * Uses the community's own font for prompt text (`community.prompt_font` in
 * community-config.yaml), in place of BC Sans. The font file is relative to
 * the config file, and is only downloaded once a prompt is shown. If it can't
 * be loaded, the browser falls back to BC Sans (see `.prompt-text` in
 * styles.scss).
 */
export function applyPromptFont(font: PromptFont | undefined, configUrl: URL): void {
  if (!font) {
    return;
  }
  const fontUrl = new URL(font.url, configUrl).href;
  if (typeof FontFace !== 'undefined') {
    document.fonts.add(new FontFace(font.family, `url(${JSON.stringify(fontUrl)})`));
  }
  document.documentElement.style.setProperty('--app-prompt-font', JSON.stringify(font.family));
}
