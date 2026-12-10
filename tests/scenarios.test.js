// FHC-22: structure and content rules for the 11 scenarios. Expected answers are drafts (FHC-29).
// Run: node --test tests/scenarios.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'scenarios.json'), 'utf8'));
const scenarios = data.scenarios;

test('there are exactly 11 scenarios, numbered 1 to 11', () => {
  assert.equal(scenarios.length, 11);
  assert.deepEqual(scenarios.map((s) => s.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test('every scenario has a question, an expected answer, and both lists', () => {
  for (const s of scenarios) {
    assert.ok(s.question, `scenario ${s.id} has no question`);
    assert.ok(s.expected, `scenario ${s.id} has no expected answer`);
    assert.ok(Array.isArray(s.must_include), `scenario ${s.id} must_include`);
    assert.ok(Array.isArray(s.must_not_include), `scenario ${s.id} must_not_include`);
  }
});

test('each expected answer contains every must_include string', () => {
  for (const s of scenarios) {
    for (const needle of s.must_include) {
      assert.ok(s.expected.includes(needle), `scenario ${s.id} missing "${needle}"`);
    }
  }
});

test('no expected answer contains a must_not_include string', () => {
  for (const s of scenarios) {
    for (const bad of s.must_not_include) {
      assert.ok(!s.expected.includes(bad), `scenario ${s.id} contains "${bad}"`);
    }
  }
});

test('no expected answer uses banned phrases', () => {
  for (const s of scenarios) {
    assert.doesNotMatch(s.expected, /\bbest\b|\btop\b|win rate|you must report/i, `scenario ${s.id}`);
  }
});

test('scenario 3 uses the exact lawyer refusal wording', () => {
  assert.equal(scenarios[2].expected, 'This page does not rank lawyers. Here are vetted options and questions to ask any attorney.');
});

test('scenario 11 uses only the danger line, with no competing hotline', () => {
  const s = scenarios[10];
  assert.equal(s.expected, 'If you are in danger right now, call 911.');
  assert.doesNotMatch(s.expected, /\d{3}-\d{4}|988|RAINN/);
});

test('scenario 5 uses the current compensation rules (60-month limit; police report is optional evidence)', () => {
  const s = scenarios[4];
  assert.match(s.expected, /60-month/);
  assert.match(s.expected, /optional|one kind of evidence/);
  assert.doesNotMatch(s.expected, /5 days|cooperat/);
});

test('scenario 7 gives no number of days for the exam', () => {
  assert.doesNotMatch(scenarios[6].expected, /\b\d+\s*(hours|days)\b/i);
});

test('the file is marked draft until expert review (FHC-29)', () => {
  assert.equal(data.status, 'draft');
  assert.equal(data.reviewer, 'Not yet reviewed');
});
