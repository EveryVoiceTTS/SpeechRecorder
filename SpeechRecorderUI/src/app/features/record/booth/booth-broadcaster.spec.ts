import { DestroyableInjector, Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { BoothBroadcaster } from './booth-broadcaster';
import { BOOTH_CHANNEL, BoothMessage, BoothState, WAITING } from './booth-channel';

/** BroadcastChannel delivers messages asynchronously. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const STATE: BoothState = {
  prompt: { text: 'Fresh berries grow.', secondaryText: null, number: 1, total: 5 },
  recording: false,
};

describe('BoothBroadcaster', () => {
  let injector: DestroyableInjector;
  let broadcaster: BoothBroadcaster;
  /** Plays the booth display's side of the channel. */
  let booth: BroadcastChannel;
  let received: BoothMessage[];
  let destroyed: boolean;

  function leavePage(): void {
    injector.destroy();
    destroyed = true;
  }

  beforeEach(() => {
    destroyed = false;
    sessionStorage.clear();
    injector = Injector.create({ providers: [BoothBroadcaster], parent: TestBed.inject(Injector) });
    broadcaster = injector.get(BoothBroadcaster);
    received = [];
    booth = new BroadcastChannel(BOOTH_CHANNEL);
    booth.onmessage = (event: MessageEvent<BoothMessage>) => received.push(event.data);
  });

  afterEach(() => {
    booth.close();
    if (!destroyed) leavePage();
  });

  it('keeps one operator id per tab', () => {
    const again = runInInjectionContext(injector, () => new BoothBroadcaster());
    expect(again.operator).toBe(broadcaster.operator);
  });

  it('sends each new state', async () => {
    broadcaster.publish(STATE);
    await settle();
    expect(received).toEqual([{ kind: 'state', operator: broadcaster.operator, state: STATE }]);
  });

  it('answers a booth display that has just opened', async () => {
    broadcaster.publish(STATE);
    await settle();
    received = [];

    booth.postMessage({ kind: 'hello', operator: broadcaster.operator } satisfies BoothMessage);
    await settle();
    expect(received).toEqual([{ kind: 'state', operator: broadcaster.operator, state: STATE }]);
  });

  it('leaves the booth display waiting when the Record page goes away', async () => {
    broadcaster.publish(STATE);
    leavePage();
    await settle();
    expect(received.at(-1)).toEqual({
      kind: 'state',
      operator: broadcaster.operator,
      state: WAITING,
    });
  });

  it('opens the booth window for this tab, and reuses it', async () => {
    const window1 = { closed: false, focus: vi.fn(), moveTo: vi.fn(), resizeTo: vi.fn() };
    const open = vi.spyOn(window, 'open').mockReturnValue(window1 as unknown as Window);

    await broadcaster.open();
    await broadcaster.open();

    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][0]).toBe(
      new URL(`record/booth?operator=${broadcaster.operator}`, document.baseURI).href,
    );
    expect(window1.focus).toHaveBeenCalled();
  });
});
