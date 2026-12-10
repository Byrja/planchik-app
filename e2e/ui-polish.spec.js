import { test, expect } from '@playwright/test';

const chart = {
  id: 1,
  birthDate: '1990-08-12',
  birthTime: '14:30',
  birthPlace: 'Москва',
  chartData: {
    planets: {
      Sun: { name_ru: 'Солнце', symbol: '☉', sign: 'Leo', sign_ru: 'Лев', degree: 19.2 },
      Moon: { name_ru: 'Луна', symbol: '☾', sign: 'Pisces', sign_ru: 'Рыбы', degree: 8.7 },
    },
    planet_order: ['Sun', 'Moon'],
    ascendant: { sign: 'Libra', sign_ru: 'Весы' },
    elements: { fire: 4, water: 3, air: 2, earth: 1 },
    aspects: [],
  },
};

test.beforeEach(async ({ page }) => {
  await page.route('**/js/vendor/telegram-web-app.js*', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `window.Telegram={WebApp:{initData:'mock-auth',initDataUnsafe:{user:{id:123,first_name:'Саша'}},ready(){},expand(){},setHeaderColor(){},setBackgroundColor(){},onEvent(){},BackButton:{onClick(){},show(){},hide(){}},HapticFeedback:{impactOccurred(){},notificationOccurred(){},selectionChanged(){}}}};`,
  }));
  await page.route('**/api/chart/latest*', (route) => route.fulfill({ json: { ok: true, chart } }));
  await page.route('**/api/profile*', (route) => route.fulfill({
    json: { ok: true, profile: { firstName: 'Саша', birthYear: 1990, birthMonth: 8, birthDay: 12, birthTime: '14:30', birthPlace: 'Москва' } },
  }));
  await page.route('**/api/history*', (route) => route.fulfill({ json: { ok: true, items: [], total: 0 } }));
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('onb_seen', '1');
  });
  await page.goto('/');
});

test('cards section does not end with the redundant SEO footer', async ({ page }) => {
  await page.locator('[data-tab="arc"]').click();
  await expect(page.locator('.arc-site-footer')).toHaveCount(0);
  await expect(page.getByText('Гадалка · Гадания на картах · Telegram Mini App')).toHaveCount(0);
});

test('natal summary uses calm human labels instead of raw planet headings', async ({ page }) => {
  await page.locator('[data-tab="profile"]').click();
  const status = page.locator('.profile-astro-status');
  await expect(status).toBeVisible();
  await expect(status.getByText('Характер')).toBeVisible();
  await expect(status.getByText('Эмоции')).toBeVisible();
  await expect(status.getByText('Образ')).toBeVisible();
  await expect(status.getByText('Солнце', { exact: true })).toHaveCount(0);
  await expect(status.getByText('Луна', { exact: true })).toHaveCount(0);
});
