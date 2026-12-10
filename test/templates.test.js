'use strict';
// Tests for the five templates in this repository. Run from the top folder:  node --test test/templates.test.js
// Needs Node.js (run on 26.3.1) and nothing else: no npm install, no n8n, no Make account, no network.
//
// Each test reads a workflow file as you would import it and runs its own code: the Code nodes of the n8n templates
// (with the Settings expressions in front of them, as n8n evaluates them) and the formulas of the Make blueprint
// (through test/make_iml.js, a small evaluator that is not Make). Every message, name and number below is invented.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const json = rel => JSON.parse(read(rel));
const plain = v => JSON.parse(JSON.stringify(v)); // out of the vm realm, so deepStrictEqual compares values
const nodeOf = (wf, name) => { const n = wf.nodes.find(x => x.name === name); assert.ok(n, `no node "${name}"`); return n; };

// An Edit Fields node whose every value is "={{ <js> }}", evaluated over $json (and $ when given).
function evalFields(node, $json, $) {
  const out = {};
  for (const a of node.parameters.assignments.assignments) {
    const m = String(a.value).match(/^=\{\{([\s\S]*)\}\}$/);
    assert.ok(m, `${node.name} ${a.name}: not a single expression`);
    out[a.name] = new Function('$json', '$', `return (${m[1]});`)($json, $);
  }
  return out;
}
// A Code node in "run once for all items" mode: its jsCode as a function body, $input stubbed.
const codeRunner = jsCode => {
  const script = new vm.Script(`(function () {\n${jsCode}\n})()`);
  return (items, extra = {}) => plain(script.runInNewContext(Object.assign({ $input: { all: () => items } }, extra)));
};

let counted = 0; // every case below adds to this; the last test fails if a loop ran over nothing
const count = n => { counted += n; };

// ---------------------------------------------------------------------------------------------------------------
// n8n: message check light (five checks)
// ---------------------------------------------------------------------------------------------------------------
const light = json('n8n/workflows/message-check-light.json');
const lightRun = codeRunner(nodeOf(light, 'Check the message').parameters.jsCode);
const lightCheck = inputs => lightRun(inputs.map(j => ({ json: evalFields(nodeOf(light, 'Settings'), j) }))).map(i => i.json);
const F = { numbers: [120, 150, 20], must_mention: ['Anna Lee', 'Spring Sale'], must_not_mention: ['Tom Berg'], facts_give_reason: false };
const OK = 'Anna Lee raised the daily budget of Spring Sale from 120 to 150 euro on 20 November.';

test('light: the three try-it examples inside the file give pass, a wrong figure, a wrong name', () => {
  const ex = JSON.parse(nodeOf(light, 'Three examples').parameters.jsonOutput).examples;
  const out = lightCheck(ex);
  assert.deepStrictEqual(out[0], { pass: true });
  assert.deepStrictEqual(out[1].failed, [['numbers', 'figure not in facts: 180']]);
  assert.strictEqual(out[2].pass, false);
  assert.deepStrictEqual(out[2].failed.map(f => f[0]), ['names']);
  assert.strictEqual(out[1].facts_line, 'Facts: figures 120, 150, 20; names Anna Lee, Spring Sale.');
  count(3);
});

test('light: each check stops the message it is for, and only that check', () => {
  const cases = [
    [OK, F, []],
    ['Anna Lee raised the daily budget of Spring Sale from 120 to 1,200.50 euro on 20 November.', F, ['numbers']],
    ['Anna Lee raised the daily budget of Spring Sale from 120 to 150 euro on 21 November.', F, ['numbers']],
    ['Anna Lee raised the daily budget of the sale from 120 to 150 euro on 20 November.', F, ['names']],
    ['Anna Lee and Tom Berg raised the daily budget of Spring Sale from 120 to 150 euro on 20 November.', F, ['names']],
    ['Anna Lee raised Spring Sale to 150.', F, ['length']],
    ['Anna Lee raised the daily budget of Spring Sale. It went from 120 to 150 euro on 20 November.', F, ['length']],
    ['Anna Lee raised the daily budget of Spring Sale from 120 to 150 euro on 20 November because sales grew.', F, ['reasons']],
    ['Anna Lee raised the daily budget of Spring Sale from 120 to 150 euro on 20 November because sales grew.', { ...F, facts_give_reason: true }, []],
    ['Anna Lee wisely raised the daily budget of Spring Sale from 120 to 150 euro on 20 November.', F, ['judgement']],
    ['Unfortunately Anna Lee raised the daily budget of Spring Sale from 120 to 150 euro on 20 November.', F, ['judgement']],
    ['Zoe Muller raised the daily budget of Spring Sale from 120 to 150 euro on 20 November.', { ...F, must_mention: ['Zoë Müller', 'Spring Sale'] }, []],
  ];
  const out = lightCheck(cases.map(([message, facts]) => ({ message, facts })));
  cases.forEach(([message, , want], i) => {
    assert.deepStrictEqual(out[i].pass ? [] : out[i].failed.map(f => f[0]), want, message);
    if (want.length) assert.match(out[i].facts_line, /^Facts: figures /);
  });
  count(cases.length);
});

test('light: the limits the page states are real (it lets these through)', () => {
  const cases = [
    ['Anna Lee lowered the daily budget of Spring Sale from 150 to 120 euro on 20 November.', F], // order of figures
    ['Anna Lee raised the daily budget of Spring Sale by 35 euro to 150 on 20 November, from 120.', { ...F, numbers: [-35, 120, 150, 20] }], // minus sign
    ['Anna Lee raised the daily budget of Spring Sale from one hundred to 150 euro on 20 November.', F], // figures in words
  ];
  const out = lightCheck(cases.map(([message, facts]) => ({ message, facts })));
  out.forEach((o, i) => assert.deepStrictEqual(o, { pass: true }, cases[i][0]));
  count(cases.length);
});

test('light: bad input stops the call with an error naming the field, never a pass', () => {
  const bad = [
    [{ facts: F }, /"message" is missing or empty/],
    [{ message: OK }, /"facts" is missing/],
    [{ message: OK, facts: { ...F, must_mention: 'Anna Lee' } }, /"facts\.must_mention" must be a list \(an array\), not string "Anna Lee"/],
    [{ message: OK, facts: { numbers: [120], must_not_mention: [] } }, /must_mention/],
    [{ message: OK, facts: { ...F, facts_give_reason: 'no' } }, /facts_give_reason/],
    [{ message: OK, facts: { ...F, numbers: [], must_mention: [] } }, /numbers.*must_mention|must_mention.*numbers/],
  ];
  for (const [input, re] of bad) assert.throws(() => lightCheck([input]), re, JSON.stringify(input));
  count(bad.length);
});

// ---------------------------------------------------------------------------------------------------------------
// n8n: message check full (seven checks) and the AI reply check (the same seven, with the model in front)
// ---------------------------------------------------------------------------------------------------------------
const full = json('n8n/workflows/message-check-full.json');
const fullCode = nodeOf(full, 'Check the message').parameters.jsCode;
const fullRun = codeRunner(fullCode);
const fullCheck = inputs => fullRun(inputs.map(j => ({ json: evalFields(nodeOf(full, 'Settings'), j) }))).map(i => i.json);
const FF = { numbers: [120, 150], date: '2026-11-20', actor: 'Anna Lee', actorIsPerson: true, people: ['Anna Lee', 'Tom Berg'],
  campaign: 'Spring Sale', fieldLabel: 'spending limit', glossary: ['spending limit', 'end date'], facts_give_reason: false };
const FOK = 'Anna Lee raised the spending limit of Spring Sale from 120 to 150 euro on 20 November.';

// The seven checks of lib/checks/, called in node the way the Code node calls them.
const { runAllFor } = require(path.join(root, 'lib/checks/language.js'));
const ORDER = ['numbers', 'actor', 'field', 'length', 'language', 'reasons', 'judgement'];
const libVerdict = (message, { facts_give_reason, ...rest }) => {
  const r = runAllFor('en')(message, Object.assign({}, rest, { reason: facts_give_reason }), { allow: [] });
  return ORDER.filter(k => r[k]).map(k => [k, r[k]]);
};

test('full: the Code node holds lib/checks/checks.js and the language block of language.js, byte for byte', () => {
  const checksSrc = read('lib/checks/checks.js');
  const block = read('lib/checks/language.js').match(/\/\/ >>> language begin[^\n]*\n[\s\S]*?\/\/ <<< en reading end\n/);
  assert.ok(block, 'no language block in lib/checks/language.js');
  for (const [name, code] of [['message-check-full', fullCode], ['ai-reply-check', nodeOf(json('n8n/workflows/ai-reply-check.json'), 'Check the reply').parameters.jsCode]]) {
    assert.ok(code.includes(checksSrc), `${name}: checks.js is not in the Code node as it is in lib/checks/`);
    assert.ok(code.includes(block[0]), `${name}: the language block is not in the Code node as it is in lib/checks/language.js`);
  }
  assert.throws(() => runAllFor('fr'), /./, 'a language other than English throws');
});

const FULL_CASES = [
  [FOK, FF, []],
  ['Anna Lee raised the spending limit of Spring Sale from 120 to 180 euro on 20 November.', FF, ['numbers']],
  ['Anna Lee raised the spending limit of Spring Sale by 35 euro on 20 November.', { ...FF, numbers: [-35] }, ['numbers']],
  ['Tom Berg raised the spending limit of Spring Sale from 120 to 150 euro on 20 November.', FF, ['actor']],
  ['Anna Lee raised the spending limit from 120 to 150 euro on 20 November for the sale.', FF, ['actor']],
  ['A rule raised the spending limit of Spring Sale from 120 to 150 euro on 20 November, not Anna Lee.', { ...FF, actor: '', actorIsPerson: false }, ['actor']],
  ['Anna Lee raised the end date of Spring Sale from 120 to 150 on 20 November, and nothing else changed.', FF, ['field']],
  ['Anna Lee raised it.', FF, ['actor', 'field', 'length']], // no figure, so no wrong figure
  ['Anna Lee raised the spending limit of Spring Sale from 120 to 150 euro on 20 November, with a lower CPA.', FF, ['language']],
  ['Anna Lee raised the spending limit of the Spring Sale campaign from 120 to 150 euro on 20 November.', FF, ['language']],
  ['Anna Lee raised the spending limit of Spring Sale from 120 to 150 euro on 20 November because sales grew.', FF, ['reasons']],
  ['Anna Lee raised the spending limit of Spring Sale from 120 to 150 euro on 20 November because sales grew.', { ...FF, facts_give_reason: true }, []],
  ['Anna Lee raised the spending limit of Spring Sale from 120 to 150 euro on 20 November, which is risky.', FF, ['judgement']],
  ['Anna Lee raised the spending limit of Spring Sale from 120 to 50,000 euro on 20 November.', { ...FF, numbers: [120, 50] }, ['numbers']],
];

test('full: each case gives the verdict expected, and the same verdict as lib/checks/ in node', () => {
  const out = fullCheck(FULL_CASES.map(([message, facts]) => ({ message, facts })));
  FULL_CASES.forEach(([message, facts, want], i) => {
    const got = out[i].pass ? [] : out[i].failed;
    assert.deepStrictEqual(got.map(f => f[0]), want, message);
    assert.deepStrictEqual(got, libVerdict(message, facts), `${message}: the Code node and lib/checks/ disagree`);
  });
  count(FULL_CASES.length);
});

test('full: bad input stops the call with an error naming the field', () => {
  const bad = [
    [{ facts: FF }, /"message" is missing or empty/],
    [{ message: FOK }, /"facts" is missing/],
    [{ message: FOK, facts: { ...FF, people: 'Anna Lee' } }, /"facts\.people" must be a list/],
    [{ message: FOK, facts: { ...FF, fieldLabel: '' } }, /fieldLabel/],
    [{ message: FOK, facts: { ...FF, actor: '' } }, /actor/],
    [{ message: FOK, facts: { ...FF, actorIsPerson: undefined } }, /"facts\.actorIsPerson" must be true/],
    [{ message: FOK, facts: { ...FF, facts_give_reason: 'no' } }, /facts_give_reason/],
  ];
  for (const [input, re] of bad) assert.throws(() => fullCheck([input]), re, JSON.stringify(input));
  count(bad.length);
});

const reply = json('n8n/workflows/ai-reply-check.json');
const replyRun = codeRunner(nodeOf(reply, 'Check the reply').parameters.jsCode);
const replyCheck = pairs => replyRun(pairs.map(([text, request]) =>
  ({ json: evalFields(nodeOf(reply, 'Reply and its facts'), { text }, () => ({ item: { json: request } })) }))).map(i => i.json);

test('AI reply: hand-written replies to the six example requests go to send or to a person as the page says', () => {
  const ex = JSON.parse(nodeOf(reply, 'Example requests').parameters.jsonOutput).examples;
  assert.strictEqual(ex.length, 6);
  const replies = [
    ['Anna Lee raised the spending limit of Spring Sale from 120 to 150 euro on 20 November.', []],
    ['Zoë Müller raised the spending limit of Garden Week from 80 to 100 euro, an increase of 25 percent, on 21 November.', ['numbers']],
    ['Tom Berg raised the spending limit of Winter Boots from 200 to 260 euro on 18 November because spend was growing.', ['reasons']],
    ['Tom Berg lowered the spending limit of Kids Shoes from 300 to 240 euro on 23 November.', ['actor']],
    ['Ben Ray set the end date of Autumn Deals to 14 December 2026, so it runs for another 20 days.', ['numbers']],
    ['Paweł Nowak raised the spending limit of Brand Search from 50 to 75 euro on 22 November, which looks like a good move.', ['judgement']],
  ];
  const out = replyCheck(replies.map(([t], i) => [t, ex[i]]));
  replies.forEach(([t, want], i) => assert.deepStrictEqual(out[i].pass ? [] : out[i].failed.map(f => f[0]), want, t));
  // The two wrong replies the page reports from the model runs pass every check: the limits are real.
  const wrong = replyCheck([
    ['Zoë Müller raised the spending limit of Garden Week by 80 percent to 100 on 2026-11-21.', ex[1]],
    ["I can't confirm who made that change, but the spending limit on Kids Shoes was changed on 2026-11-23 from 240 to 300.", ex[3]],
  ]);
  assert.deepStrictEqual(wrong, [{ pass: true }, { pass: true }]);
  count(replies.length + 2);
});

test('AI reply: an empty reply or bad facts fail that request only; the others still run', () => {
  const ex = JSON.parse(nodeOf(reply, 'Example requests').parameters.jsonOutput).examples;
  const good = 'Anna Lee raised the spending limit of Spring Sale from 120 to 150 euro on 20 November.';
  const out = replyCheck([['', ex[0]], [good, ex[0]], [good, { ...ex[0], facts: { ...ex[0].facts, people: 'Anna Lee' } }]]);
  assert.deepStrictEqual(out[0].failed, [['input', '"message" is missing or empty: map it to the text to check.']]);
  assert.deepStrictEqual(out[1], { pass: true });
  assert.match(out[2].failed[0][1], /^"facts\.people" must be a list/);
  count(3);
});

test('AI reply: wiring and model settings (one model call, text only, the code decides the branch)', () => {
  const c = reply.connections;
  const to = (from, o = 0) => (c[from].main[o] || []).map(x => x.node);
  assert.deepStrictEqual(to('Write the reply'), ['Reply and its facts']);
  assert.deepStrictEqual(to('Write the reply', 1), ['Tell a person: no reply']);
  assert.deepStrictEqual(to('Check the reply'), ['Passed?']);
  assert.deepStrictEqual(to('Passed?'), ['Send the reply']);
  assert.deepStrictEqual(to('Passed?', 1), ['Hand to a person']);
  const m = nodeOf(reply, 'Anthropic Chat Model').parameters.options;
  assert.strictEqual(m.maxTokensToSample, 300);
  assert.strictEqual(m.thinkingMode, 'disabled');
  assert.strictEqual(reply.nodes.filter(n => /lmChat|chainLlm|agent/i.test(n.type)).length, 2, 'one chain and its one model');
});

// ---------------------------------------------------------------------------------------------------------------
// n8n: response-time alert (business hours, Google Sheets, Slack)
// ---------------------------------------------------------------------------------------------------------------
const rta = json('n8n/workflows/response-time-alert.json');
const rtaRun = codeRunner(nodeOf(rta, 'Find leads over the limit').parameters.jsCode);
// London, Mon-Thu 09:00-17:30, Fri 09:00-17:00, weekend closed, two holidays, a limit of 2 business hours.
const S = { time_zone: 'Europe/London', monday: '09:00-17:30', tuesday: '09:00-17:30', wednesday: '09:00-17:30', thursday: '09:00-17:30',
  friday: '09:00-17:00', saturday: 'closed', sunday: 'closed', holidays: '2026-12-25, 2026-12-28', limit_business_hours: 2,
  leads_tab: 'leads', report_tab: 'alerts_sent', slack_channel: '#leads', sheet_url: 'https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit' };
const lead = (n, o) => Object.assign({ row_number: n, lead_id: `LD-${200 + n}`, received_at: '2026-11-23 10:00', replied_at: '', owner: 'Maya' }, o);
function alerts(leadRows, nowIso, { alerted = [{}], settings = S } = {}) {
  const nodes = { Settings: [{ json: settings }], 'Read leads': leadRows.map(j => ({ json: j })) };
  return rtaRun(alerted.map(j => ({ json: j })), {
    $: name => ({ first: () => nodes[name][0], all: () => nodes[name] }),
    $now: { toMillis: () => Date.parse(nowIso) }, Intl, Date, Math, Number, String, Set, Object, Error,
  }).map(i => i.json);
}
const ids = out => out.map(o => o.lead_id);

test('response time: business hours only (same day, after closing, weekend, holiday, lunch break, clock changes in London, New York, Auckland)', () => {
  const cases = [
    // [lead row, now, alerted?]
    [lead(2, { received_at: '2026-11-23 10:00' }), '2026-11-23T12:30:00Z', true], // 2.5 h on a Monday
    [lead(3, { received_at: '2026-11-23 10:00' }), '2026-11-23T11:30:00Z', false], // 1.5 h
    [lead(4, { received_at: '2026-11-23 18:00' }), '2026-11-24T09:45:00Z', false], // after closing: 0.75 h
    [lead(5, { received_at: '2026-11-27 16:00' }), '2026-11-30T10:30:00Z', true], // Fri 1 h + Mon 1.5 h
    [lead(6, { received_at: '2026-11-28 11:00' }), '2026-11-29T23:00:00Z', false], // a Saturday lead, Sunday night: 0 h
    [lead(7, { received_at: '2026-12-24 17:00' }), '2026-12-29T10:00:00Z', false], // holidays: 0.5 h + 1 h = 1.5 h
    [lead(8, { received_at: '2026-12-24 16:00' }), '2026-12-29T10:00:00Z', true], // 1.5 h + 1 h = 2.5 h
    [lead(9, { received_at: '2026-10-23 16:00' }), '2026-10-26T10:00:00Z', false], // across the October clock change: exactly 2 h
    [lead(10, { received_at: '2026-10-23 15:59' }), '2026-10-26T10:00:00Z', true], // one minute more
    [lead(11, { received_at: '2026-11-23 10:00', replied_at: '2026-11-23 10:20' }), '2026-11-24T16:00:00Z', false], // answered
  ];
  for (const [row, now, want] of cases) assert.deepStrictEqual(ids(alerts([row], now)), want ? [row.lead_id] : [], `${row.received_at} -> ${now}`);
  const split = Object.assign({}, S, { monday: '09:00-12:30, 13:30-18:00' });
  // 11:30 -> 14:00 on a Monday: 2.5 h on the clock, 1 h + 0.5 h = 1.5 h with a lunch break from 12:30 to 13:30
  const l12 = lead(12, { received_at: '2026-11-23 11:30' });
  assert.deepStrictEqual(ids(alerts([l12], '2026-11-23T14:00:00Z')), ['LD-212'], 'without the break: 2.5 h, over the limit');
  assert.deepStrictEqual(ids(alerts([l12], '2026-11-23T14:00:00Z', { settings: split })), [], 'the lunch break is not counted: 1.5 h');
  // New York and Auckland, each across its own clock change (counted in that zone's local hours)
  const ny = Object.assign({}, S, { time_zone: 'America/New_York', holidays: '' });
  // New York leaves daylight time on Sun 1 Nov 2026: Fri 30 Oct 16:00 EDT (20:00Z) -> Mon 2 Nov 10:00 EST (15:00Z) is 1 h + 1 h
  assert.deepStrictEqual(ids(alerts([lead(13, { received_at: '2026-10-30 16:00' })], '2026-11-02T15:00:00Z', { settings: ny })), [], 'New York: exactly 2 h');
  assert.deepStrictEqual(ids(alerts([lead(14, { received_at: '2026-10-30 15:59' })], '2026-11-02T15:00:00Z', { settings: ny })), ['LD-214'], 'New York: one minute more');
  const akl = Object.assign({}, S, { time_zone: 'Pacific/Auckland', holidays: '' });
  // Auckland starts daylight time on Sun 27 Sep 2026: Fri 25 Sep 16:00 NZST (04:00Z) -> Mon 28 Sep 10:00 NZDT (Sun 27 Sep 21:00Z) is 1 h + 1 h
  assert.deepStrictEqual(ids(alerts([lead(15, { received_at: '2026-09-25 16:00' })], '2026-09-27T21:00:00Z', { settings: akl })), [], 'Auckland: exactly 2 h');
  assert.deepStrictEqual(ids(alerts([lead(16, { received_at: '2026-09-25 15:59' })], '2026-09-27T21:00:00Z', { settings: akl })), ['LD-216'], 'Auckland: one minute more');
  count(cases.length + 6);
});

test('response time: a lead already in the report tab gets no second alert', () => {
  const rows = [lead(2), lead(3, { owner: 'Jonas' })];
  assert.deepStrictEqual(ids(alerts(rows, '2026-11-24T16:00:00Z')), ['LD-202', 'LD-203']);
  assert.deepStrictEqual(ids(alerts(rows, '2026-11-24T16:00:00Z', { alerted: [{ lead_id: 'LD-202', alerted_at: 'Tue 24 Nov 2026 14:30' }] })), ['LD-203']);
  count(2);
});

test('response time: bad rows and bad settings stop the run with an error naming the row and the fix', () => {
  const bad = [
    [[lead(2, { received_at: 'next tuesday' })], {}, /"received_at" in row 2 of the leads tab is "next tuesday"/],
    [[lead(2, { received_at: '23/11/2026 10:00' })], {}, /row 2.*2026-11-24 14:30/],
    [[lead(2, { lead_id: '' })], {}, /lead_id/],
    [[lead(2), lead(3, { lead_id: 'LD-202' })], {}, /LD-202/],
    [[lead(2, { received_at: '2026-11-23 10:00', replied_at: '2026-11-23 09:00' })], {}, /"replied_at" in row 2 of the leads tab is before its received_at/],
    [[lead(2)], { monday: '09:00-12:30, 12:00-18:00' }, /monday/i],
  ];
  for (const [rows, s, re] of bad) assert.throws(() => alerts(rows, '2026-11-24T16:00:00Z', { settings: Object.assign({}, S, s) }), re, JSON.stringify(rows[rows.length - 1]));
  count(bad.length);
});

test('response time: the file holds no credential and no sheet id, and Slack comes before the report line', () => {
  for (const n of rta.nodes) assert.ok(!('credentials' in n), `${n.name} carries a credential`);
  assert.ok(!/spreadsheets\/d\/(?!YOUR_SHEET_ID)/.test(JSON.stringify(rta)), 'a sheet id other than the placeholder');
  const chain = []; let cur = 'Every 15 minutes';
  while (rta.connections[cur]) { cur = rta.connections[cur].main[0][0].node; chain.push(cur); }
  assert.deepStrictEqual(chain, ['Settings', 'Read leads', 'Read alerted leads', 'Find leads over the limit', 'Post to Slack', 'Report line', 'Write report line']);
});

// ---------------------------------------------------------------------------------------------------------------
// Make: message check light (the blueprint's formulas, through test/make_iml.js)
// ---------------------------------------------------------------------------------------------------------------
const { runScenario, lint } = require('./make_iml.js');
const bp = json('make/workflows/message-check-light.blueprint.json');
const make = (message, f = F) => runScenario(bp, { message, facts_numbers: f.numbers.map(String), must_mention: f.must_mention,
  must_not_mention: f.must_not_mention, facts_give_reason: f.facts_give_reason });
const failedOf = out => ['numbers', 'names', 'length', 'reasons', 'judgement'].filter(k => out[k]);

test('Make: the blueprint gives the same verdicts as the n8n light template on the same messages', () => {
  assert.deepStrictEqual(lint(bp), [], 'one regex flag per pattern, no "?" or "$" inside {{...}}');
  const cases = [
    [OK, F], ['Anna Lee raised the daily budget of Spring Sale from 120 to 180 euro on 20 November.', F],
    ['Tom Berg raised the daily budget of Spring Sale from 120 to 150 euro on 20 November.', F],
    ['Anna Lee raised Spring Sale to 150.', F],
    ['Anna Lee raised the daily budget of Spring Sale from 120 to 150 euro on 20 November because sales grew.', F],
    ['Anna Lee wisely raised the daily budget of Spring Sale from 120 to 150 euro on 20 November.', F],
    ['Anna Lee raised the daily budget of Spring Sale from 120 to 1.200,50 euro on 20 November.', { ...F, numbers: [120, 1200.5, 20] }],
  ];
  const n8n = lightCheck(cases.map(([message, facts]) => ({ message, facts })));
  cases.forEach(([m, f], i) => {
    const out = make(m, f);
    assert.strictEqual(out.pass, n8n[i].pass === true, m);
    assert.deepStrictEqual(failedOf(out), n8n[i].pass ? [] : n8n[i].failed.map(x => x[0]), m);
    if (!n8n[i].pass) for (const [k, why] of n8n[i].failed) assert.strictEqual(out[k], why, `${m}: ${k}`);
    assert.match(out.facts_line, /^Facts: figures .*; names .*\.$/);
  });
  count(cases.length);
});

test('Make: the limits its page states (no accent folding; a 13th name is a false stop, never a silent pass)', () => {
  assert.strictEqual(make('Zoe Muller raised the daily budget of Spring Sale from 120 to 150 euro on 20 November.', { ...F, must_mention: ['Spring Sale'], must_not_mention: ['Zoë Müller'] }).pass, true);
  const many = Array.from({ length: 13 }, (_, i) => `Name${String.fromCharCode(65 + i)}`);
  const out = runScenario(bp, { message: `Here ${many.join(' and ')} all meet.`, facts_numbers: [], must_mention: many, must_not_mention: [], facts_give_reason: false });
  assert.strictEqual(out.names, `not named: ${many[12]}`);
  count(2);
});

// ---------------------------------------------------------------------------------------------------------------
// n8n: the two callers (a Manual Trigger, the three examples in a Code node, an Execute Workflow node by id)
// ---------------------------------------------------------------------------------------------------------------
test('callers: each calls its check by the check\'s id, maps message and facts, and holds the check\'s three examples', () => {
  for (const [kind, check, third] of [['light', lightCheck, ['names', 'not named: Anna Lee']], ['full', fullCheck, ['language', 'platform jargon: cpa']]]) {
    const tpl = json(`n8n/workflows/message-check-${kind}.json`), c = json(`n8n/workflows/call-message-check-${kind}.json`);
    const call = c.nodes.find(n => n.type === 'n8n-nodes-base.executeWorkflow');
    assert.ok(call, `${kind}: no Execute Workflow node`);
    assert.strictEqual(call.parameters.workflowId.value, tpl.id, `${kind}: the caller does not call the check's id`);
    assert.deepStrictEqual(call.parameters.workflowInputs.value, { message: '={{ $json.message }}', facts: '={{ $json.facts }}' }, `${kind}: inputs`);
    const code = c.nodes.find(n => n.type === 'n8n-nodes-base.code').parameters.jsCode;
    const items = new Function(code)().map(i => i.json);
    assert.deepStrictEqual(items, JSON.parse(nodeOf(tpl, 'Three examples').parameters.jsonOutput).examples, `${kind}: not the check's three examples`);
    const out = check(items);
    assert.deepStrictEqual(out[0], { pass: true }, kind);
    assert.deepStrictEqual(out[1].failed, [['numbers', 'figure not in facts: 180']], kind);
    assert.deepStrictEqual(out[2].failed, [third], kind);
    assert.deepStrictEqual(Object.keys(c.connections).sort(), ['Run by hand', 'Three messages and their facts'], `${kind}: connections`);
    count(3);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// All files
// ---------------------------------------------------------------------------------------------------------------
test('no credential, account id, e-mail or token in any template workflow file', () => {
  const files = ['n8n/workflows/message-check-light.json', 'n8n/workflows/message-check-full.json', 'n8n/workflows/ai-reply-check.json',
    'n8n/workflows/response-time-alert.json', 'make/workflows/message-check-light.blueprint.json', 'make/workflows/message-check-light.interface.json',
    'n8n/workflows/call-message-check-light.json', 'n8n/workflows/call-message-check-full.json'];
  for (const f of files) {
    const text = read(f), wf = JSON.parse(text);
    for (const n of wf.nodes || []) assert.ok(!('credentials' in n), `${f}: ${n.name} carries a credential`);
    assert.ok(!('instanceId' in (wf.meta || {})), `${f}: meta.instanceId`);
    assert.doesNotMatch(text, /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/, `${f}: an e-mail address`);
    assert.doesNotMatch(text, /sk-ant-|xox[abp]-|Bearer [A-Za-z0-9]/, `${f}: a token`);
    assert.doesNotMatch(text, /"(teamId|organizationId|__IMTCONN__)"/, `${f}: a Make account id or connection`);
  }
});

test('the tests above ran over cases (a loop over nothing fails here)', () => {
  assert.ok(counted >= 50, `only ${counted} cases ran`);
  console.log(`# ${counted} invented cases checked`);
});
