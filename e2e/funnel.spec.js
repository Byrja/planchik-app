import { test, expect } from '@playwright/test';
for (const [route, selector] of Object.entries({ask:'#homeAskInput',love:'#homeAskInput',daily:'#heroTarotCard',dream:'#panelDream'})) {
  test(`bot to ${route}`, async ({page}) => {
    const events = [];
    await page.route('**/js/vendor/telegram-web-app.js*', r => r.fulfill({ contentType:'application/javascript', body:`window.Telegram={WebApp:{initData:'mock-auth',initDataUnsafe:{user:{id:123}},ready(){},expand(){},setHeaderColor(){},setBackgroundColor(){},onEvent(){},BackButton:{onClick(){},show(){},hide(){}},HapticFeedback:{impactOccurred(){},notificationOccurred(){},selectionChanged(){}}}};` }));
    await page.route('**/api/**', r => {
      const req = r.request();
      if (req.url().endsWith('/analytics/events')) events.push({body:req.postDataJSON(),headers:req.headers()});
      return r.fulfill({json:{ok:true,items:[],mana:{total:0,bonus:0}}});
    });
    await page.goto('/?startapp='+route);
    await expect(page.locator(selector)).toBeVisible();
    await expect(page.locator('#onboarding')).toBeHidden();
    if (route==='daily') await expect(page.locator(selector)).toHaveAttribute('data-state','back');
    if (route==='love') await expect(page.locator(selector)).toHaveValue(/любви/);
    if (route==='ask') {
      await expect.poll(()=>events.filter(e=>e.body.event==='feature.start' && e.body.properties.feature==='ask').length).toBe(1);
      const event=events.find(e=>e.body.event==='feature.start' && e.body.properties.feature==='ask');
      expect(event.headers.authorization).toBe('tma mock-auth');
      expect(event.headers['x-analytics-source']).toBe('ask');
      await page.locator(selector).fill('Мой личный вопрос');
      await page.locator('#homeAskSubmit').click();
      for (const n of [1,2,3]) await page.getByRole('button',{name:`Открыть карту ${n} из 3`}).click();
      await expect(page.locator('.arc-ai-go')).toContainText('7 маны');
      expect(JSON.stringify(events)).not.toContain('Мой личный вопрос');
    }
  });
}
