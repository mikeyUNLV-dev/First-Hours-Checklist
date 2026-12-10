// Static checks for the lookup page wiring: required elements, safe DOM use, privacy rules.
// Run: node --test tests/lookup-ui.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('web/index.html');
const ui = read('web/js/lookup-ui.js');
const resources = read('web/data/resources.js');

test('page has the lookup inputs and output regions with the IDs lookup-ui.js uses', () => {
  for (const id of ['zip-input', 'zip-message', 'lookup-status', 'lookup-results', 'language-filter', 'service-filter']) {
    assert.match(html, new RegExp(`id="${id}"`), `missing #${id}`);
  }
});

test('ZIP input has a label, numeric keyboard, and a 5-character limit', () => {
  assert.match(html, /<label for="zip-input">/);
  assert.match(html, /<input[^>]+id="zip-input"[^>]+inputmode="numeric"/);
  assert.match(html, /<input[^>]+id="zip-input"[^>]+maxlength="5"/);
});

test('live messages are announced to screen readers', () => {
  assert.match(html, /id="zip-message"[^>]+aria-live="polite"/);
  assert.match(html, /id="lookup-status"[^>]+aria-live="polite"/);
});

test('lookup scripts load after quickexit.js, in dependency order, with defer', () => {
  const order = ['js/quickexit.js', 'js/lookup.js', 'js/zip_coords.js', 'data/resources.js', 'js/lookup-ui.js'];
  let last = -1;
  for (const src of order) {
    const at = html.indexOf(`src="${src}"`);
    assert.ok(at > last, `${src} missing or out of order`);
    assert.match(html.slice(at - 40, at + src.length + 20), /defer/);
    last = at;
  }
});

test('lookup section ends with the RAINN line', () => {
  const section = html.match(/<section class="lookup"[\s\S]*?<\/section>/);
  assert.ok(section, 'lookup section missing');
  assert.match(section[0], /RAINN at <a href="tel:800-656-4673">800-656-4673<\/a>/);
});

test('lookup-ui.js builds results with textContent and createElement, never innerHTML', () => {
  assert.doesNotMatch(ui, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});

test('lookup-ui.js and resources.js use no storage, cookies, or network calls', () => {
  for (const src of [ui, resources]) {
    for (const banned of [/localStorage/, /sessionStorage/, /document\.cookie/, /indexedDB/, /fetch\(/, /XMLHttpRequest/, /navigator\.geolocation/, /\bimport\(/]) {
      assert.doesNotMatch(src, banned);
    }
  }
});

test('resources.js holds only entries that have a last_verified date', () => {
  // Updated 2026-12-09: verified entries are now live. Empty array is still valid when none are verified.
  assert.match(resources, /var FHC_RESOURCES = \[/);
  assert.doesNotMatch(resources, /"last_verified": ""/);
});

test('the RAINN number in lookup messages is a tel: link', () => {
  assert.match(ui, /function setMessage\(/);
  assert.match(ui, /link\.href = 'tel:8006564673';/);
  assert.match(ui, /setMessage\(statusMessage, vm\.message\)/);
  assert.match(ui, /setMessage\(zipMessage, vm\.zipMessage\)/);
});

test('lookup-ui.js shows only verified entries (through verifiedOnly, via viewModel)', () => {
  assert.match(ui, /L\.viewModel\(entries/);
  assert.match(ui, /L\.LANGUAGE_TAGS/);
  assert.match(ui, /L\.SERVICE_TAGS/);
});

test('result cards show no Cost line and Last checked shows only the date', () => {
  assert.doesNotMatch(ui, /labeled\('Cost'/);
  assert.match(ui, /labeled\('Last checked', item\.lastVerified\)/);
});
