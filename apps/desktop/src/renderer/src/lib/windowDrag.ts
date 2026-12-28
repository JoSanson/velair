import { velair } from './api';

/** A press that may still be a click: the window only starts moving past this distance. */
const CLICK_SLOP = 4;
const CONTROL =
  'button, a, input, textarea, select, [role="button"], [role="menuitem"], [contenteditable="true"]';

/**
 * Moves the window from the pointer wherever a `.drag` area reaches the page instead of the OS:
 * a drag region a page view has shadowed, or the hover sidebar, which has none. Where the OS region
 * works the press never gets here, so the two never fight. `data-window-drag` marks a control that
 * also moves the window when the press turns into a drag (the mini window's address pill).
 */
export function installWindowDrag(): () => void {
  const onDown = (e: PointerEvent): void => {
    if (e.button !== 0 || !(e.target instanceof Element)) return;
    const grip = e.target.closest('[data-window-drag]');
    if (!grip) {
      const region = e.target.closest('.drag, .no-drag');
      if (!region?.classList.contains('drag') || e.target.closest(CONTROL)) return;
    }
    const target = e.target;
    const { clientX, clientY, pointerId } = e;
    let moving = false;
    const begin = (): void => {
      moving = true;
      target.setPointerCapture(pointerId);
      velair.send('window/drag', { phase: 'start' });
    };
    const onMove = (ev: PointerEvent): void => {
      if (!moving && Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < CLICK_SLOP) return;
      if (!moving) begin();
      velair.send('window/drag', { phase: 'move' });
    };
    const onEnd = (): void => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onEnd, true);
      window.removeEventListener('pointercancel', onEnd, true);
      window.removeEventListener('blur', onEnd);
      if (!moving) return;
      velair.send('window/drag', { phase: 'end' });
      // The release that ends a drag is not a click on what was under the press.
      const swallow = (c: MouseEvent): void => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, true), 0);
    };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onEnd, true);
    window.addEventListener('pointercancel', onEnd, true);
    window.addEventListener('blur', onEnd);
  };
  // Double-click on the bar zooms the window, as the OS does on a title bar.
  const onDouble = (e: MouseEvent): void => {
    if (!(e.target instanceof Element) || e.target.closest(CONTROL)) return;
    if (e.target.closest('.drag, .no-drag')?.classList.contains('drag'))
      velair.send('window/action', { action: 'maximize' });
  };
  window.addEventListener('pointerdown', onDown);
  window.addEventListener('dblclick', onDouble);
  return () => {
    window.removeEventListener('pointerdown', onDown);
    window.removeEventListener('dblclick', onDouble);
  };
}
