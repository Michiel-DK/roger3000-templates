'use strict';
// Tests for the example flows in flows/: Node.js built-ins only, run with `node --test test/flows.test.js`. The workflow file runs
// from its Manual Trigger on the invented example data inside it, in test/n8n_standin.js, a STAND-IN for n8n that is
// not n8n. What ties the stand-in to n8n: the item counts per node below are the ones n8n 2.47.7 gave when it ran this
// workflow on 27 Nov 2026 (before most of the comments in its Code nodes were taken out for this repository, and before the
// checker pasted into "Check the reply" was last rebuilt); the first test requires the same counts from the stand-in.
// The file as it is here ran in n8n too: flows/no-lead-left-waiting/n8n-run-<date>.txt is its record, checked below.
// The quotes, documents and orders flows have no earlier run: their counts below are the ones n8n 2.47.7, 2.49.7 and 3.4.1
// gave on 7 Dec 2026, and gave again on 11 Dec 2026 for each file as it is here, after its nodes were moved apart on the canvas
// (flows/<slug>/n8n-run-<date>.txt, the newest, checked below). The record of 1 or 2 Dec 2026 is of the file before its
// approval took one item per click.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { run, counts, label } = require('./n8n_standin.js');

const load = slug => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'flows', slug, 'workflow.json'), 'utf8'));
const items = (runs, name) => (runs[name] || []).flatMap(r => r.outputs[0]).map(i => i.json);
let checked = 0;
console.log(`# ${label}`);

// n8n 2.47.7, 27 Nov 2026, Manual Trigger, every real node disabled: items out per node (IF: true/false; runs joined by +)
const N8N_LEADS = {
  'Run by hand': '1', 'Read fixture: enquiries (read_enquiry, dummy)': '24', 'CRM: find contact by email (read_contact, real)': '1',
  'Read fixture: CRM contacts (read_contact, dummy)': '1', 'Routing table (read_routing, real)': '1', 'Read fixture: routing table (read_routing, dummy)': '1',
  'Enquiry, contact and routing': '26', 'Route: owner and tags (route)': '24', 'A contact to write?': '22/2', 'CRM: upsert contact (write_crm, real)': '22',
  'CRM upsert record (write_crm, dummy)': '22', 'Numbers out of the text (remove_numbers)': '24', 'Draft a reply?': '17/7', 'Prompt (draft_reply)': '17 + 2',
  'Draft (draft_reply, real model step)': '17 + 2', 'Draft (draft_reply, dummy)': '17 + 2', 'Check the reply (check_reply)': '17 + 2',
  'All checks pass?': '15/2 + 2/0', 'Approval request text (approve_reply)': '15 + 2 + 7', 'The owner approves the reply (approve_reply)': '15 + 2 + 7',
  'Simulated click (dummy)': '15 + 2 + 7', 'Approved with a reply?': '15/0 + 2/0 + 0/7', 'Mail and activity records (send_reply, log_activity)': '15 + 2',
  'Send the reply (send_reply, real)': '15 + 2', 'Sent mail record (send_reply, dummy)': '15 + 2', 'CRM: log activity (log_activity, real)': '15 + 2',
  'CRM activity record (log_activity, dummy)': '15 + 2', 'Second try?': '2/0', 'Regenerate once': '2', 'No draft: the owner sees it first': '7',
  'Nothing sent, no activity': '7', 'Empty reply box': '0', 'Enquiry arrives (read_enquiry, real)': '0',
};

function sameCounts(wf, runs, record) {
  const names = wf.nodes.filter(n => n.type !== 'n8n-nodes-base.stickyNote').map(n => n.name);
  assert.deepStrictEqual(names.slice().sort(), Object.keys(record).sort(), 'the record names every node of the file');
  for (const name of names) { assert.strictEqual(counts(runs, name), record[name], `"${name}"`); checked++; }
}

// ---- the file as shipped ----
test('every node that reaches a real system is off, no node carries a credential, no Code node loads a module', () => {
  for (const slug of ['no-lead-left-waiting', 'quotes-out-same-day', 'documents-filed-and-chased', 'orders-email-read']) {
    const wf = load(slug);
    assert.strictEqual(wf.active, false);
    for (const n of wf.nodes) {
      const ok = ['n8n-nodes-base.code', 'n8n-nodes-base.if', 'n8n-nodes-base.merge', 'n8n-nodes-base.splitInBatches', 'n8n-nodes-base.manualTrigger', 'n8n-nodes-base.stickyNote'];
      if (!n.disabled) assert.ok(ok.includes(n.type), `${slug}: "${n.name}" (${n.type}) is on`);
      assert.ok(!('credentials' in n), `${slug}: "${n.name}" carries a credential`);
      if (n.parameters.jsCode) assert.doesNotMatch(n.parameters.jsCode, /\brequire\s*\(/, `${slug}: "${n.name}"`);
      assert.doesNotMatch(JSON.stringify(n.parameters), /sk-ant-|xox[abp]-|Bearer [A-Za-z0-9]/, `${slug}: "${n.name}": a token`);
      for (const m of JSON.stringify(n).matchAll(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g)) assert.match(m[1], /((^|\.)example\.(com|org|net)|\.example)$/i, `${slug}: "${n.name}": ${m[0]} is not on an example domain`);
      checked++;
    }
  }
});

// ---- no lead left waiting ----
test('leads: the stand-in gives the item counts n8n 2.47.7 gave, node by node', async () => {
  const wf = load('no-lead-left-waiting');
  sameCounts(wf, await run(wf), N8N_LEADS);
});

test('leads: no card or bank number from the example messages, and no phone field, reaches the model step', async () => {
  const runs = await run(load('no-lead-left-waiting'));
  const enquiries = items(runs, 'Read fixture: enquiries (read_enquiry, dummy)');
  const prompts = items(runs, 'Prompt (draft_reply)');
  assert.strictEqual(prompts.length, 19);
  const removed = items(runs, 'Numbers out of the text (remove_numbers)').filter(i => i.numbers_removed);
  assert.ok(removed.length >= 3, `${removed.length} enquiries had a number removed`);
  for (const p of prompts) {
    assert.doesNotMatch(p.prompt, /\d[\d -]{10,}\d/, `${p.id}: a long number in the prompt`);
    assert.doesNotMatch(p.prompt, /\b[A-Z]{2}\d{2}[ ]?[\dA-Z]{4}/, `${p.id}: a bank-number shape in the prompt`);
    if (p.n.phone) assert.ok(!p.prompt.includes(p.n.phone), `${p.id}: the phone number is in the prompt`);
    checked++;
  }
  assert.ok(enquiries.length === 24);
});

test('leads: a complaint, an enquiry with no email and one with no routing row get no draft; each still reaches a person', async () => {
  const runs = await run(load('no-lead-left-waiting'));
  const noDraft = items(runs, 'No draft: the owner sees it first');
  const kinds = noDraft.map(i => (i.route.person_first ? 'person first' : i.route.missing.includes('email') ? 'no email' : i.route.kind)).sort();
  assert.deepStrictEqual(kinds, ['needs_look', 'needs_look', 'no email', 'no email', 'person first', 'person first', 'person first'].sort());
  const prompted = new Set(items(runs, 'Prompt (draft_reply)').map(i => i.id));
  for (const i of noDraft) { assert.ok(!prompted.has(i.id), `${i.id} was sent to the model`); checked++; }
  const asked = items(runs, 'Approval request text (approve_reply)').map(i => i.id);
  assert.strictEqual(new Set(asked).size, 24, 'every enquiry reaches a person, with or without a draft');
});

test('leads: a mail goes out only after the click, to the enquirer; one CRM upsert per enquiry with an e-mail address; each activity shows', async () => {
  const runs = await run(load('no-lead-left-waiting'));
  const clicked = items(runs, 'Simulated click (dummy)').filter(i => i.data && i.data.approved && i.text);
  const sent = items(runs, 'Sent mail record (send_reply, dummy)');
  assert.deepStrictEqual(sent.map(s => s.id).sort(), clicked.map(c => c.id).sort());
  const routed = new Map(items(runs, 'Route: owner and tags (route)').map(i => [i.id, i.n]));
  for (const s of sent) { assert.strictEqual(s.sent_mail.to, routed.get(s.id).email, `${s.id}: the mail goes to its enquirer`); assert.match(s.sent_mail.to, /@/); assert.ok(s.sent_mail.text.length > 20); checked++; }
  const upserts = items(runs, 'CRM upsert record (write_crm, dummy)');
  assert.strictEqual(upserts.length, 22);
  assert.strictEqual(new Set(upserts.map(u => u.id)).size, 22, 'one upsert per enquiry');
  for (const u of upserts) { assert.strictEqual(u.upsert.email, routed.get(u.id).email, `${u.id}: the upsert is of its enquirer`); checked++; }
  assert.deepStrictEqual(upserts.map(u => u.id).sort(), [...routed].filter(([, n]) => /@/.test(n.email || '')).map(([id]) => id).sort(), 'every enquiry with an e-mail address, and no other');
  const acts = items(runs, 'CRM activity record (log_activity, dummy)');
  assert.deepStrictEqual(acts.map(a => a.id).sort(), sent.map(s => s.id).sort(), 'one activity per mail');
  for (const a of acts) {
    const mail = sent.find(s => s.id === a.id).sent_mail;
    assert.strictEqual(a.logged_activity.email, mail.to); assert.strictEqual(a.logged_activity.activity, 'Reply sent: ' + mail.text);
    assert.match(a.logged_activity.first_reply_at, /^\d{4}-\d{2}-\d{2}T/); assert.ok(a.logged_activity.approved_by);
    checked++;
  }
});

// The record names the file it ran by sha256: a changed workflow.json makes it a record of another file, and this fails.
function sameRecord(slug, record, lastNode) {
  const dir = path.join(__dirname, '..', 'flows', slug);
  const records = fs.readdirSync(dir).filter(f => /^n8n-run-\d{4}-\d{2}-\d{2}\.txt$/.test(f)).sort();
  assert.ok(records.length, 'no n8n-run-<date>.txt beside the file');
  const text = fs.readFileSync(path.join(dir, records[records.length - 1]), 'utf8');
  const sha = require('crypto').createHash('sha256').update(fs.readFileSync(path.join(dir, 'workflow.json'))).digest('hex');
  assert.strictEqual((text.match(/^# file sha256 ([0-9a-f]{64})$/m) || [])[1], sha, 'the record is of another file: run the file in n8n again');
  const blocks = text.split(/^== /m).slice(1);
  assert.ok(blocks.length >= 1, 'no n8n version in the record');
  for (const b of blocks) {
    const lines = b.split('\n'), head = lines[0];
    assert.match(head, /^n8n (\d+\.\d+\.\d+) \(n8nio\/n8n@sha256:[0-9a-f]{64}\) docker exit 0, n8n --version says \1$/, head);
    assert.ok(lines.includes(`status: success   finished: true   mode: cli   last node: ${lastNode}`), head);
    const got = {};
    for (const l of lines) { const m = l.match(/^  (.*?\S)\s+(\d+(?:\/\d+)?(?: \+ \d+(?:\/\d+)?)*)$/); if (m) got[m[1]] = m[2]; }
    for (const [name, want] of Object.entries(record)) {
      if (want === '0') assert.ok(!(name in got), `${head}: "${name}" gave items`); else assert.strictEqual(got[name], want, `${head}: "${name}"`);
      checked++;
    }
    assert.strictEqual(Object.keys(got).length, Object.values(record).filter(v => v !== '0').length, `${head}: a node the counts above do not name`);
  }
}

test('leads: the n8n run record names this file by its sha256 and states the counts above for every n8n version in it', () => {
  sameRecord('no-lead-left-waiting', N8N_LEADS, 'Nothing sent, no activity');
});

test('leads: the counts do not depend on the day it runs (only the time stamps do)', async () => {
  const wf = load('no-lead-left-waiting');
  const a = await run(wf, { now: '2026-12-04T10:00:00Z' }), b = await run(wf, { now: '2027-06-30T23:30:00Z' });
  for (const n of Object.keys(N8N_LEADS)) { assert.strictEqual(counts(a, n), counts(b, n), n); checked++; }
});

// ---- quotes out the same day ----
// n8n 2.47.7, 2.49.7 and 3.4.1, 7 Dec 2026, Manual Trigger, every real node disabled: items out per node (IF: true/false)
const N8N_QUOTES = {
  'Run by hand': '1', 'Form store: new requests (read_requests, real)': '1', 'Read fixture: requests (read_requests, dummy)': '1',
  'Price list (read_prices, real)': '1', 'Read fixture: price list (read_prices, dummy)': '1', 'Quote log (read_log, real)': '1',
  'Read fixture: quote log (read_log, dummy)': '1', 'Replies on sent quotes (read_replies, real)': '1',
  'Read fixture: replies (read_replies, dummy)': '1', 'Four sources': '4', 'Sources answered? (sources_ok)': '1', 'Sources ok?': '1/0',
  'Price the requests (price_lines)': '5', 'Due follow-ups (due_followups)': '1', 'Replies to the log (due_followups)': '1',
  'Quotes and follow-ups': '6', 'Compose and check (compose)': '6', 'To the customer? (approve_send)': '3/3',
  'The owner approves (approve_send, real)': '1 + 1 + 1', 'Simulated click (dummy)': '1 + 1 + 1', 'Approved and in line? (send)': '1/0 + 1/0 + 1/0',
  'Mail the customer (send, real)': '1 + 1 + 1', 'Sent mail record (send, dummy)': '1 + 1 + 1', 'Owner gets the list (approve_send, real)': '3',
  'Owner list record (approve_send, dummy)': '3', 'Everything that happened': '7', 'Quote rows (log_row)': '7',
  'Quote log: write rows (log_row, real)': '7', 'Quote log record (log_row, dummy)': '7', 'Jobs to book (book_job)': '1',
  'Book the job (book_job, real)': '1', 'Calendar record (book_job, dummy)': '1', 'Event id to the log (book_job)': '1',
  'Quote log: event id (book_job, real)': '1', 'Event id record (book_job, dummy)': '1',
  'Loop: one quote at a time (approve_send)': '0/1 + 0/1 + 0/1 + 3/0', 'This quote (approve_send)': '1 + 1 + 1',
  'Approved? (approve_send)': '1/0 + 1/0 + 1/0', 'Approved: checked again (approve_send)': '1 + 1 + 1', 'Quote mailed (send)': '1 + 1 + 1',
  'Every 15 minutes': '0', 'Stop alert text (stop_alert)': '0', 'Stop alert (stop_alert, real)': '0', 'Stop alert record (stop_alert, dummy)': '0',
  'Declined: nothing sent (send)': '0',
};

test('quotes: the stand-in gives the item counts n8n gave, node by node', async () => {
  const wf = load('quotes-out-same-day');
  sameCounts(wf, await run(wf), N8N_QUOTES);
});

test('quotes: the n8n run record names this file by its sha256 and states the counts above for every n8n version in it', () => {
  sameRecord('quotes-out-same-day', N8N_QUOTES, 'Event id record (book_job, dummy)');
});

test('quotes: a request that cannot be priced goes to the owner only, at a fixed address; a customer gets mail only after the click', async () => {
  const wf = load('quotes-out-same-day');
  const owner = wf.nodes.find(n => n.name === 'Owner gets the list (approve_send, real)').parameters.toEmail;
  assert.match(owner, /^[^={]+@[^}]+$/, 'the owner list node has a fixed address, not one read from the item');
  const runs = await run(wf);
  const composed = items(runs, 'Compose and check (compose)');
  for (const c of composed.filter(x => !x.to_customer)) { assert.strictEqual(c.mail.to, owner, `${c.quote_id}: addressed to ${c.mail.to}`); checked++; }
  const toOwner = items(runs, 'Owner list record (approve_send, dummy)').map(i => i.quote_id).sort();
  assert.deepStrictEqual(toOwner, ['Q-3102', 'Q-3103', 'Q-3104']);
  const sent = items(runs, 'Sent mail record (send, dummy)');
  // the click answers { data: { approved } } with no quote in it; the quote after the click is taken back by name
  assert.ok(items(runs, 'Simulated click (dummy)').every(i => i.data && i.data.approved === true && !('quote_id' in i)));
  const clicked = items(runs, 'Approved: checked again (approve_send)').filter(i => i.send).map(i => i.quote_id).sort();
  assert.deepStrictEqual(sent.map(s => s.quote_id).sort(), clicked);
  for (const s of sent) { assert.ok(!toOwner.includes(s.quote_id), `${s.quote_id} went to a customer`); assert.notStrictEqual(s.mail.to, owner); checked++; }
});

test('quotes: the total is the sum of the lines, and a reply on a sent quote is written to the log as replied', async () => {
  const runs = await run(load('quotes-out-same-day'));
  const q = items(runs, 'Compose and check (compose)').find(i => i.quote_id === 'Q-3101');
  assert.match(q.mail.body, /^Net €630\.00$/m); assert.match(q.mail.body, /^VAT €126\.20$/m); assert.match(q.mail.body, /^Total €756\.20$/m);
  assert.match(q.opening, /comes to €756\.20 including VAT/);
  const log = items(runs, 'Quote log record (log_row, dummy)');
  assert.strictEqual(log.find(r => r.quote_id === 'Q-3052').status, 'replied');
  assert.deepStrictEqual(items(runs, 'Due follow-ups (due_followups)').map(f => f.row.quote_id), ['Q-3050'], 'one follow-up, not to the quote with a reply');
  checked += 3;
});

test('quotes: the counts do not depend on the day it runs (the example run date is in its data)', async () => {
  const wf = load('quotes-out-same-day');
  const a = await run(wf, { now: '2026-12-04T10:00:00Z' }), b = await run(wf, { now: '2027-06-30T23:30:00Z' });
  for (const n of Object.keys(N8N_QUOTES)) { assert.strictEqual(counts(a, n), counts(b, n), n); checked++; }
});

// ---- documents filed, and who is late ----
// n8n 2.47.7, 2.49.7 and 3.4.1, 7 Dec 2026, Manual Trigger, every real node disabled: items out per node (IF: true/false)
const N8N_DOCS = {
  'Run by hand': '1', 'Upload inbox (read_uploads, real)': '1', 'Read fixture: uploads (read_uploads, dummy)': '1',
  'CRM contacts (read_crm, real)': '1', 'Read fixture: CRM contacts (read_crm, dummy)': '1', 'Request log (read_request_log, real)': '1',
  'Read fixture: request log (read_request_log, dummy)': '1', 'Own log (read_own_log, real)': '1',
  'Read fixture: own log (read_own_log, dummy)': '1', 'Four sources': '4', 'Sources answered? (sources_ok)': '1', 'Sources ok?': '1/0',
  'File plan (file_plan)': '1', 'Files to file (file_upload)': '2', 'File in client folder (file_upload, real)': '2',
  'Filed (file_upload, dummy)': '2', 'Notes for not filed (not_filed_note)': '2', 'Note to dossier manager (not_filed_note, real)': '2',
  'Note sent (not_filed_note, dummy)': '2', 'Who is late (who_late)': '1', 'Compose reminders (compose_reminder)': '1',
  'One item per reminder (approve_reminder)': '2', 'A reminder to approve?': '2/0', 'Approve: dossier manager (approve_reminder, real)': '1 + 1',
  'Approved (approve_reminder, dummy)': '1 + 1', 'Mail the client (send_reminder, real)': '1 + 1', 'Reminder sent (send_reminder, dummy)': '1 + 1',
  'Back to one item (send_reminder)': '1', 'Log rows (log_rows)': '4', 'Own log rows (log_rows, real)': '4', 'A row to write?': '4/0',
  'Log rows written (log_rows, dummy)': '4', 'Reconcile (reconcile)': '1', 'Anything to alert?': '0/1', 'Approved? (approve_reminder)': '1/0 + 1/0',
  'Loop: one reminder at a time (approve_reminder)': '0/1 + 0/1 + 2/0', 'This reminder (approve_reminder)': '1 + 1',
  'Approved: the reminder (approve_reminder)': '1 + 1', 'Reminder mailed (send_reminder)': '1 + 1', 'Every day 08:00': '0',
  'Stop alert text (stop_alert)': '0', 'Stop alert (stop_alert, real)': '0', 'Stop alert sent (stop_alert, dummy)': '0',
  'Alert (missing_alert, real)': '0', 'Alert sent (missing_alert, dummy)': '0', 'Declined: nothing sent': '0',
};

test('documents: the stand-in gives the item counts n8n gave, node by node', async () => {
  const wf = load('documents-filed-and-chased');
  sameCounts(wf, await run(wf), N8N_DOCS);
});

test('documents: the n8n run record names this file by its sha256 and states the counts above for every n8n version in it', () => {
  sameRecord('documents-filed-and-chased', N8N_DOCS, 'Anything to alert?');
});

test('documents: each upload ends filed, not filed or not known; none twice; nothing goes back to a sender', async () => {
  const runs = await run(load('documents-filed-and-chased'));
  const plans = items(runs, 'File plan (file_plan)')[0].plans;
  const end = Object.fromEntries(plans.map(p => [p.upload_id, p.status + (p.already ? ' before' : '')]));
  assert.deepStrictEqual(end, { 'UP-4000': 'filed before', 'UP-4001': 'filed', 'UP-4002': 'filed', 'UP-4003': 'not filed', 'UP-4004': 'not known' });
  const filed = items(runs, 'Filed (file_upload, dummy)');
  assert.deepStrictEqual(filed.map(f => f.stored_as), ['Clients/ADM-1002/2026-10/INVOICE-PARTS-NOV.PDF', 'Clients/ADM-1003/unsorted/till-receipt.jpg']);
  const notes = items(runs, 'Note sent (not_filed_note, dummy)');
  assert.deepStrictEqual(notes.map(n => [n.upload_id, n.to]), [['UP-4003', 'will.dossier@example.com'], ['UP-4004', 'office@example.com']]);
  const senders = new Set(plans.map(p => p.sender_email.trim().toLowerCase()));
  for (const m of [...notes, ...items(runs, 'Reminder sent (send_reminder, dummy)')]) {
    if (m.upload_id) assert.ok(!senders.has(String(m.to).toLowerCase()), `${m.upload_id}: a note went to its sender`);
    checked++;
  }
  checked += 3;
});

test('documents: a reminder only for a request 6 days old or more, not reminded before, after the click, from its dossier manager; n/a stays n/a', async () => {
  const runs = await run(load('documents-filed-and-chased'));
  const late = items(runs, 'Who is late (who_late)')[0].late;
  const st = Object.fromEntries(late.map(l => [`${l.client} ${l.period}`, `${l.status} / ${l.reminder}`]));
  assert.deepStrictEqual(st, {
    'Demo Bakery 2026-10': 'late 8 days / ready', 'Demo Bikes 2026-10': 'answered / none', 'Demo Hair Salon 2026-10': 'complete / none',
    'Demo Print Shop 2026-10': 'late 9 days / ready', 'Demo Dentist 2026-Q4': 'late 5 days / follow-up', 'Demo Dentist 2026-Q3': 'late 15 days / already reminded',
  });
  assert.ok(items(runs, 'Approved (approve_reminder, dummy)').every(a => a.data && a.data.approved === true && !('administration_id' in a)));
  const approved = items(runs, 'Approved: the reminder (approve_reminder)').filter(a => a.send === true).map(a => a.administration_id);
  const sent = items(runs, 'Reminder sent (send_reminder, dummy)');
  assert.deepStrictEqual(sent.map(r => r.administration_id), ['ADM-1001', 'ADM-1004']);
  assert.deepStrictEqual(sent.map(r => r.administration_id), approved, 'a reminder goes out only after its click');
  const crm = new Map(items(runs, 'File plan (file_plan)')[0].parts.crm.contacts.map(c => [c.administration_id, c]));
  for (const r of sent) {
    assert.strictEqual(r.to, crm.get(r.administration_id).email, `${r.client}: to its contact`);
    assert.strictEqual(r.from, crm.get(r.administration_id).dossier_manager_email, `${r.client}: from its dossier manager`);
    checked++;
  }
  const bakery = sent.find(r => r.client === 'Demo Bakery').body;
  assert.match(bakery, /^Bank lines without a document: 3$/m); assert.match(bakery, /^Total: €1,530\.00$/m);
  const print = sent.find(r => r.client === 'Demo Print Shop').body;
  assert.match(print, /^Bank lines without a document: n\/a$/m); assert.match(print, /^Total: n\/a$/m); assert.doesNotMatch(print, /€0\.00|: 0$/m);
  const log = items(runs, 'Log rows written (log_rows, dummy)');
  assert.deepStrictEqual(log.map(r => `${r.kind} ${r.administration_id}`), ['filed ADM-1002', 'filed ADM-1003', 'reminder ADM-1001', 'reminder ADM-1004']);
  checked += 4;
});

test('documents: the counts do not depend on the day it runs (the example run date is in its data)', async () => {
  const wf = load('documents-filed-and-chased');
  const a = await run(wf, { now: '2026-12-04T10:00:00Z' }), b = await run(wf, { now: '2027-06-30T23:30:00Z' });
  for (const n of Object.keys(N8N_DOCS)) { assert.strictEqual(counts(a, n), counts(b, n), n); checked++; }
});

// ---- orders in, without retyping ----
// n8n 2.47.7, 2.49.7 and 3.4.1, 7 Dec 2026, Manual Trigger, every real node disabled (the model too): items out per node
const N8N_ORDERS = {
  'Run by hand': '1', 'Read fixture: order emails (read_email, dummy)': '6', 'Numbers out of the text (remove_numbers)': '6',
  'Claude copies the fields (read_fields, real model step)': '6', 'Claude copies the fields (read_fields, dummy)': '6',
  'Check the words (check_words)': '6', 'Fixed forms (normalise)': '6', 'Check the review line (check_line)': '6',
  'Complaint words (person_first)': '6', 'Approval text (approve_fields)': '6', 'Sales owner approves (approve_fields)': '1 + 1 + 1 + 1 + 1 + 1',
  'Simulated click (approve_fields, dummy)': '1 + 1 + 1 + 1 + 1 + 1', 'Approved? (approve_fields)': '1/0 + 1/0 + 1/0 + 1/0 + 1/0 + 1/0',
  'Review rows (write_review)': '1 + 1 + 2 + 1 + 1 + 1', 'Review table: add rows (write_review, real)': '7',
  'Review table rows (write_review, dummy)': '7', 'Loop: one email at a time (approve_fields)': '0/1 + 0/1 + 0/1 + 0/1 + 0/1 + 0/1 + 7/0',
  'This email (approve_fields)': '1 + 1 + 1 + 1 + 1 + 1', 'Rows to write (write_review)': '7', 'Order email arrives (read_email, real)': '0',
  'Claude Haiku 5.5': '0', 'Declined: no row': '0',
};

test('orders: the stand-in gives the item counts n8n gave, node by node', async () => {
  const wf = load('orders-email-read');
  sameCounts(wf, await run(wf), N8N_ORDERS);
});

test('orders: the n8n run record names this file by its sha256 and states the counts above for every n8n version in it', () => {
  sameRecord('orders-email-read', N8N_ORDERS, 'Review table rows (write_review, dummy)');
});

test('orders: the IBAN is taken out before the model step and is in no later output', async () => {
  const wf = load('orders-email-read');
  const runs = await run(wf);
  const mails = items(runs, 'Read fixture: order emails (read_email, dummy)');
  const iban = mails.map(m => JSON.stringify(m)).join('').match(/PT50[\d ]+\d/);
  assert.ok(iban, 'the example data holds an IBAN');
  const shown = items(runs, 'Numbers out of the text (remove_numbers)');
  assert.deepStrictEqual(shown.filter(s => s.numbers_removed).map(s => [s.case_id, s.removed_kinds]), [['fx-06', ['bank']]]);
  const digits = iban[0].replace(/ /g, '');
  for (const n of wf.nodes.map(x => x.name).filter(x => runs[x])) {
    const n0 = wf.nodes.find(x => x.name === n);
    if (/^Read fixture/.test(n) || n0.position[0] <= wf.nodes.find(x => x.name === 'Numbers out of the text (remove_numbers)').position[0] && n !== 'Numbers out of the text (remove_numbers)') continue;
    const text = JSON.stringify(items(runs, n));
    assert.ok(!text.includes(iban[0]) && !text.replace(/ /g, '').includes(digits), `"${n}" passes the IBAN on`);
    checked++;
  }
});

test('orders: the 7 rows the flow builds are the rows of the review table, each after the click', async () => {
  const runs = await run(load('orders-email-read'));
  const built = items(runs, 'Review rows (write_review)');
  assert.deepStrictEqual(built, items(runs, 'Review table rows (write_review, dummy)'));
  const row = c => built.filter(r => r.customer === c).map(r => `${r.items} | ${r.requested_date} | ${r.missing} | ${r.person_first}`);
  assert.deepStrictEqual(row('Harbour Bakery'), ['8 boxes oat milk; 4 bags cocoa powder | 2026-12-04 |  | false']);
  assert.deepStrictEqual(row('Corner Cafe'), ['12 bottles vanilla syrup; 20 cartons oat milk | 2026-12-07 |  | false']);
  assert.deepStrictEqual(row('Garden Tea House'), ['10 bags green tea |  | requested date | false']);
  assert.deepStrictEqual(row('Old Town Deli'), ['5 cases paper cups | 2026-12-08 |  | true']);
  assert.deepStrictEqual(built.filter(r => r.case_id === 'fx-03').map(r => r.customer), ['Marina Snack Bar', 'Marina Snack Bar Terrace']);
  // one e-mail per click: round k of "This email" is the e-mail the k-th answer is about
  const mails = runs['This email (approve_fields)'].map(r => r.outputs[0][0].json.case_id);
  const answers = runs['Simulated click (approve_fields, dummy)'].map(r => r.outputs[0][0].json.data.approved);
  assert.strictEqual(mails.length, answers.length);
  const clicked = new Set(mails.filter((m, k) => answers[k] === true));
  for (const r of built) { assert.ok(clicked.has(r.case_id), `${r.case_id}: a row without a click`); checked++; }
  checked += 6;
});

test('orders: the counts do not depend on the day it runs (the e-mails carry their own date)', async () => {
  const wf = load('orders-email-read');
  const a = await run(wf, { now: '2026-12-04T10:00:00Z' }), b = await run(wf, { now: '2027-06-30T23:30:00Z' });
  for (const n of Object.keys(N8N_ORDERS)) { assert.strictEqual(counts(a, n), counts(b, n), n); checked++; }
});

test('the tests above checked something (a loop over nothing fails here)', () => {
  assert.ok(checked >= 250, `${checked} checks`);
  console.log(`# ${checked} checks on the example flows`);
});
