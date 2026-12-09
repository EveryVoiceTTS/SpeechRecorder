import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { BOOTH_CHANNEL, BoothMessage, BoothState } from './booth-channel';
import { BoothPage } from './booth-page';

/** BroadcastChannel delivers messages asynchronously. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const PROMPT_STATE: BoothState = {
  prompt: { text: 'Fresh berries grow.', secondaryText: 'A translation.', number: 2, total: 5 },
  recording: true,
};

describe('BoothPage', () => {
  let fixture: ComponentFixture<BoothPage>;
  /** Plays the Record page's side of the channel. */
  let recordPage: BroadcastChannel;
  let received: BoothMessage[];

  async function open(operator: string | null): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [BoothPage],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(operator ? { operator } : {}) },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(BoothPage);
    await fixture.whenStable();
    await settle();
    return fixture.nativeElement as HTMLElement;
  }

  async function send(message: BoothMessage): Promise<void> {
    recordPage.postMessage(message);
    await settle();
    await fixture.whenStable();
  }

  beforeEach(() => {
    // jsdom has no ResizeObserver (and no layout to observe); fitting the text
    // is checked in the browser tests. Removed again after each test, so other
    // test files see jsdom as it is.
    globalThis.ResizeObserver = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    } as unknown as typeof ResizeObserver;
    received = [];
    recordPage = new BroadcastChannel(BOOTH_CHANNEL);
    recordPage.onmessage = (event: MessageEvent<BoothMessage>) => received.push(event.data);
  });

  afterEach(() => {
    recordPage.close();
    fixture.destroy();
    delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
  });

  it('asks its Record page for the current state, and waits for it', async () => {
    const view = await open('tab-1');
    expect(received).toEqual([{ kind: 'hello', operator: 'tab-1' }]);
    expect(view.textContent).toContain('Waiting for the next prompt');
  });

  it('shows the prompt, its secondary text, recording and the place in the batch', async () => {
    const view = await open('tab-1');
    await send({ kind: 'state', operator: 'tab-1', state: PROMPT_STATE });

    expect(view.textContent).toContain('Fresh berries grow.');
    expect(view.textContent).toContain('A translation.');
    expect(view.textContent).toContain('Recording');
    expect(view.textContent).toContain('Prompt 2 of 5');
    expect(view.querySelector('.booth--recording')).toBeTruthy();
  });

  it('ignores other Record tabs', async () => {
    const view = await open('tab-1');
    await send({ kind: 'state', operator: 'tab-2', state: PROMPT_STATE });

    expect(view.textContent).not.toContain('Fresh berries grow.');
  });

  it('explains itself when opened without a Record page', async () => {
    const view = await open(null);
    expect(view.textContent).toContain('"Booth display" button on the Record page');
    expect(received).toEqual([]);
  });
});
