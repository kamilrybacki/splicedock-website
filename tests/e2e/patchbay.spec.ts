import { expect, test, type Page } from '@playwright/test';

const status = (page: Page) => page.locator('[data-status]');
const open = async (page: Page, call: string, agent = 'claude-code') => {
  await page.goto(`/#call=${call}&agent=${agent}`);
  await page.locator('.bay').scrollIntoViewIfNeeded();
};
const stage = (page: Page, name: string) => page.locator(`.module[data-stage='${name}']`);
/** How far the request got on the cord to the tool, from 0 to 1. */
const outbound = (page: Page) =>
  page.locator(".wide [data-part='cord-out'][data-wave='out'].wave").evaluateAll((all) => Math.max(...all.map((el) => Number(getComputedStyle(el).getPropertyValue('--p') || 0))));

test('an allowed call reaches the tool and comes back', { tag: '@browsers' }, async ({ page }) => {
  await open(page, 'read-repo');
  await expect(status(page)).toHaveText('Done. gh ran with a short-lived token the agent never saw.');
  for (const name of ['profile', 'policy', 'credentials']) await expect(stage(page, name)).toHaveAttribute('data-state', 'pass');
  await expect(page.locator(".tool[data-lane='cli']")).toHaveAttribute('data-live', '');
  await expect(page.locator('[data-received]')).toContainText('GH_TOKEN=••••••••');
  await expect(page.locator('[data-audit] tr')).toHaveCount(1);
  await expect(page.locator('[data-audit] tr').first()).toContainText('allow');
});

test('a refused call stops at the policy and never leaves the gateway', { tag: '@browsers' }, async ({ page }) => {
  await open(page, 'list-secrets');
  await expect(status(page)).toHaveText('Stopped. A deny rule matched, so gh never started.');
  await expect(stage(page, 'policy')).toHaveAttribute('data-state', 'stop');
  for (const name of ['approval', 'guard', 'credentials']) await expect(stage(page, name)).toHaveAttribute('data-state', 'idle');
  expect(await outbound(page)).toBe(0);
  await expect(page.locator('.tool[data-live]')).toHaveCount(0);
  await expect(page.locator('[data-transcript]')).toContainText('Denied by policy.deny_subcommands');
});

test('Guard stops a call that carries a token', async ({ page }) => {
  await open(page, 'leak-token');
  await expect(status(page)).toHaveText('Stopped. The note contains a GitHub token.');
  await expect(stage(page, 'guard')).toHaveAttribute('data-state', 'stop');
  expect(await outbound(page)).toBe(0);
});

test('a payment waits, runs once after approval and has to ask again', { tag: '@browsers' }, async ({ page }) => {
  await open(page, 'send-payment');
  await expect(status(page)).toHaveText('Held. A payment of 250 needs your approval.');
  await expect(stage(page, 'approval')).toHaveAttribute('data-state', 'hold');
  expect(await outbound(page)).toBe(0);
  await expect(page.locator('[data-received]')).toHaveText('Nothing yet. The call has not run.');

  await stage(page, 'approval').getByRole('button', { name: 'Approve' }).click();
  await expect(status(page)).toHaveText('Approved. The agent repeated the call and it ran once.');
  await expect(page.locator('[data-transcript]')).toContainText('{"status":"approved"}');
  await expect(page.locator('[data-transcript]')).toContainText('{"status":"sent"}');
  await expect(page.locator('[data-audit] tr')).toHaveCount(3);

  await page.getByRole('button', { name: 'Send again' }).click();
  await expect(status(page)).toHaveText('Held. A payment of 250 needs your approval.');
});

test('a rejected payment never runs', { tag: '@browsers' }, async ({ page }) => {
  await open(page, 'send-payment');
  await expect(stage(page, 'approval')).toHaveAttribute('data-state', 'hold');
  await stage(page, 'approval').getByRole('button', { name: 'Reject' }).click();
  await expect(status(page)).toHaveText('Rejected. The call never ran.');
  expect(await outbound(page)).toBe(0);
  await expect(page.locator('[data-transcript]')).toContainText('{"status":"rejected"}');
  await expect(page.locator('[data-audit] tr')).toHaveCount(1);
});

test('the amount decides whether anyone is asked', async ({ page }) => {
  await open(page, 'send-payment');
  await expect(status(page)).toHaveText(/^Held/);
  await page.getByRole('slider').fill('100');
  await page.getByRole('slider').dispatchEvent('change');
  await expect(status(page)).toHaveText('Done. 100 is within the limit, so nobody was asked.');
  await page.getByRole('slider').fill('110');
  await page.getByRole('slider').dispatchEvent('change');
  await expect(status(page)).toHaveText('Held. A payment of 110 needs your approval.');
});

test('deleting a repo asks for a security key', async ({ page }) => {
  await open(page, 'delete-repo');
  await expect(status(page)).toHaveText('Held. Deleting a repo needs someone at a security key.');
  await expect(stage(page, 'approval').getByRole('button', { name: 'Touch key' })).toBeEnabled();
});

test('pulling a pin takes the tool away, putting it back returns it', async ({ page }) => {
  await open(page, 'fetch-bill');
  await expect(status(page)).toHaveText('Done. The gateway added the API key on the way out.');
  const pin = page.getByRole('button', { name: 'billing' });
  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'false');
  await expect(status(page)).toHaveText('Stopped. For Claude Code, that tool does not exist.');
  await expect(page.locator('[data-transcript]')).toContainText("Tool 'billing__summary' not found for profile 'claude-code'");
  await pin.click();
  await expect(status(page)).toHaveText('Done. The gateway added the API key on the way out.');
});

test('every agent sees its own skills', async ({ page }) => {
  await open(page, 'find-skill', 'codex');
  await expect(status(page)).toHaveText('Done. This agent may use one skill.');
  await expect(page.locator('[data-transcript]')).toContainText('release-notes');
  await expect(page.locator('[data-transcript]')).not.toContainText('refund-runbook');
  await expect(page.locator('[data-audit]')).toContainText('This call leaves no entry.');
});

test('the panel works with the keyboard alone', async ({ page }) => {
  await open(page, 'send-payment');
  await expect(status(page)).toHaveText(/^Held/);
  await page.locator('input[name=call]:checked').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('input[name=call][value=read-repo]')).toBeChecked();
  await expect(status(page)).toHaveText(/^Done\. gh ran/);
  await page.keyboard.press('ArrowLeft');
  await expect(status(page)).toHaveText(/^Held/);
  const approve = stage(page, 'approval').getByRole('button', { name: 'Approve' });
  for (let i = 0; i < 20 && !(await approve.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(approve).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(status(page)).toHaveText(/^Approved\. The agent repeated/);
});

test('a link opens its scenario, and the table is made of such links', async ({ page }) => {
  await open(page, 'read-repo', 'pi');
  await expect(status(page)).toHaveText('Stopped. For Pi, that tool does not exist.');
  await page.getByText('Every agent and call in one table').click();
  await page.locator('.crosspoints a[href="#call=run-script&agent=cursor"]').click();
  await expect(page.locator('input[name=agent][value=cursor]')).toBeChecked();
  await expect(page.locator('input[name=call][value=run-script]')).toBeFocused();
  await expect(status(page)).toHaveText('Done. Three calls inside, one short answer back.');
  // The same link again: the address does not change, but the call is still sent.
  await page.locator('.crosspoints a[href="#call=run-script&agent=cursor"]').click();
  await expect(status(page)).toHaveText('Cursor calls code_mode__execute');
  await expect(status(page)).toHaveText('Done. Three calls inside, one short answer back.');
});

test('the same link can be copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, 'find-skill', 'codex');
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/#call=find-skill&agent=codex$/);
});

test('the outcome is announced once, when it is known', async ({ page }) => {
  await open(page, 'read-repo');
  await expect(page.locator('[data-announce]')).toHaveText(/^Done/);
});

test('changing the call in flight leaves nothing behind', async ({ page }) => {
  await open(page, 'read-repo');
  await page.waitForTimeout(1200);
  await page.locator('input[name=call][value=list-secrets]').check({ force: true });
  await expect(status(page)).toHaveText(/^Stopped/);
  await page.waitForTimeout(500);
  await expect(status(page)).toHaveText(/^Stopped/);
  expect(await outbound(page)).toBe(0);
  await expect(page.locator('[data-audit] tr')).toHaveCount(1);
});

test('what the agent sees fits its window at every width', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'send-payment');
  await expect(status(page)).toHaveText(/^Held\./);
  for (const width of [320, 375, 430, 768, 1024, 1160, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.locator('.lines').evaluate((el) => el.scrollHeight - el.clientHeight), `${width}px`).toBe(0);
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a waiting call replaces the keys with Reject and Approve', { tag: '@phone' }, async ({ page }) => {
    await open(page, 'send-payment');
    const bar = page.locator('[data-decide-bar]');
    await expect(bar).toBeVisible();
    await expect(bar).toContainText('Send a payment of 250?');
    await expect(page.locator('.calls')).toBeHidden();
    await expect(bar).toBeInViewport({ ratio: 1 });
    await bar.getByRole('button', { name: 'Approve' }).tap();
    await expect(status(page)).toHaveText(/^Approved\. The agent repeated/);
    await expect(page.locator('.calls')).toBeVisible();
    await expect(bar).toBeHidden();
  });

  test('the chosen call stays in view, from a link and after a decision', { tag: '@phone' }, async ({ page }) => {
    const chosen = page.locator('.key', { has: page.locator('input:checked') });
    await open(page, 'run-script');
    await expect(chosen).toContainText('Run a script');
    await expect(chosen).toBeInViewport({ ratio: 1 });
    await open(page, 'delete-repo');
    await page.locator('[data-decide-bar]').getByRole('button', { name: 'Reject' }).tap();
    await expect(status(page)).toHaveText('Rejected. The call never ran.');
    await expect(chosen).toContainText('Delete a repo');
    await expect(chosen).toBeInViewport({ ratio: 1 });
  });
});
