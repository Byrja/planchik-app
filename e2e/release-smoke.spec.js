import { test, expect } from '@playwright/test';

async function expectFirstScreenTap(locator) {
  await expect.poll(() => locator.evaluate(el => {
    const r = el.getBoundingClientRect();
    const nav = document.getElementById('bottomTabs').getBoundingClientRect();
    const point = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return r.top >= 0 && r.bottom <= Math.min(innerHeight, nav.top) && el.contains(point);
  })).toBe(true);
}

test.describe('release smoke: home, onboarding and relocated surfaces', () => {
  test.beforeEach(async ({ page }) => {
    if (test.info().title.startsWith('readings,')) {
      await page.route('**/js/vendor/telegram-web-app.js*', r => r.fulfill({ contentType:'application/javascript', body:`window.Telegram={WebApp:{initData:'mock-auth',initDataUnsafe:{user:{id:123}},ready(){},expand(){},setHeaderColor(){},setBackgroundColor(){},onEvent(){},BackButton:{onClick(){},show(){},hide(){}}}};` }));
      await page.route('**/api/**', r => r.request().url().includes('/chart/latest') ? r.fulfill({status:404,json:{error:'no_chart'}}) : r.fulfill({json:{ok:true,items:[],balance:0}}));
    }
    await page.goto('/');
  });

  test('fresh user sees a clear free result and honest optional deep dive', async ({ page }) => {
    await page.route('**/api/arc/card-interpret', async (route) => {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'no_initData' }) });
    });
    await expect(page.locator('.onb-action')).toHaveText('✨ Вытянуть карту бесплатно');
    await expect(page.locator('#onbTitle')).toHaveText('Что готовит тебе сегодняшний день?');
    await expect(page.locator('#onboarding :is(.onb-kicker, .onb-note, .onb-text)')).toHaveCount(0);
    await page.locator('.onb-action').click();
    await expect(page.locator('#heroCard')).toBeVisible();
    const dailyCard = page.locator('#heroTarotCard');
    // The onboarding CTA opens the card directly.
    await expect(dailyCard).toHaveAttribute('data-state', 'flipped');
    await expect(page.locator('#heroCard')).toHaveAttribute('data-revealed', 'true');
    await expect(page.locator('#btnReadingToggle')).toContainText('бесплатно');
    await expectFirstScreenTap(page.locator('#btnReadingToggle'));
    await page.locator('#btnReadingToggle').click();
    await expect(page.locator('#btnReadingToggle')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.hero-ai-offer')).toContainText('Что учесть сегодня, какой ошибки избежать и с чего начать');
    await expect(page.locator('#btnHeroAi')).toContainText('Получить совет · 7 маны');
    await page.locator('#btnHeroAi').click();
    await expect(page.locator('#heroAiReading')).toContainText('Разбор доступен внутри Telegram');
    await expect(page.locator('#heroAiReading')).toContainText('Открыть бота');
  });

  test('onboarding traps keyboard focus and releases the app after dismissal', async ({ page }) => {
    const onboarding = page.locator('#onboarding');
    const app = page.locator('#app');

    await expect(onboarding).toBeVisible();
    await expect(app).toHaveAttribute('inert', '');
    await expect(page.locator('.onb-action')).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(page.locator('.onb-skip')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('.onb-action')).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(onboarding).toBeHidden();
    await expect(app).not.toHaveAttribute('inert', '');
  });

  test('fresh user can skip onboarding and open question flow with price', async ({ page }) => {
    await expect(page.locator('#onboarding')).toBeVisible();
    await page.locator('.onb-skip').click();
    await expect(page.locator('#onboarding')).toBeHidden();
    await page.locator('#homeAskBtn').click();
    await expect(page.locator('#homeAskFlow')).toBeVisible();
    await expect(page.locator('#homeAskPrice')).toContainText('Бесплатно');
    await expect(page.locator('#homeAskMeter')).toContainText('7 маны');
    await page.locator('#homeAskInput').fill('Стоит ли сделать первый шаг?');
    await expect(page.locator('#homeAskSubmit')).toBeEnabled();
  });

  test('default draw and dream entry fit before scrolling', async ({ page }, testInfo) => {
    await page.locator('.onb-skip').click();
    await page.locator('[data-tab="arc"]').click();
    const draw = page.locator('#ctaDraw');
    await expectFirstScreenTap(draw);
    await expectFirstScreenTap(page.locator('#arcDreamBtn'));
    await expect(page.locator('#arcSettings')).not.toHaveAttribute('open', '');
    await expect(page.locator('.arc-panel-title')).toContainText('Одна карта');
    await page.screenshot({ path: testInfo.outputPath('arc.png'), animations: 'disabled' });
    await page.locator('#arcSettings summary').first().click();
    await expect(page.locator('#arcSpreadTabs')).toBeVisible();
    await page.locator('#arcSpreadTabs [data-spread="three"]').click();
    await expect(page.locator('#arcSettings')).toHaveAttribute('open', '');
    await expect(page.locator('#deckChips')).toBeVisible();
  });

  test('readings, Astrology tools, compact balance, profile and history remain usable', async ({ page }, testInfo) => {
    await page.locator('.onb-skip').click();
    await page.locator('#homeAskBtn').click();
    await page.locator('#homeAskOpenCards').click();
    await expect(page.locator('#ctaDraw')).toBeVisible();

    await page.locator('[data-tab="astro"]').click();
    await expect(page.locator('#screen-astro')).toBeVisible();
    const profile = page.locator('#homeProfileStatePrimary');
    await expect(profile).toHaveText('Заполнить профиль');
    await expectFirstScreenTap(profile);
    await page.screenshot({ path: testInfo.outputPath('astro.png'), animations: 'disabled' });
    await profile.click();
    await expect(page.locator('#panelProfile')).toBeVisible();

    await page.locator('[data-tab="profile"]').click();
    await expect(page.locator('#panelProfile')).toBeVisible();

    await page.locator('[data-tab="home"]').click();
    await page.locator('#homeManaCard').click();
    await expect(page.locator('#panelStars')).toBeVisible();
    await expect(page.locator('#screen-astro')).toBeVisible();

    await page.locator('[data-tab="history"]').click();
    await expect(page.locator('#panelHistory')).toBeVisible();
  });
});

test.describe('release smoke: Telegram identity and saved history', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/js/vendor/telegram-web-app.js*', async (route) => {
      await route.fulfill({
        contentType: 'application/javascript',
        body: `window.Telegram={WebApp:{initData:'signed-test-data',initDataUnsafe:{user:{id:74001,first_name:'Гена',username:'goose_test',photo_url:'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="64" height="64"%3E%3Crect width="64" height="64" fill="%23b58b43"/%3E%3C/svg%3E'}},themeParams:{},ready(){},expand(){},disableVerticalSwipes(){},setHeaderColor(){},setBackgroundColor(){},onEvent(){},openTelegramLink(){},HapticFeedback:{impactOccurred(){},notificationOccurred(){}},BackButton:{show(){},hide(){},onClick(){}},MainButton:{show(){},hide(){},setParams(){},onClick(){},offClick(){}}}};`,
      });
    });
    await page.route('**/api/history*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          items: [{
            id: 44,
            type: 'tarot',
            title: 'Карта дня: Иерофант',
            subtitle: '2026-12-11 · прямая',
            payload: { source: 'daily_card_ai', card: 'Иерофант', orientation: 'upright' },
            interpretation: 'Проверенный путь помогает двигаться увереннее.',
            created_at: '2026-12-11T07:17:06.697Z',
          }],
        }),
      });
    });
    await page.goto('/');
    if (await page.locator('#onboarding').isVisible()) await page.locator('.onb-skip').click();
  });

  test('uses the Telegram photo and keeps a visible initial as an image fallback', async ({ page }) => {
    const image = page.locator('#userChip img');
    const fallback = page.locator('#userAvatar');
    await expect(image).toBeVisible();
    await expect(fallback).toBeHidden();
    await expect(fallback).toHaveText('Г');

    await image.evaluate((element) => element.dispatchEvent(new Event('error')));
    await expect(image).toHaveCount(0);
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveText('Г');
  });

  test('puts Dreambook before the readings catalogue and opens a saved daily card', async ({ page }) => {
    await page.locator('[data-tab="arc"]').click();
    const order = await page.locator('#screen-arc').evaluate((root) =>
      [...root.children].map((element) => element.id).filter(Boolean));
    expect(order.indexOf('arcFeatures')).toBeLessThan(order.indexOf('arcPortal'));
    await expect(page.locator('#arcDreamBtn')).toBeVisible();

    await page.locator('[data-tab="history"]').click();
    const item = page.locator('.arc-history-item').first();
    await expect(item).toContainText('Иерофант');
    await item.click();
    await expect(page.locator('#historyReadingModal')).toBeVisible();
    await expect(page.locator('#historyReadingCards')).toContainText('Иерофант');
    await expect(page.locator('#historyReadingSummary')).toContainText('Проверенный путь');
  });
});
