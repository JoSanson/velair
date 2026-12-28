import { evalMain, expect, test } from './helpers';

test('zooming shows the level for a moment, then gets out of the way', async ({ velair, fixtures }) => {
  const id = await velair.openTab(`${fixtures}/page/Zoomed`);
  const overlay = await velair.overlay();
  const hud = overlay.getByTestId('zoom-hud');
  await expect(hud).toHaveCount(0);

  await velair.command('zoomIn');
  await expect(hud).toBeVisible();
  await expect(overlay.getByTestId('zoom-level')).toHaveText('110%');
  await velair.command('zoomIn');
  await expect(overlay.getByTestId('zoom-level')).toHaveText('120%');
  await velair.shot('45-zoom-hud');
  expect(
    await evalMain<number>(
      velair,
      `return __velair.ctx.tabs.webContents(${JSON.stringify(id)}).getZoomFactor()`,
    ),
  ).toBeCloseTo(1.2);

  // It only covers its own corner of the page and never takes the keyboard.
  const bounds = await evalMain<{ width: number; height: number }>(
    velair,
    'return __velair.ctx.overlay.view.getBounds()',
  );
  expect(bounds.width).toBeLessThanOrEqual(200);
  expect(bounds.height).toBeLessThanOrEqual(72);
  expect(await evalMain<boolean>(velair, 'return __velair.ctx.overlay.view.webContents.isFocused()')).toBe(
    false,
  );

  await velair.overlayHidden();
  await expect(hud).toHaveCount(0);

  // Already at 100 %: the keystroke is still acknowledged.
  await velair.command('zoomReset');
  await expect(overlay.getByTestId('zoom-level')).toHaveText('100%');
  await velair.command('zoomReset');
  await expect(hud).toHaveAttribute('data-change', 'none');
  await velair.overlayHidden();
});

test('the zoom indicator does not replace the command bar', async ({ velair, fixtures }) => {
  await velair.openTab(`${fixtures}/page/Busy`);
  await velair.command('newTab');
  const overlay = await velair.overlay();
  await expect(overlay.getByTestId('command-input')).toBeVisible();
  await velair.command('zoomIn');
  await expect(overlay.getByTestId('command-input')).toBeVisible();
  await expect(overlay.getByTestId('zoom-hud')).toHaveCount(0);
});
