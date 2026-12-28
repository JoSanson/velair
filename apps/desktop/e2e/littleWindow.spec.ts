import type { Page } from '@playwright/test';
import { evalMain, expect, test, type VelairApp } from './helpers';

async function openLittle(velair: VelairApp, url: string): Promise<{ bar: Page; page: Page }> {
  await velair.command('littleWindow', { url });
  const bar = await velair.tabPage('little.html');
  await expect(bar.getByTestId('little-bar')).toBeVisible();
  return { bar, page: await velair.tabPage(new URL(url).pathname) };
}

/** The green button where the bar draws window controls (macOS); the same request elsewhere. */
async function attach(bar: Page): Promise<void> {
  const button = bar.getByTestId('window-expand');
  if ((await button.count()) > 0) return button.click();
  // The window closes as the page leaves it, so there is no answer to wait for.
  await bar.evaluate(() => {
    (window as unknown as { velair: { send: (c: string, r: unknown) => void } }).velair.send(
      'window/action',
      {
        action: 'fullscreen',
      },
    );
  });
}

test('dragging the address pill moves the window instead of editing the address', async ({
  velair,
  fixtures,
}) => {
  const { bar } = await openLittle(velair, `${fixtures}/page/Movable`);
  // The real pointer does not move in a test run (the arithmetic is unit-tested in
  // `windowDrag.test.ts`): what counts here is that the press reaches main as a drag.
  await velair.app.evaluate(({ ipcMain }) => {
    const seen: string[] = [];
    (globalThis as unknown as { __dragPhases: string[] }).__dragPhases = seen;
    ipcMain.on('velair:window/drag', (_e, req: { phase: string }) => seen.push(req.phase));
  });
  const pill = await bar.getByTestId('little-url').boundingBox();
  if (!pill) throw new Error('no address pill');
  const x = pill.x + pill.width / 2;
  const y = pill.y + pill.height / 2;
  await bar.mouse.move(x, y);
  await bar.mouse.down();
  await bar.mouse.move(x + 30, y + 20, { steps: 3 });
  await bar.mouse.up();
  await expect
    .poll(() => evalMain<string[]>(velair, 'return globalThis.__dragPhases'))
    .toEqual(['start', 'move', 'move', 'move', 'end']);
  await expect(bar.getByTestId('little-input')).toHaveCount(0);
  // A plain click on the pill still edits the address.
  await bar.getByTestId('little-url').click();
  await expect(bar.getByTestId('little-input')).toBeVisible();
  await velair.shot('44-little-window-bar');
});

test('the green button moves the live page into the main window behind', async ({ velair, fixtures }) => {
  const { bar, page } = await openLittle(velair, `${fixtures}/page/Attach`);
  await page.evaluate(() => {
    (window as unknown as { kept: string }).kept = 'same page';
  });
  await attach(bar);
  await expect
    .poll(async () => {
      const s = await velair.state();
      return s.tabs[s.spaces[s.activeSpaceId]?.activeTabId ?? '']?.url ?? '';
    })
    .toContain('/page/Attach');
  await expect.poll(() => evalMain<number>(velair, 'return __velair.ctx.windows.littles.size')).toBe(0);
  // Not a reload: what the page held is still there.
  expect(await page.evaluate(() => (window as unknown as { kept?: string }).kept)).toBe('same page');
});

test('with two main windows the page joins the one the mini window is in front of', async ({
  velair,
  fixtures,
}) => {
  await velair.openTab(`${fixtures}/page/First`);
  await velair.command('newWindow');
  await expect.poll(() => evalMain<number>(velair, 'return __velair.ctx.windows.all().length')).toBe(2);
  // Side by side; the second window was focused last, the mini window sits over the first.
  const spaces = await velair.app.evaluate(({ screen }) => {
    const { ctx } = (
      globalThis as unknown as {
        __velair: { ctx: { windows: { all: () => { spaceId: string; win: Electron.BrowserWindow }[] } } };
      }
    ).__velair;
    const area = screen.getPrimaryDisplay().workArea;
    const half = Math.floor(area.width / 2);
    const [first, second] = ctx.windows.all();
    first?.win.setBounds({ x: area.x, y: area.y, width: half, height: area.height });
    second?.win.setBounds({ x: area.x + half, y: area.y, width: half, height: area.height });
    return [first?.spaceId, second?.spaceId];
  });
  const { bar } = await openLittle(velair, `${fixtures}/page/Target`);
  await evalMain(
    velair,
    `const first = __velair.ctx.windows.all()[0].win.getBounds();
     [...__velair.ctx.windows.littles][0].win.setBounds({ x: first.x + 20, y: first.y + 40, width: 360, height: 320 });`,
  );
  await attach(bar);
  await expect
    .poll(async () => {
      const s = await velair.state();
      const tab = Object.values(s.tabs).find((t) => t.url.includes('/page/Target'));
      return tab?.spaceId ?? '';
    })
    .toBe(spaces[0]);
});
