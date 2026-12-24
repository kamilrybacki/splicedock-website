import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// 320 is what someone sees who zooms a 1280 pixel wide window to 400%.
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];

for (const width of WIDTHS) {
  test(`nothing is wider than the screen at ${width}px`, { tag: '@browsers' }, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await page.setViewportSize({ width, height: 900 });
    // The two calls with the longest texts, and every folded part open.
    for (const call of ['run-script', 'delete-repo']) {
      await page.goto(`/#call=${call}`);
      await page.reload();
      await page.evaluate(() => document.querySelectorAll('details').forEach((details) => (details.open = true)));
      await page.locator('.bay').scrollIntoViewIfNeeded();
      await expect(page.locator('[data-status]')).toHaveText(/^(Done|Held)/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    }
    expect(errors).toEqual([]);
  });
}

for (const [name, viewport] of Object.entries({ desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } })) {
  for (const path of ['/', '/404']) {
    test(`axe finds nothing on ${path} (${name})`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(path);
      await page.evaluate(() => document.querySelectorAll('details').forEach((details) => (details.open = true)));
      if (path === '/') {
        await page.locator('.bay').scrollIntoViewIfNeeded();
        await expect(page.locator('[data-status]')).toHaveText(/^Held/);
      }
      const { violations, incomplete } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      const list = (results: typeof violations) => results.map((r) => `${r.id}: ${r.nodes.map((n) => n.target.join(' ')).join(', ')}`);
      expect(list(violations)).toEqual([]);
      // Two things axe leaves to people: contrast over gradients and drawings, and captions. The recordings
      // have no sound (tests/unit/recordings.test.ts) and each one is described in text next to it.
      const judged = ['color-contrast', 'video-caption'];
      expect(list(incomplete.filter((r) => !judged.includes(r.id)))).toEqual([]);
    });
  }
}

test('pictures of the page for the report', { tag: ['@browsers', '@phone'] }, async ({ page }, { project }) => {
  await page.goto('/');
  await page.locator('.bay').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-status]')).toHaveText(/^Held/);
  await page.locator('[data-rig]').screenshot({ path: `screens/${project.name}-panel.png` });
  for (const image of await page.locator('img').all()) await image.scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  // At the phone's own resolution the page would be taller than WebKit can photograph.
  await page.screenshot({ path: `screens/${project.name}.png`, fullPage: true, scale: 'css' });
});

test('commands and the config can be copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  const read = () => page.evaluate(() => navigator.clipboard.readText());
  await page.getByRole('button', { name: 'Copy the whole file' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const config = await read();
  for (const key of ['profiles:', 'policy_defaults:', 'tools:', 'server:', 'mcp_guard:', 'skills:']) expect(config).toContain(`\n${key}`.trimStart());
  await page.getByRole('button', { name: 'Copy the prompt' }).click();
  await expect.poll(read).toContain('skills/install-splicedock/SKILL.md');
});

test('code can still be copied by hand when the clipboard is not available', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Copy the prompt' }).click();
  await expect(page.getByRole('button', { name: 'Selected' })).toBeVisible();
  expect(await page.evaluate(() => getSelection()!.toString())).toContain('install-splicedock');
});

test('recordings load on demand and play in place', async ({ page }) => {
  const videos: string[] = [];
  page.on('request', (request) => request.url().endsWith('.mp4') && videos.push(request.url()));
  await page.goto('/');
  await page.locator('#recordings').scrollIntoViewIfNeeded();
  expect(videos).toEqual([]);
  const video = page.locator('[data-video]');
  for (const id of ['slash-skills', 'policy-guard']) {
    await page.locator(`[data-recording='${id}']`).click();
    await expect(video).toHaveAttribute('src', new RegExp(`/demos/${id}\\.mp4$`));
    await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(0.3);
    await expect(page.locator(`[data-recording='${id}']`)).toHaveAttribute('aria-current', 'true');
  }
  expect(new Set(videos).size).toBe(2);
});

test('nothing moves for people who asked for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#call=read-repo');
  await page.locator('.bay').scrollIntoViewIfNeeded();
  // No journey: the result is there at once.
  await expect(page.locator('[data-status]')).toHaveText(/^Done/, { timeout: 300 });
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
});

test('images load, and unknown addresses get the 404 page', async ({ page }) => {
  await page.goto('/');
  for (const image of await page.locator('img').all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
  const response = await page.goto('/no-such-page');
  expect(response!.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing is plugged in here');
  await page.getByRole('link', { name: 'Go to the front page' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^An MCP gateway/);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the page still explains and links everything', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-status]')).toHaveText('Held. A payment of 250 needs your approval.');
    await expect(page.locator('[data-transcript]')).toContainText('Approval required');
    // Controls that need the script are gone.
    await expect(page.locator('.dock')).toBeHidden();
    await expect(page.locator('.copy').first()).toBeHidden();
    // Folded parts are native and open without it.
    await page.getByText('Every agent and call in one table').click();
    await expect(page.locator('.crosspoints tbody tr')).toHaveCount(8);
    await expect(page.getByText('An MCP gateway is a server that sits between AI agents and the tools')).toBeVisible();
    await page.getByText('How do I keep API keys out of mcp.json?').click();
    await expect(page.locator('details[open] .answer').last()).toContainText('Vault');
    for (const text of await page.locator('.recordings li p').all()) await expect(text).toBeVisible();
    await expect(page.locator("[data-recording='agent-install']")).toHaveAttribute('href', '/demos/agent-install.mp4');
  });
});
