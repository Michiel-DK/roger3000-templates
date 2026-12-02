'use strict';
// Seven deterministic checks on one drafted sentence against its facts row.
// Plain functions, no dependencies. Paste into an n8n Code node or run with node.

const leftOutWordList = name => new Proxy([], { get() { throw new Error(`word list ${name} is not in this en copy of checks.js: its word lists are LISTS.en of the language block`); } });
const STOPWORDS = leftOutWordList('STOPWORDS');
const JARGON = ['ad set','adset','ad group','bidding strategy','bid strategy','target cpa','target roas','roas','cpc','cpa','cpm','impression share','lookalike','placement','conversion value','campaign','daily budget','lifetime budget'];
const CAUSAL = leftOutWordList('CAUSAL');
const JUDGEMENT = leftOutWordList('JUDGEMENT');

function normNumber(s) {
  // "€1.200,50" -> "1200.50", "40%" -> "40", "12,5" -> "12.5", "-€1.640,00" / "€ -41,2" -> "-1640" / "-41.2"
  let t = s.replace(/[€$%\s]/g, '').replace(/^\u2212/, '-');
  const neg = /^-\d/.test(t);
  if (neg) t = t.slice(1);
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d+,\d+$/.test(t)) t = t.replace(',', '.');
  else t = t.replace(/,/g, '');
  const n = Number(t);
  return Number.isFinite(n) ? String(neg && n !== 0 ? -n : n) : null;
}
// The minus sign is part of the number ("-1640", "- 1640", "€ -41,2", "-€1.640,00", "−35"), but only when no digit or
// letter stands right before it: the hyphens of a date (02-04-2026, 2026-10-03) and of "Q-4" are not signs.
function numbersIn(text) {
  const found = text.match(/(?:(?<![\p{L}\p{N}])[-\u2212]\s?)?€?\s?(?:(?<![\p{L}\p{N}])[-\u2212]\s?)?\d[\d.,]*\s?%?/gu) || [];
  return found.map(t => normNumber(t.replace(/[.,]\s?$/, ''))).filter(Boolean);
}
function words(text) { return (text.match(/[\p{L}\p{N}€%.,-]+/gu) || []).filter(w => /[\p{L}\p{N}]/u.test(w)); }
function has(text, term, stem) { return new RegExp(`(^|[^\\p{L}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${stem ? '\\p{L}{0,3}' : ''}([^\\p{L}]|$)`, 'iu').test(text); }

// Agreed terms (opts.allow, a list the caller passes) and the string values the facts row carries verbatim (a
// campaign or rule name) are blanked out before the jargon match, so jargon inside them is not counted. Only when
// opts.allow is an array; with no opts the text is returned as is. The stopword share is read from the original text.
function stringLeaves(v) {
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(stringLeaves);
  if (v && typeof v === 'object') return Object.values(v).flatMap(stringLeaves);
  return [];
}
function maskAgreed(text, facts, opts) {
  if (!(opts && Array.isArray(opts.allow))) return text;
  const terms = [...opts.allow.filter(t => typeof t === 'string'), ...stringLeaves(facts)].filter(t => t.trim()).sort((a, b) => b.length - a.length);
  let out = text;
  for (const t of terms) out = out.replace(new RegExp(`(?<![\\p{L}])${t.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'giu'), ' ');
  return out;
}

const checks = {
  numbers(draft, facts) {
    const allowed = new Set((facts.numbers || []).map(n => normNumber(String(n))));
    if (facts.date) String(facts.date).split(/[-T :]/).filter(Boolean).forEach(x => allowed.add(normNumber(x))); // the event date is a fact: year, month, day
    const bad = numbersIn(draft).filter(n => !allowed.has(n));
    return bad.length ? `figure not in facts: ${bad.join(', ')}` : null;
  },
  actor(draft, facts) {
    const people = facts.people || [];
    const named = people.filter(p => has(draft, p));
    if (facts.actorIsPerson) {
      if (!has(draft, facts.actor)) return `actor ${facts.actor} not named`;
      const other = named.filter(p => p !== facts.actor);
      if (other.length) return `other person named: ${other.join(', ')}`;
    } else if (named.length) {
      return `rule made the change, draft names ${named.join(', ')}`;
    }
    if (facts.campaign && !has(draft, facts.campaign)) return `campaign ${facts.campaign} not named`;
    return null;
  },
  field(draft, facts) {
    if (!has(draft, facts.fieldLabel)) return `field label "${facts.fieldLabel}" missing`;
    const other = (facts.glossary || []).filter(l => l !== facts.fieldLabel && has(draft, l));
    return other.length ? `other field named: ${other.join(', ')}` : null;
  },
  length(draft) {
    const terminators = (draft.replace(/\d[.,]\d/g, '0').match(/[.!?](\s|$)/g) || []).length;
    if (terminators !== 1) return `${terminators} sentence terminators, need 1`;
    const n = words(draft).length;
    return n < 12 || n > 40 ? `${n} words, need 12–40` : null;
  },
  language(draft, facts, opts) {
    const ws = words(draft).map(w => w.toLowerCase().replace(/[.,]$/, ''));
    const share = ws.filter(w => STOPWORDS.includes(w)).length / Math.max(ws.length, 1);
    if (share < 0.15) return `stopword share ${(share * 100).toFixed(0)} %, need ≥ 15 %`;
    const jargon = JARGON.filter(j => has(maskAgreed(draft, facts, opts), j));
    return jargon.length ? `platform jargon: ${jargon.join(', ')}` : null;
  },
  reasons(draft, facts) {
    if (facts.reason) return null;
    const found = CAUSAL.filter(c => has(draft, c));
    return found.length ? `reason given without one in the facts: "${found.join('", "')}"` : null;
  },
  judgement(draft) {
    const found = JUDGEMENT.filter(j => has(draft, j, true)); // stem match
    return found.length ? `judgement word: ${found.join(', ')}` : null;
  },
};

function runAll(draft, facts, opts) {
  const out = {};
  for (const [name, fn] of Object.entries(checks)) out[name] = fn(draft, facts, opts); // null = pass, string = why it failed
  return out;
}

module.exports = { checks, runAll, numbersIn, normNumber, STOPWORDS, JARGON, CAUSAL, JUDGEMENT };
