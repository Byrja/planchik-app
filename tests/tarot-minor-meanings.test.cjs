'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const MINI_ROOT = path.resolve(__dirname, '..');
const APP_ROOT = path.resolve(MINI_ROOT, '..');
const SUITS = ['wands', 'cups', 'swords', 'pentacles'];
const REQUIRED_FIELDS = ['upright', 'advice', 'mood'];

function loadClientMeanings() {
  const context = {};
  context.window = context;
  vm.createContext(context);
  const file = path.join(MINI_ROOT, 'js', 'tarot-minor-meanings.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
  return JSON.parse(JSON.stringify(context.TAROT_MINOR_MEANINGS));
}

function loadDailyCards() {
  const context = {};
  context.window = context;
  vm.createContext(context);
  for (const relativePath of ['js/tarot-minor-meanings.js', 'js/data.js']) {
    const file = path.join(MINI_ROOT, relativePath);
    vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
  }
  return JSON.parse(JSON.stringify(context.DATA.CARDS));
}

function flatten(meanings) {
  return SUITS.flatMap((suit) => meanings[suit].map((entry, rank) => ({ suit, rank, ...entry })));
}

test('client and backend share the same 56 minor-arcana meanings', () => {
  const client = loadClientMeanings();
  const backend = JSON.parse(fs.readFileSync(
    path.join(APP_ROOT, 'src', 'data', 'tarot-minor-meanings.json'),
    'utf8',
  ));

  assert.deepEqual(client, backend);
  assert.deepEqual(Object.keys(client), SUITS);
  for (const suit of SUITS) assert.equal(client[suit].length, 14, `${suit} must contain 14 ranks`);

  const cards = flatten(client);
  assert.equal(cards.length, 56);
  for (const card of cards) {
    for (const field of REQUIRED_FIELDS) {
      assert.equal(typeof card[field], 'string', `${card.suit}/${card.rank} ${field} must be a string`);
      assert.ok(card[field].trim().length >= 8, `${card.suit}/${card.rank} ${field} is too short`);
    }
  }

  const signatures = cards.map(({ upright, advice, mood }) => `${upright}\n${advice}\n${mood}`);
  assert.equal(new Set(signatures).size, 56, 'rank-only templates still duplicate cards across suits');
});

test('Seven of Pentacles and Seven of Wands keep distinct conventional themes', () => {
  const meanings = loadClientMeanings();
  const sevenOfWands = meanings.wands[6];
  const sevenOfPentacles = meanings.pentacles[6];

  assert.match(`${sevenOfWands.upright} ${sevenOfWands.advice}`, /позици|границ|стойк|защит/i);
  assert.match(`${sevenOfPentacles.upright} ${sevenOfPentacles.advice}`, /терпен|вложен|результат|рост/i);
  assert.doesNotMatch(`${sevenOfPentacles.upright} ${sevenOfPentacles.advice}`, /ты прав|не сдавай позиции/i);
});

test('expanded daily reading agrees with the canonical card meaning', () => {
  const cards = loadDailyCards();
  const sevenOfPentacles = cards.find((card) => card.name === 'Семёрка Пентаклей');

  assert.ok(sevenOfPentacles, 'Seven of Pentacles must exist in the daily deck');
  assert.match(sevenOfPentacles.reading, /терпен|вложен|результат|рост/i);
  assert.doesNotMatch(sevenOfPentacles.reading, /смелост|защит[а-яё ]*границ|держишь удар/i);
});

test('daily card and full deck consume the canonical browser meanings', () => {
  const dailySource = fs.readFileSync(path.join(MINI_ROOT, 'js', 'data.js'), 'utf8');
  const deckSource = fs.readFileSync(path.join(MINI_ROOT, 'js', 'arc-tarot-minor.js'), 'utf8');
  const html = fs.readFileSync(path.join(MINI_ROOT, 'index.html'), 'utf8');

  assert.match(dailySource, /TAROT_MINOR_MEANINGS/);
  assert.match(deckSource, /TAROT_MINOR_MEANINGS/);
  assert.match(html, /js\/tarot-minor-meanings\.js/);
});
