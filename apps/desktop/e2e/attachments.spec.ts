import { evalMain, expect, test } from './helpers';

const downloads = (velair: Parameters<typeof evalMain>[0]): Promise<{ filename: string; state: string }[]> =>
  evalMain(velair, 'return __velair.ctx.downloads.list()');

test('a new-tab link that turns into a download saves the file and leaves no blank tab', async ({
  velair,
  fixtures,
}) => {
  const mail = await velair.openTab(`${fixtures}/mail`);
  const page = await velair.tabPage('/mail');
  await page.click('#att');
  await expect.poll(async () => (await downloads(velair))[0]?.state).toBe('completed');
  expect((await downloads(velair))[0]?.filename).toBe('report.bin');
  await expect
    .poll(async () => {
      const s = await velair.state();
      return { tabs: Object.keys(s.tabs).length, active: s.spaces[s.activeSpaceId]?.activeTabId };
    })
    .toEqual({ tabs: 1, active: mail });
});

test('a blank window the page navigates afterwards opens as a tab', async ({ velair, fixtures }) => {
  await velair.openTab(`${fixtures}/mail`);
  const page = await velair.tabPage('/mail');
  await page.click('#late');
  expect(await page.evaluate(() => (window as unknown as { opened: boolean }).opened)).toBe(true);
  await expect
    .poll(async () => {
      const s = await velair.state();
      const active = s.tabs[s.spaces[s.activeSpaceId]?.activeTabId ?? ''];
      return active?.url ?? '';
    })
    .toContain('/page/Attachment');
  expect(Object.keys((await velair.state()).tabs)).toHaveLength(2);
});

test('a blank window the page writes into shows what was written', async ({ velair, fixtures }) => {
  await velair.openTab(`${fixtures}/mail`);
  const page = await velair.tabPage('/mail');
  await page.click('#write');
  await expect
    .poll(async () => {
      const s = await velair.state();
      return s.tabs[s.spaces[s.activeSpaceId]?.activeTabId ?? '']?.title ?? '';
    })
    .toBe('Written');
});

test('a blank window sent to a download saves the file and closes itself', async ({ velair, fixtures }) => {
  const mail = await velair.openTab(`${fixtures}/mail`);
  const page = await velair.tabPage('/mail');
  await page.click('#fetch');
  await expect.poll(async () => (await downloads(velair))[0]?.state).toBe('completed');
  await expect
    .poll(async () => {
      const s = await velair.state();
      return { tabs: Object.keys(s.tabs).length, active: s.spaces[s.activeSpaceId]?.activeTabId };
    })
    .toEqual({ tabs: 1, active: mail });
});

const liveUrl = (velair: Parameters<typeof evalMain>[0], id: string): Promise<string | null> =>
  evalMain(velair, `return __velair.ctx.tabs.webContents(${JSON.stringify(id)})?.getURL() ?? null`);

test('a tab a page opened outlives the tab that opened it', async ({ velair, fixtures }) => {
  const opener = await velair.openTab(`${fixtures}/page/Opener`);
  const page = await velair.tabPage('/page/Opener');
  await page.click('#blank');
  const child = await velair.tabPage('/page/Opener-popup');
  const st = await velair.state();
  const childId = st.spaces[st.activeSpaceId]?.activeTabId ?? '';
  expect(childId).not.toBe(opener);
  await Promise.all([
    page.waitForEvent('close'),
    evalMain(
      velair,
      `__velair.ctx.store.dispatch({ type: 'tab/close', id: ${JSON.stringify(opener)}, now: Date.now() })`,
    ),
  ]);
  expect(await child.evaluate(() => document.title)).toBe('Opener-popup');
  expect(await liveUrl(velair, childId)).toContain('/page/Opener-popup');
  // Other tabs still open and show: nothing is left behind that breaks the next reconcile.
  const next = await velair.openTab(`${fixtures}/page/After`);
  expect(await liveUrl(velair, next)).toContain('/page/After');
});

test('a tab that closes itself goes away and leaves the others working', async ({ velair, fixtures }) => {
  const opener = await velair.openTab(`${fixtures}/page/Opener`);
  const page = await velair.tabPage('/page/Opener');
  await page.click('#blank');
  const child = await velair.tabPage('/page/Opener-popup');
  await Promise.all([
    child.waitForEvent('close'),
    // The evaluation can lose its page before it answers.
    child.evaluate(() => window.close()).catch(() => undefined),
  ]);
  await expect
    .poll(async () => {
      const s = await velair.state();
      return { tabs: Object.keys(s.tabs).length, active: s.spaces[s.activeSpaceId]?.activeTabId };
    })
    .toEqual({ tabs: 1, active: opener });
  expect(await liveUrl(velair, opener)).toContain('/page/Opener');
  const next = await velair.openTab(`${fixtures}/page/After`);
  expect(await liveUrl(velair, next)).toContain('/page/After');
});
