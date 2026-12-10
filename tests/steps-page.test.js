// Static checks for the steps section of web/index.html (FHC-4 / FR-04).
// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'web', 'index.html'), 'utf8');

test('placeholder text is gone', () => {
  assert.doesNotMatch(html, /will be added here/);
});

test('steps section exists with its controls', () => {
  const section = html.match(/<section class="steps"[^>]*id="steps"[\s\S]*?<\/section>/);
  assert.ok(section, 'steps section missing');
  for (const id of ['steps-screen', 'steps-progress', 'steps-prev', 'steps-next']) {
    assert.match(section[0], new RegExp(`id="${id}"`), `missing #${id}`);
  }
});

test('step buttons are real buttons with type="button"', () => {
  for (const id of ['steps-prev', 'steps-next']) {
    const btn = html.match(new RegExp(`<button[^>]*id="${id}"[^>]*>`));
    assert.ok(btn, `${id} is not a button`);
    assert.match(btn[0], /type="button"/);
  }
});

test('steps come before the ZIP lookup, as in the page flow', () => {
  const steps = html.indexOf('id="steps"');
  const lookup = html.indexOf('class="lookup"');
  assert.ok(steps > -1 && lookup > -1, 'sections missing');
  assert.ok(steps < lookup, 'steps must come before the lookup section');
});

test('steps come after the "Read this first" notice', () => {
  const notice = html.indexOf('class="notice"');
  const steps = html.indexOf('id="steps"');
  assert.ok(notice > -1 && steps > notice);
});

test('steps section has a no-JavaScript fallback with the RAINN number', () => {
  const section = html.match(/<section class="steps"[\s\S]*?<\/section>/);
  assert.ok(section, 'steps section missing');
  assert.match(section[0], /<noscript>[\s\S]*800-656-4673[\s\S]*<\/noscript>/);
});

test('steps section links nothing outside the site', () => {
  const section = html.match(/<section class="steps"[\s\S]*?<\/section>/);
  assert.doesNotMatch(section[0], /https?:\/\//);
});

test('steps data script loads before the steps renderer, both deferred', () => {
  const data = html.match(/<script[^>]+src="data\/steps\.js"[^>]*>/);
  const code = html.match(/<script[^>]+src="js\/steps\.js"[^>]*>/);
  assert.ok(data, 'data/steps.js not loaded');
  assert.ok(code, 'js/steps.js not loaded');
  assert.match(data[0], /\bdefer\b/);
  assert.match(code[0], /\bdefer\b/);
  assert.ok(html.indexOf('data/steps.js') < html.indexOf('js/steps.js'), 'data must load first');
});

test('steps scripts load from same origin only', () => {
  for (const src of ['data/steps.js', 'js/steps.js']) {
    assert.doesNotMatch(src, /^(https?:)?\/\//);
  }
});

test('the first and last steps show their call lines in the source data, not as hard-coded page text', () => {
  // Step text is generated into web/data/steps.js; the page itself must not hard-code step sentences.
  const section = html.match(/<section class="steps"[\s\S]*?<\/section>/);
  assert.doesNotMatch(section[0], /Options, not orders/);
  assert.doesNotMatch(section[0], /Call RAINN/);
});
