import {
  afterRenderEffect,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { BOOTH_CHANNEL, BoothMessage, BoothState, OPERATOR_PARAM, WAITING } from './booth-channel';

/** The smallest prompt text size, in pixels, however long the prompt. */
const MIN_FONT_PX = 24;
/**
 * The largest, as a share of the screen's height, so a very short prompt
 * ("Yes.") isn't absurdly large.
 */
const MAX_FONT_SHARE = 0.14;
/** How much of the stage's height the prompt may fill, leaving some air around it. */
const FILL_SHARE = 0.85;

/**
 * The booth display (decided 2026-12-08): a window for a monitor in the
 * recording booth, opened from the Record page's "Booth display" button. It
 * shows the speaker only the prompt, its secondary text, whether recording is
 * on, and where they are in the batch, following the Record page that opened
 * it (see booth-channel.ts). It has no controls; the operator runs everything.
 *
 * The prompt is set as large as fits the window (2026-12-08), so it fills a
 * big booth screen, and grows into the space when there's no secondary text.
 *
 * Not behind sign-in: it loads no data of its own, and only shows what the
 * Record page in the same browser sends it.
 */
@Component({
  selector: 'app-booth-page',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './booth-page.html',
  styleUrl: './booth-page.scss',
  host: {
    '(document:fullscreenchange)': 'fullscreen.set(document.fullscreenElement !== null)',
  },
})
export class BoothPage {
  /** The Record page to follow; null when the page was opened some other way. */
  protected readonly operator = inject(ActivatedRoute).snapshot.queryParamMap.get(OPERATOR_PARAM);
  protected readonly state = signal<BoothState>(WAITING);
  protected readonly fullscreen = signal(false);
  protected readonly document = document;

  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly prompt = viewChild<ElementRef<HTMLElement>>('prompt');
  /** The stage's size, so the text is fitted again when the window changes size. */
  private readonly stageSize = signal({ width: 0, height: 0 });

  constructor() {
    afterRenderEffect(() => {
      const prompt = this.prompt()?.nativeElement;
      this.state();
      const { height } = this.stageSize();
      if (prompt && height > 0) {
        fitText(prompt, this.stage().nativeElement);
      }
    });

    const resizes = new ResizeObserver(([entry]) =>
      this.stageSize.set({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
    afterRenderEffect(() => resizes.observe(this.stage().nativeElement));
    inject(DestroyRef).onDestroy(() => resizes.disconnect());

    if (this.operator) {
      this.listen(this.operator);
    }
  }

  /** Browsers only allow full screen after a click in this window. */
  protected enterFullscreen(): void {
    void document.documentElement.requestFullscreen().catch(() => undefined);
  }

  private listen(operator: string): void {
    const channel = new BroadcastChannel(BOOTH_CHANNEL);
    channel.onmessage = (event: MessageEvent<BoothMessage>) => {
      if (event.data.kind === 'state' && event.data.operator === operator) {
        this.state.set(event.data.state);
      }
    };
    // Ask the Record page for what to show now, in case this window was
    // opened (or reloaded) after its last change.
    const hello: BoothMessage = { kind: 'hello', operator };
    channel.postMessage(hello);
    inject(DestroyRef).onDestroy(() => channel.close());
  }
}

/**
 * Sets the prompt's font size (which its secondary text follows, in `em`) to
 * the largest that fits in the stage, by halving the range of sizes until
 * it's within a pixel.
 */
function fitText(prompt: HTMLElement, stage: HTMLElement): void {
  const fits = () =>
    prompt.scrollHeight <= stage.clientHeight * FILL_SHARE &&
    prompt.scrollWidth <= prompt.clientWidth;
  let low = MIN_FONT_PX;
  let high = Math.max(low, stage.clientHeight * MAX_FONT_SHARE);
  while (high - low > 1) {
    const size = (low + high) / 2;
    prompt.style.fontSize = `${size}px`;
    if (fits()) {
      low = size;
    } else {
      high = size;
    }
  }
  prompt.style.fontSize = `${low}px`;
}
