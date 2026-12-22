import { expect, test, type Browser, type Page } from '@playwright/test';
import { watchErrors } from './helpers';

/** A separate player: own storage, and a handle on the page's WebSockets. */
async function player(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript((playerName) => {
    localStorage.setItem('pantheon-name', playerName);
    const sockets: WebSocket[] = [];
    const Native = window.WebSocket;
    Object.assign(window, { sockets, offline: false });
    window.WebSocket = class extends Native {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        sockets.push(this);
        if ((window as unknown as { offline: boolean }).offline) setTimeout(() => this.close());
      }
    };
  }, name);
  return page;
}

const status = (page: Page) => page.locator('.navia-toast').first();

test('a dropped player gets back into the match, and can concede it', async ({ browser }) => {
  const [alica, bob] = await Promise.all([player(browser, 'Alica'), player(browser, 'Bob')]);
  const errors = [watchErrors(alica), watchErrors(bob)];
  const room = `T${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  await alica.goto(`/?room=${room}`);
  await expect(alica.getByText('Čaká sa na druhého hráča…')).toBeVisible();
  await bob.goto(`/?room=${room}`);
  await expect(alica.locator('[data-slot]')).toHaveCount(16);
  await expect(bob.locator('[data-slot]')).toHaveCount(16);

  await alica.evaluate(() => {
    const page = window as unknown as { offline: boolean; sockets: WebSocket[] };
    page.offline = true;
    page.sockets.at(-1)!.close();
  });
  await expect(status(alica)).toContainText('pripájam znova');
  await expect(status(bob)).toContainText('Alica stráca spojenie');
  await alica.evaluate(() => Object.assign(window, { offline: false }));
  await expect(status(alica)).not.toContainText('pripájam znova', { timeout: 15_000 });
  await expect(status(bob)).not.toContainText('stráca spojenie');

  await bob.locator('header').getByRole('button', { name: 'Menu' }).click();
  await bob.getByRole('button', { name: 'Vzdať zápas' }).click();
  await expect(bob.getByRole('dialog')).toContainText('Porážka');
  await expect(alica.getByRole('dialog')).toContainText('Víťazstvo');
  // The header shows the new rating without a reload.
  await expect(alica.locator('header')).toContainText('1016');
  expect(errors.flat()).toEqual([]);
});
