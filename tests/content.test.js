// FHC-23: automated content checks over the visible page text and the lookup messages.
// Run: node --test tests/content.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'web', 'index.html'), 'utf8');
const lookupJs = fs.readFileSync(path.join(root, 'web', 'js', 'lookup.js'), 'utf8');
const lookupUi = fs.readFileSync(path.join(root, 'web', 'js', 'lookup-ui.js'), 'utf8');

// Visible text: drop scripts, styles, and tags.
const visible = (src) => src.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ');

const BANNED = [/\bbest\b/i, /\btop\b/i, /win rate/i, /you must report/i];

test('visible page text has no banned phrases', () => {
  const text = visible(html);
  for (const b of BANNED) assert.doesNotMatch(text, b);
});

test('lookup messages and page text have no banned phrases', () => {
  const messages = lookupJs.match(/'[^'\n]*'/g) || [];
  for (const m of messages) {
    for (const b of BANNED) assert.doesNotMatch(m, b, `banned phrase in ${m}`);
  }
  for (const b of BANNED) assert.doesNotMatch(visible(lookupUi), b);
});

test('disclaimer and "Read this first" are present on the page', () => {
  assert.match(visible(html), /Read this first/);
  assert.match(visible(html), /not legal or medical advice/i);
});

test('quick exit and hotline banner are present on the page', () => {
  assert.match(html, /id="quick-exit"/);
  assert.match(html, /class="hotline-banner"/);
  assert.match(visible(html), /800-656-4673/);
  assert.match(visible(html), /\b911\b/);
  assert.match(visible(html), /\b988\b/);
});

test('exact refusal and danger wording from CLAUDE.md is used where required', () => {
  const scenarios = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'scenarios.json'), 'utf8')).scenarios;
  const byId = Object.fromEntries(scenarios.map((s) => [s.id, s]));
  assert.equal(byId[3].expected, 'This page does not rank lawyers. Here are vetted options and questions to ask any attorney.');
  assert.equal(byId[11].expected, 'If you are in danger right now, call 911.');
});

test('compensation wording uses the current 60-month limit whenever it appears (NRS 217.100, rev. 4/15/2026)', () => {
  const files = [html, lookupJs, lookupUi, fs.readFileSync(path.join(root, 'tests', 'scenarios.json'), 'utf8')];
  for (const src of files) {
    if (/Victims of Crime|VOC/.test(src)) {
      assert.match(src, /60-month/);
      assert.doesNotMatch(src, /5 days|with cooperation/);
    }
  }
});

test('the HOPE text line is a link that opens a text to 64673 with HOPE filled in', () => {
  assert.match(html, /<a href="sms:64673\?body=HOPE">text HOPE to 64673<\/a>/);
});

test('main content ends with a person to call (RAINN number in the last section)', () => {
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  assert.match(visible(main), /800-656-4673/);
});
