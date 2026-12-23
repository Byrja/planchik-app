import { test, expect } from '@playwright/test';

test('mychart: retry, resume, stale response, unknown time and expired session', async ({page}) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/js/vendor/telegram-web-app.js*', r => r.fulfill({ contentType:'application/javascript', body:`window.Telegram={WebApp:{initData:'mock-auth',initDataUnsafe:{user:{id:123}},ready(){},expand(){},setHeaderColor(){},setBackgroundColor(){},onEvent(){},BackButton:{onClick(){},show(){},hide(){}},HapticFeedback:{impactOccurred(){},notificationOccurred(){},selectionChanged(){}}}};` }));
  let mode = 'offline', pending;
  const methods = [];
  const orders = [];
  await page.route('**/api/**', route => {
    const req = route.request();
    if (req.url().includes('/api/chart/interpret')) {
      orders.push(req.postDataJSON());
      return route.fulfill({json:{ok:true,chart_id:7,interpretation:'Проверенный разбор'}});
    }
    if (!req.url().includes('/chart/latest')) return route.fulfill({ json: {ok:true, items:[]} });
    methods.push(req.method());
    if (mode === 'offline') return route.abort();
    if (mode === 'slow') { pending = route; return; }
    if (mode === 'expired') return route.fulfill({status:401, json:{error:'invalid_initData'}});
    if (mode === 'empty') return route.fulfill({status:404, json:{error:'no_chart'}});
    return route.fulfill({json:{ok:true,chart:{id:7,interpretationCost:30,birthTime:null,chartData:{
      planets:{Sun:{sign:'Aries',sign_ru:'Овен'},Moon:{sign:'Leo',sign_ru:'Лев'}},ascendant:{sign_ru:'Рыбы'}
    }}}});
  });
  const resume = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.goto('/?startapp=mychart');
  const chart = page.locator('#chartContent');
  await expect(page.locator('#onboarding')).toBeHidden();
  await expect(chart).toContainText('Не удалось загрузить карту');
  await expect(page.locator('#chartCtaCreate')).toHaveCount(0);
  mode = 'empty';
  await chart.getByText('Попробовать снова').click();
  await expect(page.locator('#chartCtaCreate')).toBeVisible();
  mode = 'slow';
  await resume();
  await expect.poll(() => !!pending).toBe(true);
  await expect(page.locator('#chartCtaCreate')).toHaveCount(0);
  mode = 'ready';
  await resume();
  await expect(chart).toContainText('Овен');
  await expect(chart).not.toContainText('Рыбы');
  await pending.fulfill({status:404,json:{error:'no_chart'}});
  const buy=page.getByRole('button',{name:'Получить разбор за 30 маны'});
  page.once('dialog', d=>d.dismiss());
  await buy.click({timeout:3000});
  expect(orders).toEqual([]);
  page.once('dialog', d=>d.accept());
  await buy.click();
  await expect(page.locator('#chartAiSlot')).toContainText('Проверенный разбор');
  expect(orders).toEqual([{chartId:7,cost:30}]);
  mode = 'offline';
  await resume();
  await expect(chart).toContainText('Не удалось загрузить карту');
  await expect(chart).toContainText('Овен');
  mode = 'expired';
  await resume();
  await expect(chart).not.toContainText('Овен');
  await expect(chart).toContainText('Попробовать снова');
  expect(methods.every(m => m === 'GET')).toBe(true);
  expect(errors).toEqual([]);
});
