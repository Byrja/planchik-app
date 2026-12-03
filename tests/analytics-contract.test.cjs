'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', 'js');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const arc = fs.readFileSync(path.join(ROOT, 'arc-app.js'), 'utf8');
const auth = fs.readFileSync(path.join(ROOT, 'api-auth.js'), 'utf8');

test('analytics transport authenticates Telegram sessions', () => {
  assert.match(auth, /headers\.set\('Authorization', `tma \$\{initData\}`\)/);
  assert.match(auth, /initDataUnsafe\.start_param/);
  assert.match(auth, /tgWebAppStartParam/);
});

test('core reading funnel has started, completed, and failed outcomes', () => {
  const source = app + '\n' + arc;
  assert.match(source, /'reading\.started'/);
  assert.match(source, /'reading\.completed'/);
  assert.match(source, /'reading\.failed'/);
  assert.match(source, /feature: 'tarot'/);
  assert.match(source, /feature: 'tarot_ai'/);
  assert.match(source, /feature: 'chart_ai'/);
  assert.match(source, /feature: 'dreambook'/);
});

test('share funnel distinguishes dispatch from confirmed completion', () => {
  const source = app + '\n' + arc;
  assert.match(source, /'share\.started'/);
  assert.match(source, /'share\.dispatched'/);
  assert.match(source, /'share\.completed'/);
  assert.match(source, /'share\.failed'/);
});

test('semantic analytics calls do not include private reading text', () => {
  const calls = [...(app + '\n' + arc).matchAll(/(?:trackUi|trackArc)\([\s\S]{0,400}?\);/g)]
    .map((match) => match[0])
    .filter((call) => /(?:reading|share)\./.test(call));
  assert.ok(calls.length >= 12, `expected semantic calls, found ${calls.length}`);
  for (const call of calls) {
    assert.doesNotMatch(call, /\b(?:question|dream|interpretation|text|mood)\s*:/,
      `private reading field leaked into analytics call: ${call}`);
  }
});
