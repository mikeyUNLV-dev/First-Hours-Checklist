// Unit tests for lookup.js: ZIP, language, and service filters; free and low-cost first.
// Run: node --test tests/lookup.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const lookup = require('../web/js/lookup.js');

const ENTRIES = [
  { name: 'Beta Clinic', type: 'clinic', zip: '89101', cost: 'Free',
    languages: ['English', 'Spanish'], offers: ['exam', 'advocacy'] },
  { name: 'Alpha Center', type: 'advocacy', zip: '89102', cost: 'Sliding scale',
    languages: ['English'], offers: ['advocacy'] },
  { name: 'Zeta Hospital', type: 'hospital', zip: '89109', cost: '$250 per visit',
    languages: ['English'], offers: ['exam'] },
  { name: 'Gamma Law', type: 'attorney', zip: '89104', cost: '$300 per hour',
    languages: ['English'], offers: ['legal'] },
  { name: 'Delta Law', type: 'attorney', zip: '89105', cost: '$200 per hour',
    languages: ['English', 'Spanish'], offers: ['legal'] },
];

const COORDS = {
  '89101': { lat: 36.1699, lon: -115.1398 },
  '89102': { lat: 36.1660, lon: -115.1500 },
  '89109': { lat: 36.1200, lon: -115.1700 },
  '89104': { lat: 36.1500, lon: -115.1100 },
  '89105': { lat: 36.2500, lon: -115.2000 },
};

test('normalizeZip accepts a 5-digit ZIP and trims spaces', () => {
  assert.equal(lookup.normalizeZip('89101'), '89101');
  assert.equal(lookup.normalizeZip(' 89101 '), '89101');
});

test('normalizeZip rejects anything that is not 5 digits', () => {
  assert.equal(lookup.normalizeZip('8910'), null);
  assert.equal(lookup.normalizeZip('891011'), null);
  assert.equal(lookup.normalizeZip('abcde'), null);
  assert.equal(lookup.normalizeZip(''), null);
  assert.equal(lookup.normalizeZip(undefined), null);
});

test('normalizeZip requires a first digit of 8 (Nevada ZIPs)', () => {
  assert.equal(lookup.normalizeZip('90210'), null);
  assert.equal(lookup.normalizeZip('12345'), null);
  assert.equal(lookup.normalizeZip('89101'), '89101');
});

test('lookupStatus: a non-Nevada or malformed ZIP is invalid_zip with a clear message', () => {
  for (const bad of ['90210', '8910', 'abcde']) {
    const r = lookup.lookupStatus(ENTRIES, { zip: bad }, COORDS);
    assert.equal(r.status, 'invalid_zip', bad);
    assert.deepEqual(r.results, []);
    assert.match(r.message, /5-digit Nevada ZIP code/);
  }
});

test('checkZipPrefix: each typed digit must still allow a Nevada ZIP', () => {
  const ok = ['', '8', '88', '889', '89', '890', '898', '8988', '89883', '88901'];
  const bad = ['9', '1', '887', '899', '88900', '89884', '90210', '8a', '89a'];
  for (const p of ok) {
    assert.equal(lookup.checkZipPrefix(p).valid, true, `should be valid: "${p}"`);
  }
  for (const p of bad) {
    assert.equal(lookup.checkZipPrefix(p).valid, false, `should be invalid: "${p}"`);
  }
});

test('checkZipPrefix: valid input has no message; invalid input has a clear one', () => {
  assert.equal(lookup.checkZipPrefix('891').message, '');
  const r = lookup.checkZipPrefix('887');
  assert.match(r.message, /doesn't match a Nevada ZIP code/);
  assert.match(r.message, /digits you typed/);
});

test('lookupStatus: an empty ZIP field means no ZIP was entered, not an error', () => {
  assert.equal(lookup.lookupStatus(ENTRIES, { zip: '' }, COORDS).status, 'ok');
});

test('lookupStatus: a valid ZIP with no map location is zip_not_in_table, still shows nearby matches, and gives the hotline', () => {
  const extra = [...ENTRIES, { name: 'Local Aid', type: 'advocacy', zip: '89070',
    cost: 'Free', languages: ['English'], offers: ['advocacy'] }];
  const r = lookup.lookupStatus(extra, { zip: '89070' }, COORDS);
  assert.equal(r.status, 'zip_not_in_table');
  assert.ok(r.results.some(e => e.name === 'Local Aid'));
  assert.match(r.message, /89070/);
  assert.match(r.message, /approximate/);
  assert.match(r.message, /800-656-4673/);
});

test('lookupStatus: zip_not_in_table still gives the hotline and nearby results (not an empty list)', () => {
  const r = lookup.lookupStatus(ENTRIES, { zip: '89070' }, COORDS);
  assert.equal(r.status, 'zip_not_in_table');
  assert.ok(r.results.length > 0);
  assert.match(r.message, /800-656-4673/);
});

test('statewide entries appear on every ZIP search, last in the list', () => {
  const state = [...ENTRIES, { name: 'State Line', type: 'hotline', zip: '89507', statewide: true,
    cost: 'Free', languages: ['English'], offers: ['crisis'] }];
  const out = lookup.search(state, { zip: '89101' }, COORDS);
  assert.equal(out[out.length - 1].name, 'State Line');
  const far = lookup.search(state, { zip: '89101', radiusMiles: 1 }, COORDS);
  assert.ok(far.some(e => e.name === 'State Line'));
});

test('statewide entries are not removed by a language filter for another entry', () => {
  const state = [...ENTRIES, { name: 'State Line', type: 'hotline', zip: '89507', statewide: true,
    cost: 'Free', languages: ['English'], offers: ['crisis'] }];
  const out = lookup.search(state, { zip: '89101', language: 'English' }, COORDS);
  assert.ok(out.some(e => e.name === 'State Line'));
});

test('lookupStatus: a mapped ZIP with no listings in range is no_results and gives the hotline', () => {
  const r = lookup.lookupStatus(ENTRIES, { zip: '89101', radiusMiles: 1, service: 'legal' }, COORDS);
  assert.equal(r.status, 'no_results');
  assert.deepEqual(r.results, []);
  assert.match(r.message, /within 1 miles/);
  assert.match(r.message, /800-656-4673/);
});

test('lookupStatus: a mapped ZIP with listings is ok and carries no message', () => {
  const r = lookup.lookupStatus(ENTRIES, { zip: '89101' }, COORDS);
  assert.equal(r.status, 'ok');
  assert.equal(r.message, '');
  assert.ok(r.results.length > 0);
});

test('lookupStatus: no ZIP entered is ok, and filters alone can return no_results', () => {
  assert.equal(lookup.lookupStatus(ENTRIES, { language: 'Spanish' }, COORDS).status, 'ok');
  const none = lookup.lookupStatus(ENTRIES, { language: 'Klingon' }, COORDS);
  assert.equal(none.status, 'no_results');
  assert.match(none.message, /800-656-4673/);
});

test('verifiedOnly keeps only entries with a last_verified date', () => {
  const mixed = [
    { name: 'A', zip: '89101', last_verified: '2026-10-01' },
    { name: 'B', zip: '89101', last_verified: '' },
    { name: 'C', zip: '89101' },
  ];
  assert.deepEqual(lookup.verifiedOnly(mixed).map(e => e.name), ['A']);
});

test('summarize returns display fields and a tel: link from the phone number', () => {
  const s = lookup.summarize({ name: 'Beta', type: 'clinic', phone: '800-656-4673', address: '1 Main',
    hours: 'Mon 9-5', cost: 'Free', languages: ['English', 'Spanish'], offers: ['exam'] });
  assert.equal(s.name, 'Beta');
  assert.equal(s.phone, '800-656-4673');
  assert.equal(s.phoneHref, 'tel:8006564673');
  assert.equal(s.languages, 'English, Spanish');
  assert.equal(s.offers, 'exam');
});

test('summarize gives an empty tel: link when there is no phone', () => {
  assert.equal(lookup.summarize({ name: 'X' }).phoneHref, '');
});

test('viewModel: a partial ZIP is incomplete with no search and no message', () => {
  const vm = lookup.viewModel(ENTRIES, { zip: '891' }, COORDS);
  assert.equal(vm.status, 'incomplete');
  assert.equal(vm.zipMessage, '');
  assert.deepEqual(vm.items, []);
});

test('viewModel: a digit that cannot start a Nevada ZIP sets zipMessage immediately', () => {
  const vm = lookup.viewModel(ENTRIES, { zip: '887' }, COORDS);
  assert.equal(vm.status, 'invalid_zip');
  assert.match(vm.zipMessage, /doesn't match a Nevada ZIP code/);
  assert.deepEqual(vm.items, []);
});

test('viewModel: a complete ZIP searches verified entries only', () => {
  const data = [
    { name: 'Verified Aid', zip: '89101', cost: 'Free', offers: ['advocacy'], languages: ['English'],
      phone: '800-656-4673', last_verified: '2026-10-01' },
    { name: 'Unverified Aid', zip: '89101', cost: 'Free', offers: ['advocacy'], languages: ['English'],
      phone: '702-555-0100', last_verified: '' },
  ];
  const vm = lookup.viewModel(data, { zip: '89101' }, COORDS);
  assert.equal(vm.status, 'ok');
  assert.deepEqual(vm.items.map(i => i.name), ['Verified Aid']);
});

test('viewModel: with no verified entries, a complete ZIP is no_results with the hotline', () => {
  const vm = lookup.viewModel([], { zip: '89101' }, COORDS);
  assert.equal(vm.status, 'no_results');
  assert.match(vm.message, /800-656-4673/);
});

test('distanceMiles is zero for the same point', () => {
  assert.equal(lookup.distanceMiles({ lat: 36, lon: -115 }, { lat: 36, lon: -115 }), 0);
});

test('distanceMiles: one degree of latitude is about 69 miles', () => {
  const d = lookup.distanceMiles({ lat: 36, lon: -115 }, { lat: 37, lon: -115 });
  assert.ok(Math.abs(d - 69.1) < 1, `got ${d}`);
});

test('costTier: free = 0, low-cost = 1, anything else = 2', () => {
  assert.equal(lookup.costTier('Free'), 0);
  assert.equal(lookup.costTier('No cost'), 0);
  assert.equal(lookup.costTier('Sliding scale'), 1);
  assert.equal(lookup.costTier('Low cost'), 1);
  assert.equal(lookup.costTier('$250 per visit'), 2);
  assert.equal(lookup.costTier(''), 2);
  assert.equal(lookup.costTier(undefined), 2);
});

test('language filter matches case-insensitively and excludes entries without it', () => {
  const out = lookup.filterEntries(ENTRIES, { language: 'spanish' }, COORDS);
  assert.deepEqual(out.map(e => e.name).sort(), ['Beta Clinic', 'Delta Law']);
});

test('service filter matches offers case-insensitively', () => {
  const out = lookup.filterEntries(ENTRIES, { service: 'EXAM' }, COORDS);
  assert.deepEqual(out.map(e => e.name).sort(), ['Beta Clinic', 'Zeta Hospital']);
});

test('ZIP filter without coordinates matches the exact ZIP only', () => {
  const out = lookup.filterEntries(ENTRIES, { zip: '89102' }, {});
  assert.deepEqual(out.map(e => e.name), ['Alpha Center']);
});

test('ZIP filter with coordinates includes entries within the radius', () => {
  const out = lookup.filterEntries(ENTRIES, { zip: '89101', radiusMiles: 5 }, COORDS);
  const names = out.map(e => e.name);
  assert.ok(names.includes('Beta Clinic'));
  assert.ok(names.includes('Alpha Center'));
  assert.ok(!names.includes('Delta Law'), 'Delta Law is about 7 miles away');
});

test('ZIP missing from the table uses the nearest mapped ZIP for distance, so nearby entries match', () => {
  const extra = [...ENTRIES, { name: 'Local Aid', type: 'advocacy', zip: '89034',
    cost: 'Free', languages: ['English'], offers: ['advocacy'] }];
  const out = lookup.filterEntries(extra, { zip: '89034', radiusMiles: 30 }, COORDS);
  assert.ok(out.some(e => e.name === 'Local Aid'));
  assert.ok(out.some(e => e.name === 'Beta Clinic'));
});

test('invalid ZIP in a query throws', () => {
  assert.throws(() => lookup.filterEntries(ENTRIES, { zip: '123' }, COORDS), TypeError);
});

test('free help comes before low-cost, low-cost before other, attorneys last', () => {
  const out = lookup.sortEntries(ENTRIES);
  const names = out.map(e => e.name);
  assert.ok(names.indexOf('Beta Clinic') < names.indexOf('Alpha Center'));
  assert.ok(names.indexOf('Alpha Center') < names.indexOf('Zeta Hospital'));
  assert.ok(names.indexOf('Zeta Hospital') < names.indexOf('Gamma Law'));
  assert.ok(names.indexOf('Zeta Hospital') < names.indexOf('Delta Law'));
});

test('without a visitor origin, attorneys are alphabetical (no ranking)', () => {
  const out = lookup.sortEntries(ENTRIES).filter(e => e.type === 'attorney').map(e => e.name);
  assert.deepEqual(out, ['Delta Law', 'Gamma Law']);
});

test('with a visitor origin, entries in the same tier sort by distance', () => {
  const origin = COORDS['89101'];
  const out = lookup.sortEntries(ENTRIES, { origin, zipCoords: COORDS })
    .filter(e => e.type === 'attorney').map(e => e.name);
  assert.deepEqual(out, ['Gamma Law', 'Delta Law']);
});

test('search filters then sorts, and never changes the input array', () => {
  const before = JSON.stringify(ENTRIES);
  const out = lookup.search(ENTRIES, { service: 'legal' }, COORDS);
  assert.deepEqual(out.map(e => e.name), ['Delta Law', 'Gamma Law']);
  assert.equal(JSON.stringify(ENTRIES), before);
});
