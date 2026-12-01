import { DOCUMENT } from '@angular/common';
import { afterNextRender, DestroyRef, ElementRef, inject, signal, Signal } from '@angular/core';

import { CHART_COLOR_TOKENS, ChartColors, chartColors, ChartColorToken } from './chart-colors';

/**
 * The chart colours for the component calling this, read from the theme once
 * it's on the page, and read again when the system switches between light and
 * dark mode, so charts follow the theme.
 *
 * TODO: the app is light-only for now (`color-scheme: light` in styles.scss);
 * this starts to matter once it allows `light dark` or adds a theme switch.
 */
export function injectChartColors(): Signal<ChartColors> {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const document = inject(DOCUMENT);
  const colors = signal(chartColors());

  const read = () => {
    const resolved: Partial<Record<ChartColorToken, string>> = {};
    for (const [name, token] of Object.entries(CHART_COLOR_TOKENS)) {
      resolved[name as ChartColorToken] = resolveColor(document, host, token);
    }
    colors.set(chartColors(resolved));
  };

  const darkMode = document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
  afterNextRender(() => {
    read();
    darkMode?.addEventListener('change', read);
  });
  inject(DestroyRef).onDestroy(() => darkMode?.removeEventListener('change', read));

  return colors.asReadonly();
}

/**
 * The colour a theme token stands for, as rgb(). Material's tokens can hold
 * `light-dark(...)`, which ECharts can't read, so let the browser resolve it.
 */
export function resolveColor(document: Document, host: HTMLElement, token: string): string {
  const probe = document.createElement('span');
  probe.style.color = `var(${token})`;
  host.appendChild(probe);
  const color = document.defaultView?.getComputedStyle(probe).color ?? '';
  probe.remove();
  return color;
}
