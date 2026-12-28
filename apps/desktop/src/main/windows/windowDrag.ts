interface Point {
  x: number;
  y: number;
}

interface Movable {
  isDestroyed(): boolean;
  isFullScreen(): boolean;
  getPosition(): number[];
  setPosition(x: number, y: number): void;
}

/**
 * Moves a window with the pointer on the renderer's behalf. `-webkit-app-region: drag` is the
 * normal way, but a page view can shadow the shell's regions, and the hover sidebar cannot have
 * any (the OS would take the pointer it lives on): there the renderer sees the press and asks.
 *
 * The pointer is read here, never taken from the page: a page derives screen coordinates from the
 * window's position, so following them moves the window, which moves them, and the drag runs away.
 */
export class WindowDrag {
  private active: { win: Movable; dx: number; dy: number; release: (() => void) | null } | null = null;

  constructor(private readonly pointer: () => Point) {}

  start(win: Movable, release: (() => void) | null = null): void {
    this.end();
    if (win.isDestroyed() || win.isFullScreen()) {
      release?.();
      return;
    }
    const p = this.pointer();
    const [x = 0, y = 0] = win.getPosition();
    this.active = { win, dx: p.x - x, dy: p.y - y, release };
  }

  move(): void {
    const a = this.active;
    if (!a) return;
    if (a.win.isDestroyed()) return this.end();
    const p = this.pointer();
    a.win.setPosition(Math.round(p.x - a.dx), Math.round(p.y - a.dy));
  }

  end(): void {
    this.active?.release?.();
    this.active = null;
  }
}
