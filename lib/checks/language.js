'use strict';
// The seven checks for English. This is the English copy of the checks library: the block between the "language
// begin" and "en reading end" marker lines below is, byte for byte, the language block the templates in n8n/ paste
// into their check Code nodes after checks.js (the example flows in flows/ that check text paste it with most comment
// lines taken out). Only 'en' is known here;
// checksFor and runAllFor throw for any other language.
//
//   checksFor('en')   numbers and actor from the English reading block ("50,000" is 50000, "1.2" is 1.2; a person's
//                     name whatever its case), field and length from checks.js, and language, reasons and judgement
//                     over the English word lists (LISTS.en).
//   runAllFor('en')   a function (draft, facts, opts) that returns one key per check: null = pass, a string = why it
//                     failed.
// JARGON (checks.js) is the English platform terms.
const { checks, STOPWORDS, JARGON, CAUSAL, JUDGEMENT } = require('./checks.js');

// Copies of four helpers of checks.js, which does not export them. In an n8n Code node checks.js is pasted before the
// block below, so its own copies are in scope there and these are not pasted.
function words(text) { return (text.match(/[\p{L}\p{N}€%.,-]+/gu) || []).filter(w => /[\p{L}\p{N}]/u.test(w)); }
function has(text, term, stem) { return new RegExp(`(^|[^\\p{L}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${stem ? '\\p{L}{0,3}' : ''}([^\\p{L}]|$)`, 'iu').test(text); }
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


// >>> language begin (pasted into an n8n Code node after checks.js; it uses checks, STOPWORDS, JARGON, CAUSAL, JUDGEMENT, words, has and maskAgreed from checks.js)
const LISTS = {
  en: {
    name: 'English',
    STOPWORDS: ['the','a','an','of','is','on','to','and','in','for','with','by','not','that','this','at','from','are','was','were','be','been','has','have','it','its','as','or','will','can','per','our'],
    // "for" is not on the list: too common. "since" is (it gives a reason as often as a time).
    CAUSAL: ['because','since','as a result','due to','owing to','therefore','thus','hence','so that','consequently','which is why','in order to','thanks to','on account of'],
    JUDGEMENT: ['good','bad','worrying','too high','too low','too tight','too loose','better','worse','fine','wise','unwise','unfortunately','fortunately','notable','risk','risky','dangerous','nice','disappointing','strong','weak','wrong','justified','unjustified','a pity'],
  },
};

function checksFor(language) {
  const L = Object.prototype.hasOwnProperty.call(LISTS, language) ? LISTS[language] : null;
  if (!L) throw new Error(`lib/checks/language.js: unknown language ${JSON.stringify(language)}; known: ${Object.keys(LISTS).join(', ')}`);
  return {
    numbers: EN_READING.numbers, // the en reading block below: English numbers
    actor: EN_READING.actor, // the en reading block below: names whatever their case
    field: checks.field,
    length: checks.length,
    language(draft, facts, opts) {
      const ws = words(draft).map(w => w.toLowerCase().replace(/[.,]$/, ''));
      const share = ws.filter(w => L.STOPWORDS.includes(w)).length / Math.max(ws.length, 1);
      if (share < 0.15) return `${L.name} stopword share ${(share * 100).toFixed(0)} %, need ≥ 15 %`;
      const jargon = JARGON.filter(j => has(maskAgreed(draft, facts, opts), j));
      return jargon.length ? `platform jargon: ${jargon.join(', ')}` : null;
    },
    reasons(draft, facts) {
      if (facts.reason) return null;
      const found = L.CAUSAL.filter(c => has(draft, c));
      return found.length ? `reason given without one in the facts: "${found.join('", "')}"` : null;
    },
    judgement(draft) {
      const found = L.JUDGEMENT.filter(j => has(draft, j, true)); // stem match, as in checks.js: wise, wisely
      return found.length ? `judgement word: ${found.join(', ')}` : null;
    },
  };
}

function runAllFor(language) {
  const set = checksFor(language);
  return function runAllInLanguage(draft, facts, opts) {
    const out = {};
    for (const [name, fn] of Object.entries(set)) out[name] = fn(draft, facts, opts); // null = pass, string = why it failed
    return out;
  };
}
// <<< language end
// >>> en reading begin (pasted after the language block for 'en'; checksFor takes numbers and actor from EN_READING; it uses has from checks.js)
// How an English message is read, for 'en' only. checks.js reads "1.200,50" as 1200.5 (a full stop groups thousands, a
// comma is the decimal point), so an English "50,000" read as 50 and passed against the fact 50: a wrong pass. Here a
// comma is a thousands separator only in the shape 1,200 or 50,000 or 1,200,000 (groups of three); the full stop is
// the decimal point. Any other comma ("12,5", "1,20") and any number that does not parse ("1.200.000") is kept as
// written, so it matches no fact and stops.
// Names: a person in facts.people is the actor whatever the case ("anna lee" is "Anna Lee").
function normNumberEn(s) {
  // "€1,200.50" -> "1200.5", "50,000" -> "50000", "40%" -> "40", "1.2" -> "1.2", "-€1,640.00" -> "-1640"
  const raw = s.trim();
  let t = s.replace(/[€$%\s]/g, '').replace(/^−/, '-');
  const neg = /^-\d/.test(t);
  if (neg) t = t.slice(1);
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else if (t.includes(',')) return raw;
  const n = Number(t);
  return Number.isFinite(n) ? String(neg && n !== 0 ? -n : n) : raw;
}
// The number pattern is checks.js's numbersIn, read with normNumberEn.
function numbersInEn(text) {
  const found = text.match(/(?:(?<![\p{L}\p{N}])[-−]\s?)?€?\s?(?:(?<![\p{L}\p{N}])[-−]\s?)?\d[\d.,]*\s?%?/gu) || [];
  return found.map(t => normNumberEn(t.replace(/[.,]\s?$/, ''))).filter(Boolean);
}
const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const EN_READING = {
  numbers(draft, facts) {
    const allowed = new Set((facts.numbers || []).map(n => normNumberEn(String(n))));
    if (facts.date) String(facts.date).split(/[-T :]/).filter(Boolean).forEach(x => allowed.add(normNumberEn(x))); // the event date is a fact: year, month, day
    const bad = numbersInEn(draft).filter(n => !allowed.has(n));
    return bad.length ? `figure not in facts: ${bad.join(', ')}` : null;
  },
  actor(draft, facts) {
    const people = facts.people || [];
    const named = people.filter(p => has(draft, p));
    if (facts.actorIsPerson) {
      if (!has(draft, facts.actor)) return `actor ${facts.actor} not named`;
      const other = named.filter(p => !sameName(p, facts.actor));
      if (other.length) return `other person named: ${other.join(', ')}`;
    } else if (named.length) {
      return `rule made the change, draft names ${named.join(', ')}`;
    }
    if (facts.campaign && !has(draft, facts.campaign)) return `campaign ${facts.campaign} not named`;
    return null;
  },
};
// <<< en reading end

function onlyEnglish(language) {
  if (language !== 'en') throw new Error(`lib/checks/language.js: this copy of the checks has the English checker only; got ${JSON.stringify(language)}`);
}
function checksForEnglish(language) { onlyEnglish(language); return checksFor(language); }
function runAllForEnglish(language) { onlyEnglish(language); return runAllFor(language); }

module.exports = { LISTS: { en: LISTS.en }, checksFor: checksForEnglish, runAllFor: runAllForEnglish, normNumberEn, numbersInEn, EN_READING };
