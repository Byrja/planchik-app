'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function functionSource(name, nextName) {
  const start = app.indexOf(`function ${name}`);
  const end = nextName ? app.indexOf(`function ${nextName}`, start + 1) : app.length;
  assert.ok(start >= 0, `${name} must exist`);
  assert.ok(end > start, `${name} source boundary must exist`);
  return app.slice(start, end);
}

test('paid daily-card offer states the concrete result without false personalization', () => {
  assert.match(html, /Углублённый разбор: смысл карты в контексте дня, конкретный совет и возможная ловушка\. Сохраним в истории\./);
  assert.match(app, /Углубить толкование · \$\{DAILY_CARD_INTERPRET_COST\} маны/);
  assert.doesNotMatch(functionSource('renderDailyCardPriceLabels', 'getHomeAskSelection'), /Личный разбор|персональн/i);
});

test('daily-card failure renders recovery UI instead of a silent warning icon', () => {
  const handler = functionSource('handleHeroAiInterpret', 'renderHeroAiLimit');
  const recovery = functionSource('renderHeroAiError', 'renderHeroAi');

  assert.doesNotMatch(handler, /textContent\s*=\s*['"]⚠️/);
  assert.match(handler, /renderHeroAiError\(slot, data\)/);
  assert.match(handler, /renderHeroAiError\(slot, \{ error: 'network_error' \}\)/);
  assert.match(recovery, /Разбор доступен внутри Telegram/);
  assert.match(recovery, /Сначала запусти бота/);
  assert.match(recovery, /Попробовать снова/);
  assert.match(recovery, /Мана не списана/);
  assert.match(recovery, /Статус списания проверить не удалось/);
  assert.match(recovery, /двойному списанию маны/);
});

test('insufficient mana stays in-app and package rows show utility', () => {
  const handler = functionSource('handleHeroAiInterpret', 'renderHeroAiLimit');
  const limit = functionSource('renderHeroAiLimit', 'renderHeroAiError');

  const lowBalanceBranch = handler.match(/if \(total !== null && total < DAILY_CARD_INTERPRET_COST\) \{([\s\S]*?)\n    \}/);
  assert.ok(lowBalanceBranch, 'low-balance branch must exist');
  assert.doesNotMatch(lowBalanceBranch[1], /openStarsTopup/);
  assert.match(limit, /btn\.onclick = openStarsPanel/);
  assert.match(app, /7 маны за углубление · хватит на \$\{Math\.floor\(pack\.mana \/ DAILY_CARD_INTERPRET_COST\)\}×/);
});

test('successful paid interpretation confirms debit and history persistence', () => {
  const success = functionSource('renderHeroAi', 'openForecastDayDetail');
  assert.match(success, /Списано \$\{Number\(d\.manaCost\)\} маны/);
  assert.match(success, /Сохранено в истории/);
  assert.match(success, /hero-ai-payment-status/);
});
