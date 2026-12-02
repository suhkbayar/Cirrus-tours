import { describe, expect, it, vi } from 'vitest';
import {
  BADGE_REFRESH_MS,
  startBadgeRefresh,
  type BadgeRefreshEnvironment,
  type SidebarBadges,
} from './badges';

async function settle() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('sidebar badge refresh', () => {
  it('loads immediately, on focus, and every 60 seconds only while visible', async () => {
    let visible = true;
    let focus: (() => void) | undefined;
    let tick: (() => void) | undefined;
    const removeFocus = vi.fn();
    const removeTimer = vi.fn();
    const environment: BadgeRefreshEnvironment = {
      isVisible: () => visible,
      onFocus: (listener) => {
        focus = listener;
        return removeFocus;
      },
      every: (milliseconds, listener) => {
        expect(milliseconds).toBe(BADGE_REFRESH_MS);
        tick = listener;
        return removeTimer;
      },
    };
    const values: SidebarBadges[] = [
      { bookingsNew: 1, ordersPending: 2, reviewsPending: 3 },
      { bookingsNew: 4, ordersPending: 5, reviewsPending: 6 },
      { bookingsNew: 7, ordersPending: 8, reviewsPending: 9 },
    ];
    const request = vi.fn(async () => values[request.mock.calls.length - 1]);
    const onBadges = vi.fn();

    const stop = startBadgeRefresh(onBadges, { environment, request });
    await settle();
    expect(onBadges).toHaveBeenLastCalledWith(values[0]);

    visible = false;
    tick?.();
    await settle();
    expect(request).toHaveBeenCalledTimes(1);

    visible = true;
    tick?.();
    await settle();
    expect(onBadges).toHaveBeenLastCalledWith(values[1]);

    focus?.();
    await settle();
    expect(onBadges).toHaveBeenLastCalledWith(values[2]);

    stop();
    focus?.();
    tick?.();
    await settle();
    expect(request).toHaveBeenCalledTimes(3);
    expect(removeFocus).toHaveBeenCalledOnce();
    expect(removeTimer).toHaveBeenCalledOnce();
  });

  it('reports a failed refresh and continues on the next trigger', async () => {
    let focus: (() => void) | undefined;
    const environment: BadgeRefreshEnvironment = {
      isVisible: () => true,
      onFocus: (listener) => {
        focus = listener;
        return () => undefined;
      },
      every: () => () => undefined,
    };
    const error = new Error('offline');
    const request = vi
      .fn<() => Promise<SidebarBadges>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce({ bookingsNew: 2, ordersPending: 1, reviewsPending: 0 });
    const onBadges = vi.fn();
    const onError = vi.fn();

    startBadgeRefresh(onBadges, { environment, request, onError });
    await settle();
    expect(onError).toHaveBeenCalledWith(error);

    focus?.();
    await settle();
    expect(onBadges).toHaveBeenCalledWith({ bookingsNew: 2, ordersPending: 1, reviewsPending: 0 });
  });
});
