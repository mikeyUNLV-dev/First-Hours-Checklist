// Static checks for the homepage: required elements, hardening, privacy rules.
// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'web', 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'web', 'js', 'quickexit.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'web', 'css', 'style.css'), 'utf8');

test('page has a CSP meta tag that allows only same-origin content', () => {
  const csp = html.match(/<meta[^>]+http-equiv="Content-Security-Policy"[^>]+content="([^"]+)"/i);
  assert.ok(csp, 'CSP meta tag missing');
  assert.match(csp[1], /default-src 'self'/);
});

test('page sets a no-referrer policy', () => {
  assert.match(html, /<meta[^>]+name="referrer"[^>]+content="no-referrer"/i);
});

test('no inline scripts or inline style blocks (CSP-safe)', () => {
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html, /<style[\s>]/i);
});

test('no third-party requests: script, stylesheet and media sources are same-origin', () => {
  // Outbound <a> links are allowed (checked separately); resource loads are not.
  const loads = [...html.matchAll(/<(?:script|link|img|iframe)\b[^>]*?\b(?:src|href)="([^"]+)"/gi)].map((m) => m[1]);
  for (const ref of loads) {
    assert.doesNotMatch(ref, /^(https?:)?\/\//i, `third-party resource load: ${ref}`);
  }
});

test('outbound links use rel="noopener noreferrer"', () => {
  const anchors = [...html.matchAll(/<a\b[^>]*>/gi)].map((m) => m[0]);
  for (const a of anchors) {
    if (/href="https?:\/\//i.test(a)) {
      assert.match(a, /rel="[^"]*noopener[^"]*noreferrer[^"]*"/, `missing rel on ${a}`);
    }
  }
});

test('quick-exit button exists and states it does not clear history', () => {
  assert.match(html, /<button[^>]+id="quick-exit"[^>]*>[\s\S]*?Quick exit[\s\S]*?<\/button>/);
  assert.match(html, /does not clear your browser history/i);
});

test('quick-exit button appears before the main content', () => {
  const btn = html.indexOf('id="quick-exit"');
  const main = html.indexOf('<main');
  assert.ok(btn > -1 && main > -1 && btn < main, 'quick exit must come first in the page');
});

test('hotline banner lists RAINN, 911 and 988', () => {
  const banner = html.match(/<aside[^>]+class="hotline-banner"[\s\S]*?<\/aside>/);
  assert.ok(banner, 'hotline banner missing');
  assert.match(banner[0], /800-656-4673/);
  assert.match(banner[0], /rainn\.org/);
  assert.match(banner[0], /911/);
  assert.match(banner[0], /988/);
});

test('danger line uses the exact approved wording', () => {
  assert.match(html, /If you are in danger right now, call 911\./);
});

test('"Read this first" notice is present and framed as information, not advice', () => {
  assert.match(html, /Read this first/);
  assert.match(html, /not legal or medical advice/i);
});

test('screen ends with a person to call', () => {
  const mainEnd = html.lastIndexOf('</main>');
  const tail = html.slice(mainEnd);
  assert.match(tail, /800-656-4673/);
});

test('visible text contains no banned phrases', () => {
  // Strip tags and attributes so class names like "top-bar" are not flagged.
  const visible = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ');
  for (const phrase of [/\bbest\b/i, /\btop\b/i, /win rate/i, /you must report/i]) {
    assert.doesNotMatch(visible, phrase);
  }
});

test('script is loaded with defer and from same origin', () => {
  assert.match(html, /<script[^>]+src="js\/quickexit\.js"[^>]+defer|<script[^>]+defer[^>]+src="js\/quickexit\.js"/);
});

test('stylesheet is loaded from same origin', () => {
  assert.match(html, /<link[^>]+rel="stylesheet"[^>]+href="css\/style\.css"|<link[^>]+href="css\/style\.css"[^>]+rel="stylesheet"/);
});

test('quickexit.js uses no storage, cookies, or network calls', () => {
  for (const banned of [/localStorage/, /sessionStorage/, /document\.cookie/, /indexedDB/, /fetch\(/, /XMLHttpRequest/, /navigator\.geolocation/]) {
    assert.doesNotMatch(js, banned);
  }
});

test('stylesheet loads no external resources', () => {
  assert.doesNotMatch(css, /@import/);
  assert.doesNotMatch(css, /url\(\s*['"]?https?:/);
});
