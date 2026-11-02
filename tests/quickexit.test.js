// Unit tests for the quick-exit behavior. Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const qe = require('../web/js/quickexit.js');

test('Escape key triggers quick exit', () => {
  assert.equal(qe.isQuickExitKey({ key: 'Escape' }), true);
});

test('legacy "Esc" key value also triggers quick exit', () => {
  assert.equal(qe.isQuickExitKey({ key: 'Esc' }), true);
});

test('other keys do not trigger quick exit', () => {
  assert.equal(qe.isQuickExitKey({ key: 'Enter' }), false);
  assert.equal(qe.isQuickExitKey({ key: 'a' }), false);
  assert.equal(qe.isQuickExitKey(undefined), false);
});

test('quickExit replaces the current page (not push) with the exit URL', () => {
  const calls = [];
  const fakeLocation = {
    replace: (url) => calls.push(['replace', url]),
    assign: (url) => calls.push(['assign', url]),
  };
  qe.quickExit(fakeLocation);
  assert.deepEqual(calls, [['replace', qe.EXIT_URL]]);
});

test('exit URL is an https address', () => {
  assert.match(qe.EXIT_URL, /^https:\/\//);
});
