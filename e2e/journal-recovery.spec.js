import { test, expect } from '@playwright/test';

const date = '2026-09-11', other = '2026-09-12';
const note = 'Мой план на осень\n<важно>';
const legacy = JSON.stringify({
  [date]: { date, note, card: 'Луна', outcome: 'hit', checkin: 'claimed' },
  [other]: { date: other, note: 'Другая запись' },
});

test('v1: explicit single-note recovery, privacy and cross-account exclusion', async ({ context, page }) => {
  let id = 101;
  await context.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://127.0.0.1:4173') return route.abort();
    if (u.pathname.endsWith('/telegram-web-app.js')) return route.fulfill({ contentType: 'application/javascript', body: `window.Telegram={WebApp:{initData:'${id ? 'mock' : ''}',initDataUnsafe:{user:{id:${id}}},ready(){},expand(){},setHeaderColor(){},setBackgroundColor(){},onEvent(){},BackButton:{onClick(){},show(){},hide(){}},HapticFeedback:{impactOccurred(){},notificationOccurred(){},selectionChanged(){}}}};` });
    if (u.pathname.startsWith('/api/')) return route.fulfill({ json: { ok:true, items:[], balance:0, mana:0 } });
    return route.continue();
  });
  await context.addInitScript(raw => {
    localStorage.setItem('onb_seen', '1');
    if (!localStorage.getItem('dailyJournal:v1')) localStorage.setItem('dailyJournal:v1', raw);
  }, legacy);
  const box = page.locator('#journalRecovery');
  const history = page.locator('#dailyJournalHistory');
  const journal = () => page.evaluate(user => JSON.parse(localStorage.getItem('dailyJournal:v2:' + user) || '{}'), id);
  async function open() {
    await page.goto('/');
    await page.locator('#livingDeckDraw').click();
    await page.locator('#dailyJournalDisclosure > summary').click();
    await page.locator('#dailyJournalHistoryBtn').click();
    await expect(history).not.toContainText('Мой план');
    await expect(history).not.toContainText(other);
    expect((await journal())[date]).toBeUndefined();
    if (id) await box.locator('summary').click();
  }
  async function attempt(value, success = false) {
    await box.locator('input').fill(date);
    await box.locator('textarea').fill(value);
    await box.locator('button').click();
    await expect(box.getByRole('status')).toHaveText(success ? 'Заметка восстановлена' : 'Не удалось восстановить заметку');
  }
  await open();
  await attempt(note + ' ');
  expect((await journal())[date]).toBeUndefined();
  for (const raw of ['{', '[]', JSON.stringify({ [date]: { date, note, outcome: '<img>' } })]) {
    await page.evaluate(v => localStorage.setItem('dailyJournal:v1', v), raw);
    await attempt(note);
    expect((await journal())[date]).toBeUndefined();
  }
  await page.evaluate(raw => localStorage.setItem('dailyJournal:v1', raw), legacy);
  const before = await journal();
  const occupied = { ...before, [date]: { date, note: 'Не заменять' } };
  const setJournal = data => page.evaluate(v => localStorage.setItem('dailyJournal:v2:101', JSON.stringify(v)), data);
  await setJournal(occupied);
  await attempt(note);
  expect(await journal()).toEqual(occupied);
  await setJournal(before);
  await attempt(note, true);
  expect(await journal()).toEqual({ ...before, [date]: { date, note, card: 'Луна', outcome: 'hit' } });
  await expect(history).toContainText('<важно>');
  await expect(history).not.toContainText('Другая запись');
  id = 202;
  await open();
  await attempt(note);
  expect((await journal())[date]).toBeUndefined();
  id = 0;
  await open();
  await expect(box).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('dailyJournal:v1'))).toBe(legacy);
});
