// Pure family logic: dates, relationships, ancestor slots, reading and writing family files. No DOM in this file.

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const NOW_YEAR = new Date().getFullYear();

/* ---------- dates ---------- */

// Month names other programs write. Three letters or more of any of them will do.
const MONTHS_ABROAD = [
  'januar februar märz april mai juni juli august september oktober november dezember',
  'janvier février mars avril mai juin juillet août septembre octobre novembre décembre',
  'januari februari maart april mei juni juli augustus september oktober november december',
  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre',
  'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre',
  'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro',
  'januar februar marts april maj juni juli august september oktober november december',
  'januar februar mars april mai juni juli august september oktober november desember',
].map(l => l.split(' '));
const noAccents = s =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const monthsSeen = new Map([
  ['mrt', 3],
  ['jui', 0],
  ['maerz', 3],
]);
const monthIndex = word => {
  const w = noAccents(word).replace(/\.$/, '');
  if (w.length < 3) return 0;
  if (!monthsSeen.has(w)) {
    let n = MONTHS.findIndex(m => m.toLowerCase().startsWith(w));
    for (const names of MONTHS_ABROAD) if (n < 0) n = names.findIndex(m => noAccents(m).startsWith(w));
    if (monthsSeen.size > 5000) return n + 1;
    monthsSeen.set(w, n + 1);
  }
  return monthsSeen.get(w);
};
// Before 1753 every fourth year had a 29 February in Britain, so 1700 did too.
const isLeap = y => y % 4 === 0 && (y < 1753 || y % 100 !== 0 || y % 400 === 0);
const daysIn = (y, m) => (m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);

function checkedDate(y, m, d) {
  y = +y;
  m = m ? +m : 0;
  d = d ? +d : 0;
  if (!(y >= 1 && y <= 2200) || m > 12 || (d && !m)) return null;
  if (d && d > daysIn(y, m)) return null;
  return { y, m, d };
}

/** Old double years: "1699/00" and "1699/1700" both mean 1700 as we count now. Null when it isn't one. */
function dualYear(t) {
  const m = t.match(/^(.*?)\b(\d{3,4})\/(\d{4}|\d{1,2})$/);
  if (!m) return null;
  const a = +m[2],
    size = 10 ** m[3].length,
    b = m[3].length === 4 ? +m[3] : a - (a % size) + +m[3] + (+m[3] < a % size ? size : 0);
  return b === a + 1 ? { rest: m[1] + String(b).padStart(4, '0'), dual: `${m[2]}/${m[3]}` } : null;
}

const numbersOnly = (a, b, y) => (!+a || !+b ? null : +b > 12 && +a <= 12 ? checkedDate(y, a, b) : checkedDate(y, b, a)); // British order unless it can't be
const worded = (d, month, y) => ((d === null || +d) && monthIndex(month) ? checkedDate(y, monthIndex(month), d) : null);

/** One plain date. A year needs three or four figures; earlier ones are written AD 45 or 0045. */
function parseOne(text) {
  let t = text
    .trim()
    .replace(/(\d)(st|nd|rd|th)\b/gi, '$1')
    .replace(/,/g, ' ')
    .replace(/(\d)[-. ]*(\p{L}{3,})/gu, '$1 $2')
    .replace(/(\p{L}{3,}\.?)[- ]*(\d)/gu, '$1 $2')
    .replace(/\s+/g, ' ')
    .replace(/\b(\d{1,4}) ?(?:AD|A\.D\.|CE)$/i, (_, y) => y.padStart(4, '0'))
    .replace(/\b(?:AD|A\.D\.) ?(\d{1,4})$/i, (_, y) => y.padStart(4, '0'));
  const old = dualYear(t);
  if (old) {
    const d = parseOne(old.rest);
    return d && !d.dual ? { ...d, dual: old.dual } : null;
  }
  let m;
  if ((m = t.match(/^(\d{3,4})$/))) return checkedDate(m[1]);
  if ((m = t.match(/^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/)))
    return +m[2] && m[3] !== '0' && m[3] !== '00' ? checkedDate(m[1], m[2], m[3]) : null;
  if ((m = t.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{3,4})$/))) return numbersOnly(m[1], m[2], m[3]);
  if ((m = t.match(/^(\d{1,2})[/.](\d{4})$/))) return +m[1] ? checkedDate(m[2], m[1]) : null;
  if ((m = t.match(/^(\d{1,2}) (?:de |d')?(\p{L}+\.?) (?:de )?(\d{3,4})$/iu))) return worded(m[1], m[2], m[3]);
  if ((m = t.match(/^(\p{L}+\.?) (\d{1,2}) (\d{3,4})$/u))) return worded(m[2], m[1], m[3]);
  if ((m = t.match(/^(\p{L}+\.?) (?:de )?(\d{3,4})$/iu))) return worded(null, m[1], m[2]);
  return null;
}

/** "Mar qtr 1893", "Q1 1893" and "Jan-Feb-Mar 1893", the way English birth indexes give them. */
function parseQuarter(t) {
  let m = t.match(/^Q([1-4])[ /]?(\d{4})$/i),
    first = 0;
  if (m) first = +m[1] * 3 - 2;
  else if ((m = t.match(/^(\p{L}{3,}\.?) ?(?:q|qtr|quarter)\.? (\d{4})$/iu))) first = Math.ceil(monthIndex(m[1]) / 3) * 3 - 2;
  else if ((m = t.match(/^(\p{L}{3})[-/ ]\p{L}{3}[-/ ]\p{L}{3} (\d{4})$/u))) first = monthIndex(m[1]);
  if (!m || first < 1 || first > 10) return null;
  return { q: 'between', y: +m[2], m: first, d: 0, to: { y: +m[2], m: first + 2, d: 0 } };
}

const dayNumber = d => d.y * 10000 + d.m * 100 + d.d;
function parseRange(from, to, extra) {
  let b = parseOne(to),
    a = parseOne(from);
  if (b && !a) a = parseOne(/^\d{1,2}$/.test(from.trim()) && b.m ? `${from} ${MONTHS[b.m - 1]} ${b.y}` : `${from} ${b.y}`); // "3 and 5 March 1820"
  if (!a || !b) return null;
  if (dayNumber(b) < dayNumber(a) && b.y !== a.y) [a, b] = [b, a];
  return { q: 'between', ...a, to: b, ...extra };
}

function readDate(t) {
  if (/\S\s*\([^()]*\)$/.test(t)) t = t.replace(/\s*\([^()]*\)$/, ''); // the words after a date explain it: "1820 (Easter)"
  let m;
  if ((m = t.match(/^from\s+(.+?)\s+(?:to|until)\s+(.+)$/i))) return parseRange(m[1], m[2], { span: true });
  if ((m = t.match(/^(?:between|btw\.?|bet\.?)\s+(.+?)\s+(?:and|to|&|-)\s+(.+)$/i))) return parseRange(m[1], m[2]);
  if ((m = t.match(/^(\d{3,4})\s*(?:-|–|to|\.\.|\/)\s*(\d{3,4})$/i)) && !dualYear(t)) return parseRange(m[1], m[2]);
  if ((m = t.match(/^(\d{3}0)s$/))) return parseRange(m[1], String(+m[1] + 9));
  if ((m = parseQuarter(t))) return m;
  const starts = [
    ['about', /^(?:about|abt\.?|around|calculated|cal\.?|circa|ca\.?|c\.?|estimated|est\.?|say|bet\.?|~)\s*(?=[\dA-Z])/i],
    ['before', /^(?:before|bef\.?|by|<)\s*(?=[\dA-Z])/i],
    ['after', /^(?:after|aft\.?|since|>)\s*(?=[\dA-Z])/i],
    ['after', /^from\s+/i, { span: true }],
    ['before', /^(?:to|until|till)\s+/i, { span: true }],
  ];
  for (const [q, re, extra] of starts) {
    const d = re.test(t) && parseOne(t.replace(re, ''));
    if (d) return { q, ...d, ...extra };
  }
  if ((m = t.match(/^(.*\d)\s?\?$/))) {
    const d = parseOne(m[1]);
    return d && { q: 'about', ...d };
  }
  const d = parseOne(t);
  return d ? { q: 'exact', ...d } : null;
}

const datesRead = new Map(); // the same few thousand dates are read again and again while drawing
/** Reads "14/06/1952", "June 1952", "about 1920", "before 1911", "1935 to 1958" and the like. Null when it can't. */
function parseDate(raw) {
  if (raw == null || raw === '') return null;
  let d = datesRead.get(raw);
  if (d !== undefined) return d;
  const t = String(raw).trim().replace(/\s+/g, ' ');
  d = t && t.length < 200 ? readDate(t) : null;
  if (datesRead.size > 60000) datesRead.clear();
  datesRead.set(raw, d && Object.freeze(d));
  return d;
}

const fmtYear = d => d.dual || (d.y < 100 ? `AD ${d.y}` : String(d.y));
const fmtOne = d => [d.d || '', d.m ? MONTHS[d.m - 1] : '', fmtYear(d)].filter(Boolean).join(' ');
function fmtDate(raw) {
  const d = parseDate(raw);
  if (!d) return String(raw ?? '');
  if (d.q === 'between') return d.span ? `from ${fmtOne(d)} to ${fmtOne(d.to)}` : `between ${fmtOne(d)} and ${fmtOne(d.to)}`;
  return (d.q === 'exact' ? '' : d.span ? (d.q === 'after' ? 'from ' : 'until ') : d.q + ' ') + fmtOne(d);
}
const yearOf = raw => parseDate(raw)?.y ?? null;
function sortKey(raw) {
  const d = parseDate(raw);
  if (!d) return Infinity;
  return d.y * 10000 + d.m * 100 + d.d + (d.q === 'before' ? -5000 : d.q === 'after' ? 9999 : 0);
}
/** "on 14 June 1952", "in 1948", "before 1911" */
function whenPhrase(raw) {
  const d = parseDate(raw);
  if (!d) return '';
  if (d.q !== 'exact') return fmtDate(raw);
  return (d.d ? 'on ' : 'in ') + fmtOne(d);
}

/* ---------- people ---------- */

/** The name on the chart. `shown` wins when somebody is better known by another name. */
const birthName = p => p.shown || [p.given, p.surname].filter(Boolean).join(' ') || 'Name not known';
const firstName = p => (p.given || '').split(' ')[0] || p.surname || 'Unknown';
const initials = p => ((p.given || '')[0] || '') + ((p.surname || '')[0] || '') || '?';
const possessive = n => n + (/s$/i.test(n) ? '’' : '’s');

/** Whose side a parent is: "father’s" or "mother’s". Two mothers or two fathers are told apart by their first names. */
function sideOf(ix, childId, slot) {
  const both = [0, 1].map(s => ix.get(ix.get(childId)?.parents?.[s])),
    p = both[slot];
  if (!both[0]?.sex || both[0].sex !== both[1]?.sex) return slot ? 'mother’s' : 'father’s';
  return p.hidden ? ['first parent’s', 'second parent’s'][slot] : possessive(firstName(p));
}
/** What to call one of the four colours: the grandparent it starts from, or how they are related when no name can be shown. */
function sideName(ix, rootId, line) {
  const parent = ix.get(ix.get(rootId)?.parents?.[line >> 1]),
    g = ix.get(parent?.parents?.[line & 1]);
  if (g && !g.hidden) return `${possessive(birthName(g))} side`;
  const words = `${sideOf(ix, rootId, line >> 1)} ${sideOf(ix, parent?.id, line & 1)} side`;
  return words[0].toUpperCase() + words.slice(1);
}

/** A date cut down to its year, short enough for a slice of the wheel. A narrow range becomes "about". */
function shortYear(raw) {
  const d = parseDate(raw);
  if (!d) return String(raw || '').replace(/\s*\([^()]*\)$/, '');
  if (d.q !== 'between') return (d.q === 'exact' ? '' : d.q + ' ') + fmtYear({ y: d.y });
  const wide = d.to.y - d.y;
  return wide > 10 ? `between ${d.y} and ${d.to.y}` : (wide ? 'about ' : '') + fmtYear({ y: Math.round((d.y + d.to.y) / 2) });
}
/** "1880 to 1951", "about 1880 to 1951", "born 1880" or "born before 1880, died 1951" */
function yearsText(p) {
  const b = shortYear(p.birth?.date),
    d = shortYear(p.death?.date),
    plainly = /^(about )?(AD )?\d+( BC)?$/;
  if (b && d)
    return b === d && plainly.test(b)
      ? `born and died ${b}`
      : plainly.test(b) && plainly.test(d)
        ? `${b} to ${d}`
        : `born ${b}, died ${d}`;
  return b ? `born ${b}` : d ? `died ${d}` : '';
}

const NOBODY = Object.freeze([]);
/** Quick ways round the family. Built once per change; nothing in it goes through everybody again. */
function makeIndex(data) {
  const byId = new Map(data.people.map(p => [p.id, p])),
    kids = new Map(),
    sorted = new Map(),
    back = new Map();
  const add = (map, k, v) => {
    const list = map.get(k);
    list ? list.push(v) : map.set(k, [v]);
  };
  for (const p of data.people) {
    const [a, b] = p.parents || NOBODY;
    if (a && byId.has(a)) add(kids, a, p.id);
    if (b && b !== a && byId.has(b)) add(kids, b, p.id);
    for (const x of p.partners || NOBODY) if (byId.has(x.id)) add(back, x.id, x.married ? { ...x, id: p.id } : { id: p.id });
  }
  const get = id => byId.get(id) || null;
  const inOrder = id => {
    let list = sorted.get(id);
    if (!list)
      sorted.set(
        id,
        (list = (kids.get(id) || [])
          .map(c => [c, sortKey(get(c).birth?.date)])
          .sort((a, b) => (a[1] === b[1] ? 0 : a[1] - b[1]))
          .map(c => c[0])),
      );
    return list;
  };
  const children = id => inOrder(id).slice();
  const parents = id => [0, 1].map(s => get(get(id)?.parents?.[s]));
  const partners = id => {
    const out = new Map((get(id)?.partners || []).filter(x => byId.has(x.id) && x.id !== id).map(x => [x.id, x]));
    for (const x of back.get(id) || NOBODY)
      if (x.id !== id && !(out.get(x.id)?.married || (out.has(x.id) && !x.married))) out.set(x.id, x);
    for (const c of inOrder(id))
      for (const o of get(c).parents) if (o && o !== id && byId.has(o) && !out.has(o)) out.set(o, { id: o });
    return [...out.values()];
  };
  const siblings = id => {
    const out = new Set();
    for (const par of get(id)?.parents || []) if (par) for (const c of inOrder(par)) if (c !== id) out.add(c);
    return [...out];
  };
  return { get, children, parents, partners, siblings, people: data.people, memo: new Map() };
}

/* ---------- relationships ---------- */

/** Works something out once per index and starting person. Only the last few of each kind are kept. */
function remember(ix, kind, id, work) {
  if (!ix.memo) return work();
  const kept = ix.memo.get(kind) || ix.memo.set(kind, new Map()).get(kind);
  if (!kept.has(id)) {
    if (kept.size > 7) kept.delete(kept.keys().next().value);
    kept.set(id, work());
  }
  return kept.get(id);
}

const ancestorDepths = (ix, id) =>
  remember(ix, 'up', id, () => {
    const depth = new Map([[id, { n: 0, via: null }]]);
    let layer = [id];
    for (let n = 1; layer.length && n < 400; n++) {
      const next = [];
      for (const c of layer)
        for (const par of ix.get(c)?.parents || [])
          if (par && ix.get(par) && !depth.has(par)) {
            depth.set(par, { n, via: c });
            next.push(par);
          }
      layer = next;
    }
    return depth;
  });

/** Everyone related by blood to one person, with the steps up to the shared ancestor and down again. The shortest way wins. */
const bloodTies = (ix, rootId) =>
  remember(ix, 'blood', rootId, () => {
    const ties = new Map(),
      bySteps = [];
    const offer = (id, up, down) => {
      const had = ties.get(id),
        steps = up + down;
      if (had && (had.up + had.down < steps || (had.up + had.down === steps && had.up <= up))) return;
      ties.set(id, { up, down });
      (bySteps[steps] ||= []).push(id);
    };
    for (const [id, { n }] of ancestorDepths(ix, rootId)) offer(id, n, 0);
    for (let steps = 0; steps < bySteps.length; steps++)
      for (const id of bySteps[steps] || NOBODY) {
        const t = ties.get(id);
        if (t.up + t.down === steps) for (const c of ix.children(id)) offer(c, t.up, t.down + 1);
      }
    return ties;
  });
const greats = (n, word) => (n <= 0 ? word : n <= 2 ? 'great-'.repeat(n) + word : `${n}× great-${word}`);
const bySex = (p, m, f, n) => (p.sex === 'M' ? m : p.sex === 'F' ? f : n);
const ordinal = n =>
  ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'][n] ||
  n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

/** Direct line from the root up to an ancestor, as ids. Null when the person is not an ancestor. */
function lineage(ix, rootId, id) {
  const up = ancestorDepths(ix, rootId);
  if (!up.has(id)) return null;
  const path = [];
  for (let at = id; at; at = up.get(at).via) path.push(at);
  return path.reverse();
}

function kinWord(ix, rootId, id) {
  if (id === rootId) return '';
  const p = ix.get(id),
    tie = bloodTies(ix, rootId).get(id);
  if (!p || !tie) return '';
  const { up, down } = tie;
  if (down === 0)
    return up === 1
      ? bySex(p, 'father', 'mother', 'parent')
      : greats(up - 2, bySex(p, 'grandfather', 'grandmother', 'grandparent'));
  if (up === 0)
    return down === 1
      ? bySex(p, 'son', 'daughter', 'child')
      : greats(down - 2, bySex(p, 'grandson', 'granddaughter', 'grandchild'));
  if (up === 1 && down === 1) return bySex(p, 'brother', 'sister', 'brother or sister');
  if (down === 1) return greats(up - 2, bySex(p, 'uncle', 'aunt', 'aunt or uncle'));
  if (up === 1) return greats(down - 2, bySex(p, 'nephew', 'niece', 'niece or nephew'));
  const removed = Math.abs(up - down);
  return `${ordinal(Math.min(up, down) - 1)} cousin${removed ? (removed === 1 ? ' once removed' : removed === 2 ? ' twice removed' : ` ${removed} times removed`) : ''}`;
}

/** "Patrick’s grandfather, mother’s side" */
function relation(ix, rootId, id) {
  const root = ix.get(rootId),
    p = ix.get(id);
  if (!root || !p || id === rootId) return '';
  const word = kinWord(ix, rootId, id);
  if (!word) {
    const via = ix.partners(id).find(x => kinWord(ix, rootId, x.id) || x.id === rootId);
    return via ? `Partner of ${birthName(ix.get(via.id))}` : 'Relationship not worked out';
  }
  const path = lineage(ix, rootId, id);
  const side = path && path.length > 2 ? `, ${sideOf(ix, rootId, root.parents[0] === path[1] ? 0 : 1)} side` : '';
  return `${possessive(firstName(root))} ${word}${side}`;
}

/** Which grandparent’s line someone belongs to: 0 to 3, or null for the root. Parents take their own father’s line.
    Aunts, uncles and cousins go with the grandparent they come down from, and partners with the person they joined. */
function lineOf(ix, rootId, id) {
  const ties = bloodTies(ix, rootId);
  let tie = ties.get(id);
  if (!tie) {
    const via = [...ix.parents(id).filter(Boolean), ...ix.partners(id)].find(k => ties.get(k.id)?.up > 0);
    return via ? lineOf(ix, rootId, via.id) : null;
  }
  if (!tie.up) return null;
  while (tie.down) {
    // climb to the ancestor they share with the root
    const up = ix.parents(id).find(q => q && ties.get(q.id)?.up === tie.up && ties.get(q.id).down === tie.down - 1);
    if (!up) return null;
    id = up.id;
    tie = ties.get(id);
  }
  const path = lineage(ix, rootId, id);
  if (path.length < 2) return null;
  const a = ix.get(path[0]).parents.indexOf(path[1]);
  const b = path[2] ? ix.get(path[1]).parents.indexOf(path[2]) : 0;
  return a * 2 + b;
}

/* ---------- ancestor slots ---------- */

/** Every ancestor of the root, plus the empty slots directly above people we know. */
function ancestorSlots(ix, rootId, maxGen, withGaps = true) {
  const out = [{ n: 1n, g: 0, i: 0, frac: 0, id: rootId, childId: null, slot: null, line: null }];
  for (let k = 0; k < out.length && out.length < 20000; k++) {
    const at = out[k];
    if (!at.id || at.g >= maxGen) continue;
    const par = ix.get(at.id).parents || [];
    for (const slot of [0, 1]) {
      const id = par[slot] && ix.get(par[slot]) ? par[slot] : null;
      if (!id && !withGaps) continue;
      const line = at.g === 0 ? slot * 2 : at.g === 1 ? at.line + slot : at.line;
      out.push({
        n: at.n * 2n + BigInt(slot),
        g: at.g + 1,
        frac: at.frac + slot / 2 ** (at.g + 1),
        id,
        childId: at.id,
        slot,
        line,
      });
    }
  }
  return out;
}
function deepest(ix, rootId) {
  let m = 0;
  for (const v of ancestorDepths(ix, rootId).values()) m = Math.max(m, v.n);
  return m;
}
const gapId = (childId, slot) => `gap:${childId}:${slot}`;
const slotWord = slot => (slot === 0 ? 'father' : 'mother');

/* ---------- living people ---------- */

const LONGEST_LIFE = 110; // anybody born longer ago than this is taken to have died
const DEAD_SIGNS = /^(burial|cremation|probate|cause of death|funeral)$/i;

/** The latest year somebody could have been born, going by their own dates. Infinity when nothing says. */
function latestOwnBirth(p) {
  const d = parseDate(p.birth?.date);
  if (d) return d.q === 'between' ? d.to.y : d.y + (d.q === 'about' ? 5 : d.q === 'after' ? 30 : 0);
  let y = Infinity;
  for (const e of p.events || NOBODY) {
    const x = parseDate(e.date);
    if (x) y = Math.min(y, x.to ? x.to.y : x.y);
  }
  for (const q of p.partners || NOBODY) {
    const x = parseDate(q.married?.date);
    if (x) y = Math.min(y, (x.to ? x.to.y : x.y) - 12);
  }
  return y;
}

/** Latest possible birth year of everybody, using parents and children where their own dates are missing. */
const latestBirths = ix =>
  remember(ix, 'latest', '', () => {
    const late = new Map(ix.people.map(p => [p.id, latestOwnBirth(p)])),
      own = new Set(ix.people.filter(p => parseDate(p.birth?.date)).map(p => p.id)),
      order = oldestFirst(ix);
    const lower = (id, y) => {
      if (!own.has(id) && y < late.get(id)) late.set(id, y);
    };
    for (let i = order.length - 1; i >= 0; i--)
      for (const par of ix.parents(order[i])) if (par) lower(par.id, late.get(order[i]) - 12);
    for (const id of order)
      ix.parents(id).forEach((par, slot) => {
        if (!par) return;
        lower(id, late.get(par.id) + (par.sex === 'F' || (slot && par.sex !== 'M') ? 55 : 85));
        const died = parseDate(par.death?.date);
        if (died) lower(id, (died.to || died).y + 1);
      });
    return late;
  });

/** Everybody, parents always before their children. */
function oldestFirst(ix) {
  const waiting = new Map(),
    out = [];
  for (const p of ix.people) {
    const n = new Set((p.parents || NOBODY).filter(id => id && ix.get(id))).size;
    waiting.set(p.id, n);
    if (!n) out.push(p.id);
  }
  for (let i = 0; i < out.length; i++)
    for (const c of ix.children(out[i])) {
      const n = waiting.get(c) - 1;
      waiting.set(c, n);
      if (n === 0) out.push(c);
    }
  return out;
}

/** True unless something shows they have died. When nothing is known the answer is yes. */
function mayBeLiving(ix, p) {
  if (p.living === true) return true;
  if (p.living === false || p.death || /\d ?B\.?C\b/i.test(p.birth?.date || '')) return false;
  if ((p.events || NOBODY).some(e => DEAD_SIGNS.test(e.type || ''))) return false;
  const own = latestOwnBirth(p),
    y = parseDate(p.birth?.date) ? own : Math.min(own, latestBirths(ix).get(p.id) ?? Infinity);
  return NOW_YEAR - y < LONGEST_LIFE;
}

const wordsIn = text => noAccents(String(text || '')).match(/[\p{L}\p{N}]{2,}/gu) || [];
const COUPLE_EVENTS = /^(marriage|divorce|engagement|separation|annulment|marriage note|other parents)$/i;
const CHILD_EVENTS =
  /\b(birth|baptism|christening|adoption|marriage|wedding) of\b|\b(child|son|daughter|grandchild|grandson|granddaughter)\b/i;
const SOMEBODYS_HOME = /\b(home|house|flat|farm|residence)\b|\p{L}['’]s?(\s|$)/iu;

/** A copy that leaves out everything about anyone who may be living except how they are related.
    Their names become "Living" unless `names` is true. Those who have died lose any words that mention somebody living. */
function shareSafe(data, { names = false } = {}) {
  const ix = makeIndex(data),
    living = new Set(data.people.filter(p => mayBeLiving(ix, p)).map(p => p.id)),
    ids = new Map();
  if (!names) for (const p of data.people) if (living.has(p.id)) ids.set(p.id, 'living-' + (ids.size + 1)); // an id can hold a name too
  const id = x => ids.get(x) || x || null,
    first = new Set();
  for (const p of data.people)
    if (living.has(p.id))
      for (const w of [...wordsIn(p.given), ...wordsIn(p.shown)]) if (w !== 'living' && w !== 'private') first.add(w);
  const clear = text => (wordsIn(text).some(w => first.has(w)) ? '' : text || '');
  // "Philippa's house, Looe" becomes "Looe". A town is left alone, or a living Florence would lose somebody else's Florence, Italy.
  const place = text => {
    const parts = String(text || '').split(','),
      fine = parts.filter(part => clear(part) || !SOMEBODYS_HOME.test(part));
    return fine.length < parts.length ? fine.join(',').trim() : text || '';
  };
  const when = x => (x?.place ? { ...x, place: place(x.place) } : x);
  const relatives = p => ({
    parents: (p.parents || [null, null]).map(id),
    partners: (p.partners || []).map(x =>
      living.has(p.id) || living.has(x.id) ? { id: id(x.id) } : { ...x, id: id(x.id), married: when(x.married) },
    ),
  });
  const hide = p => ({
    id: id(p.id),
    ...(names
      ? { given: p.given || '', surname: p.surname || '', known: p.known || '', ...(p.shown ? { shown: p.shown } : {}) }
      : { given: 'Living', surname: '', known: '' }),
    sex: p.sex || '',
    living: true,
    ...relatives(p),
    events: [],
    notes: '',
    hidden: true,
  });
  const keep = p => {
    const alone = !ix.partners(p.id).some(x => living.has(x.id));
    const events = (p.events || [])
      .filter(e => (alone || !COUPLE_EVENTS.test(e.type || '')) && !CHILD_EVENTS.test(e.type || ''))
      .map(e => ({ type: clear(e.type) || 'Event', date: e.date || '', place: place(e.place), text: clear(e.text) }));
    const { livingNote, ...rest } = p;
    for (const k of ['shown', 'title', 'status']) if (!clear(rest[k])) delete rest[k];
    return { ...rest, birth: when(p.birth), death: when(p.death), ...relatives(p), events, notes: '' };
  };
  const people = data.people.map(p => (living.has(p.id) ? hide(p) : keep(p))),
    dead = new Set(people.filter(p => !p.hidden).map(p => p.id));
  const documents = (data.documents || [])
    .filter(d => (d.people?.length ? d.people.every(x => dead.has(x)) : people.some(p => p.photo === d.id)))
    .map(({ alt, credit, file, ...d }) => ({
      ...d,
      title: clear(d.title),
      caption: clear(d.caption),
      text: clear(d.text),
      ...(clear(alt) ? { alt } : {}),
      ...(credit && clear(Object.values(credit).join(' ')) ? { credit } : {}),
    }));
  const shown = new Set(documents.map(d => d.id)),
    cited = new Set(people.flatMap(p => p.sources || [])),
    used = new Set(people.flatMap(placesOf));
  for (const p of people) if (p.photo && !shown.has(p.photo)) delete p.photo;
  const sources = (data.sources || [])
    .filter(s => cited.has(s.id) && clear(s.title || 'x'))
    .map(s => ({ ...s, url: clear(s.url), note: clear(s.note), ...(s.publisher ? { publisher: clear(s.publisher) } : {}) }));
  const places = Object.fromEntries(Object.entries(data.places || {}).filter(([k]) => used.has(k)));
  const copy = {
    format: data.format,
    title: clear(data.title) || 'Our family',
    fileId: data.fileId,
    rootId: id(data.rootId),
    savedAt: data.savedAt,
    sources,
    people,
    documents,
    places,
    shareSafe: true,
  };
  return JSON.parse(JSON.stringify(data.example ? { ...copy, example: true } : copy));
}
/** Every place written on one person, as written. */
const placesOf = p =>
  [
    p.birth?.place,
    p.death?.place,
    ...(p.events || NOBODY).map(e => e.place),
    ...(p.partners || NOBODY).map(x => x.married?.place),
  ].filter(Boolean);

/* ---------- lifetimes, used by the year slider, the timeline, the numbers and the shared video ---------- */

const GENERATION = 28;
const least = list => list.reduce((a, b) => (b < a ? b : a), Infinity),
  most = list => list.reduce((a, b) => (b > a ? b : a), -Infinity);
const knownYears = list => list.filter(y => y != null);

/** Birth years for everybody: the known ones, and the best guess for the rest from those nearest to them. */
const birthGuesses = ix =>
  remember(ix, 'births', '', () => {
    const year = new Map(),
      order = oldestFirst(ix),
      born = id => year.get(id);
    for (const p of ix.people) {
      const y = yearOf(p.birth?.date);
      if (y != null) year.set(p.id, y);
    }
    const kidsOf = id => knownYears(ix.children(id).map(born)),
      missing = order.filter(id => !year.has(id));
    const marriage = id => least(knownYears(ix.partners(id).map(q => yearOf(q.married?.date))));
    // counting back 28 years at a time has to stop somewhere in a very deep tree: two generations before the first written year
    const floor = Math.max(1, year.size ? least([...year.values()]) - 2 * GENERATION : 1),
      guess = (id, y) => {
        if (Number.isFinite(y) && y >= floor) year.set(id, y);
      };
    for (let i = missing.length - 1; i >= 0; i--) {
      const id = missing[i];
      guess(id, Math.min(least(kidsOf(id)) - GENERATION, marriage(id) - 25));
    }
    for (const id of missing)
      if (!year.has(id)) {
        const p = ix.get(id),
          folks = knownYears(
            ix
              .parents(id)
              .filter(Boolean)
              .map(q => born(q.id)),
          ),
          mates = knownYears(ix.partners(id).map(q => born(q.id)));
        const first = least(knownYears((p.events || []).map(e => yearOf(e.date)))),
          died = yearOf(p.death?.date);
        guess(id, folks.length ? most(folks) + GENERATION : mates.length ? mates[0] : died != null ? died - 60 : first - 25);
      }
    for (const id of missing)
      if (!year.has(id)) {
        const kin = knownYears(ix.siblings(id).map(born));
        if (kin.length) guess(id, kin[0]);
      }
    return year;
  });

/** First and last year of a life. Missing years are worked out from the family round them, and marked as guesses. */
function lifeSpan(ix, p) {
  const known = yearOf(p.birth?.date),
    died = yearOf(p.death?.date),
    kids = knownYears(ix.children(p.id).map(id => yearOf(ix.get(id).birth?.date)));
  let from = known ?? birthGuesses(ix).get(p.id) ?? null,
    to = died,
    guessed = known == null;
  if (from == null) return null;
  if (guessed && to != null) {
    // a guess has to give way to a real date
    if (to - from > 100) from = Math.min(to - 60, least(kids) - 16);
    if (from > to) from = to;
  }
  if (to != null && (to < from || to - from > 125)) {
    guessed = true;
    to = null;
  } // one of the two is wrong: trust the birth
  else if (to == null) {
    if (mayBeLiving(ix, p) && NOW_YEAR - from < 115) return { from, to: null, guessed };
    guessed = true;
  }
  if (to == null) {
    const seen = knownYears([
      ...(p.events || []).map(e => yearOf(e.date)),
      ...ix.partners(p.id).map(q => yearOf(q.married?.date)),
    ]).filter(y => y < from + 100);
    to = Math.min(Math.max(from + 62, most(kids.filter(y => y < from + 80)) + 1, most(seen)), Math.max(from, NOW_YEAR));
  }
  return { from, to, guessed };
}

/** Who the wheel should start from. The first person in a file is usually its owner, so they are used if they have
    grandparents in it or nobody has many more generations. Otherwise it is the youngest person with the most above them. */
function guessRoot(people) {
  if (!people?.length) return null;
  const ix = makeIndex({ people }),
    above = new Map();
  for (const id of oldestFirst(ix))
    above.set(
      id,
      Math.max(
        -1,
        ...ix
          .parents(id)
          .filter(Boolean)
          .map(q => above.get(q.id) ?? -1),
      ) + 1,
    );
  const first = above.get(people[0].id) || 0;
  if (first > 1 || (first && least([-first - 1, ...[...above.values()].map(n => -n)]) === -first - 1)) return people[0].id;
  let best = people[0],
    deep = 0,
    young = -Infinity;
  for (const p of people) {
    const n = above.get(p.id) || 0,
      y = n >= deep && n ? (yearOf(p.birth?.date) ?? -Infinity) : -Infinity;
    if (n > deep || (n === deep && y > young)) {
      best = p;
      deep = n;
      young = y;
    }
  }
  return best.id;
}

/* ---------- reading GEDCOM, the .ged file every family tree program can write ---------- */

const Ged = {
  LINE: /^\s*(\d{1,3})[ \t]+(?:@([^@]*)@[ \t]*)?([A-Za-z0-9_.-]+)(?:[ \t](.*))?$/s,
  OWN_NOTE: 'Not confirmed. The surname and date fit, but no record or relative has proved it yet.',
  EVENTS: {
    CHR: 'Baptism',
    BAPM: 'Baptism',
    CHRA: 'Baptism',
    BLES: 'Blessing',
    BURI: 'Burial',
    CREM: 'Cremation',
    OCCU: 'Job',
    RESI: 'Home',
    CENS: 'Census',
    EMIG: 'Emigration',
    IMMI: 'Immigration',
    NATU: 'Naturalisation',
    EDUC: 'School',
    GRAD: 'Graduation',
    RETI: 'Retirement',
    ORDN: 'Ordination',
    CONF: 'Confirmation',
    FCOM: 'First communion',
    BARM: 'Bar mitzvah',
    BASM: 'Bat mitzvah',
    ADOP: 'Adoption',
    WILL: 'Will',
    PROB: 'Probate',
    RELI: 'Religion',
    NATI: 'Nationality',
    DSCR: 'Description',
    PROP: 'Property',
    CAST: 'Caste',
    _MILT: 'Military service',
    _MILI: 'Military service',
    MILI: 'Military service',
    _MILITARY_SERVICE: 'Military service',
    _DEG: 'Degree',
    _EMPLOY: 'Job',
    _FUN: 'Funeral',
    _DCAUSE: 'Cause of death',
    _COD: 'Cause of death',
  },
  COUPLE: { DIV: 'Divorce', ENGA: 'Engagement', ANUL: 'Annulment', _SEPR: 'Separation', SEPA: 'Separation' },
  // What other programs call the same things, with spaces and capitals taken out.
  SAME: {
    occupation: 'Job',
    employment: 'Job',
    residence: 'Home',
    residency: 'Home',
    address: 'Home',
    education: 'School',
    christening: 'Baptism',
    christened: 'Baptism',
    military: 'Military service',
    militaryservice: 'Military service',
    titleofnobility: 'Title',
    nobilitytitle: 'Title',
    causeofdeath: 'Cause of death',
    alsoknownas: 'Also known as',
    aka: 'Also known as',
    nickname: 'Also known as',
    naturalization: 'Naturalisation',
    immigrated: 'Immigration',
    emigrated: 'Emigration',
    buried: 'Burial',
    cremated: 'Cremation',
    separated: 'Separation',
    divorced: 'Divorce',
    engaged: 'Engagement',
  },
  // Never brought in: numbers that identify people, contact details and other programs' housekeeping.
  SKIP: new Set([
    'SSN',
    'IDNO',
    'EMAIL',
    'PHON',
    'ADDR',
    'CHAN',
    'REFN',
    'RIN',
    'AFN',
    'UID',
    'EXID',
    '_UID',
    '_UPD',
    '_CHAN',
    'BAPL',
    'CONL',
    'ENDL',
    'SLGC',
    'SLGS',
    'INIL',
    '_APID',
  ]),
  NONE: Object.freeze([]),

  /** Lines to a tree of { id, tag, value, kids }. A line it can't read is taken as more of the one before. */
  tree(text) {
    const roots = [],
      stack = [];
    let last = null;
    for (const line of text.split(/\r\n|\n|\r/)) {
      const m = Ged.LINE.exec(line);
      if (!m) {
        if (last && line.trim()) last.value += '\n' + line.trim();
        continue;
      }
      const level = +m[1],
        tag = m[3].toUpperCase(),
        value = m[4] || '';
      let up = level - 1;
      while (up > 0 && !stack[up]) up--; // some files skip a level
      const parent = level ? stack[up] : null;
      if (parent && (tag === 'CONC' || tag === 'CONT')) {
        parent.value += (tag === 'CONT' ? '\n' : '') + value;
        last = parent;
        continue;
      }
      const node = { id: m[2]?.trim() || null, tag, value, kids: Ged.NONE };
      if (!parent) roots.push(node);
      else if (parent.kids === Ged.NONE) parent.kids = [node];
      else parent.kids.push(node);
      stack.length = Math.min(stack.length, level);
      stack[level] = last = node;
    }
    return roots;
  },

  kid: (n, tag) => n.kids.find(k => k.tag === tag),
  all: (n, tag) => n.kids.filter(k => k.tag === tag),
  val: (n, ...tags) => {
    for (const t of tags) {
      const k = Ged.kid(n, t),
        v = k && Ged.clean(k.value);
      if (v) return v;
    }
    return '';
  },
  ref: v => {
    const m = /^\s*@([^@#]+)@\s*$/.exec(v || '');
    return m && m[1].trim() !== 'VOID' ? m[1].trim() : null;
  },
  clean: v =>
    v
      .replace(/@@/g, '@')
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b\ufeff]/g, '')
      .trim(),
  /** Long text. Some programs keep notes as web pages, so the tags come off and the words stay. */
  words(v) {
    let t = Ged.clean(v);
    if (/<\/?(p|br|div|span|b|i|u|em|strong|a|font|li|ul)\b[^>]*>/i.test(t))
      t = t.replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '\n').replace(/<\/?[a-z][^<>]*>/gi, '');
    if (t.includes('&'))
      t = t
        .replace(/&nbsp;/gi, ' ')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#0?39;|&apos;/gi, '’')
        .replace(/&amp;/gi, '&');
    return t
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  },
  /** "TitleOfNobility" and "Alt. Birth" as a person would say them. */
  typeName(t) {
    const same = Ged.SAME[t.toLowerCase().replace(/[^a-z]/g, '')],
      other = /^alt(?:ernate|ernative)?\.? (.+)$/i.exec(t);
    if (same) return same;
    if (/^even$/i.test(t)) return 'Event';
    if (other) return `${Ged.typeName(other[1])}, another record`;
    const apart = /^\S+$/.test(t) ? t.replace(/(\p{Ll})(\p{Lu})/gu, (_, a, b) => `${a} ${b.toLowerCase()}`) : t;
    return apart.charAt(0).toUpperCase() + apart.slice(1);
  },
  join: parts =>
    parts
      .filter(Boolean)
      .map((t, i, all) => (i < all.length - 1 ? t.replace(/[.;,:\s]+$/, '') : t))
      .join('. '),
  link: v => (/https?:\/\/[^\s<>"']+/i.exec(v || '') || [''])[0].replace(/[).,;]+$/, ''),
  isLiving: v => /^[<([]?\s*(living|private|privacy|confidential|lebt|vivant)\s*[>)\]]?$/i.test(v),
  place: v =>
    Ged.clean(v)
      .replace(/\s+/g, ' ')
      .split(',')
      .map(x => x.trim())
      .filter(Boolean)
      .join(', ')
      .replace(/^(\?+|unknown|not known|-+)$/i, ''),
};

/* ---- dates as other programs write them ---- */

const NOT_A_DATE = new RegExp(
  '^(\\?+|[<([]?(unknown|unk|not known|none|living|private|deceased|dead|died|dcd|decd|submitted|cleared|completed|fallecid[oa]|d[ée]c[ée]d[ée]e?' +
    '|verstorben|overleden)[>)\\]]?( ?\\((a|e)\\))?|n\\/?a|yes|y|[-–. ]+|0+)$',
  'i',
);
const OTHER_MONTHS = {
  French: {
    VEND: 'Vendémiaire',
    BRUM: 'Brumaire',
    FRIM: 'Frimaire',
    NIVO: 'Nivôse',
    PLUV: 'Pluviôse',
    VENT: 'Ventôse',
    GERM: 'Germinal',
    FLOR: 'Floréal',
    PRAI: 'Prairial',
    MESS: 'Messidor',
    THER: 'Thermidor',
    FRUC: 'Fructidor',
    COMP: 'extra days of',
  },
  Hebrew: {
    TSH: 'Tishrei',
    CSH: 'Cheshvan',
    KSL: 'Kislev',
    TVT: 'Tevet',
    SHV: 'Shevat',
    ADR: 'Adar',
    ADS: 'Adar II',
    NSN: 'Nisan',
    IYR: 'Iyar',
    SVN: 'Sivan',
    TMZ: 'Tammuz',
    AAV: 'Av',
    ELL: 'Elul',
  },
};
const QUALIFIERS = {
  ABT: 'about',
  ABOUT: 'about',
  CAL: 'about',
  EST: 'about',
  BEF: 'before',
  AFT: 'after',
  BET: 'between',
  AND: 'and',
  FROM: 'from',
  TO: 'to',
};
const spellOut = (t, months = {}) =>
  t.replace(/\p{L}+\.?/gu, w => {
    const k = w.toUpperCase().replace('.', '');
    return QUALIFIERS[k] || months[k] || w;
  });

/** A year that can be picked out of words such as "Easter 1820" or "31 April 1820". */
function roughDate(t) {
  if (/\bB\.? ?C\b|calendar/i.test(t)) return '';
  const month = [...t.matchAll(/(\p{L}{3,})\.? (\d{3,4})\b/gu)].find(m => monthIndex(m[1])),
    when = /^(bef|before)\b/i.test(t) ? 'before ' : /^(aft|after)\b/i.test(t) ? 'after ' : '';
  const years = [...new Set([...t.matchAll(/(?<![\d/])(1\d{3}|20\d{2})(?!\d)/g)].map(m => +m[1]))].sort((a, b) => a - b);
  if (years.length > 1) return years.length < 4 && years.at(-1) - years[0] <= 60 ? `between ${years[0]} and ${years.at(-1)}` : '';
  if (month) return `${when}${MONTHS[monthIndex(month[1]) - 1]} ${month[2]}`;
  return years.length ? `${when || 'about '}${years[0]}` : '';
}

/** Any date in a .ged file to the plain words the page uses. What can't be read is kept as it was written.
    `early` says the file goes back so far that "45" means the year 45 and not 1945. */
function gedToDate(raw, { phrase = '', early = false } = {}) {
  let v = Ged.clean(raw || '').replace(/\s+/g, ' '),
    words = Ged.clean(phrase).replace(/\s+/g, ' ');
  if (NOT_A_DATE.test(v)) v = '';
  const calendar = /@#D(FRENCH R|HEBREW)@/i.exec(v) || /\b(FRENCH_R|HEBREW) (?=.*\d)/.exec(v);
  if (calendar) {
    const kind = /^f/i.test(calendar[1]) ? 'French' : 'Hebrew';
    v = v
      .replace(/@#D[A-Z ]+@/gi, '')
      .replace(/\b(FRENCH_R|HEBREW)\b/g, '')
      .replace(/^INT\.?\s+/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    return `${spellOut(v, OTHER_MONTHS[kind]).replace(kind === 'French' ? /(\p{L}) (\d{1,2})$/u : /$^/, '$1 year $2')} (${kind === 'French' ? 'French republican' : 'Hebrew'} calendar)`;
  }
  v = v
    .replace(/@#D[A-Z ]*@\s*/gi, '')
    .replace(/\b(GREGORIAN|JULIAN) (?=.*\d)/g, '')
    .trim();
  const m = /^(?:INT\.?\s+)?(.*?)\s*\((.*)\)$/i.exec(v);
  if (m) {
    v = m[1];
    words ||= m[2].trim();
  }
  v = v.replace(/^INT\.?\s+/i, '');
  if (NOT_A_DATE.test(v)) v = '';
  if (NOT_A_DATE.test(words)) words = '';
  if (!v) {
    if (!words) return '';
    [v, words] = [words, ''];
  }
  if (early) v = v.replace(/(^|\p{L}\.? )(\d{1,2})(?= AND | TO |$)/giu, (_, a, y) => a + y.padStart(4, '0'));
  const extra = t => (words && words.toLowerCase() !== v.toLowerCase() ? `${t} (${words})` : t);
  if (parseDate(v)) return extra(fmtDate(v));
  if (/\bB\.? ?C\b/i.test(v)) return extra(spellOut(v).replace(/\bB\.? ?C\.?(E\b\.?)?$/i, 'BC'));
  const rough = parseDate(roughDate(v)) && fmtDate(roughDate(v));
  return rough ? `${rough} (${words || v})` : extra(v);
}

/* ---- names ---- */

const NO_NAME = /^[\s([<]*(unknown|unk|unnamed|not known|no name|nn|n\.\s?n\.?|fnu|lnu|mnu|[?_\-.…\s]+)[\s)\]>]*$/i;
const SUFFIX = /^(jr|jnr|junior|sr|snr|senior|i{2,3}|iv|v|vi{1,3}|ix|x|\d+(st|nd|rd|th)|esq|md|phd)\.?$/i,
  PREFIX = /^(dr|rev|revd|sir|dame|mr|mrs|miss|ms|prof|capt|col|maj|gen|lt|sgt|hon|lord|lady)\.?$/i;

Ged.name = n => {
  const v = n.value
      .replace(/@@/g, '@')
      .replace(/[\u0000-\u001f\u200b]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
    m = /^([^/]*)(?:\/([^/]*)\/?)?(.*)$/.exec(v),
    sub = t => Ged.val(n, t);
  const known = t => (NO_NAME.test(t) ? '' : t.replace(/^[,\s]+|[,\s]+$/g, ''));
  let given = m[1].trim(),
    surname = (m[2] || '').trim(),
    after = m[3].replace(/\//g, ' ').trim(),
    prefix = sub('NPFX'),
    suffix = sub('NSFX'),
    shown = '';
  if (!surname && !v.includes('/') && sub('SURN')) {
    surname = [sub('SPFX'), sub('SURN')].filter(Boolean).join(' ');
    given = sub('GIVN') || given;
  }
  const caps = !surname && !v.includes('/') && /^(\p{Lu}[\p{Lu}'’ -]+), ?([^,]+)$/u.exec(given); // "HILL, Tom"
  if (caps && !SUFFIX.test(caps[2])) [, surname, given] = caps;
  given ||= sub('GIVN');
  surname ||= [sub('SPFX'), sub('SURN')].filter(Boolean).join(' ');
  if (after && !suffix && (SUFFIX.test(after) || given)) {
    suffix = after.replace(/^,\s*/, '');
    after = '';
  }
  if (after && !given) {
    given = after;
    shown = `${surname} ${after}`.trim();
  } // surname first, as in Hungary, Japan and China
  if (prefix && given.toLowerCase().startsWith(prefix.toLowerCase() + ' ')) given = given.slice(prefix.length).trim();
  const type = sub('TYPE').toLowerCase();
  return {
    given: known(given),
    surname: known(surname),
    shown,
    prefix,
    suffix,
    nick: sub('NICK'),
    type,
    node: n,
    married: n.kids
      .filter(k => /^_(MARNM|MARRNAME|MARR|MAR)$/.test(k.tag))
      .map(k => Ged.lastName(k.value))
      .filter(Boolean),
    aka: n.kids
      .filter(k => /^_(AKA|FORMERNAME|RNAME|ADPN|OTHN)$/.test(k.tag))
      .map(k => Ged.clean(k.value).replace(/\//g, ''))
      .filter(Boolean),
  };
};
Ged.lastName = v => {
  const t = Ged.clean(v),
    m = /\/([^/]+)\//.exec(t);
  return (m ? m[1] : t).trim();
};

/** Settles which of several names is the main one. Married names go to `known`, the rest are kept as "Also known as". */
Ged.names = (p, record) => {
  const names = Ged.all(record, 'NAME').map(Ged.name),
    wed = n => /^(married|marr)/.test(n.type),
    also = n => /^(aka|also|nick|alias|immigrant|other|professional|former|adopt)/.test(n.type) || Ged.kid(n.node, '_SHOWN');
  const main =
      names.find(n => /^(birth|maiden)/.test(n.type)) ||
      names.find(n => !wed(n) && !also(n) && (n.given || n.surname)) ||
      names[0],
    others = new Set();
  const text = n => [n.given, n.surname, n.suffix].filter(Boolean).join(' ');
  if (main) {
    p.given = main.given;
    p.surname = main.surname;
    if (main.shown) p.shown = main.shown;
  }
  const married = [];
  for (const n of names) {
    if (Ged.kid(n.node, '_SHOWN')) {
      p.shown = text(n);
      continue;
    }
    if (n !== main) {
      if (wed(n) && n.surname) married.push(n.surname);
      else others.add(text(n));
    }
    married.push(...n.married);
    for (const x of [n.nick, ...n.aka]) others.add(x);
  }
  for (const k of Ged.all(record, 'ALIA'))
    if (!/^\s*@[^@]+@\s*$/.test(k.value)) others.add(Ged.clean(k.value).replace(/\//g, '').replace(/\s+/g, ' ').trim());
  p.known = married.at(-1) || '';
  if (p.known.toLowerCase() === p.surname.toLowerCase()) p.known = '';
  for (const x of others)
    if (x && x.toLowerCase() !== text(p).toLowerCase() && !(p.given || '').toLowerCase().includes(x.toLowerCase()))
      p.events.push({ type: 'Also known as', date: '', place: '', text: x });
  const title = [
    ...new Set(
      [main?.prefix, ...Ged.all(record, 'TITL').map(k => Ged.clean(k.value).replace(/\s+/g, ' ')), main?.suffix]
        .map(t => (t || '').replace(/\s+/g, ' ').replace(/^[, ]+|[, ]+$/g, ''))
        .filter(Boolean),
    ),
  ].join(', ');
  if (title) p.title = title;
  if (names.some(n => Ged.isLiving(n.given) || Ged.isLiving(n.surname))) p.living = true;
};

/* ---- one person ---- */

/** Everything the readers below share: records by id, what has been found so far, and things worth telling the reader. */
function gedcomJob(text) {
  const recs = Ged.tree(text),
    job = {
      recs,
      notes: new Map(),
      sourceRecs: new Map(),
      people: new Map(),
      list: [],
      fams: new Map(),
      sources: new Map(),
      places: {},
      media: [],
      mediaRecs: new Map(),
      warnings: [],
      unsureDates: 0,
      pictures: 0,
    };
  for (const r of recs)
    if (r.id) {
      if (r.tag === 'NOTE' || r.tag === 'SNOTE') job.notes.set(r.id, r.value);
      else if (r.tag === 'SOUR') job.sourceRecs.set(r.id, r);
      else if (r.tag === 'OBJE') job.mediaRecs.set(r.id, r);
    }
  const head = recs.find(r => r.tag === 'HEAD');
  job.head = head;
  job.own = head && Ged.val(head, 'SOUR') === 'KINWHEEL';
  job.early = /DATE [^\n\r]*\b0?[1-3]\d\d\s*[\n\r]/.test(text);
  return job;
}

Ged.date = (job, n) => {
  const d = Ged.kid(n, 'DATE');
  if (!d) return '';
  if (/(^|\s)(0?[1-9]|1[0-2])[/.-](0?[1-9]|1[0-2])[/.-]\d{4}/.test(d.value)) job.unsureDates++;
  return gedToDate(d.value, { phrase: Ged.val(d, 'PHRASE'), early: job.early });
};
const degrees = v => {
  const m = /^([NSEW]?)\s*(-?\d+(?:[.,]\d+)?)\s*([NSEW]?)$/i.exec((v || '').trim());
  return m ? +m[2].replace(',', '.') * (/[SW]/i.test(m[1] + m[3]) ? -1 : 1) : NaN;
};
Ged.fact = (job, n) => {
  const p = Ged.kid(n, 'PLAC'),
    a = Ged.kid(n, 'ADDR'),
    date = Ged.date(job, n);
  let place = p ? Ged.place(p.value) : '';
  if (!place && a && n.tag !== 'RESI')
    place = [Ged.val(a, 'CITY'), Ged.val(a, 'STAE'), Ged.val(a, 'CTRY')].filter(Boolean).join(', ');
  const map = place && p && Ged.kid(p, 'MAP');
  if (map && !job.places[place]) {
    const lat = degrees(Ged.val(map, 'LATI')),
      lon = degrees(Ged.val(map, 'LONG'));
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon))
      job.places[place] = { name: place.split(',')[0], lat, lon, country: place.includes(',') ? place.split(', ').at(-1) : '' };
  }
  return { date, place };
};
Ged.noteText = (job, n) =>
  [...Ged.all(n, 'NOTE'), ...Ged.all(n, 'SNOTE')]
    .map(k => {
      const id = Ged.ref(k.value);
      return Ged.words(id ? job.notes.get(id) || '' : k.value);
    })
    .filter(Boolean)
    .join('\n\n');

/** Best of several records of the same thing: the first, with gaps filled from the others. */
Ged.best = (job, record, tag) => {
  const found = Ged.all(record, tag).map(n => Ged.fact(job, n));
  return found.length
    ? {
        date: found.find(f => parseDate(f.date))?.date || found.find(f => f.date)?.date || '',
        place: found.find(f => f.place)?.place || '',
      }
    : null;
};

Ged.event = (job, k) => {
  const type = Ged.EVENTS[k.tag],
    custom = k.tag === 'EVEN' || k.tag === 'FACT',
    named = Ged.val(k, 'TYPE');
  if (!type && !custom && !(k.tag[0] === '_' && (Ged.kid(k, 'DATE') || Ged.kid(k, 'PLAC')))) return null;
  const value = /^(y|n)?$/i.test(k.value.trim()) || Ged.ref(k.value) ? '' : Ged.words(k.value),
    note = Ged.noteText(job, k),
    cause = k.tag === 'DEAT' ? '' : Ged.val(k, 'CAUS');
  const own =
    type ||
    (custom
      ? (named && Ged.typeName(named)) || 'Event'
      : named ||
        k.tag
          .slice(1)
          .toLowerCase()
          .replace(/_/g, ' ')
          .replace(/^./, c => c.toUpperCase()));
  const text = Ged.join([value, type && named && named.toLowerCase() !== type.toLowerCase() ? named : '', cause, note]);
  const fact = Ged.fact(job, k);
  return fact.date || fact.place || text || (custom && named) ? { type: own, ...fact, text } : null;
};

Ged.person = (job, r) => {
  const sex = Ged.val(r, 'SEX'),
    p = {
      id: 'ged-' + r.id,
      given: '',
      surname: '',
      known: '',
      sex: /^(M|F|MALE|FEMALE)$/i.test(sex) ? sex[0].toUpperCase() : '',
      parents: [null, null],
      partners: [],
      events: [],
      notes: '',
      status: 'import',
    };
  Ged.names(p, r);
  const birth = Ged.best(job, r, 'BIRT'),
    death = Ged.best(job, r, 'DEAT'),
    notes = [];
  if (birth && (birth.date || birth.place)) p.birth = birth;
  if (death && !Ged.all(r, 'DEAT').every(k => /^\s*n\s*$/i.test(k.value) || Ged.isLiving(Ged.val(k, 'DATE')))) {
    p.death = death;
    p.living = false;
  }
  for (const k of r.kids) {
    if (k.tag === 'BIRT' || k.tag === 'DEAT') {
      if (k.tag === 'BIRT' && Ged.isLiving(Ged.val(k, 'DATE'))) p.living ??= true;
      const note = Ged.noteText(job, k),
        cause = Ged.val(k, 'CAUS');
      if (note) notes.push(`${k.tag === 'BIRT' ? 'Birth' : 'Death'}: ${note}`);
      if (cause) p.events.push({ type: 'Cause of death', date: '', place: '', text: cause });
    } else if (!Ged.SKIP.has(k.tag) && k.tag !== 'NAME') {
      const e = Ged.event(job, k);
      if (e) p.events.push(e);
    }
  }
  if (!p.death) {
    const last = p.events.filter(e => /^(Burial|Cremation)$/.test(e.type)),
      year = knownYears(last.map(e => yearOf(e.date)))[0];
    if (last.length || p.events.some(e => e.type === 'Probate')) p.living = false;
    if (p.living === false) p.death = { date: year ? 'about ' + fmtYear({ y: year }) : '', place: '' };
  }
  if (/^(y|yes|true|1)$/i.test(Ged.val(r, '_LIVING', '_LIV'))) p.living ??= true;
  if (/^(privacy|confidential)/i.test(Ged.val(r, 'RESN')) && p.living == null) p.living = true;
  if (p.living === true && p.death) p.living = false;
  const about = Ged.noteText(job, r);
  if (Ged.kid(r, '_UNSURE') || (job.own && about.includes(Ged.OWN_NOTE))) p.unsure = true;
  p.notes = [about.replace(Ged.OWN_NOTE, '').trim(), ...notes].filter(Boolean).join('\n\n');
  Ged.cite(job, p, r);
  Ged.pictures(job, p, r);
  return p;
};

/* ---- sources and pictures ---- */

/** Adds every source given for a person, whichever fact it was given for. */
Ged.cite = (job, p, n) => {
  for (const k of n.kids) {
    if (k.tag === 'SOUR') {
      const id = Ged.source(job, k);
      if (id && !(p.sources ||= []).includes(id)) p.sources.push(id);
    } else if (k.kids.length && k.tag !== 'CHAN' && k.tag !== 'FAMC') Ged.cite(job, p, k);
  }
};
Ged.source = (job, k) => {
  const id = Ged.ref(k.value),
    rec = id && job.sourceRecs.get(id),
    data = Ged.kid(k, 'DATA');
  if (id && !rec) return null;
  const page = Ged.clean(Ged.val(k, 'PAGE')),
    url = Ged.link(Ged.val(k, 'WWW', '_LINK', '_URL', 'URL') || (data ? Ged.val(data, 'WWW') : '') || page),
    key = [id || Ged.clean(k.value), page, url].join('|');
  if (job.sources.has(key)) return job.sources.get(key).id;
  const text = page || !data ? '' : Ged.words(Ged.val(data, 'TEXT')).slice(0, 300),
    made = rec ? Ged.sourceRecord(job, rec) : { title: Ged.words(k.value).slice(0, 200), url: '', note: '' };
  if (!made.title) return null;
  const n = job.sources.size + 1;
  job.sources.set(key, {
    id: 'src-' + (id && !page && !url ? id : (id || 'note') + '-' + n),
    title: made.title,
    url: url || made.url,
    note: Ged.join([page === url ? '' : page, text, made.note]),
  });
  return job.sources.get(key).id;
};
Ged.sourceRecord = (job, r) => {
  if (r.made) return r.made;
  const by = Ged.words(Ged.val(r, 'AUTH')),
    from = Ged.words(Ged.val(r, 'PUBL')),
    url = Ged.link(Ged.val(r, 'WWW', '_LINK', '_URL', 'URL', '_WEBTAG') || from),
    note = Ged.noteText(job, r);
  return (r.made = {
    title: Ged.words(Ged.val(r, 'TITL', 'ABBR')) || by || 'Source without a title',
    url,
    note: Ged.join([by, from === url ? '' : from, note]).slice(0, 1200),
  });
};
/** Pictures aren't inside a .ged file, only their file names. build.mjs can find them in a folder. */
Ged.pictures = (job, p, r) => {
  for (const k of Ged.all(r, 'OBJE')) {
    const o = Ged.ref(k.value) ? job.mediaRecs.get(Ged.ref(k.value)) : k,
      f = o && Ged.kid(o, 'FILE'),
      file = f && Ged.clean(f.value);
    if (!file) continue;
    job.pictures++;
    if (/^https?:/i.test(file) || !/\.(jpe?g|png|gif|webp)$/i.test(file)) continue;
    const had = o.made,
      doc = had || {
        id: 'pic-' + (job.media.length + 1),
        title:
          Ged.val(o, 'TITL') ||
          Ged.val(f, 'TITL') ||
          file
            .split(/[\\/]/)
            .at(-1)
            .replace(/\.\w+$/, ''),
        file,
        people: [],
      };
    if (!had) job.media.push((o.made = doc));
    if (!doc.people.includes(p.id)) doc.people.push(p.id);
    if (/^y/i.test(Ged.val(k, '_PRIM', '_PRIMARY')) && !p.photo) p.photo = doc.id;
  }
};

/* ---- families ---- */

/** Families as both sides tell them: what the family lists and what each person says about themselves. */
Ged.families = job => {
  const fam = id => job.fams.get(id) || job.fams.set(id, { id, spouses: [], kids: new Map(), records: [] }).get(id);
  const join = (f, id, tag) => {
    const p = job.people.get(id);
    if (p && !f.spouses.some(s => s.p === p)) f.spouses.push({ p, tag });
    return p;
  };
  let nameless = 0,
    lost = 0;
  for (const r of job.recs)
    if (r.tag === 'FAM') {
      const f = fam(r.id || 'no id ' + ++nameless);
      f.records.push(r);
      for (const tag of ['HUSB', 'WIFE'])
        for (const k of Ged.all(r, tag)) if (Ged.ref(k.value) && !join(f, Ged.ref(k.value), tag)) lost++;
      for (const k of Ged.all(r, 'CHIL')) {
        const id = Ged.ref(k.value),
          c = job.people.get(id);
        if (!c) {
          if (id) lost++;
          continue;
        }
        f.kids.set(c, { dad: Ged.kinship(Ged.val(k, '_FREL')), mum: Ged.kinship(Ged.val(k, '_MREL')) });
      }
    }
  for (const [r, p] of job.list) {
    for (const k of Ged.all(r, 'FAMS')) {
      const id = Ged.ref(k.value),
        f = id && fam(id);
      if (f && !f.kids.has(p) && f.spouses.length < 2) join(f, Ged.ref('@' + r.id + '@'), '');
    }
    Ged.all(r, 'FAMC').forEach((k, order) => {
      const id = Ged.ref(k.value),
        f = id && fam(id);
      if (!f || f.spouses.some(s => s.p === p)) return;
      const had = f.kids.get(p) || f.kids.set(p, {}).get(p),
        pedi = Ged.kinship(Ged.val(k, 'PEDI')),
        first = /^y/i.test(Ged.val(k, '_PRIM', '_PRIMARY', '_PREF'));
      had.dad ??= pedi;
      had.mum ??= pedi;
      had.order = first ? -1 : order;
    });
  }
  if (lost)
    job.warnings.push(
      `${lost === 1 ? 'One person is' : lost + ' people are'} mentioned in a family but ${lost === 1 ? 'isn’t' : 'aren’t'} in the file.`,
    );
};
/** 3 born to them, 2 not said, 1 adopted, 0 step or foster. */
Ged.kinship = v =>
  !v
    ? undefined
    : /^(birth|natural|biological|genetic)/i.test(v)
      ? 3
      : /^adopt/i.test(v)
        ? 1
        : /^(foster|step|guardian|related|sealing)/i.test(v)
          ? 0
          : 2;

/** Father's place and mother's place, without ever dropping one of two fathers or two mothers. */
Ged.pair = (f, own) => {
  const order = [...f.spouses].sort((a, b) => (a.tag === 'WIFE') - (b.tag === 'WIFE')),
    [a, b] = order;
  if (!a) return [null, null];
  if (!b) {
    const slot = own && a.tag ? a.tag === 'WIFE' : a.p.sex ? a.p.sex === 'F' : a.tag === 'WIFE';
    return slot ? [null, a.p] : [a.p, null];
  }
  return !own && (a.p.sex === 'F' || b.p.sex === 'M') && a.p.sex !== b.p.sex ? [b.p, a.p] : [a.p, b.p];
};

Ged.marry = (job, f, [a, b]) => {
  const parts = f.records.flatMap(r => r.kids),
    facts = parts.filter(k => k.tag === 'MARR').map(k => Ged.fact(job, k)),
    one = a || b;
  const couple = f.spouses.map(s => s.p),
    wed = facts.find(m => m.date) || facts[0];
  if (a && b) {
    const had = a.partners.find(x => x.id === b.id) || b.partners.find(x => x.id === a.id);
    if (had) {
      if (wed && !had.married?.date) had.married = wed;
    } else a.partners.push({ id: b.id, ...(wed ? { married: wed } : {}) });
    for (const x of couple)
      if (x !== a && x !== b) {
        a.partners.push({ id: x.id });
        job.crowded = true;
      }
  } else if (one && wed && (wed.date || wed.place)) one.events.push({ type: 'Marriage', ...wed, text: '' });
  for (const m of facts)
    if (one && m !== wed && (m.date || m.place) && (m.date !== wed.date || m.place !== wed.place))
      one.events.push({ type: 'Marriage', ...m, text: '' });
  for (const k of parts) {
    const type = Ged.COUPLE[k.tag],
      other = k.tag === 'EVEN' && Ged.val(k, 'TYPE');
    if ((type && !/^n$/i.test(k.value.trim())) || other)
      for (const p of couple)
        p.events.push({
          type: type || Ged.typeName(other),
          ...Ged.fact(job, k),
          text: /^y?$/i.test(k.value.trim()) ? '' : Ged.words(k.value),
        });
  }
  for (const r of f.records) {
    const note = Ged.noteText(job, r);
    if (note && one) one.notes = [one.notes, `Marriage: ${note}`].filter(Boolean).join('\n\n');
    for (const p of couple) Ged.cite(job, p, r);
  }
};

/** Gives each child one father and one mother, preferring birth parents. Other parents are kept as an event. */
Ged.parents = job => {
  const homes = new Map();
  for (const f of job.fams.values()) {
    const pair = Ged.pair(f, job.own);
    Ged.marry(job, f, pair);
    for (const [c, how] of f.kids)
      (homes.get(c) || homes.set(c, []).get(c)).push({ pair, rank: [how.dad ?? 2, how.mum ?? 2], order: how.order ?? 9 });
  }
  for (const [c, list] of homes) {
    const top = h => Math.max(h.pair[0] ? h.rank[0] : -1, h.pair[1] ? h.rank[1] : -1);
    list.sort((x, y) => top(y) - top(x) || x.order - y.order);
    for (const h of list)
      for (const s of [0, 1]) if (!c.parents[s] && h.pair[s] && h.rank[s] >= 2 && h.pair[s] !== c) c.parents[s] = h.pair[s].id;
    if (!c.parents[0] && !c.parents[1]) c.parents = list[0].pair.map(p => (p && p !== c ? p.id : null));
    for (const h of list) {
      const other = h.pair.filter((p, s) => p && c.parents[s] !== p.id && !c.parents.includes(p.id)),
        rank = Math.min(...h.rank);
      if (other.length)
        c.events.push({
          type: 'Other parents',
          date: '',
          place: '',
          text: `${rank === 1 ? 'Adopted by' : rank === 0 ? 'Fostered or brought up by' : 'Also given as a child of'} ${other.map(birthName).join(' and ')}`,
        });
    }
  }
};

/** Nobody can be their own ancestor. Cuts the least likely link in every such ring and returns the pairs it cut. */
function breakLoops(people) {
  const byId = new Map(people.map(p => [p.id, p])),
    state = new Map(),
    cut = [];
  const unlikely = (child, slot) => {
    const c = yearOf(child.birth?.date),
      q = yearOf(byId.get(child.parents[slot]).birth?.date);
    return c != null && q != null ? q - c : -99;
  };
  for (const start of people) {
    if (state.get(start.id)) continue;
    const path = [{ p: start, slot: 0 }];
    state.set(start.id, 1);
    while (path.length) {
      const at = path.at(-1),
        next = at.slot < 2 && byId.get(at.p.parents?.[at.slot]);
      if (at.slot >= 2) {
        state.set(at.p.id, 2);
        path.pop();
        if (path.length) path.at(-1).slot++;
        continue;
      }
      if (!next || state.get(next.id) === 2) {
        at.slot++;
        continue;
      }
      if (!state.get(next.id)) {
        state.set(next.id, 1);
        path.push({ p: next, slot: 0 });
        continue;
      }
      const from = path.findIndex(f => f.p === next); // the ring runs from here to the end of the path
      let worst = path.length - 1;
      for (let i = from; i < path.length; i++)
        if (unlikely(path[i].p, path[i].slot) > unlikely(path[worst].p, path[worst].slot)) worst = i;
      const { p, slot } = path[worst];
      cut.push([p, byId.get(p.parents[slot])]);
      p.parents[slot] = null;
      for (const f of path.splice(worst + 1)) state.set(f.p.id, 0);
    }
  }
  return cut;
}

/* ---- the whole file ---- */

Ged.everybody = job => {
  let again = 0,
    nameless = 0;
  for (const r of job.recs)
    if (r.tag === 'INDI') {
      if (!r.id) r.id = 'no-id-' + ++nameless;
      let p = Ged.person(job, r);
      const had = job.people.get(r.id);
      if (had) {
        again++;
        if (birthName(had) === birthName(p) && (!p.birth?.date || !had.birth?.date || p.birth.date === had.birth.date)) {
          for (const k of ['birth', 'death', 'sex', 'known', 'notes']) had[k] ||= p[k];
          had.events.push(
            ...p.events.filter(e => !had.events.some(x => x.type === e.type && x.date === e.date && x.text === e.text)),
          );
          job.list.push([r, had]);
          continue;
        }
        let n = 2;
        while (job.people.has(`${r.id}-${n}`)) n++;
        r.id = `${r.id}-${n}`;
        p = { ...p, id: 'ged-' + r.id };
      }
      job.people.set(r.id, p);
      job.list.push([r, p]);
    }
  if (again)
    job.warnings.push(
      `${again === 1 ? 'One person’s number is' : again + ' people’s numbers are'} used twice in the file. Everybody was kept, but check their parents.`,
    );
};

/** A christening is soon after a birth, so it gives an "about" year when there's no birth date, unless they were already grown up. */
Ged.christenings = job => {
  const firstChild = new Map(),
    people = [...job.people.values()],
    byId = new Map(people.map(p => [p.id, p]));
  for (const p of people) {
    const y = yearOf(p.birth?.date);
    if (y != null) for (const id of p.parents) if (id && !(firstChild.get(id) <= y)) firstChild.set(id, y);
  }
  for (const p of people)
    if (!p.birth?.date) {
      const d = p.events
          .filter(e => e.type === 'Baptism')
          .map(e => parseDate(e.date))
          .find(Boolean),
        mum = d && parseDate(byId.get(p.parents[1])?.death?.date);
      if (d && !(firstChild.get(p.id) < d.y + 13) && !(mum && mum.y < d.y - 1))
        p.birth = { date: (d.q === 'before' ? 'before ' : 'about ') + fmtYear({ y: d.y }), place: p.birth?.place || '' };
    }
};

/** Reads a whole .ged file. Throws an Error with a readable message when it holds nobody. */
function readGedcom(text) {
  const job = gedcomJob(text.replace(/^\uFEFF/, ''));
  if (!job.recs.some(r => r.tag === 'INDI'))
    throw new Error(
      job.head
        ? 'That family tree file has no people in it.'
        : 'That isn’t a family tree file. In your family tree program or website, look for Export and choose GEDCOM. The file ends in .ged.',
    );
  Ged.everybody(job);
  Ged.families(job);
  Ged.parents(job);
  const people = [...job.people.values()],
    cut = breakLoops(people);
  Ged.christenings(job);
  for (const [child, par] of cut.slice(0, 5))
    job.warnings.push(
      `${birthName(par)} was given as both an ancestor and a descendant of ${birthName(child)}. That can’t be right, so they are no longer joined as parent and child.`,
    );
  if (cut.length > 5) job.warnings.push(`${cut.length - 5} more impossible links like that were taken out.`);
  if (job.unsureDates) job.warnings.push('Some dates are written like 3/4/1910. They were read with the day first.');
  if (job.crowded)
    job.warnings.push(
      'A family in the file has more than two parents. The first two are shown as the parents and the others as partners.',
    );
  if (job.pictures)
    job.warnings.push(
      `The file names ${job.pictures === 1 ? 'a picture' : job.pictures.toLocaleString('en-GB') + ' pictures'}, but a .ged file doesn’t hold the pictures themselves. You can add them one by one.`,
    );
  const tree = job.head && Ged.kid(job.head, 'SOUR'),
    home = job.head && Ged.ref(Ged.kid(job.head, '_ROOT')?.value || Ged.kid(job.head, '_HOME')?.value);
  return {
    people,
    sources: [...job.sources.values()],
    places: job.places,
    media: job.media,
    warnings: job.warnings,
    title: tree ? Ged.val(tree, '_TREE') : '',
    rootId: job.people.get(home)?.id || guessRoot(people),
  };
}
/** Turns a .ged file into people. */
const parseGedcom = text => readGedcom(text).people;

/* ---------- opening files: what kind they are, and what letters they use ---------- */

const Files = {
  // The old library alphabet, ANSEL, from byte A1. Accents (E0 up) come before their letter.
  ANSEL: 'ŁØĐÞÆŒʹ·♭®±ƠƯʼ ʻłøđþæœʺı£ð ơư  °ℓ℗©♯¿¡ß€      ß',
  ACCENTS: {
    0xe0: 0x309,
    0xe1: 0x300,
    0xe2: 0x301,
    0xe3: 0x302,
    0xe4: 0x303,
    0xe5: 0x304,
    0xe6: 0x306,
    0xe7: 0x307,
    0xe8: 0x308,
    0xe9: 0x30c,
    0xea: 0x30a,
    0xed: 0x315,
    0xee: 0x30b,
    0xef: 0x310,
    0xf0: 0x327,
    0xf1: 0x328,
    0xf2: 0x323,
    0xf3: 0x324,
    0xf4: 0x325,
    0xf5: 0x333,
    0xf6: 0x332,
    0xf7: 0x326,
    0xf8: 0x31c,
    0xf9: 0x32e,
    0xfe: 0x313,
  },
  DOS: 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0',
  LIMIT: 400e6,

  starts: (b, ...codes) => codes.every((c, i) => b[i] === c),
  begins: (b, text, at = 0) => [...text].every((c, i) => b[at + i] === c.charCodeAt(0)),
  decode: (b, label, strict) => new TextDecoder(label, { fatal: Boolean(strict) }).decode(b),
  tryUtf8(b) {
    try {
      return Files.decode(b, 'utf-8', true);
    } catch {
      return null;
    }
  },

  /** One letter for each byte, from a table for the upper half. */
  byTable(b, letter) {
    const out = [];
    for (let i = 0; i < b.length; i += 8192) {
      let s = '';
      for (const c of b.subarray(i, i + 8192)) s += c < 128 ? String.fromCharCode(c) : letter(c);
      out.push(s);
    }
    return out.join('');
  },
  ansel(b) {
    // Accents are put in front of their letter, so swap each run with the letter after it before joining them.
    const text = Files.byTable(b, c =>
      Files.ACCENTS[c]
        ? String.fromCharCode(Files.ACCENTS[c])
        : c === 0xeb || c === 0xec || c === 0xfa || c === 0xfb
          ? ''
          : c > 0xa0 && c < 0xd0
            ? Files.ANSEL[c - 0xa1] || ''
            : '',
    );
    return text
      .replace(/([\u0300-\u036f]+)([^\u0300-\u036f]|$)/g, (_, marks, letter) => (/\p{L}/u.test(letter) ? letter + marks : letter))
      .normalize('NFC');
  },
  // Which letters an accent byte sits in front of in ANSEL. "Never" are accented letters in Windows files and as good as unused in ANSEL.
  BEFORE: {
    0xe1: 'aeiou',
    0xe2: 'aeiouycnszlr',
    0xe3: 'aeiou',
    0xe4: 'ano',
    0xe5: 'aeiou',
    0xe6: 'agu',
    0xe7: 'zeg',
    0xe8: 'aeiouy',
    0xe9: 'cszrndt',
    0xea: 'au',
    0xee: 'ou',
    0xf0: 'cst',
  },
  NEVER: new Set([0xed, 0xf3, 0xf6, 0xf8, 0xf9, 0xfa, 0xfb, 0xfc, 0xfd]),
  /** How far the upper letters look like ANSEL, from 0 to 1. Null when there are none to go by. */
  anselScore(b) {
    let good = 0,
      all = 0;
    for (let i = 0; i < b.length - 1 && all < 4000; i++) {
      if (Files.BEFORE[b[i]]) {
        all++;
        if (Files.BEFORE[b[i]].includes(String.fromCharCode(b[i + 1]).toLowerCase())) good++;
      } else if (Files.NEVER.has(b[i])) all++;
    }
    return all ? good / all : null;
  },

  /** An ANSEL accent always has a letter after it. In a Windows file some accented letters end a word. */
  neverLast(b) {
    let n = 0;
    for (let i = 0; i < b.length; i++)
      if (b[i] >= 0xe0) {
        n++;
        const next = b[i + 1];
        if (!(next >= 0xe0 || (next > 64 && next < 91) || (next > 96 && next < 123))) return false;
      }
    return n > 30;
  },

  /** Bytes to text. Trusts the bytes over what the file says about itself, because many files are wrong about it. */
  text(b) {
    if (Files.starts(b, 0xef, 0xbb, 0xbf))
      return { text: Files.mend(Files.tryUtf8(b.subarray(3)) ?? Files.byLine(b.subarray(3))) };
    if (Files.starts(b, 0xff, 0xfe)) return { text: Files.decode(b.subarray(2), 'utf-16le') };
    if (Files.starts(b, 0xfe, 0xff)) return { text: Files.decode(b.subarray(2), 'utf-16be') };
    const zeros = [0, 0];
    for (let i = 0; i < Math.min(400, b.length); i++) if (!b[i]) zeros[i % 2]++;
    if (zeros[1] > 40 && zeros[1] > zeros[0] * 4) return { text: Files.decode(b, 'utf-16le') };
    if (zeros[0] > 40 && zeros[0] > zeros[1] * 4) return { text: Files.decode(b, 'utf-16be') };
    const plain8 = Files.tryUtf8(b);
    if (plain8 != null) return { text: Files.mend(plain8) };
    const said = (/\n?\s*1\s+CHAR\s+([^\r\n]+)/i.exec(Files.decode(b.subarray(0, 6000), 'windows-1252')) || ['', ''])[1]
        .trim()
        .toUpperCase(),
      score = Files.anselScore(b);
    if (/UTF.?8|UNICODE/.test(said)) return { text: Files.byLine(b), odd: true };
    if (said.includes('ANSEL') ? score === null || score > 0.4 || Files.neverLast(b) : score > 0.85)
      return { text: Files.ansel(b) };
    if (/MAC/.test(said)) return { text: Files.decode(b, 'macintosh') };
    if (/IBM|DOS|OEM|850|437/.test(said) && Files.looksDos(b)) return { text: Files.byTable(b, c => Files.DOS[c - 128]) };
    const page = /(?:CP|WIN\w*|ANSI)?[- ]?(125\d)/.exec(said) || /(ISO.?8859.?\d+)/.exec(said);
    if (page)
      try {
        return {
          text: Files.decode(b, page[1].startsWith('ISO') ? page[1].replace(/^ISO.?8859.?/, 'iso-8859-') : 'windows-' + page[1]),
        };
      } catch {
        /* a page this browser doesn't know */
      }
    return { text: Files.decode(b, 'windows-1252'), odd: said.includes('ANSEL') };
  },
  looksDos(b) {
    let dos = 0,
      win = 0;
    for (const c of b)
      if (c >= 0x80 && c <= 0xa5) dos++;
      else if (c >= 0xc0) win++;
    return dos >= win;
  },
  /** For files stitched together from two others: each line is read in whichever way fits it. */
  byLine(b) {
    const out = [];
    for (let from = 0; from < b.length;) {
      let to = b.indexOf(10, from);
      if (to < 0) to = b.length - 1;
      const line = b.subarray(from, to + 1);
      out.push(Files.tryUtf8(line) ?? Files.decode(line, 'windows-1252'));
      from = to + 1;
    }
    return out.join('');
  },
  /** Undoes letters that were converted twice, where "é" has become "Ã©". */
  mend(text) {
    const twice = /[ÃÂ][\u0080-\u00BF\u0152-\u0178\u2013-\u2122]|â€/;
    if (!twice.test(text)) return text;
    const codes = new Map(
      [
        ...Files.decode(
          Uint8Array.from({ length: 128 }, (_, i) => i + 128),
          'windows-1252',
        ),
      ].map((c, i) => [c, i + 128]),
    );
    return text
      .split('\n')
      .map(line => {
        if (!twice.test(line)) return line;
        const back = [...line].map(c => (c.charCodeAt(0) < 128 ? c.charCodeAt(0) : codes.get(c)));
        return back.includes(undefined) ? line : (Files.tryUtf8(Uint8Array.from(back)) ?? line);
      })
      .join('\n');
  },

  HOW: 'In the program or website you use, look for Export and choose GEDCOM. You’ll get a file that ends in .ged. Open that one.',
  /** Says what a file is when it can't be a family tree file. Empty text when it might be one. */
  wrong(b, name) {
    const end = (/\.(\w+)$/.exec(name) || ['', ''])[1].toLowerCase(),
      is = (...c) => Files.starts(b, ...c),
      says = t => Files.begins(b, t);
    const programs = {
      ftm: 'Family Tree Maker',
      ftmb: 'Family Tree Maker',
      ftw: 'Family Tree Maker',
      rmtree: 'RootsMagic',
      rmgc: 'RootsMagic',
      rmgb: 'RootsMagic',
      paf: 'Personal Ancestral File',
      fdb: 'Legacy',
      legacy: 'Legacy',
      gramps: 'Gramps',
      gpkg: 'Gramps',
      fh_data: 'Family Historian',
      reunion: 'Reunion',
      familyx: 'Reunion',
      macfamilytree: 'MacFamilyTree',
      mftpkg: 'MacFamilyTree',
      ftb: 'Family Tree Builder',
      uged: 'Family Tree Builder',
      aq: 'Ancestral Quest',
      heredis: 'Heredis',
    };
    if (programs[end])
      return `That is ${programs[end]}’s own file, which only ${programs[end]} can read. Open it there and export it as GEDCOM. You’ll get a file that ends in .ged. Open that one here.`;
    if (says('%PDF')) return `That is a PDF, which is a printed page and not the family tree itself. ${Files.HOW}`;
    if (
      is(0x89, 0x50, 0x4e, 0x47) ||
      is(0xff, 0xd8, 0xff) ||
      says('GIF8') ||
      (says('RIFF') && Files.begins(b, 'WEBP', 8)) ||
      says('BM6') ||
      is(0x49, 0x49, 0x2a) ||
      is(0x4d, 0x4d, 0, 0x2a) ||
      /^ftyp(heic|heif|mif1|avif)/.test(String.fromCharCode(...b.subarray(4, 12)))
    )
      return `That is a picture, not a family tree file. ${Files.HOW}`;
    if (says('SQLite format 3') || is(0, 1, 0, 0, 0x53, 0x74))
      return `That is a family tree program’s own file, which only that program can read. ${Files.HOW}`;
    if (is(0xd0, 0xcf, 0x11, 0xe0) || says('{\\rtf'))
      return `That is a document from a word processor or spreadsheet. ${Files.HOW}`;
    if (says('Rar!') || is(0x37, 0x7a, 0xbc, 0xaf))
      return 'That is a packed folder. Unpack it first, then open the file inside that ends in .ged.';
    return '';
  },

  async unpack(b, how) {
    const out = new Blob([b]).stream().pipeThrough(new DecompressionStream(how)),
      parts = [];
    let size = 0;
    for (const reader = out.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > Files.LIMIT) {
        reader.cancel();
        throw new Error('too big');
      }
      parts.push(value);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const p of parts) {
      all.set(p, at);
      at += p.length;
    }
    return all;
  },
  /** The largest .ged inside a zip, which is how some websites send it. Null when there isn't one. */
  async fromZip(b) {
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength),
      names = [];
    let end = b.length - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) return null;
    let at = view.getUint32(end + 16, true);
    for (let i = view.getUint16(end + 10, true); i > 0 && at + 46 <= b.length && view.getUint32(at, true) === 0x02014b50; i--) {
      const n = view.getUint16(at + 28, true),
        name = Files.decode(b.subarray(at + 46, at + 46 + n), 'utf-8');
      if (/\.ged$/i.test(name) && !name.startsWith('__MACOSX'))
        names.push({
          name,
          how: view.getUint16(at + 10, true),
          packed: view.getUint32(at + 20, true),
          size: view.getUint32(at + 24, true),
          from: view.getUint32(at + 42, true),
        });
      at += 46 + n + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    const best = names.sort((x, y) => y.size - x.size)[0];
    if (!best) return null;
    const data = best.from + 30 + view.getUint16(best.from + 26, true) + view.getUint16(best.from + 28, true),
      part = b.subarray(data, data + best.packed);
    return { name: best.name.split('/').at(-1), bytes: best.how ? await Files.unpack(part, 'deflate-raw') : part };
  },

  /** A name for the family from the name of its file: "smith-family-tree-2024-03-01 (2).ged" is "Smith family tree". */
  title(name) {
    let t = String(name || '')
      .split(/[\\/]/)
      .at(-1)
      .replace(/\.\w+$/, '')
      .replace(/\s*\(\d+\)$/, '')
      .replace(/_+/g, ' ')
      .replace(/[- ]*\d{4}-\d\d-\d\d$/, '');
    if (!t.includes(' ') && (t.match(/-/g) || []).length > 1) t = t.replace(/-+/g, ' ');
    t = t.replace(/\s+/g, ' ').trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'My family';
  },

  /** The family inside a page saved from Kinwheel. The page is searched as text and never run. */
  fromPage(text) {
    const m = /<script\b[^>]*\bid=["']?family-data["']?[^>]*>([\s\S]*?)<\/script/i.exec(text);
    if (!m) throw new Error(`That is a web page, not a family tree file. ${Files.HOW}`);
    const data = JSON.parse(m[1]);
    if (!data) throw new Error('That Kinwheel page only holds the example family, so there is nothing of yours in it.');
    return data;
  },
};

/* ---- a Kinwheel family from a file: nothing in it is trusted ---- */

const Tidy = {
  str: (v, max = 1e5) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v) : ''),
  list: v => (Array.isArray(v) ? v : v && typeof v === 'object' ? [v] : []),
  web: v => (/^https?:\/\//i.test(Tidy.str(v)) ? Tidy.str(v) : ''),
  /** { date, place }. A bare "1920" is taken as the date. */
  fact(v) {
    if (v == null || v === '') return undefined;
    const o = typeof v === 'object' ? v : { date: v },
      f = { date: Tidy.str(o.date), place: Tidy.str(o.place) };
    return f;
  },
  person(p, id) {
    const t = Tidy.str,
      whole = t(p.name).trim().split(/\s+/),
      q = {
        id,
        given: t(p.given) || whole.slice(0, -1).join(' '),
        surname: t(p.surname) || (p.given ? '' : whole.at(-1) || ''),
        known: t(p.known),
        sex: /^[fm]/i.test(t(p.sex)) ? t(p.sex)[0].toUpperCase() : '',
        living: typeof p.living === 'boolean' ? p.living : null,
        parents: [0, 1].map(s => t(p.parents?.[s]) || null),
        notes: t(p.notes),
      };
    for (const k of ['shown', 'title', 'status', 'photo', 'livingNote']) if (t(p[k])) q[k] = t(p[k]);
    for (const k of ['unsure', 'hidden']) if (p[k] === true) q[k] = true;
    for (const k of ['birth', 'death']) {
      const f = Tidy.fact(p[k]);
      if (f && (k === 'death' || f.date || f.place)) q[k] = f;
    }
    q.partners = Tidy.list(p.partners)
      .map(x => (typeof x === 'string' ? { id: x } : { id: t(x?.id), ...(x?.married ? { married: Tidy.fact(x.married) } : {}) }))
      .filter(x => x.id);
    q.events = Tidy.list(p.events)
      .filter(e => e && typeof e === 'object')
      .map(e => ({ type: t(e.type) || 'Event', ...(Tidy.fact(e) || { date: '', place: '' }), text: t(e.text || e.title) }));
    q.sources = (Array.isArray(p.sources) ? p.sources : []).map(s => t(s)).filter(Boolean);
    return q;
  },
  document(d, i) {
    const t = Tidy.str,
      src = /^data:image\/[\w.+-]+[;,]/i.test(t(d.src, 5e7)) ? t(d.src, 5e7) : '',
      c = d.credit;
    return {
      id: t(d.id) || 'doc-' + (i + 1),
      title: t(d.title) || 'Untitled',
      src,
      ...(t(d.file) ? { file: t(d.file) } : {}),
      w: +d.w > 0 ? +d.w : 800,
      h: +d.h > 0 ? +d.h : 600,
      date: t(d.date),
      caption: t(d.caption),
      text: t(d.text),
      ...(t(d.alt) ? { alt: t(d.alt) } : {}),
      people: (Array.isArray(d.people) ? d.people : []).map(x => t(x)).filter(Boolean),
      ...(c && typeof c === 'object'
        ? { credit: { author: t(c.author), licence: t(c.licence), licenceUrl: Tidy.web(c.licenceUrl), page: Tidy.web(c.page) } }
        : {}),
    };
  },
  story(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.chapters)) return null;
    const t = Tidy.str,
      body = b => (typeof b === 'string' ? b : b?.doc ? { doc: t(b.doc) } : null);
    return {
      title: t(s.title),
      intro: t(s.intro),
      chapters: s.chapters
        .filter(c => c && typeof c === 'object')
        .map((c, i) => ({
          id: t(c.id) || String(i + 1),
          title: t(c.title),
          when: t(c.when),
          body: Tidy.list(typeof c.body === 'string' ? [c.body] : c.body)
            .map(body)
            .filter(Boolean),
        })),
    };
  },
  family(d) {
    const raw = Array.isArray(d) ? d : d?.people,
      warnings = [],
      people = [],
      used = new Set();
    if (!Array.isArray(raw)) throw new Error('That file isn’t a Kinwheel family. It should hold a list called “people”.');
    raw
      .filter(p => p && typeof p === 'object')
      .forEach((p, i) => {
        let id = Tidy.str(p.id).trim() || 'person-' + (i + 1);
        if (used.has(id)) {
          let n = 2;
          while (used.has(`${id}-${n}`)) n++;
          id = `${id}-${n}`;
          warnings.push(`Two people have the same id, “${p.id}”. The second was given a new one.`);
        }
        used.add(id);
        people.push(Tidy.person(p, id));
      });
    if (!people.length) throw new Error('That Kinwheel file has no people in it.');
    const missing = new Set(),
      real = id => {
        if (id && !used.has(id)) missing.add(id);
        return used.has(id);
      };
    for (const p of people) {
      p.parents = p.parents.map(id => (real(id) && id !== p.id ? id : null));
      if (p.parents[0] === p.parents[1]) p.parents[1] = null;
      p.partners = p.partners.filter(x => real(x.id) && x.id !== p.id);
    }
    if (missing.size)
      warnings.push(
        `Nobody in the file has the id ${[...missing]
          .slice(0, 5)
          .map(x => `“${x}”`)
          .join(', ')}, so ${missing.size === 1 ? 'that link was' : 'those links were'} left out.`,
      );
    for (const [child, par] of breakLoops(people))
      warnings.push(
        `${birthName(par)} was given as both an ancestor and a descendant of ${birthName(child)}, so they are no longer joined as parent and child.`,
      );
    const sources = Tidy.list(d.sources)
      .filter(s => s && s.id)
      .map(s => ({
        id: Tidy.str(s.id),
        title: Tidy.str(s.title) || 'Source',
        url: Tidy.web(s.url),
        note: Tidy.str(s.note),
        ...(Tidy.str(s.publisher) ? { publisher: Tidy.str(s.publisher) } : {}),
      }));
    const docs = Tidy.list(d.documents)
        .filter(x => x && typeof x === 'object')
        .map(Tidy.document),
      places = {};
    for (const [k, v] of Object.entries(d.places || {}))
      if (v && Math.abs(v.lat) <= 90 && Math.abs(v.lon) <= 180 && typeof v.lat === 'number' && typeof v.lon === 'number')
        places[k] = { name: Tidy.str(v.name) || k.split(',')[0], lat: v.lat, lon: v.lon, country: Tidy.str(v.country) };
    const story = Tidy.story(d.story);
    return {
      kind: 'kinwheel',
      title: Tidy.str(d.title, 200),
      people,
      rootId: used.has(d.rootId) ? d.rootId : guessRoot(people),
      sources,
      documents: docs.filter(x => x.src),
      media: docs.filter(x => !x.src && x.file),
      places,
      warnings,
      ...(story ? { story } : {}),
    };
  },
};

/** Opens any family file: a .ged, a Kinwheel .json or a page saved from Kinwheel. The message of any Error can be shown to anybody. */
async function readFamilyFile(bytes, name = '') {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!b.length || (b.length < 1e5 && b.every(c => c <= 32)))
    throw new Error('That file is empty. Try exporting or downloading it again.');
  if (Files.starts(b, 0x50, 0x4b, 3, 4) && !/\.(docx|xlsx|pptx|odt|ods|pages|numbers|mftpkg)$/i.test(name)) {
    let inside = null;
    try {
      inside = await Files.fromZip(b);
    } catch {
      /* damaged or a kind this browser can't open */
    }
    if (inside?.bytes.length) return readFamilyFile(inside.bytes, inside.name);
    throw new Error(
      'That is a zip file and no family tree file could be read from it. Unzip it first, then open the file inside that ends in .ged.',
    );
  }
  const wrong = Files.starts(b, 0x50, 0x4b, 3, 4)
    ? `That is a document from a word processor or spreadsheet. ${Files.HOW}`
    : Files.wrong(b, name);
  if (wrong) throw new Error(wrong);
  if (Files.starts(b, 0x1f, 0x8b)) {
    let open;
    try {
      open = await Files.unpack(b, 'gzip');
    } catch {
      throw new Error(
        'That is a packed file that couldn’t be opened. Unpack it first, then open the file inside that ends in .ged.',
      );
    }
    return readFamilyFile(open, name.replace(/\.gz$/i, ''));
  }
  const { text, odd } = Files.text(b),
    start = text.slice(0, 2000).trimStart(),
    title = Files.title(name);
  try {
    if (/^</.test(start)) {
      const f = Tidy.family(Files.fromPage(text));
      return { ...f, title: f.title || title };
    }
    if (/^[{[]/.test(start)) {
      const f = Tidy.family(JSON.parse(text));
      return { ...f, title: f.title || title };
    }
  } catch (e) {
    throw e instanceof SyntaxError
      ? new Error('That Kinwheel file is damaged and can’t be read. If you have another copy, try that.')
      : e;
  }
  const r = readGedcom(text),
    hidden = r.people.filter(p => p.living && Ged.isLiving(p.given || p.surname)).length;
  if (odd)
    r.warnings.push(
      'The file is unclear about which alphabet it uses. If accented letters look wrong, export it again and choose UTF-8.',
    );
  if (hidden)
    r.warnings.push(
      `${hidden === 1 ? 'One living person has' : hidden.toLocaleString('en-GB') + ' living people have'} no name in the file, because the program that made it hides them.`,
    );
  return { kind: 'ged', ...r, title: r.title || title, documents: [] };
}

/* ---------- writing GEDCOM ---------- */

const gedOne = x =>
  [x.d || '', x.m ? MONTHS[x.m - 1].slice(0, 3).toUpperCase() : '', x.dual || String(x.y)].filter(Boolean).join(' ');
const wordsAfter = raw => /\S\s*\(([^()]*)\)$/.exec(raw || '')?.[1] || '';
function dateToGed(raw) {
  const d = parseDate(raw);
  if (!d) return raw ? `(${raw})` : '';
  if (d.q === 'between') return d.span ? `FROM ${gedOne(d)} TO ${gedOne(d.to)}` : `BET ${gedOne(d)} AND ${gedOne(d.to)}`;
  if (d.q === 'exact') return wordsAfter(raw) ? `INT ${gedOne(d)} (${wordsAfter(raw)})` : gedOne(d);
  return (d.q === 'about' ? 'ABT ' : d.q === 'before' ? (d.span ? 'TO ' : 'BEF ') : d.span ? 'FROM ' : 'AFT ') + gedOne(d);
}

/** Lines of at most 200 letters, never cut next to a space (many programs trim them) or through an @@. */
function gedText(level, tag, text) {
  const out = [];
  String(text)
    .replace(/@/g, '@@')
    .split(/\r\n|\r|\n/)
    .forEach((line, i) => {
      let rest = line,
        first = true;
      do {
        let n = Math.min(rest.length, 200);
        while (
          n < rest.length &&
          n > 100 &&
          (/\s/.test(rest[n - 1] + rest[n]) || rest[n] === '@' || /[\udc00-\udfff\u0300-\u036f]/.test(rest[n]))
        )
          n--;
        out.push(`${first && !i ? level : level + 1} ${!first ? 'CONC' : i ? 'CONT' : tag}${n ? ' ' + rest.slice(0, n) : ''}`);
        rest = rest.slice(n);
        first = false;
      } while (rest);
    });
  return out;
}
const gedLine = v =>
  String(v || '')
    .replace(/\s+/g, ' ')
    .trim();
const TAG_OF = Object.fromEntries(
  Object.entries({ ...Ged.EVENTS, CHRA: '', _MILI: '', MILI: '', _MILITARY_SERVICE: '', _EMPLOY: '', _COD: '', CHR: '' })
    .filter(e => e[1])
    .map(([tag, type]) => [type, tag]),
);

function gedFact(tag, f, value = '') {
  const out = value ? gedText(1, tag, value) : [`1 ${tag}`];
  if (f?.date) {
    out.push(`2 DATE ${gedLine(dateToGed(f.date))}`);
    const d = parseDate(f.date);
    if (d && d.q !== 'exact' && wordsAfter(f.date)) out.push(`3 PHRASE ${gedLine(wordsAfter(f.date))}`);
  }
  if (f?.place) out.push(`2 PLAC ${gedLine(f.place).replace(/@/g, '@@')}`);
  return out;
}

function gedPerson(p, ref, sourceRef) {
  const slash = v => gedLine(v).replace(/\//g, ' ').replace(/@/g, '@@'),
    out = [`0 ${ref} INDI`, `1 NAME ${slash(p.given)} /${slash(p.surname)}/`.replace('NAME  /', 'NAME /')];
  const parts = gedLine(p.title).split(', ').filter(Boolean),
    before = parts[0] && PREFIX.test(parts[0]) ? parts.shift() : '',
    after = parts.length && SUFFIX.test(parts.at(-1)) ? parts.pop() : '';
  if (before) out.push(`2 NPFX ${slash(before)}`);
  if (after) out.push(`2 NSFX ${slash(after)}`);
  if (p.known) out.push(`1 NAME ${slash(p.given)} /${slash(p.known)}/`, '2 TYPE married');
  if (p.shown) out.push(`1 NAME ${slash(p.shown)}`, '2 TYPE aka', '2 _SHOWN Y');
  if (parts.length) out.push(`1 TITL ${gedLine(parts.join(', ')).replace(/@/g, '@@')}`);
  if (p.sex) out.push(`1 SEX ${p.sex}`);
  if (p.birth?.date || p.birth?.place) out.push(...gedFact('BIRT', p.birth));
  if (p.death?.date || p.death?.place) out.push(...gedFact('DEAT', p.death));
  else if (p.death || p.living === false) out.push('1 DEAT Y');
  else if (p.living === true) out.push('1 _LIVING Y');
  for (const e of p.events || []) {
    const text = e.text || e.title || '',
      tag = e.date || e.place || text ? TAG_OF[e.type] || 'EVEN' : 'EVEN';
    out.push(...gedFact(tag, e, text));
    if (tag === 'EVEN') out.push(`2 TYPE ${gedLine(e.type) || 'Event'}`);
  }
  if (p.unsure) out.push('1 _UNSURE Y', ...gedText(1, 'NOTE', Ged.OWN_NOTE));
  if (p.notes) out.push(...gedText(1, 'NOTE', p.notes));
  for (const s of p.sources || []) if (sourceRef.has(s)) out.push(`1 SOUR ${sourceRef.get(s)}`);
  return out;
}

/** The family as a .ged file, version 5.5.1, which every program can open. */
function toGedcom(data) {
  const ix = makeIndex(data),
    ref = new Map(data.people.map((p, i) => [p.id, `@I${i + 1}@`])),
    sourceRef = new Map((data.sources || []).map((s, i) => [s.id, `@S${i + 1}@`])),
    fams = new Map(),
    mine = new Map();
  const out = [
    '0 HEAD',
    '1 SOUR KINWHEEL',
    '2 NAME Kinwheel',
    '1 GEDC',
    '2 VERS 5.5.1',
    '2 FORM LINEAGE-LINKED',
    '1 CHAR UTF-8',
    '1 SUBM @SUB1@',
  ];
  if (data.title) out.splice(3, 0, `2 _TREE ${gedLine(data.title).replace(/@/g, '@@')}`);
  if (ref.has(data.rootId)) out.push(`1 _ROOT ${ref.get(data.rootId)}`);
  const fam = (a, b) => {
    const k = `${a || ''}|${b || ''}`;
    return fams.get(k) || fams.set(k, { a, b, kids: [], id: `@F${fams.size + 1}@` }).get(k);
  };
  const note = (id, line) => id && (mine.get(id) || mine.set(id, []).get(id)).push(line);
  for (const p of data.people) {
    const [x, y] = [0, 1].map(s => (ix.get(p.parents?.[s]) ? p.parents[s] : null));
    if (x || y) {
      const f = fam(x, y);
      f.kids.push(p.id);
      note(p.id, `1 FAMC ${f.id}`);
    }
  }
  for (const p of data.people)
    for (const x of p.partners || [])
      if (ix.get(x.id)) {
        const f =
          fams.get(`${p.id}|${x.id}`) ||
          fams.get(`${x.id}|${p.id}`) ||
          (p.sex === 'F' && ix.get(x.id).sex !== 'F' ? fam(x.id, p.id) : fam(p.id, x.id));
        if (x.married) f.married = x.married;
      }
  for (const f of fams.values()) for (const id of new Set([f.a, f.b])) note(id, `1 FAMS ${f.id}`);
  for (const p of data.people) {
    for (const l of gedPerson(p, ref.get(p.id), sourceRef)) out.push(l);
    for (const l of mine.get(p.id) || []) out.push(l);
  }
  for (const f of fams.values()) {
    out.push(`0 ${f.id} FAM`);
    if (f.a) out.push(`1 HUSB ${ref.get(f.a)}`);
    if (f.b) out.push(`1 WIFE ${ref.get(f.b)}`);
    for (const c of f.kids) out.push(`1 CHIL ${ref.get(c)}`);
    if (f.married) out.push(...(f.married.date || f.married.place ? gedFact('MARR', f.married) : ['1 MARR Y']));
  }
  for (const s of data.sources || []) {
    out.push(`0 ${sourceRef.get(s.id)} SOUR`, ...gedText(1, 'TITL', s.title || 'Source without a title'));
    if (s.url) out.push(...gedText(1, 'PUBL', s.url));
    if (s.note) out.push(...gedText(1, 'NOTE', s.note));
  }
  out.push('0 @SUB1@ SUBM', '1 NAME Not given', '0 TRLR');
  return out.join('\r\n') + '\r\n';
}

/* ---------- joining an imported tree to this one ---------- */

const plain = s =>
  (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
function likelySame(a, b) {
  const given = plain((a.given || '').split(' ')[0]),
    other = plain((b.given || '').split(' ')[0]);
  if (!given || given !== other) return false;
  const names = p => [p.surname, p.known].map(plain).filter(Boolean);
  if (!names(a).some(n => names(b).includes(n))) return false;
  const ya = parseDate(a.birth?.date),
    yb = parseDate(b.birth?.date);
  return !(ya?.q === 'exact' && yb?.q === 'exact' && Math.abs(ya.y - yb.y) > 2);
}

/** Joins imported people on to the tree, given one person who is in both. Existing details always win.
    `extra` may bring the sources and places that came with them. */
function joinTrees(data, incoming, treeId, fileId, extra = {}) {
  const next = JSON.parse(JSON.stringify(data)),
    mine = makeIndex(next),
    theirs = makeIndex({ people: incoming });
  const map = new Map(),
    taken = new Set(),
    conflicts = [],
    waiting = [];
  const pair = (aId, bId) => {
    if (map.has(bId) || taken.has(aId)) return;
    map.set(bId, aId);
    taken.add(aId);
    waiting.push([aId, bId]);
  };
  const match = (list, others) => {
    for (const x of list) {
      const y = !taken.has(x) && others.find(k => !map.has(k) && likelySame(mine.get(x), theirs.get(k)));
      if (y) pair(x, y);
    }
  };
  pair(treeId, fileId);
  for (const [aId, bId] of waiting) {
    const a = mine.get(aId),
      b = theirs.get(bId);
    for (const s of [0, 1]) {
      const x = mine.get(a.parents?.[s]),
        y = theirs.get(b.parents?.[s]);
      if (!x || !y) continue;
      if (likelySame(x, y)) pair(x.id, y.id);
      else conflicts.push(`${birthName(a)}: this tree says the ${slotWord(s)} is ${birthName(x)}, the file says ${birthName(y)}`);
    }
    match(mine.children(aId), theirs.children(bId));
    match(
      mine.partners(aId).map(q => q.id),
      theirs.partners(bId).map(q => q.id),
    );
  }
  const byId = new Map(next.people.map(p => [p.id, p])),
    used = new Set(byId.keys()),
    sourceIds = new Map(),
    had = new Set((next.sources || []).map(s => s.id));
  const free = (id, set) => {
    let to = id,
      k = 2;
    while (set.has(to)) to = `${id}-${k++}`;
    set.add(to);
    return to;
  };
  for (const p of incoming) if (!map.has(p.id)) map.set(p.id, free(p.id, used));
  for (const s of extra.sources || []) {
    sourceIds.set(s.id, free(s.id, had));
    (next.sources ||= []).push({ ...s, id: sourceIds.get(s.id) });
  }
  next.places = { ...(extra.places || {}), ...(next.places || {}) };
  let added = 0;
  for (const p of incoming) {
    const id = map.get(p.id),
      parents = [0, 1].map(s => map.get(p.parents?.[s]) || null),
      partners = (p.partners || []).filter(x => map.has(x.id)).map(x => ({ ...x, id: map.get(x.id) }));
    const sources = (p.sources || []).map(s => sourceIds.get(s)).filter(Boolean),
      a = byId.get(id);
    if (!a) {
      next.people.push({ ...p, id, parents, partners, sources });
      added++;
      continue;
    }
    a.parents = [0, 1].map(s => a.parents?.[s] || parents[s]);
    for (const k of ['given', 'surname', 'known', 'sex', 'title']) if (!a[k] && p[k]) a[k] = p[k];
    for (const k of ['birth', 'death'])
      if (p[k]) {
        a[k] = { ...(a[k] || {}) };
        for (const f of ['date', 'place']) if (!a[k][f] && p[k][f]) a[k][f] = p[k][f];
      }
    if (p.death && a.living == null) a.living = false;
    const same = e =>
      (a.events || []).some(x => x.type === e.type && (x.date || '') === (e.date || '') && (x.text || '') === (e.text || ''));
    a.events = [...(a.events || []), ...(p.events || []).filter(e => !same(e))];
    if (p.notes && !(a.notes || '').includes(p.notes)) a.notes = [a.notes, p.notes].filter(Boolean).join('\n\n');
    if (sources.length) a.sources = [...(a.sources || []), ...sources];
    for (const x of partners) if (!(a.partners || []).some(y => y.id === x.id)) (a.partners ||= []).push(x);
  }
  for (const [child, par] of breakLoops(next.people))
    conflicts.push(
      `${birthName(par)} would have become an ancestor and a descendant of ${birthName(child)}, so they weren’t joined`,
    );
  return { data: next, added, matched: incoming.length - added, conflicts };
}

if (typeof module !== 'undefined')
  module.exports = {
    MONTHS,
    parseDate,
    fmtDate,
    whenPhrase,
    sortKey,
    yearOf,
    birthName,
    firstName,
    initials,
    possessive,
    sideOf,
    sideName,
    yearsText,
    plain,
    makeIndex,
    lineage,
    kinWord,
    relation,
    lineOf,
    ancestorSlots,
    deepest,
    mayBeLiving,
    shareSafe,
    placesOf,
    lifeSpan,
    guessRoot,
    parseGedcom,
    readGedcom,
    gedToDate,
    breakLoops,
    toGedcom,
    dateToGed,
    readFamilyFile,
    joinTrees,
    likelySame,
    gapId,
    slotWord,
  };
