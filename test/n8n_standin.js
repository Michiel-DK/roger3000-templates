'use strict';
// A STAND-IN FOR n8n, for these tests only. It is not n8n and proves nothing about n8n itself. It runs a workflow file
// from its Manual Trigger, node by node, the way n8n runs it ("executionOrder": "v1"), for the node types and settings
// the example flows in flows/ use, and throws on anything else, so it never guesses:
//   - Manual Trigger: one empty item;
//   - a disabled node: passes its input on, unchanged, on its first output (what n8n does with a disabled node);
//   - Code ("Run Once for All Items"): runs jsCode with $input, $('Node name').first() / .all(), $now, $execution.id (a
//     fixed made-up id), and a require()
//     that refuses everything, as n8n does when no built-in module is allowed;
//   - If (version 2): the conditions the files use (boolean true, number lt, number gt), "and"; true items on output 0, false on 1;
//   - Merge (version 3, append): waits for every input, then passes them on in input order. An input that never gets
//     data does not hold the merge forever: at the end of the run it runs with what it has, as n8n v1 does;
//   - depth first: the nodes a node feeds run before anything queued earlier, top-left first on the canvas (n8n v1);
//   - a node with several connections into one input runs once per batch that arrives (n8n v1); an empty output runs
//     nothing after it;
//   - Loop Over Items (splitInBatches version 3, no reset option): its first run keeps the items and puts the first batch
//     (batchSize, default 1) on output 1 ("loop"); every later run adds its input to the items done and puts the next
//     batch on output 1, or, with none left, every item done on output 0 ("done"), as n8n's Loop Over Items v3 does.
// The result is every node's runs, each with its outputs, so a test can compare the counts with those of a real n8n run.
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function makeNow(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`stand-in: bad now ${iso}`);
  const known = {
    toISO: () => d.toISOString().replace('Z', '+00:00').replace(/\.\d{3}\+/, '.000+'),
    toFormat: f => { if (f !== 'yyyy-MM-dd') throw new Error(`stand-in: $now.toFormat(${f}) is not modelled`); return d.toISOString().slice(0, 10); },
  };
  return new Proxy(known, { get(t, k) { if (k in t) return t[k]; throw new Error(`stand-in: $now.${String(k)} is not modelled`); } });
}

function expression(v, json, $, $now) {
  if (typeof v !== 'string' || !v.startsWith('=')) return v;
  const m = v.match(/^=\{\{([\s\S]*)\}\}$/);
  if (!m) throw new Error(`stand-in: expression ${v} is not modelled`);
  return new Function('$json', '$', '$now', `return (${m[1]});`)(json, $, $now);
}

function ifNode(node, items, $, $now) {
  const p = node.parameters;
  if (node.typeVersion < 2) throw new Error(`stand-in: If version ${node.typeVersion} is not modelled`);
  if ((p.conditions.combinator || 'and') !== 'and') throw new Error('stand-in: If combinator other than "and" is not modelled');
  const strict = p.conditions.options && p.conditions.options.typeValidation === 'strict';
  const yes = [], no = [];
  for (const it of items) {
    const ok = p.conditions.conditions.every(c => {
      const left = expression(c.leftValue, it.json, $, $now), right = expression(c.rightValue, it.json, $, $now);
      const op = `${c.operator.type}:${c.operator.operation}`;
      if (op === 'boolean:true') {
        if (strict && typeof left !== 'boolean') throw new Error(`stand-in: "${node.name}" strict boolean got ${typeof left}`);
        return left === true || (!strict && left === 'true');
      }
      if (op === 'number:lt') return Number(left) < Number(right);
      if (op === 'number:gt') return Number(left) > Number(right);
      throw new Error(`stand-in: If operator ${op} is not modelled`);
    });
    (ok ? yes : no).push(it);
  }
  return [yes, no];
}

function run(wf, opts) {
  const o = Object.assign({ now: '2026-12-04T10:00:00Z', require: name => { throw new Error(`Cannot find module '${name}' [line 1] (n8n refuses built-in modules unless they are allowed)`); } }, opts || {});
  const $now = makeNow(o.now);
  const byName = new Map(wf.nodes.map(n => [n.name, n]));
  const runs = {}; // name -> [{ outputs: [[items], ...] }]
  const out = name => {
    const r = runs[name];
    if (!r) throw new Error(`stand-in: $('${name}') has not run yet`);
    const items = r[r.length - 1].outputs[0];
    return { first: () => items[0], all: () => items, get item() { throw new Error('stand-in: $(...).item (paired items) is not modelled'); } };
  };
  const queue = [];
  const waiting = new Map(); // merge name -> { inputs: [] }
  const loops = new Map(); // Loop Over Items name -> { left: [], done: [] }
  const deliver = (from, outputs) => {
    const conns = (wf.connections[from] || {}).main || [];
    const next = [];
    outputs.forEach((items, oi) => {
      if (!items || !items.length) return;
      for (const c of conns[oi] || []) {
        const to = byName.get(c.node);
        if (!to) throw new Error(`stand-in: connection to unknown node ${c.node}`);
        if (to.type === 'n8n-nodes-base.merge' && !to.disabled) {
          const w = waiting.get(to.name) || { inputs: [] };
          if (w.inputs[c.index]) throw new Error(`stand-in: "${to.name}" input ${c.index} got data twice (not modelled)`);
          w.inputs[c.index] = items; waiting.set(to.name, w);
          const n = to.parameters.numberInputs || 2;
          if (w.inputs.filter(Boolean).length === n) { waiting.delete(to.name); next.push([to, w.inputs]); }
        } else next.push([to, [items]]);
      }
    });
    // depth first, as n8n v1: the nodes this one feeds run before anything queued earlier, top-left first on the canvas
    next.sort((a, b) => (a[0].position[1] - b[0].position[1]) || (a[0].position[0] - b[0].position[0]));
    queue.unshift(...next);
  };
  const exec = async (node, inputs) => {
    const items = inputs[0] || [];
    let outputs;
    if (node.disabled) outputs = [inputs.flat().filter(Boolean)];
    else if (node.type === 'n8n-nodes-base.manualTrigger') outputs = [[{ json: {} }]];
    else if (node.type === 'n8n-nodes-base.code') {
      if (node.parameters.mode && node.parameters.mode !== 'runOnceForAllItems') throw new Error(`stand-in: Code mode ${node.parameters.mode} is not modelled`);
      const input = items.map(i => ({ json: JSON.parse(JSON.stringify(i.json)) }));
      const fn = new AsyncFunction('$input', '$', '$now', '$execution', 'require', node.parameters.jsCode);
      const r = await fn({ all: () => input, first: () => input[0] }, out, $now, { id: 'stand-in-1' }, o.require);
      if (!Array.isArray(r)) throw new Error(`stand-in: "${node.name}" returned ${typeof r}, not an array`);
      outputs = [r.map(x => (x && x.json ? { json: x.json } : { json: x }))];
    } else if (node.type === 'n8n-nodes-base.if') outputs = ifNode(node, items, out, $now);
    else if (node.type === 'n8n-nodes-base.splitInBatches') {
      if (node.typeVersion !== 3) throw new Error(`stand-in: Loop Over Items version ${node.typeVersion} is not modelled`);
      if ((node.parameters.options || {}).reset) throw new Error('stand-in: Loop Over Items with reset is not modelled');
      const size = node.parameters.batchSize === undefined ? 1 : node.parameters.batchSize;
      let st = loops.get(node.name);
      if (!st) { st = { left: items.slice(), done: [] }; loops.set(node.name, st); } else st.done.push(...items);
      const next = st.left.splice(0, size);
      outputs = next.length ? [[], next] : [st.done.slice(), []];
    } else if (node.type === 'n8n-nodes-base.merge') {
      if (node.parameters.mode && node.parameters.mode !== 'append') throw new Error(`stand-in: Merge mode ${node.parameters.mode} is not modelled`);
      outputs = [inputs.flat().filter(Boolean)];
    } else throw new Error(`stand-in: node type ${node.type} ("${node.name}") is enabled and not modelled`);
    outputs = outputs.map(list => JSON.parse(JSON.stringify(list)));
    (runs[node.name] = runs[node.name] || []).push({ outputs });
    deliver(node.name, outputs);
  };
  return (async () => {
    const starts = wf.nodes.filter(n => n.type === 'n8n-nodes-base.manualTrigger' && !n.disabled);
    if (starts.length !== 1) throw new Error(`stand-in: ${starts.length} enabled Manual Triggers, need 1`);
    queue.push([starts[0], []]);
    for (let steps = 0; queue.length || waiting.size; steps++) {
      if (steps > 10000) throw new Error('stand-in: more than 10000 node runs');
      if (!queue.length) { const [name, w] = waiting.entries().next().value; waiting.delete(name); queue.push([byName.get(name), w.inputs]); }
      const [node, inputs] = queue.shift();
      await exec(node, inputs);
    }
    return runs;
  })();
}

// The counts in the shape of an n8n run record: per run, the item count of each output joined by "/", runs joined by " + ".
function counts(runs, name) {
  const r = runs[name];
  if (!r) return '0';
  return r.map(x => x.outputs.map(o => o.length).join('/')).join(' + ');
}

module.exports = { run, counts, label: 'STAND-IN, not n8n (test/n8n_standin.js)' };
