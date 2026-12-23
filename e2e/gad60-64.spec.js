import { test, expect } from '@playwright/test';

const askQuestion = 'Стоит ли делать первый шаг прямо сейчас?';
const journalNote = 'Сегодня выбираю спокойный темп и один ясный шаг.';
const moonToday = {
  date: { day: 1, month: 12, year: 2026 },
  moon_phase: 'Растущая Луна',
  moon_sign_emoji: '♋',
  moon_sign_ru: 'Рак',
  moon_day: 7,
  favorable: 'Действуй спокойно и последовательно.',
};

async function skipOnboarding(page) {
  const onboarding = page.locator('#onboarding');
  if (await onboarding.isVisible()) await page.locator('.onb-skip').click();
}

async function captureTelegramShare(page) {
  await page.evaluate(() => {
    window.__telegramShare = { method: '', url: '', text: '' };
    const telegram = window.TelegramApp && window.TelegramApp.tg;
    if (!telegram) throw new Error('Telegram bridge is unavailable');
    telegram.shareText = (text) => { window.__telegramShare = { method: 'shareText', url: '', text: String(text) }; };
    telegram.openTelegramLink = (url) => { window.__telegramShare = { method: 'openTelegramLink', url: String(url), text: '' }; };
    telegram.openLink = (url) => { window.__telegramShare = { method: 'openLink', url: String(url), text: '' }; };
  });
}

async function telegramShare(page) {
  await expect.poll(() => page.evaluate(() => window.__telegramShare?.method || '')).not.toBe('');
  return page.evaluate(() => window.__telegramShare);
}

function decodeTelegramShare(rawUrl) {
  const url = new URL(rawUrl);
  return {
    url: url.searchParams.get('url') || '',
    text: url.searchParams.get('text') || '',
  };
}

test.beforeEach(async ({ page }) => {
  await page.route('**/js/vendor/telegram-web-app.js*', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `window.Telegram={WebApp:{initData:'mock-auth',initDataUnsafe:{user:{id:123,first_name:'Саша'}},ready(){},expand(){},setHeaderColor(){},setBackgroundColor(){},onEvent(){},BackButton:{onClick(){},show(){},hide(){}},HapticFeedback:{impactOccurred(){},notificationOccurred(){},selectionChanged(){}}}};`,
  }));
  await page.route('**/api/history*', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { ok: true, items: [], total: 0 } });
    return route.fulfill({ status: 500, json: { ok: false, error: 'unexpected_history_write' } });
  });
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('onb_seen', '1');
    localStorage.setItem('arProfile', JSON.stringify({ firstName: 'Саша' }));
  });
  await page.route('**/api/moon/today?*', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, today: moonToday, daily: [moonToday], moon_phases: [], moon_sign_changes: [] }),
  }));
  await page.goto('/');
  await skipOnboarding(page);
});

test('GAD62 greets a saved profile by first name without the old date label', async ({ page }) => {
  await expect(page.locator('#dateLabel')).toHaveText(/^(Доброе утро|Добрый день|Добрый вечер|Доброй ночи), Саша$/);
  await expect(page.locator('#dateLabel')).not.toContainText(/понедельник|вторник|среда|четверг|пятница|суббота|воскресенье/i);
});

test('GAD60 submits the home question into the selected Arc spread', async ({ page }) => {
  const historyPosts = [];
  await page.unroute('**/api/history*');
  await page.route('**/api/history*', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.fulfill({ json: { ok: true, items: [], total: 0 } });
    historyPosts.push({ url: request.url(), headers: request.headers(), body: request.postDataJSON() });
    return route.fulfill({ status: 201, json: { ok: true, id: 4242 } });
  });
  await page.locator('#homeAskBtn').click();
  await page.locator('#homeAskInput').fill(askQuestion);
  await page.locator('[data-home-spread="yesno"]').click();
  await page.locator('#homeAskSubmit').click();

  await expect(page.locator('#arcPortal')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.ArcApp?.getState().question || '')).toBe(askQuestion);
  await expect.poll(() => page.evaluate(() => window.ArcApp?.getState().spread || '')).toBe('yesno');
  await expect.poll(() => page.evaluate(() => window.ArcApp?.getState().cards.length || 0)).toBeGreaterThan(0);
  await expect(page.locator('#cardStage')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.ArcApp?.getState().history[0]?.question || '')).toBe(askQuestion);
  await expect.poll(() => page.evaluate(() => window.ArcApp?.getState().lastEntryId)).toBe(4242);
  await expect(page.locator('#arcMain #ctaShare')).toBeVisible();
  await expect.poll(() => historyPosts.length).toBe(1);
  expect(new URL(historyPosts[0].url).searchParams.has('initData')).toBe(false);
  expect(historyPosts[0].headers.authorization).toBe('tma mock-auth');
  expect(historyPosts[0].headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/i);
  expect(historyPosts[0].body).toMatchObject({
    type: 'tarot',
    payload: { spread: 'yesno', question: askQuestion },
  });
  expect(historyPosts[0].body.payload.cards.length).toBeGreaterThan(0);
  expect(historyPosts[0].body.requestId).toMatch(/^tarot-[0-9a-f-]{36}$/i);
});

test('GAD63 shares a concise Moon card through Telegram', async ({ page }) => {
  await page.locator('[data-tab="astro"]').click();
  await expect(page.locator('#btnShareMoon')).toBeVisible();
  await expect(page.locator('#moonCardTitle')).toHaveText('Лунный календарь');
  await expect(page.locator('#moonCardMeta')).toBeVisible();
  await expect(page.locator('#moonCardMeta')).toHaveText('7 лунный день · Рак');
  await expect(page.locator('#moonCardPhase')).toBeVisible();
  await expect(page.locator('#moonCardPhase')).toHaveText('Растущая Луна');
  await captureTelegramShare(page);
  await page.locator('#btnShareMoon').click();

  const share = await telegramShare(page);
  expect(share.method).toBe('shareText');
  expect(share.text).toContain('Сегодня Луна');
  expect(share.text).toContain('♋ Рак');
  expect(share.text).toContain('Растущая Луна');
  expect(share.text).toContain('7 лунный день');
  expect(share.text).toContain('Гадалка');
});

test('GAD64 shares the saved daily-journal note through Telegram', async ({ page }) => {
  const disclosure = page.locator('#dailyJournalDisclosure');
  if (!(await disclosure.evaluate((node) => node.open))) await disclosure.locator(':scope > summary').click();
  await page.locator('#dailyJournalNote').fill(journalNote);
  await page.locator('#dailyJournalSave').click();
  await expect(page.locator('#dailyJournalShare')).toBeVisible();

  await captureTelegramShare(page);
  await page.locator('#dailyJournalShare').click();
  const captured = await telegramShare(page);
  expect(captured.method).toBe('openTelegramLink');
  const share = decodeTelegramShare(captured.url);
  expect(share.url).toMatch(/^http:\/\/127\.0\.0\.1:4173\/$/);
  expect(share.text).toContain(`Заметка: ${journalNote}`);
  expect(share.text).toContain('Открой свою карту дня в Гадалке');
});
