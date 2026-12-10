// FHC-24: privacy checks over every shipped file in web/ (HTML, CSS, JS).
// No outside requests, cookies, or stored data. Outbound <a> links are allowed (rel checked separately).
// Run: node --test tests/privacy.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Checks web/ by default. Set FHC_SITE_DIR=build/site to check the build output instead.
const webDir = process.env.FHC_SITE_DIR
  ? path.resolve(path.join(__dirname, '..'), process.env.FHC_SITE_DIR)
  : path.join(__dirname, '..', 'web');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const files = walk(webDir).filter((f) => /\.(html|css|js)$/.test(f));
const text = (f) => fs.readFileSync(f, 'utf8');
const rel = (f) => path.relative(webDir, f).replace(/\\/g, '/');

test('web/ contains shipped files to check', () => {
  assert.ok(files.length >= 5, `found ${files.length}`);
});

test('no storage, cookies, or stored data APIs in any shipped file', () => {
  const banned = [/localStorage/, /sessionStorage/, /document\.cookie/, /indexedDB/, /caches\./, /serviceWorker/];
  for (const f of files) {
    for (const b of banned) assert.doesNotMatch(text(f), b, `${rel(f)} matches ${b}`);
  }
});

test('no network request APIs in any shipped file', () => {
  const banned = [/fetch\(/, /XMLHttpRequest/, /navigator\.sendBeacon/, /WebSocket/, /EventSource/, /importScripts/, /\bimport\(/];
  for (const f of files) {
    for (const b of banned) assert.doesNotMatch(text(f), b, `${rel(f)} matches ${b}`);
  }
});

test('no location, camera, microphone, or device APIs', () => {
  const banned = [/navigator\.geolocation/, /getUserMedia/, /DeviceOrientation/, /navigator\.permissions/];
  for (const f of files) {
    for (const b of banned) assert.doesNotMatch(text(f), b, `${rel(f)} matches ${b}`);
  }
});

test('no outside URLs in src, href (except <a> links), or CSS url()', () => {
  for (const f of files) {
    const src = text(f);
    if (f.endsWith('.css')) {
      assert.doesNotMatch(src, /url\(\s*['"]?(https?:)?\/\//i, `${rel(f)} loads an outside resource`);
      assert.doesNotMatch(src, /@import/, `${rel(f)} imports a stylesheet`);
    }
    if (f.endsWith('.html')) {
      const loads = [...src.matchAll(/<(script|link|img|iframe|embed|object|source|video|audio|form)\b[^>]*?\b(src|href|action|data)="([^"]+)"/gi)];
      for (const m of loads) {
        assert.doesNotMatch(m[3], /^(https?:)?\/\//i, `${rel(f)}: ${m[1]} loads ${m[3]}`);
      }
    }
    if (f.endsWith('.js')) {
      // The quick-exit destination is the one outside URL allowed in shipped code (a navigation target, not a request).
      // Website links in the verified resource list are outbound link targets only (CLAUDE.md: rel="noopener noreferrer").
      // The list is generated from data/clark_county_resources.json; only https:// URL strings are allowed here.
      let withoutExit = rel(f) === 'js/quickexit.js' ? src.replace(/EXIT_URL = 'https:\/\/weather\.com\/'/, '') : src;
      if (rel(f) === 'data/resources.js') withoutExit = withoutExit.replace(/"https:\/\/[^"]*"/g, '""');
      assert.doesNotMatch(withoutExit, /['"`]https?:\/\//, `${rel(f)} contains an outside URL string`);
      assert.doesNotMatch(src, /['"`]\/\/[a-z0-9.-]+\.[a-z]{2,}/i, `${rel(f)} contains a protocol-relative URL`);
    }
  }
});

test('no inline event handlers or inline script or style blocks', () => {
  for (const f of files.filter((x) => x.endsWith('.html'))) {
    const src = text(f);
    assert.doesNotMatch(src, /\son[a-z]+\s*=\s*["']/i, `${rel(f)} has an inline event handler`);
    assert.doesNotMatch(src, /<script(?![^>]*\bsrc=)[^>]*>/i, `${rel(f)} has an inline script`);
    assert.doesNotMatch(src, /<style[\s>]/i, `${rel(f)} has an inline style block`);
  }
});

test('every outbound link has rel="noopener noreferrer"', () => {
  for (const f of files.filter((x) => x.endsWith('.html'))) {
    for (const m of text(f).matchAll(/<a\b[^>]*>/gi)) {
      if (/href="https?:\/\//i.test(m[0])) {
        assert.match(m[0], /rel="[^"]*noopener[^"]*noreferrer[^"]*"/, `${rel(f)}: ${m[0]}`);
      }
    }
  }
});

test('no third-party frames, embeds, or trackers', () => {
  for (const f of files.filter((x) => x.endsWith('.html'))) {
    assert.doesNotMatch(text(f), /<(iframe|embed|object)\b/i, `${rel(f)} embeds content`);
    assert.doesNotMatch(text(f), /google-analytics|googletagmanager|gtag\(|facebook\.net|doubleclick/i, `${rel(f)} has a tracker`);
  }
});
