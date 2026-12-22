import { expect, type Page } from '@playwright/test';

/** Fails the test on any uncaught error or blocked resource (CSP included). */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && /Content Security Policy|Refused to/.test(message.text())) errors.push(message.text());
  });
  return errors;
}

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

const unit = (uid: number, cardId: string, hp: number, armor = 0) => ({
  uid, cardId, hp, maxHp: hp, armor, burn: 0, ready: true, movedThisTurn: false,
});

/** Puts a mid-game match with units on every lane into the resume slot. */
export async function seedSavedMatch(page: Page): Promise<void> {
  const player = (id: string, name: string, base: number) => ({
    id, name, nexusHp: 24, mana: 6, maxMana: 7,
    deck: ['ohnivak', 'chepri', 'mesha'],
    hand: ['megadrak', 'kamenny_strazca', 'nebesky_vrabec', 'pekelne_zaklinadlo', 'cuauhtli', 'bojovy_kohut'],
    lanes: {
      vanguard: [unit(base, 'medvebor', 5, 1), unit(base + 1, 'opici_kral', 4), null, null],
      sanctum: [null, unit(base + 2, 'nebesky_vrabec', 2), null, null],
    },
  });
  const state = {
    players: { p1: player('p1', 'Vyvolávač', 1), p2: player('p2', 'Duch Arény', 11) },
    active: 'p1', startingPlayer: 'p1', phase: 'combat', turn: 13, log: [], nextLogId: 1, nextUid: 99,
  };
  await page.addInitScript((saved) => {
    if (!localStorage.getItem('navia-saved-ai')) localStorage.setItem('navia-saved-ai', saved);
  }, JSON.stringify({ version: 1, decks: [null, null], state }));
}

export async function openSavedMatch(page: Page): Promise<void> {
  await seedSavedMatch(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Hra jedného hráča/ }).click();
  await page.getByRole('button', { name: 'Pokračovať' }).click();
  await expect(page.locator('[data-slot="p1:vanguard:0"] .slot-frame')).toBeVisible();
}
