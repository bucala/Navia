import { expect, test } from '@playwright/test';
import { expectNoSidewaysScroll, openSavedMatch, watchErrors } from './helpers';

// These run without a real account: minting one per test would hit the
// per-IP limit that the online test needs.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/profile', (route) =>
    route.fulfill({ json: { playerId: 'e2e', secret: 's', name: 'Vyvolávač', elo: 1000, wins: 0, losses: 0 } }),
  );
  await page.route('**/api/decks/list', (route) => route.fulfill({ json: { decks: [] } }));
});

test('every menu screen opens and leads back', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  for (const name of [/Ako hrať/, /Balíčky/, /Sieň Božstiev/, /Rebríček/, /Nastavenia/]) {
    await page.getByRole('button', { name }).click();
    await expect(page.getByRole('heading').first()).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.locator('header').getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('button', { name: /Hra jedného hráča/ })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('front and back of a card are the same thick object', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Sieň Božstiev/ }).click();
  const card = page.locator('.card3d');
  await expect(card).toBeVisible();
  const shape = await card.evaluate((el) => {
    const describe = (selector: string) => {
      const face = el.querySelector<HTMLElement>(selector)!;
      const style = getComputedStyle(face);
      return { width: face.offsetWidth, height: face.offsetHeight, radius: style.borderRadius, edge: style.boxShadow.split('px').length };
    };
    return { front: describe('.card3d__front'), back: describe('.card3d__back') };
  });
  expect(shape.back).toEqual(shape.front);
  expect(shape.front.width / shape.front.height).toBeCloseTo(5 / 7, 2);

  await page.getByRole('button', { name: 'Otočiť kartu' }).click();
  await expect(card).toHaveCSS('--ry', '180.00deg');
});

test('a match against the Arena Spirit survives a reload', async ({ page }) => {
  const errors = watchErrors(page);
  await openSavedMatch(page);

  // Any unit may strike a flyer in the Sanctum, even behind the wall.
  await page.locator('[data-slot="p1:vanguard:1"]').click();
  await page.locator('[data-slot="p2:sanctum:1"]').click();
  await expect(page.locator('[data-slot="p2:sanctum:1"] .slot-frame')).toHaveCount(0);

  await page.reload();
  await page.getByRole('button', { name: /Hra jedného hráča/ }).click();
  await page.getByRole('button', { name: 'Pokračovať' }).click();
  await expect(page.locator('[data-slot="p2:vanguard:0"] .slot-frame')).toBeVisible();
  await expect(page.locator('[data-slot="p2:sanctum:1"] .slot-frame')).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const [name, width, height] of [
  ['phone', 390, 844],
  ['small phone', 360, 640],
  ['phone held sideways', 844, 390],
  ['small phone held sideways', 667, 375],
  ['laptop', 1280, 800],
] as const) {
  test(`the board is playable on a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSavedMatch(page);
    await expectNoSidewaysScroll(page);
    // Units turn over into place first, so measure until they have settled.
    await expect(async () => {
      const seen = await page.evaluate(() => {
        const inside = (el: Element) => {
          const r = el.getBoundingClientRect();
          return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
        };
        const slots = Array.from(document.querySelectorAll('[data-slot]'));
        const hp = Array.from(document.querySelectorAll<HTMLElement>('.token-stat--hp'));
        return {
          slots: slots.length,
          slotsInside: slots.filter(inside).length,
          smallestSlot: Math.min(...slots.map((el) => el.getBoundingClientRect().width)),
          hpInside: hp.filter((el) => {
            const own = el.getBoundingClientRect();
            const token = el.closest('[data-slot]')!.getBoundingClientRect();
            return inside(el) && own.bottom <= token.bottom + 4 && own.width >= 14;
          }).length,
          hp: hp.length,
          firstCardInside: inside(document.querySelector('.hand-tray .card3d')!),
        };
      });
      expect(seen).toMatchObject({ slots: 16, slotsInside: 16, hp: 6, hpInside: 6, firstCardInside: true });
      expect(seen.smallestSlot).toBeGreaterThanOrEqual(40);
    }).toPass({ timeout: 5_000 });
  });
}
