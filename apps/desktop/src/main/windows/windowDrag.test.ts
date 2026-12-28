import { describe, expect, it, vi } from 'vitest';
import { WindowDrag } from './windowDrag';

function fakeWindow(x: number, y: number) {
  const state = { x, y, destroyed: false, fullscreen: false };
  return {
    state,
    isDestroyed: () => state.destroyed,
    isFullScreen: () => state.fullscreen,
    getPosition: () => [state.x, state.y],
    setPosition: (nx: number, ny: number) => {
      state.x = nx;
      state.y = ny;
    },
  };
}

describe('WindowDrag', () => {
  it('keeps the window under the pointer where it was grabbed', () => {
    const pointer = { x: 500, y: 300 };
    const drag = new WindowDrag(() => pointer);
    const win = fakeWindow(400, 250);
    drag.start(win);
    pointer.x = 560;
    pointer.y = 340;
    drag.move();
    expect([win.state.x, win.state.y]).toEqual([460, 290]);
    // The window having moved changes nothing: only the pointer counts.
    drag.move();
    expect([win.state.x, win.state.y]).toEqual([460, 290]);
    pointer.x = -200;
    drag.move();
    expect(win.state.x).toBe(-300);
  });

  it('stops at the end and releases what it held', () => {
    const pointer = { x: 0, y: 0 };
    const drag = new WindowDrag(() => pointer);
    const win = fakeWindow(10, 10);
    const release = vi.fn();
    drag.start(win, release);
    drag.end();
    expect(release).toHaveBeenCalledTimes(1);
    pointer.x = 90;
    drag.move();
    expect(win.state.x).toBe(10);
    drag.end();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('leaves a full-screen window alone and still releases', () => {
    const pointer = { x: 0, y: 0 };
    const drag = new WindowDrag(() => pointer);
    const win = fakeWindow(0, 0);
    win.state.fullscreen = true;
    const release = vi.fn();
    drag.start(win, release);
    pointer.x = 50;
    drag.move();
    expect(win.state.x).toBe(0);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('gives up when the window goes away mid-drag', () => {
    const pointer = { x: 0, y: 0 };
    const drag = new WindowDrag(() => pointer);
    const win = fakeWindow(0, 0);
    const release = vi.fn();
    drag.start(win, release);
    win.state.destroyed = true;
    drag.move();
    expect(release).toHaveBeenCalledTimes(1);
  });
});
