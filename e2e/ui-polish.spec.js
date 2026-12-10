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

test('daily card waits face-down for an explicit reveal', async ({ page }) => {
  await page.locator('#todayCardBtn').click();
  const card = page.locator('#heroTarotCard');
  const hero = page.locator('#heroCard');
  await expect(card).toHaveAttribute('data-state', 'back');
  await expect(hero).toHaveAttribute('data-revealed', 'false');
  await expect(page.locator('#heroMeaning')).not.toBeVisible();
  await expect(page.locator('#dailyJournalDisclosure').evaluate((el) => el.previousElementSibling?.id)).resolves.toBe('heroCard');

  await card.click();
  await expect(card).toHaveAttribute('data-state', 'flipped');
  await expect(hero).toHaveAttribute('data-revealed', 'true');
  await expect(page.locator('#heroMeaning')).toBeVisible();
});

test('dreambook leads the Cards section above its header', async ({ page }) => {
  await page.locator('[data-tab="arc"]').click();
  const dream = page.locator('#homeDreamBtn');
  const header = page.locator('.arc-site-header');
  await expect(dream).toBeVisible();
  await expect(header).toBeVisible();
  const positions = await Promise.all([dream.boundingBox(), header.boundingBox()]);
  expect(positions[0]?.y).toBeLessThan(positions[1]?.y ?? 0);
});

test('profile feature grid uses one coherent SVG icon system', async ({ page }) => {
  await page.locator('[data-tab="profile"]').click();
  await page.locator('#homeTools > summary').click();
  const icons = page.locator('#profileFeatures .quick-tile-ico');
  await expect(icons).toHaveCount(10);
  await expect(page.locator('#profileFeatures .quick-tile-ico svg')).toHaveCount(10);
  const sizes = await icons.evaluateAll((nodes) => nodes.map((node) => {
    const box = node.getBoundingClientRect();
    return [Math.round(box.width), Math.round(box.height)];
  }));
  expect(sizes.every(([width, height]) => width >= 39 && height >= 39)).toBe(true);
  expect(Math.max(...sizes.map(([width]) => width)) - Math.min(...sizes.map(([width]) => width))).toBeLessThanOrEqual(1);
});

test('zodiac signs use the engraved reference image system', async ({ page }) => {
  const zodiacKeys = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
  const assetAudit = await page.evaluate(async (keys) => Promise.all(keys.map((key) => new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ key, width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve({ key, width: 0, height: 0 });
    image.src = `assets/zodiac/${key}.webp`;
  }))), zodiacKeys);
  expect(assetAudit).toHaveLength(12);
  expect(assetAudit.every(({ width, height }) => width === 256 && height === 256)).toBe(true);

  await page.locator('[data-tab="profile"]').click();
  const profileIcons = page.locator('.profile-astro-badge .zodiac-icon');
  await expect(profileIcons).toHaveCount(3);
  await expect(profileIcons.nth(0)).toHaveAttribute('src', /assets\/zodiac\/leo\.webp$/);
  await expect(profileIcons.nth(1)).toHaveAttribute('src', /assets\/zodiac\/pisces\.webp$/);
  await expect(profileIcons.nth(2)).toHaveAttribute('src', /assets\/zodiac\/libra\.webp$/);

  await page.locator('#tileChart').evaluate((tile) => tile.click());
  const heroIcons = page.locator('.chart-big .zodiac-icon');
  await expect(heroIcons).toHaveCount(3);
  await expect(page.locator('.chart-row-sign .zodiac-icon')).toHaveCount(2);
  await expect(page.locator('.chart-content')).not.toContainText('♌');
  await expect(page.locator('.chart-content')).not.toContainText('♓');
  const broken = await page.locator('.chart-content .zodiac-icon').evaluateAll((images) => images.filter((img) => !img.complete || img.naturalWidth < 1).length);
  expect(broken).toBe(0);
});

test('planets use the engraved reference image system without symbol glyphs', async ({ page }) => {
  const planetKeys = ['sun', 'moon', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
  const assetAudit = await page.evaluate(async (keys) => Promise.all(keys.map((key) => new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ key, width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve({ key, width: 0, height: 0 });
    image.src = `assets/planets/${key}.webp`;
  }))), planetKeys);
  expect(assetAudit).toHaveLength(11);
  expect(assetAudit.every(({ width, height }) => width === 256 && height === 256)).toBe(true);

  await page.locator('#tileChart').evaluate((tile) => tile.click());
  const planetIcons = page.locator('#chartPlanets .planet-icon');
  await expect(planetIcons).toHaveCount(2);
  await expect(planetIcons.nth(0)).toHaveAttribute('src', /assets\/planets\/sun\.webp$/);
  await expect(planetIcons.nth(1)).toHaveAttribute('src', /assets\/planets\/moon\.webp$/);
  await expect(page.locator('#chartPlanets')).not.toContainText('☉');
  await expect(page.locator('#chartPlanets')).not.toContainText('☾');
  const broken = await planetIcons.evaluateAll((images) => images.filter((img) => !img.complete || img.naturalWidth !== 256).length);
  expect(broken).toBe(0);

  const overflow = await page.locator('.chart-content').evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
