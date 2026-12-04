import { test, expect } from '@playwright/test';

test('Сонник доступен сразу на вкладке карт, тема переносится в форму', async ({page}) => {
  await page.goto('/');
  await page.locator('.onb-skip').click();
  await page.locator('.bottom-tab[data-tab="arc"]').click();
  const entry = page.locator('#homeDreamBtn');
  await expect(entry).toBeInViewport({ratio: 1});
  const box = await entry.boundingBox();
  const nav = await page.locator('.bottom-tab[data-tab="arc"]').boundingBox();
  expect(box.y + box.height).toBeLessThan(nav.y);
  await entry.click();
  await expect(page.locator('#dreamText')).toBeVisible();
  const theme = page.locator('[data-dream-chip]').first();
  await theme.click();
  await expect(page.locator('#dreamText')).toHaveValue(await theme.getAttribute('data-dream-chip'));
});
