import { createTab, type Id } from '@velair/core';
import { LITTLE_BAR_HEIGHT, type LittleState } from '@velair/shared';
import { BrowserWindow, type WebContents, type WebContentsView } from 'electron';
import type { AppContext } from '../context';
import { preloadPath, rendererUrl } from '../context';
import { emit, trustShell } from '../ipc/typed';

/** "Little Velair": a compact floating window without sidebar for links coming from other apps. */
export class LittleWindow {
  readonly win: BrowserWindow;
  readonly view: WebContentsView;
  state: LittleState;
  /** The Space whose history this window writes to (D030). */
  private readonly spaceId: Id;
  private readonly profileId: Id | null;
  private unwire: (() => void) | null = null;
  /** The page left for a tab of a main window: closing this window must not close it. */
  private moved = false;

  constructor(
    private readonly ctx: Pick<AppContext, 'tabs' | 'history' | 'store' | 'windows'>,
    url: string,
    backgroundColor: string,
  ) {
    this.win = new BrowserWindow({
      width: 560,
      height: 720,
      minWidth: 360,
      minHeight: 300,
      show: false,
      frame: process.platform === 'darwin',
      titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
      // The green button sends the page to the main window behind, so there is no full screen here.
      fullscreenable: false,
      backgroundColor,
      autoHideMenuBar: true,
      webPreferences: {
        preload: preloadPath('shell'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
        spellcheck: false,
      },
    });
    trustShell(this.win.webContents);
    if (process.platform === 'darwin') {
      // The bar draws the window controls, as the main window's sidebar does.
      this.win.setWindowButtonVisibility(false);
      this.win.on('focus', () => emit(this.win.webContents, 'window/active', true));
      this.win.on('blur', () => emit(this.win.webContents, 'window/active', false));
    }
    this.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    this.win.webContents.on('will-navigate', (e) => e.preventDefault());
    const space = ctx.store.state.spaces[ctx.store.state.activeSpaceId];
    this.spaceId = space?.id ?? ctx.store.state.activeSpaceId;
    this.profileId = space?.profileId ?? null;
    this.view = ctx.tabs.createDetachedView(this.profileId);
    this.state = { url, title: '', favicon: null, loading: true, canGoBack: false, canGoForward: false };
    this.wire(this.view.webContents);
    this.win.contentView.addChildView(this.view);
    this.win.on('resize', () => this.layout());
    this.win.on('closed', () => {
      if (!this.moved && !this.view.webContents.isDestroyed()) this.view.webContents.close();
    });
    this.layout();
    void this.win.loadURL(rendererUrl('little')).then(() => {
      this.win.show();
      this.push();
    });
    void this.view.webContents.loadURL(url).catch(() => undefined);
  }

  get shell(): WebContents {
    return this.win.webContents;
  }

  private wire(wc: WebContents): void {
    const push = (): void => this.push();
    // A page view reports its (empty) draggable regions when it loads, which can shadow the bar's:
    // the bar re-asserts its own a beat later, as the main window's shell does.
    const settled = (): void => {
      push();
      setTimeout(() => {
        if (!this.win.isDestroyed()) emit(this.win.webContents, 'ui/command', { id: 'refreshDragRegions' });
      }, 80);
    };
    const onNavigate = (_e: unknown, url: string): void => {
      this.ctx.history.recordVisit(url, wc.getTitle(), this.spaceId);
      settled();
    };
    const onTitle = (_e: unknown, title: string): void => {
      this.ctx.history.setTitle(wc.getURL(), title);
      this.win.setTitle(title);
      push();
    };
    const onFavicon = (_e: unknown, favicons: string[]): void => {
      this.state.favicon = favicons[0] ?? null;
      push();
    };
    const guard = (e: Electron.Event, url: string): void => {
      if (url.startsWith('file:') || url.startsWith('velair://')) e.preventDefault();
    };
    wc.on('did-start-loading', push);
    wc.on('did-stop-loading', settled);
    wc.on('did-finish-load', settled);
    wc.on('did-navigate', onNavigate);
    wc.on('did-navigate-in-page', push);
    wc.on('page-title-updated', onTitle);
    wc.on('page-favicon-updated', onFavicon);
    wc.on('will-navigate', guard);
    // Once the page is a tab, TabManager.wire() owns these events.
    this.unwire = () => {
      wc.off('did-start-loading', push);
      wc.off('did-stop-loading', settled);
      wc.off('did-finish-load', settled);
      wc.off('did-navigate', onNavigate);
      wc.off('did-navigate-in-page', push);
      wc.off('page-title-updated', onTitle);
      wc.off('page-favicon-updated', onFavicon);
      wc.off('will-navigate', guard);
    };
    wc.setWindowOpenHandler(({ url }) => {
      if (/^https?:/i.test(url)) void wc.loadURL(url);
      return { action: 'deny' };
    });
  }

  push(): void {
    const wc = this.view.webContents;
    if (wc.isDestroyed() || this.win.isDestroyed()) return;
    this.state = {
      url: wc.getURL() || this.state.url,
      title: wc.getTitle(),
      favicon: this.state.favicon,
      loading: wc.isLoading(),
      canGoBack: wc.navigationHistory.canGoBack(),
      canGoForward: wc.navigationHistory.canGoForward(),
    };
    emit(this.win.webContents, 'little/changed', this.state);
  }

  layout(): void {
    const [w, h] = this.win.getContentSize();
    this.view.setBounds({
      x: 0,
      y: LITTLE_BAR_HEIGHT,
      width: w ?? 0,
      height: Math.max(0, (h ?? 0) - LITTLE_BAR_HEIGHT),
    });
  }

  navigate(input: string): void {
    const { url } = this.ctx.tabs.resolve(input);
    if (url) void this.view.webContents.loadURL(url).catch(() => undefined);
  }

  /**
   * Moves the page into a main window as a Today tab: of `spaceId` when the user picked a Space,
   * else of the window this one is in front of. The live page moves, nothing reloads, unless the
   * Space browses with another profile (another session).
   */
  sendToMain(spaceId: Id | null): void {
    const { store, windows, tabs } = this.ctx;
    const wc = this.view.webContents;
    const chosen = spaceId && store.state.spaces[spaceId] ? spaceId : null;
    const target = chosen
      ? (windows.windowForSpace(chosen) ?? windows.main)
      : windows.under(this.win.getBounds());
    const space = chosen ?? target?.spaceId ?? store.state.activeSpaceId;
    const url = wc.getURL() || this.state.url;
    if (!wc.isDestroyed() && (store.state.spaces[space]?.profileId ?? null) === this.profileId) {
      this.moved = true;
      this.unwire?.();
      this.unwire = null;
      try {
        this.win.contentView.removeChildView(this.view);
      } catch {
        /* already detached */
      }
      tabs.openWithView(createTab({ url, spaceId: space, title: wc.getTitle() }), this.view);
      // The icon was announced before the tab existed: say it again for the tab's own listener.
      if (this.state.favicon) wc.emit('page-favicon-updated', {}, [this.state.favicon]);
    } else {
      tabs.openUrl({ input: url, spaceId: space, activate: true, noAtc: true });
    }
    if (target && !target.win.isDestroyed()) {
      if (target.win.isMinimized()) target.win.restore();
      target.win.focus();
    }
    this.win.close();
  }

  action(action: 'back' | 'forward' | 'reload' | 'stop' | 'close'): void {
    const wc = this.view.webContents;
    switch (action) {
      case 'back':
        if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
        return;
      case 'forward':
        if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
        return;
      case 'reload':
        wc.reload();
        return;
      case 'stop':
        wc.stop();
        return;
      case 'close':
        this.win.close();
    }
  }
}
