'use strict';
// A small evaluator for the Make formulas (IML) that make/workflows/message-check-light.blueprint.json uses, so a
// test can run the committed blueprint without a Make account. It is NOT Make: it knows only the functions and
// operators that blueprint uses, and it copies the behaviour the Make runs of 23 Nov 2026 showed (see
// make/message-check-light.md, "Limits found in the Make runs"). Anything else throws, so a new function in the
// blueprint fails the test instead of being guessed.
//
//   runScenario(blueprint, inputs) -> the ReturnData outputs
//
// Behaviour copied from the Make runs (not from documentation):
//   - replace(text; "/p/x"; r) is a regex replace only when the pattern text has exactly one flag letter; with none
//     or several it is a plain-text replace of every occurrence (so /gi matches nothing in normal text).
//   - a Set variables value that comes out as "" is stored as empty (undefined); a replace() whose replacement is
//     empty that way returns the text unchanged.
//   - a value that is one {{...}} keeps its type (number, boolean, array); anything else is text.

function tokenize(src) {
  const out = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"') { const j = src.indexOf('"', i + 1); if (j < 0) throw new Error('unterminated string'); out.push({ t: 'str', v: src.slice(i + 1, j) }); i = j + 1; continue; }
    const two = src.slice(i, i + 2);
    if (['!=', '<=', '>='].includes(two)) { out.push({ t: 'op', v: two }); i += 2; continue; }
    if ('();|&=<>+-'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    const m = src.slice(i).match(/^(\d+(?:\.\d+)?)/);
    if (m && !/^\d+\.[A-Za-z_]/.test(src.slice(i))) { out.push({ t: 'num', v: Number(m[1]) }); i += m[1].length; continue; }
    const r = src.slice(i).match(/^(\d+\.[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*)/);
    if (r) { out.push({ t: 'id', v: r[1] }); i += r[1].length; continue; }
    throw new Error(`unexpected "${c}" in ${src}`);
  }
  return out;
}
const PREC = { '|': 1, '&': 2, '=': 3, '!=': 3, '<': 3, '>': 3, '<=': 3, '>=': 3, '+': 4, '-': 4 };
function parse(src) {
  const tk = tokenize(src); let p = 0;
  const peek = () => tk[p], next = () => tk[p++];
  const expect = v => { const t = next(); if (!t || t.v !== v) throw new Error(`expected ${v} in ${src}`); };
  function primary() {
    const t = next();
    if (!t) throw new Error(`unexpected end in ${src}`);
    if (t.t === 'str') return { k: 'lit', v: t.v };
    if (t.t === 'num') return { k: 'lit', v: t.v };
    if (t.v === '(') { const e = expr(0); expect(')'); return e; }
    if (t.t === 'id') {
      if (peek() && peek().v === '(') {
        next(); const args = [];
        if (peek().v !== ')') { args.push(expr(0)); while (peek().v === ';') { next(); args.push(expr(0)); } }
        expect(')'); return { k: 'call', f: t.v, args };
      }
      if (/^\d+\./.test(t.v)) return { k: 'ref', v: t.v };
      return { k: 'kw', v: t.v };
    }
    throw new Error(`unexpected ${t.v} in ${src}`);
  }
  function expr(min) {
    let left = primary();
    while (peek() && peek().t === 'op' && PREC[peek().v] > min) { const op = next().v; left = { k: 'bin', op, l: left, r: expr(PREC[op]) }; }
    return left;
  }
  const e = expr(0); if (p !== tk.length) throw new Error(`trailing tokens in ${src}`); return e;
}
const KW = { true: true, false: false, newline: '\n', emptystring: '', space: ' ', null: undefined };
const str = v => (v === undefined || v === null ? '' : Array.isArray(v) ? v.join(', ') : String(v));
const empty = v => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
function asRegex(p) {
  const m = /^\/([\s\S]*)\/([a-z]*)$/.exec(p);
  return m && m[2].length === 1 ? new RegExp(m[1], m[2]) : null;
}
const FN = {
  replace(text, pat, rep) {
    const t = str(text);
    if (rep === undefined) return t;                     // empty mapped replacement: no-op (seen in Make)
    const re = asRegex(str(pat));
    return re ? t.replace(re, str(rep)) : t.split(str(pat)).join(str(rep));
  },
  length: v => (Array.isArray(v) ? v.length : str(v).length),
  trim: v => str(v).trim(),
  join: (a, sep) => (Array.isArray(a) ? a.map(str).join(str(sep)) : str(a)),
  ifempty: (a, b) => (empty(a) ? b : a),
  lower: v => str(v).toLowerCase(),
  base64: v => Buffer.from(str(v), 'utf8').toString('base64'),
};
function evaluate(node, ctx) {
  switch (node.k) {
    case 'lit': return node.v;
    case 'kw': if (!(node.v in KW)) throw new Error(`unknown keyword ${node.v}`); return KW[node.v];
    case 'ref': { const [id, name] = node.v.split('.'); return (ctx[id] || {})[name]; }
    case 'call': {
      if (node.f === 'if') { return truthy(evaluate(node.args[0], ctx)) ? evaluate(node.args[1], ctx) : evaluate(node.args[2], ctx); }
      if (!FN[node.f]) throw new Error(`unknown function ${node.f}`);
      return FN[node.f](...node.args.map(a => evaluate(a, ctx)));
    }
    case 'bin': {
      const a = evaluate(node.l, ctx), b = evaluate(node.r, ctx);
      switch (node.op) {
        case '|': return truthy(a) || truthy(b);
        case '&': return truthy(a) && truthy(b);
        case '=': return str(a) === str(b);
        case '!=': return str(a) !== str(b);
        case '<': return Number(a) < Number(b);
        case '>': return Number(a) > Number(b);
        case '<=': return Number(a) <= Number(b);
        case '>=': return Number(a) >= Number(b);
        case '+': return Number(a) + Number(b);
        case '-': return Number(a) - Number(b);
      }
    }
  }
  throw new Error(`cannot evaluate ${JSON.stringify(node)}`);
}
const truthy = v => !(v === false || v === undefined || v === null || v === '' || v === 0 || v === 'false');
// A mapped value: text with {{...}} parts. One part alone keeps its type.
function template(value, ctx) {
  const parts = []; let i = 0; const s = String(value);
  while (i < s.length) {
    const a = s.indexOf('{{', i);
    if (a < 0) { parts.push(s.slice(i)); break; }
    if (a > i) parts.push(s.slice(i, a));
    const b = s.indexOf('}}', a);
    if (b < 0) throw new Error(`unclosed {{ in ${s}`);
    parts.push({ v: evaluate(parse(s.slice(a + 2, b)), ctx) }); i = b + 2;
  }
  if (parts.length === 1 && typeof parts[0] === 'object') return parts[0].v;
  return parts.map(p => (typeof p === 'object' ? str(p.v) : p)).join('');
}
function runScenario(blueprint, inputs) {
  const ctx = {}; let out = null;
  for (const m of blueprint.flow) {
    if (m.module === 'scenario-service:StartSubscenario') ctx[m.id] = { ...inputs };
    else if (m.module === 'util:SetVariables') {
      const vals = {};
      for (const { name, value } of m.mapper.variables) { const v = template(value, ctx); vals[name] = v === '' ? undefined : v; }
      ctx[m.id] = vals;
    } else if (m.module === 'scenario-service:ReturnData') {
      out = Object.fromEntries(Object.entries(m.mapper).map(([k, v]) => [k, template(v, ctx)]));
    } else throw new Error(`module ${m.module} not known to this evaluator`);
  }
  return out;
}
// The rules the Make runs showed, as a lint over a blueprint: [] when clean.
function lint(blueprint) {
  const problems = [];
  for (const m of blueprint.flow) {
    const values = m.module === 'util:SetVariables' ? m.mapper.variables.map(v => [v.name, v.value]) : Object.entries(m.mapper || {});
    for (const [name, value] of values) {
      for (const f of String(value).match(/\{\{[\s\S]*?\}\}/g) || []) if (/[?$]/.test(f)) problems.push(`${m.id}.${name}: "?" or "$" inside {{...}}`);
      const p = /^\/[\s\S]*\/([a-z]*)$/.exec(String(value));
      if (p && p[1].length !== 1) problems.push(`${m.id}.${name}: a pattern needs exactly one flag, has "${p[1]}"`);
    }
  }
  return problems;
}
module.exports = { runScenario, lint, parse, template };
