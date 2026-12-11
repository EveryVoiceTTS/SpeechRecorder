import { DestroyRef, inject, Service } from '@angular/core';

import { BOOTH_CHANNEL, BoothMessage, BoothState, OPERATOR_PARAM, WAITING } from './booth-channel';

/** Keeps a tab's operator id across reloads, so its booth display stays connected. */
const OPERATOR_KEY = 'speechrecorder.boothOperatorId';

/** The window name, so opening it again reuses the same window. */
const BOOTH_WINDOW_NAME = 'speechrecorder-booth';

/**
 * The Record page's side of the booth display (see booth-channel.ts): opens
 * the booth window, and sends it the prompt and recording state. Provided by
 * the Record page, so it lives as long as the page does.
 */
@Service({ autoProvided: false })
export class BoothBroadcaster {
  readonly operator = operatorId();
  private readonly channel = new BroadcastChannel(BOOTH_CHANNEL);
  private state: BoothState = WAITING;
  private booth: Window | null = null;

  constructor() {
    // A booth display that has just opened (or reloaded) asks for the state.
    this.channel.onmessage = (event: MessageEvent<BoothMessage>) => {
      if (event.data.kind === 'hello' && event.data.operator === this.operator) {
        this.send();
      }
    };
    // Leaving the Record page leaves the booth display waiting, not showing
    // an old prompt.
    inject(DestroyRef).onDestroy(() => {
      this.publish(WAITING);
      this.channel.close();
    });
  }

  /** Sends what the booth display should show now. */
  publish(state: BoothState): void {
    this.state = state;
    this.send();
  }

  /**
   * Opens the booth display, or brings it forward if it's open. In Chrome and
   * Edge it's moved onto another screen when there is one, after the browser
   * asks once for permission ("Window management"). Elsewhere, or without
   * permission, the operator drags it there.
   */
  async open(): Promise<void> {
    if (this.booth && !this.booth.closed) {
      this.booth.focus();
      return;
    }
    // Open it straight away, while the click still counts as the reason for
    // a new window; the browser blocks pop-ups opened later.
    // Relative to <base href>, so it works when the app is served under a path.
    const url = new URL(
      `record/booth?${OPERATOR_PARAM}=${encodeURIComponent(this.operator)}`,
      document.baseURI,
    ).toString();
    this.booth = window.open(url, BOOTH_WINDOW_NAME, 'popup,width=960,height=600');
    if (this.booth) {
      await moveToOtherScreen(this.booth);
    }
  }

  private send(): void {
    const message: BoothMessage = { kind: 'state', operator: this.operator, state: this.state };
    this.channel.postMessage(message);
  }
}

/** This tab's operator id, made the first time it's needed. */
function operatorId(): string {
  let id = sessionStorage.getItem(OPERATOR_KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(OPERATOR_KEY, id);
  }
  return id;
}

/** The parts of the Window Management API used here (Chrome and Edge only). */
interface ScreenDetailed {
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
}
interface ScreenDetails {
  screens: ScreenDetailed[];
  currentScreen: ScreenDetailed;
}
type WindowWithScreens = Window & { getScreenDetails?: () => Promise<ScreenDetails> };

/**
 * Moves the window to fill a screen other than the operator's, if the
 * browser supports it and the operator allows it. Otherwise leaves it be.
 */
async function moveToOtherScreen(booth: Window): Promise<void> {
  const getScreenDetails = (window as WindowWithScreens).getScreenDetails;
  if (!getScreenDetails) {
    return;
  }
  try {
    const { screens, currentScreen } = await getScreenDetails.call(window);
    const other = screens.find((screen) => screen !== currentScreen);
    if (other) {
      booth.moveTo(other.availLeft, other.availTop);
      booth.resizeTo(other.availWidth, other.availHeight);
    }
  } catch {
    // Permission refused: the operator can drag the window over instead.
  }
}
