// Unit tests for web/js/steps.js (FHC-4 / FR-04): step navigation, screen model, sources, safety.
// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const steps = require('../web/js/steps.js');

const root = path.join(__dirname, '..');
const js = fs.readFileSync(path.join(root, 'web', 'js', 'steps.js'), 'utf8');

function sampleData() {
  const stepsList = [];
  for (let i = 1; i <= 6; i++) {
    stepsList.push({
      id: i,
      title: `Title ${i}`,
      lines: [
        { text: `Fact ${i}.`, claims: ['X-1'] },
        { text: 'Options, not orders.', claims: [] },
        { text: 'Call RAINN at 800-656-4673.', claims: ['HOTLINE-RAINN-001'] },
      ],
    });
  }
  return {
    steps: stepsList,
    minors: { title: 'If you were under 18', lines: [{ text: 'Minor fact.', claims: ['X-2'] }, { text: 'Call RAINN at 800-656-4673.', claims: ['HOTLINE-RAINN-001'] }] },
    claims: {
      'X-1': { host: 'example.gov', date_checked: '2026-11-02' },
      'X-2': { host: 'example.gov', date_checked: '2026-11-03' },
      'HOTLINE-RAINN-001': { host: 'rainn.org', date_checked: '2026-11-02' },
    },
  };
}

// ---- clampIndex ----

test('clampIndex keeps an index inside the screen list', () => {
  assert.equal(steps.clampIndex(3, 6), 3);
  assert.equal(steps.clampIndex(-1, 6), 0);
  assert.equal(steps.clampIndex(99, 6), 5);
});

test('clampIndex handles an empty list, NaN, non-numbers and fractions', () => {
  assert.equal(steps.clampIndex(0, 0), 0);
  assert.equal(steps.clampIndex(4, 0), 0);
  assert.equal(steps.clampIndex(NaN, 6), 0);
  assert.equal(steps.clampIndex(undefined, 6), 0);
  assert.equal(steps.clampIndex(null, 6), 0);
  assert.equal(steps.clampIndex(Infinity, 6), 5);
  assert.equal(steps.clampIndex(2.9, 6), 2);
});

// ---- move ----

test('move steps forward and back and stops at both ends', () => {
  assert.equal(steps.move(2, 1, 6), 3);
  assert.equal(steps.move(2, -1, 6), 1);
  assert.equal(steps.move(0, -1, 6), 0);
  assert.equal(steps.move(5, 1, 6), 5);
});

test('move on an empty list stays at 0', () => {
  assert.equal(steps.move(0, 1, 0), 0);
  assert.equal(steps.move(0, -1, 0), 0);
});

// ---- buildScreens ----

test('buildScreens returns one minors screen first, then six step screens', () => {
  const screens = steps.buildScreens(sampleData());
  assert.equal(screens.length, 7);
  assert.equal(screens.filter((s) => s.kind === 'step').length, 6);
  assert.equal(screens[0].kind, 'minors');
  assert.equal(screens[0].title, 'If you were under 18');
});

test('buildScreens has no advocate screen, even if the data still has one', () => {
  const data = sampleData();
  data.advocate = { title: 'Advocates and attorneys', lines: [{ text: 'Old page.', claims: [] }] };
  const screens = steps.buildScreens(data);
  assert.equal(screens.some((s) => s.kind === 'advocate'), false);
});

test('buildScreens keeps the step order and titles', () => {
  const screens = steps.buildScreens(sampleData());
  assert.deepEqual(screens.slice(1, 7).map((s) => s.title), ['Title 1', 'Title 2', 'Title 3', 'Title 4', 'Title 5', 'Title 6']);
});

test('buildScreens returns [] for missing or malformed data', () => {
  assert.deepEqual(steps.buildScreens(null), []);
  assert.deepEqual(steps.buildScreens(undefined), []);
  assert.deepEqual(steps.buildScreens('nope'), []);
  assert.deepEqual(steps.buildScreens({}), []);
  assert.deepEqual(steps.buildScreens({ steps: 'not a list' }), []);
});

test('buildScreens skips malformed step entries instead of crashing', () => {
  const data = sampleData();
  data.steps.splice(2, 0, null, 'junk', 42);
  const screens = steps.buildScreens(data);
  assert.equal(screens.filter((s) => s.kind === 'step').length, 6);
});

test('buildScreens tolerates a step with no sentences or a non-list sentences field', () => {
  const data = sampleData();
  data.steps[0].lines = undefined;
  data.steps[1].lines = 'oops';
  const screens = steps.buildScreens(data);
  assert.deepEqual(screens[1].lines, []);
  assert.deepEqual(screens[2].lines, []);
});

test('buildScreens skips lines with missing or non-string text', () => {
  const data = sampleData();
  data.steps[0].lines = [{ claims: [] }, { text: 42, claims: [] }, { text: 'Kept.', claims: [] }];
  const screens = steps.buildScreens(data);
  assert.deepEqual(screens[1].lines.map((l) => l.text), ['Kept.']);
});

test('buildScreens works with a missing minors path', () => {
  const data = sampleData();
  delete data.minors;
  const screens = steps.buildScreens(data);
  assert.equal(screens.length, 6);
  assert.ok(screens.every((s) => s.kind === 'step'));
});

test('buildScreens gives each screen the sources for its own claims only', () => {
  const screens = steps.buildScreens(sampleData());
  const ids = screens[1].sources.map((s) => s.id);
  assert.deepEqual(ids.sort(), ['HOTLINE-RAINN-001', 'X-1']);
  const x1 = screens[1].sources.find((s) => s.id === 'X-1');
  assert.deepEqual(x1, { id: 'X-1', host: 'example.gov', checked: '2026-11-02' });
});

test('buildScreens ignores a claim that is missing from the claims map', () => {
  const data = sampleData();
  data.claims = {};
  const screens = steps.buildScreens(data);
  assert.deepEqual(screens[1].sources, []);
});

test('buildScreens does not list a source twice for a repeated claim', () => {
  const data = sampleData();
  data.steps[0].lines.push({ text: 'Again.', claims: ['X-1'] });
  const screens = steps.buildScreens(data);
  assert.equal(screens[1].sources.filter((s) => s.id === 'X-1').length, 1);
});

test('buildScreens rejects a source host that is not a plain host name', () => {
  for (const bad of ['javascript:alert(1)', 'https://example.gov', 'example', '', null, 42, 'a b.gov', '../x.gov']) {
    const data = sampleData();
    data.claims['X-1'].host = bad;
    const screens = steps.buildScreens(data);
    assert.equal(screens[1].sources.find((s) => s.id === 'X-1').host, '', String(bad));
  }
});

test('buildScreens keeps a plain host name, including subdomains', () => {
  const data = sampleData();
  data.claims['X-1'].host = 'hotlines.rainn.org';
  const screens = steps.buildScreens(data);
  assert.equal(screens[1].sources.find((s) => s.id === 'X-1').host, 'hotlines.rainn.org');
});

test('a source with no host still shows its claim ID', () => {
  const data = sampleData();
  data.claims['X-1'].host = '';
  const screens = steps.buildScreens(data);
  const src = screens[1].sources.find((s) => s.id === 'X-1');
  assert.equal(src.host, '');
});

// ---- progressLabel ----

test('progressLabel counts only the six steps', () => {
  const screens = steps.buildScreens(sampleData());
  assert.equal(steps.progressLabel(screens, 0), '');
  assert.equal(steps.progressLabel(screens, 1), 'Step 1 of 6');
  assert.equal(steps.progressLabel(screens, 6), 'Step 6 of 6');
});

test('progressLabel is empty when there is nothing to show', () => {
  assert.equal(steps.progressLabel([], 0), '');
  assert.equal(steps.progressLabel(steps.buildScreens(sampleData()), 9), '');
  assert.equal(steps.progressLabel(steps.buildScreens(sampleData()), -1), '');
});

// ---- safety of the browser code ----

test('steps.js uses no storage, cookies, network or geolocation', () => {
  for (const banned of [/localStorage/, /sessionStorage/, /document\.cookie/, /indexedDB/, /fetch\(/, /XMLHttpRequest/, /navigator\.geolocation/]) {
    assert.doesNotMatch(js, banned);
  }
});

test('steps.js writes text with textContent, never innerHTML', () => {
  assert.doesNotMatch(js, /innerHTML/);
  assert.doesNotMatch(js, /insertAdjacentHTML/);
  assert.doesNotMatch(js, /document\.write/);
});

test('steps.js has no eval-like code', () => {
  assert.doesNotMatch(js, /\beval\(/);
  assert.doesNotMatch(js, /new Function\(/);
});

// ---- real generated data ----

test('the generated web/data/steps.js loads and matches the screen model', () => {
  const file = path.join(root, 'web', 'data', 'steps.js');
  assert.ok(fs.existsSync(file), 'web/data/steps.js missing: run python src/build_site.py');
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);
  assert.ok(sandbox.FHCSteps, 'FHCSteps not set');
  const screens = steps.buildScreens(sandbox.FHCSteps);
  assert.equal(screens.filter((s) => s.kind === 'step').length, 6);
});

test('every line in the generated data is either fixed wording or uses only shown claims', () => {
  const file = path.join(root, 'web', 'data', 'steps.js');
  assert.ok(fs.existsSync(file), 'web/data/steps.js missing: run python src/build_site.py');
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);
  const data = sandbox.FHCSteps;
  const screens = steps.buildScreens(data);
  for (const screen of screens) {
    for (const line of screen.lines) {
      if (line.pending) continue; // pending (Confirm) claims are not listed as sources
      for (const id of line.claims) {
        assert.ok(data.claims[id], `claim ${id} used but not listed`);
      }
    }
  }
});
