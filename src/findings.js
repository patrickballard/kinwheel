// Writes the request for somebody's own AI, reads what it sends back, and works out what each answer would change.
// No page code in this file. The answer is untrusted text: only http and https links are kept, lengths are limited and angle brackets go.
//
// The answer is one block of JSON. Ids in square brackets in the request are the ids used here.
//
// { "kinwheel": 1,
//   "people": [{ "ref": "new1",                            any short name, so other entries can point at this person
//                "is": "mother", "of": "p-12",             father, mother, child or partner; of an id in the tree or another ref
//                "given": "Mary", "surname": "Holt",       surname at birth
//                "sex": "F",                               F or M, only needed for a child or partner
//                "born": "about 1826", "bornPlace": "", "died": "", "diedPlace": "",
//                "sure": "likely", "why": "…",             certain, likely or possible
//                "sources": [{ "title": "…", "url": "https://…", "words": "the words in the source that say so" }] }],
//   "facts": [{ "person": "p-12",                          an id in the tree or a ref
//               "what": "born",                            born, died, married, or a short word such as Census or Job
//               "with": "p-13",                           only for married
//               "date": "3 May 1851", "place": "…", "text": "…",
//               "sure": "certain", "why": "…", "sources": [ … ] }],
//   "questions": ["Two men of this name fit. Did he have a brother John?"] }
//
// readFindings(text)          → { people, facts, questions, problems:[text] }
// fitFindings(data, findings) → [{ key, kind, does, title, sub, detail, reason, tick, needs, rivals, line, openId, finding }]
//                               does: 'person' or 'fact' can be added; 'clash', 'known' and 'wrong' can't
// applyFindings(data, chosen) → a new family. Fills empty places only and never changes what is there.

/** Reads JSON the way people and AIs really paste it: loose quotes, stray commas, comments, a missing end. */
function looseJson(s, from) {
  let i = from,
    depth = 0;
  const cut = new Set(),
    pairs = { '"': '"', '“': '”“"', '”': '”"', '„': '“”"', "'": "'", '‘': "’'", '’': "’'", '`': '`' };
  const blank = /[\s\ufeff]/,
    space = () => {
      while (i < s.length && blank.test(s[i])) i++;
    };
  const skip = () => {
    for (;;) {
      while (i < s.length && (blank.test(s[i]) || s[i] === ',' || s[i] === ';')) i++;
      const pair = s.slice(i, i + 2);
      if (pair !== '//' && pair !== '/*') return;
      const end = s.indexOf(pair === '//' ? '\n' : '*/', i);
      i = end < 0 ? s.length : end + (pair === '//' ? 1 : 2);
    }
  };
  /** Is the quote mark at j really the end of the text, or one inside it? */
  const ends = (j, where) => {
    let k = j + 1;
    while (k < s.length && blank.test(s[k])) k++;
    const c = s[k];
    if (where === 'key') return c === ':';
    if (c == null || c === '}' || c === ']') return true;
    const broken = s.slice(j + 1, k).includes('\n');
    if (c !== ',' && !broken) return false;
    const rest = s.slice(c === ',' ? k + 1 : k, k + 60);
    return where === 'object'
      ? /^\s*(?:$|[}\]]|\/[/*]|["'“”‘’]?[\w $-]{1,40}["'“”‘’]?\s*:)/.test(rest)
      : /^\s*(?:$|[}\]{["'“”‘’\d-]|\/[/*])/.test(rest);
  };
  const quoted = where => {
    const close = pairs[s[i++]];
    let out = '';
    for (; i < s.length; i++) {
      const c = s[i];
      if (c === '\\') {
        const e = s[++i],
          hex = s.slice(i + 1, i + 5);
        if (e === 'u' && /^[\da-f]{4}$/i.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 4;
        } else out += { n: '\n', t: ' ', r: '', b: '', f: '' }[e] ?? e ?? '';
        continue;
      }
      if (close.includes(c) && ends(i, where)) {
        i++;
        return out;
      }
      out += c;
    }
    return out;
  };
  const bare = () => {
    const m = s.slice(i, i + 2000).match(/^[^,\]}\n\r]*/)[0],
      t = m.trim();
    i += m.length || 1;
    return /^(null|none|undefined|nan)?$/i.test(t) ? null : t;
  };
  const value = where => {
    space();
    if (s[i] === '{') return object();
    if (s[i] === '[') return array();
    return pairs[s[i]] ? quoted(where) : bare();
  };
  const object = () => {
    const o = Object.create(null);
    let junk = 0;
    if (++depth > 30) throw new Error('too deep');
    i++;
    for (;;) {
      skip();
      if (i >= s.length) {
        cut.add(o);
        break;
      }
      if (s[i] === '}') {
        i++;
        break;
      }
      if (s[i] === ']') break;
      let key;
      if (pairs[s[i]]) key = quoted('key');
      else {
        key = s.slice(i, i + 60).match(/^[\w$-]*/)[0];
        i += key.length || 1;
      }
      if (!key && ++junk > 200) throw new Error('not an answer');
      space();
      if (s[i] !== ':') continue;
      i++;
      const v = value('object');
      o[key.toLowerCase().replace(/[^a-z0-9]/g, '')] ??= v;
    }
    depth--;
    return o;
  };
  const array = () => {
    const a = [];
    if (++depth > 30) throw new Error('too deep');
    i++;
    for (;;) {
      skip();
      if (i >= s.length) {
        cut.add(a);
        break;
      }
      if (s[i] === ']') {
        i++;
        break;
      }
      if (s[i] === '}') break;
      a.push(value('array'));
    }
    depth--;
    return a;
  };
  const made = value('array');
  return { value: made, end: i, cut };
}

const Found = {
  EXAMPLE_ID: 'ID-FROM-THE-LIST',
  FIRST_LINE: 'Please help me find missing people in my family tree.',
  most: { answer: 400000, people: 200, facts: 400, questions: 12, sources: 5, name: 80, place: 140, text: 500, link: 1000 },

  /* ---- cleaning ---- */
  text(v, max = 140) {
    if (typeof v === 'number') v = String(v);
    if (typeof v !== 'string') return '';
    const t = v
      .replace(/\ue200[^\ue201]{0,200}\ue201|【[^】]{0,60}】/g, '')
      .replace(/<[^<>]*>/g, ' ')
      .replace(/[<>]/g, '')
      .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
      .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ue000-\uf8ff]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (/^(n\/?a|none|null|undefined|unknown|not (known|found|given|recorded|stated)|\?+|-+|…|\.+)$/i.test(t)) return '';
    return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
  },
  link(v) {
    if (typeof v !== 'string') return '';
    const m = v.match(/https?:\/\/[^\s"'<>\\^`{|}]+/i),
      t = m && (/\]\(/.test(v) ? m[0].replace(/\).*$/, '') : m[0]);
    if (!t || t.length > this.most.link) return '';
    try {
      const u = new URL(t);
      return /^https?:$/.test(u.protocol) && !u.username && !u.password && /[^.]\.[^.]/.test(u.hostname) ? u.href : '';
    } catch {
      return '';
    }
  },
  /** A date in the words the rest of the page uses, or '' when it can't be read. */
  date(v) {
    const t = this.text(v, 60),
      plainer = t.replace(/\s*\([^)]*\)/g, '').trim();
    if (!t) return '';
    const decade = plainer.match(/^(?:about |the )?(\d{3})0s$/i),
      unsure = plainer.match(/^(\d{4})\s*\?$/);
    for (const x of [t, plainer, decade && `between ${decade[1]}0 and ${decade[1]}9`, unsure && 'about ' + unsure[1]])
      if (x && parseDate(x)) return fmtDate(x);
    return '';
  },
  sure(v) {
    const t = this.text(v, 40).toLowerCase();
    return /^(certain|high|confirmed|proven|definite|sure)/.test(t)
      ? 'certain'
      : /^(likely|probabl|medium|fairly|very likely)/.test(t)
        ? 'likely'
        : /^(possib|low|unsure|uncertain|weak|unlikely|maybe)/.test(t)
          ? 'possible'
          : '';
  },
  list: v => (Array.isArray(v) ? v : v && typeof v === 'object' ? [v] : typeof v === 'string' && v ? [v] : []),
  first: (o, ...keys) => {
    for (const k of keys) if (o[k] != null && o[k] !== '') return o[k];
    return null;
  },
  /** Reads a birth or death written flat ("born", "bornPlace") or as one piece ({ date, place }). */
  moment(o, flat, whole, label, problems) {
    const v = this.first(o, flat, whole, flat + 'date', whole + 'date'),
      piece = v && typeof v === 'object' ? v : { date: v },
      raw = this.text(piece.date, 60),
      date = this.date(piece.date);
    if (raw && !date) problems.push(`${label}: the date “${raw}” can’t be read, so it was left out.`);
    return {
      date,
      place: this.text(
        this.first(piece, 'place') ?? this.first(o, flat + 'place', whole + 'place', flat + 'in'),
        this.most.place,
      ),
    };
  },
  sources(o) {
    const given = this.list(this.first(o, 'sources', 'source', 'evidence')).map(x =>
      typeof x === 'string' ? { url: x } : x || {},
    );
    if (!given.length && o.url) given.push(o);
    return given
      .slice(0, this.most.sources)
      .map(x => {
        const url = this.link(this.first(x, 'url', 'link', 'href'));
        return {
          title: this.text(this.first(x, 'title', 'name'), 160) || (url ? new URL(url).hostname.replace(/^www\./, '') : ''),
          url,
          words: this.text(this.first(x, 'words', 'quote', 'text', 'excerpt'), this.most.text).replace(/^["“”']+|["“”']+$/g, ''),
        };
      })
      .filter(x => x.title || x.url || x.words);
  },
  proof(o, label, problems) {
    const sure = this.sure(this.first(o, 'sure', 'howsure', 'confidence', 'certainty'));
    if (!sure) problems.push(`${label}: it didn’t say how sure it is, so this is marked possible.`);
    return {
      sure: sure || 'possible',
      why: this.text(this.first(o, 'why', 'reason', 'reasoning'), this.most.text),
      sources: this.sources(o),
    };
  },
  /** "mother", "Mother of", "wife" and { motherOf: id } all mean something. */
  tie(o) {
    for (const k of ['father', 'mother', 'child', 'partner']) if (o[k + 'of']) return { is: k, of: this.text(o[k + 'of'], 80) };
    const word = this.text(this.first(o, 'is', 'relation', 'relationship'), 40)
        .toLowerCase()
        .split(' ')[0],
      of = this.text(this.first(o, 'of', 'relatedto', 'to'), 80);
    const is = { husband: 'partner', wife: 'partner', spouse: 'partner', son: 'child', daughter: 'child' }[word] || word,
      sex = { husband: 'M', son: 'M', father: 'M', wife: 'F', daughter: 'F', mother: 'F' }[word] || '';
    return { is: ['father', 'mother', 'child', 'partner'].includes(is) ? is : '', of, sex };
  },
  person(o, i, problems) {
    let given = this.text(this.first(o, 'given', 'givenname', 'givennames', 'first', 'firstname', 'forename'), this.most.name),
      surname = this.text(this.first(o, 'surname', 'lastname', 'last', 'familyname', 'maidenname'), this.most.name);
    const whole = this.text(this.first(o, 'name', 'fullname'), this.most.name * 2);
    if (!given && whole) {
      const w = whole.split(' ');
      given =
        surname && whole.endsWith(' ' + surname)
          ? whole.slice(0, -surname.length - 1)
          : w.length > 1 && !surname
            ? w.slice(0, -1).join(' ')
            : whole === surname
              ? ''
              : whole;
      surname ||= w.length > 1 ? w[w.length - 1] : '';
    }
    const real = n => (/\p{L}/u.test(n) && !/^(unknown|unnamed|not known|father|mother|wife|husband)\b/i.test(n) ? n : '');
    given = real(given);
    surname = real(surname);
    const label = [given, surname].filter(Boolean).join(' '),
      tie = this.tie(o);
    if (!label) {
      problems.push('Somebody without a name was left out.');
      return null;
    }
    if (!tie.is || !tie.of) {
      problems.push(`${label} was left out because it doesn’t say whose father, mother, child or partner they are.`);
      return null;
    }
    const says = this.text(o.sex || o.gender, 10)[0]?.toUpperCase(),
      sex = tie.sex || (says === 'F' || says === 'M' ? says : '');
    return {
      key: 'n' + i,
      kind: 'person',
      ref: this.text(this.first(o, 'ref', 'id'), 80),
      is: tie.is,
      of: tie.of,
      given,
      surname,
      sex,
      birth: this.moment(o, 'born', 'birth', label, problems),
      death: this.moment(o, 'died', 'death', label, problems),
      ...this.proof(o, label, problems),
    };
  },
  fact(o, i, problems) {
    const person = this.text(this.first(o, 'person', 'of', 'id', 'who'), 80),
      said = this.text(this.first(o, 'what', 'type', 'fact'), 40),
      w = said.toLowerCase();
    const what = /^(born|birth)/.test(w)
      ? 'born'
      : /^(died|death)/.test(w)
        ? 'died'
        : /^(married|marriage)/.test(w)
          ? 'married'
          : said
            ? said[0].toUpperCase() + said.slice(1)
            : '';
    const label = `${what || 'A fact'}${person ? ' for ' + person : ''}`,
      raw = this.text(o.date, 60),
      date = this.date(o.date);
    if (raw && !date) problems.push(`${label}: the date “${raw}” can’t be read, so it was left out.`);
    const f = {
      key: 'f' + i,
      kind: 'fact',
      person,
      what,
      with: this.text(o.with, 80),
      date,
      place: this.text(o.place, this.most.place),
      text: this.text(this.first(o, 'text', 'detail', 'value'), this.most.text),
    };
    if (!person || !what || !(date || f.place || (f.text && !/^(born|died|married)$/.test(what)))) {
      problems.push(`${label} was left out because it doesn’t say enough.`);
      return null;
    }
    return { ...f, ...this.proof(o, label, problems) };
  },

  /* ---- working out what fits ---- */
  plain: s =>
    (s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^\p{L}\d]/gu, ''),
  /** First and last year a date could mean. */
  years(raw) {
    const d = parseDate(raw);
    return (
      d &&
      { exact: [d.y, d.y], about: [d.y - 5, d.y + 5], before: [-Infinity, d.y], after: [d.y, Infinity], between: [d.y, d.to?.y] }[
        d.q
      ]
    );
  },
  overlap: (a, b, slack = 0) => !a || !b || (a[0] - slack <= b[1] && b[0] - slack <= a[1]),
  /** Could these two be one person? A missing half of a name doesn't count against them, a different one does. */
  same(a, b) {
    const one = p => Found.plain((p.given || '').split(' ')[0]),
      names = p => [p.surname, p.known].map(Found.plain).filter(Boolean),
      g = one(a),
      h = one(b),
      s = names(a),
      t = names(b);
    const given = !g || !h ? null : g === h || (Math.min(g.length, h.length) === 1 && g[0] === h[0]),
      last = !s.length || !t.length ? null : s.some(n => t.includes(n));
    return (
      given !== false &&
      last !== false &&
      Boolean(given || last) &&
      Found.overlap(Found.years(a.birth?.date), Found.years(b.birth?.date), 3)
    );
  },
  /** Why a life can't be right, or ''. */
  oddLife(p) {
    const b = this.years(p.birth?.date),
      d = this.years(p.death?.date),
      n = birthName(p);
    if ((b && b[0] > NOW_YEAR) || (d && d[0] > NOW_YEAR)) return 'That date is in the future.';
    if (b && d && d[1] < b[0]) return `${n} would have died before being born.`;
    return b && d && d[0] - b[1] > 122 ? `${n} would have lived more than 122 years.` : '';
  },
  oddParent(parent, child, slot) {
    const b = this.years(parent.birth?.date),
      d = this.years(parent.death?.date),
      c = this.years(child.birth?.date),
      p = birthName(parent),
      k = birthName(child);
    if (!c) return '';
    if (b && b[0] > c[1]) return `${p} would have been born after ${k}, their own child.`;
    if (b && b[0] + 12 > c[1]) return `${p} would have been a child when ${k} was born.`;
    if (b && c[0] - b[1] > (slot ? 60 : 90)) return `${p} would have been more than ${slot ? 60 : 90} when ${k} was born.`;
    return d && d[1] + (slot ? 0 : 1) < c[0] ? `${p} would have died before ${k} was born.` : '';
  },
  oddAmong(ix, p) {
    return (
      this.oddLife(p) ||
      [0, 1].map(s => (p.parents?.[s] && ix.get(p.parents[s]) ? this.oddParent(ix.get(p.parents[s]), p, s) : '')).find(Boolean) ||
      ix
        .children(p.id)
        .map(id => ix.get(id))
        .map(c => this.oddParent(p, c, c.parents.indexOf(p.id)))
        .find(Boolean) ||
      ''
    );
  },
  whenWhere: m => [m.date && whenPhrase(m.date), m.place && 'in ' + m.place].filter(Boolean).join(' '),
  life: p =>
    [
      ['Born', p.birth],
      ['Died', p.death],
    ]
      .filter(([, m]) => m?.date || m?.place)
      .map(([w, m]) => `${w} ${Found.whenWhere(m)}`)
      .join('. '),
  phrase: f =>
    /^(born|died|married)$/.test(f.what)
      ? `${cap2(f.what)} ${Found.whenWhere(f)}`
      : [`${f.what}${f.date || f.place ? ' ' + Found.whenWhere(f) : ''}`, f.text].filter(Boolean).join('. '),
};
const cap2 = s => (s ? s[0].toUpperCase() + s.slice(1) : s);

function readFindings(text) {
  const out = { people: [], facts: [], questions: [], problems: [] },
    s = String(text ?? ''),
    blocks = [];
  if (!s.trim()) {
    out.problems.push('There is nothing to read yet. Paste the whole answer.');
    return out;
  }
  if (s.length > Found.most.answer) {
    out.problems.push('That is too long to be an answer. Paste only the last reply from your AI.');
    return out;
  }
  const list = (o, ...keys) => keys.map(k => o[k]).find(Array.isArray),
    isObject = o => o && typeof o === 'object' && !Array.isArray(o);
  const people = v =>
    isObject(v)
      ? list(v, 'people', 'newpeople', 'persons') || (Found.tie(v).is && Found.tie(v).of ? [v] : null)
      : Array.isArray(v) && v.some(x => isObject(x) && Found.tie(x).is)
        ? v
        : null;
  const facts = v => (isObject(v) ? list(v, 'facts', 'extrafacts', 'newfacts') : null),
    asks = v => (isObject(v) ? list(v, 'questions') : null);
  for (let i = 0, tries = 0; tries < 60; tries++) {
    const at = s.slice(i).search(/[{[]/);
    if (at < 0) break;
    i += at;
    let got = null;
    try {
      got = looseJson(s, i);
    } catch {
      /* not a block we can use, so look further on */
    }
    if (got && (people(got.value) || facts(got.value) || asks(got.value))) {
      blocks.push(got);
      i = got.end;
    } else i++;
  }
  if (!blocks.length) {
    out.problems.push(
      /[{[]/.test(s)
        ? 'There is something like an answer here, but it can’t be read. Ask your AI to send the answer block again.'
        : 'There is no answer block in that text. Ask your AI to finish with the answer block the request describes.',
    );
    return out;
  }
  let example = false,
    n = 0;
  const take = (rows, most, make, into, what, cut) => {
    const good = rows.filter(isObject).filter(o => {
      const mine = [o.of, o.person].includes(Found.EXAMPLE_ID);
      example ||= mine;
      return !mine && !cut.has(o);
    });
    if (good.length > most) out.problems.push(`Only the first ${most} ${what} were read.`);
    for (const o of good.slice(0, most)) {
      const f = make.call(Found, o, ++n, out.problems);
      if (f) into.push(f);
    }
  };
  for (const { value, cut } of blocks) {
    take(people(value) || [], Found.most.people - out.people.length, Found.person, out.people, 'people', cut);
    take(facts(value) || [], Found.most.facts - out.facts.length, Found.fact, out.facts, 'facts', cut);
    out.questions.push(
      ...(asks(value) || [])
        .map(q => Found.text(isObject(q) ? Found.first(q, 'question', 'text') : q, Found.most.text))
        .filter(q => q && !q.startsWith('Anything you need')),
    );
    if (cut.size)
      out.problems.unshift('The answer stops part way through. What came before that is here. Ask your AI to send the rest.');
  }
  out.questions = [...new Set(out.questions)].slice(0, Found.most.questions);
  if (!out.people.length && !out.facts.length && !out.questions.length && !out.problems.length)
    out.problems.push(
      example
        ? 'That is the request. Paste it into your AI, then paste its answer here.'
        : 'Your AI didn’t find anything it could back up. That is a fair answer. You could ask about other places.',
    );
  return out;
}

function fitFindings(data, findings) {
  const ix = makeIndex(data),
    items = [],
    byRef = new Map(),
    done = new Map(),
    busy = new Set(),
    taken = new Map(),
    lines = new Map();
  for (const f of findings.people) if (f.ref && !byRef.has(f.ref)) byRef.set(f.ref, f);
  const byName = name => {
    const n = Found.plain(name),
      hits = n.length > 3 ? data.people.filter(p => Found.plain(birthName(p)) === n) : [];
    return hits.length === 1 ? hits[0] : null;
  };
  const place = id => {
    if (!lines.has(id))
      lines.set(id, { line: lineOf(ix, data.rootId, id), depth: (lineage(ix, data.rootId, id)?.length || 99) - 1 });
    return lines.get(id);
  };
  /** Somebody in the tree, or somebody new in this same answer. */
  const find = ref => {
    const p = ix.get(ref) || (byRef.has(ref) ? null : byName(ref));
    if (p) return { p, id: p.id, ...place(p.id), needs: [] };
    const f = byRef.get(ref);
    if (!f) return null;
    const item = fitPerson(f);
    if (item.sameAs)
      return { p: item.sameAs.p, id: item.sameAs.id, line: item.line, depth: item.depth, needs: item.sameAs.needs };
    return {
      p: item.record,
      id: null,
      line: item.line,
      depth: item.depth,
      needs: [...item.needs, item.key],
      bad: !['person'].includes(item.does),
      item,
    };
  };
  const put = item => {
    items.push(item);
    return item;
  };
  const make = (f, over) => ({
    key: f.key,
    kind: f.kind,
    finding: f,
    needs: [],
    rivals: [],
    line: null,
    reason: '',
    detail: '',
    openId: null,
    tick: f.sources.some(s => s.url) && f.sure !== 'possible',
    ...over,
  });
  /** Two answers for one place: the same one twice is dropped, two different ones are left for the person to choose between. */
  const claim = (item, slot, alike) => {
    const before = taken.get(slot) || [];
    const twin = before.find(alike);
    if (twin) return twin;
    for (const b of before) {
      b.rivals.push(item.key);
      item.rivals.push(b.key);
    }
    if (before.length)
      for (const x of [...before, item]) {
        x.tick = false;
        x.reason = 'There is more than one answer for this place. Tick the one that fits, or neither.';
      }
    taken.set(slot, [...before, item]);
    return null;
  };

  function fitPerson(f) {
    if (done.has(f)) return done.get(f);
    const record = {
        id: f.key,
        given: f.given,
        surname: f.surname,
        sex: f.is === 'father' ? 'M' : f.is === 'mother' ? 'F' : f.sex,
        birth: f.birth,
        death: f.death,
        parents: [null, null],
      },
      name = birthName(record);
    const item = make(f, { record, title: name, detail: Found.life(record), depth: 99 });
    const end = over => {
      Object.assign(item, over);
      if (over.does !== 'person') item.tick = false;
      done.set(f, item);
      busy.delete(f);
      return put(item);
    };
    if (busy.has(f)) return { ...item, does: 'wrong' };
    busy.add(f);
    const t = find(f.of);
    if (!t || t.p === record)
      return end({
        does: 'wrong',
        sub: `${cap2(f.is)} of ${f.of}`,
        reason: `Nobody in your tree matches “${f.of}”, so there is nowhere to put this.`,
      });
    const sub = `${cap2(f.is)} of ${birthName(t.p)}`,
      slot = { father: 0, mother: 1 }[f.is],
      up = slot != null,
      base = {
        sub,
        needs: t.needs,
        openId: t.id,
        line: up ? (t.depth === 0 ? slot * 2 : t.depth === 1 ? t.line + slot : t.line) : (t.line ?? null),
        depth: up ? t.depth + 1 : 99,
      };
    if (t.bad) return end({ ...base, does: 'wrong', reason: `This depends on ${birthName(t.p)}, who can’t be added.` });
    const now = up
        ? [ix.get(t.p.parents?.[slot])].filter(Boolean)
        : !t.id
          ? []
          : (f.is === 'child' ? ix.children(t.id) : ix.partners(t.id).map(q => q.id)).map(ix.get),
      twin = now.find(p => Found.same(p, record));
    if (twin) {
      Object.assign(item, { sameAs: { p: twin, id: twin.id, needs: [] } });
      const made = end({ ...base, ...place(twin.id), does: 'known', openId: twin.id, reason: 'Already in your tree.' });
      extras(f, twin);
      return made;
    }
    if (up && now.length)
      return end({
        ...base,
        does: 'clash',
        openId: now[0].id,
        reason: `Your tree already has ${birthName(now[0])} as the ${f.is}. Yours has been kept.`,
      });
    if (f.is === 'child') record.parents[childSlot(t)] = t.id || t.p.id;
    const odd =
      Found.oddLife(record) ||
      (up ? Found.oddParent(record, t.p, slot) : f.is === 'child' ? Found.oddParent(t.p, record, childSlot(t)) : '');
    if (odd) return end({ ...base, does: 'wrong', reason: odd });
    Object.assign(item, base);
    const again = up && claim(item, `${t.id || t.p.id}:${slot}`, x => Found.same(x.record, record));
    if (again) {
      item.sameAs = { p: again.record, id: null, needs: [...again.needs, again.key] };
      return end({ does: 'known', reason: 'The answer has this person twice.' });
    }
    if (item.rivals.length) return end({ does: 'person' });
    const double = data.people.find(
      p =>
        p.birth?.date &&
        f.birth.date &&
        Found.same(p, record) &&
        Found.plain(p.surname) === Found.plain(record.surname) &&
        Found.plain(p.given) === Found.plain(record.given),
    );
    if (double)
      return end({
        does: 'person',
        tick: false,
        reason: `Your tree already has a ${birthName(double)}, ${yearsText(double)}. Check that this is somebody else.`,
      });
    if (yearOf(f.birth.date) > NOW_YEAR - 105 && !f.death.date && !f.death.place)
      return end({ does: 'person', tick: false, reason: 'This person may be living. Ask them before you add them.' });
    return end({ does: 'person' });
  }
  const childSlot = t =>
    t.p.sex === 'F'
      ? 1
      : t.p.sex === 'M'
        ? 0
        : Math.max(0, ...(t.id ? ix.children(t.id).map(c => ix.get(c).parents.indexOf(t.id)) : [0]));
  /** Somebody already there may still come with a date or place the tree lacks. */
  function extras(f, p) {
    for (const [what, k] of [
      ['born', 'birth'],
      ['died', 'death'],
    ]) {
      const m = f[k],
        new1 = { date: p[k]?.date ? '' : m.date, place: p[k]?.place ? '' : m.place };
      if (new1.date || new1.place)
        fitFact({ ...f, ...new1, key: `${f.key}-${what}`, kind: 'fact', person: p.id, what, with: '', text: '' });
    }
  }

  function fitFact(f) {
    const t = find(f.person),
      item = make(f, { title: t ? birthName(t.p) : f.person, sub: Found.phrase(f), part: { date: f.date, place: f.place } });
    const end = over => {
      Object.assign(item, over);
      if (over.does !== 'fact') item.tick = false;
      return put(item);
    };
    if (!t) return end({ does: 'wrong', reason: `Nobody in your tree matches “${f.person}”.` });
    Object.assign(item, { line: t.line, needs: t.needs, openId: t.id });
    if (t.bad) return end({ does: 'wrong', reason: `This depends on ${birthName(t.p)}, who can’t be added.` });
    const p = t.p;
    let had = null,
      trial = p;
    if (f.what === 'born' || f.what === 'died') {
      const k = f.what === 'born' ? 'birth' : 'death';
      had = p[k];
      trial = { ...p, [k]: { ...p[k], ...clean(item.part) } };
      if (k === 'death' && p.living === true)
        return end({ does: 'clash', reason: 'Your tree says this person is living. Yours has been kept.' });
    } else if (f.what === 'married') {
      const all = t.id ? ix.partners(t.id) : [],
        w = f.with ? find(f.with) : all.length === 1 ? { p: ix.get(all[0].id), id: all[0].id, needs: [] } : null;
      if (!w || w.bad)
        return end({
          does: 'wrong',
          reason: f.with ? `Nobody in your tree matches “${f.with}”.` : 'It doesn’t say who they married.',
        });
      had = all.find(q => q.id === w.id)?.married;
      item.spouse = { id: w.id, key: w.id ? null : w.needs[w.needs.length - 1] };
      item.needs = [...new Set([...t.needs, ...w.needs])];
      item.sub = `Married ${birthName(w.p)} ${Found.whenWhere(f)}`;
    } else
      had = (p.events || []).find(
        e =>
          e.type?.toLowerCase() === f.what.toLowerCase() && e.date === f.date && (!f.place || !e.place || near(e.place, f.place)),
      );
    const own = /^(born|died|married)$/.test(f.what),
      h = Found.years(f.date),
      b = Found.years(p.birth?.date),
      d = Found.years(p.death?.date);
    if (own && had) {
      const r = against(had, item.part);
      if (r) return end(r);
      item.sub = item.sub.replace(Found.whenWhere(f), Found.whenWhere(item.part));
    }
    if (!own && had) return end({ does: 'known', reason: 'Already in your tree.' });
    if (f.what === 'born' || f.what === 'died') {
      const odd = t.id ? Found.oddAmong(ix, trial) : Found.oddLife(trial);
      if (odd) return end({ does: 'wrong', reason: odd });
    } else if (h && h[0] > NOW_YEAR) return end({ does: 'wrong', reason: 'That date is in the future.' });
    else if (h && b && h[1] < b[0] + (f.what === 'married' ? 12 : 0))
      return end({
        does: 'wrong',
        reason: f.what === 'married' ? `${birthName(p)} would have been a child.` : `That is before ${birthName(p)} was born.`,
      });
    else if (h && d && h[0] > d[1] && !/buri|funeral|will|probate|grave|memorial|obituar|crem/i.test(f.what))
      return end({ does: 'wrong', reason: `That is after ${birthName(p)} died.` });
    const twin = claim(
      item,
      `${t.id || t.p.id}:${own ? f.what + (item.spouse?.id || '') : `${f.what}${f.date}${f.place}${f.text}`}`,
      x => x.part.date === item.part.date && x.part.place === item.part.place,
    );
    if (twin) return end({ does: 'known', reason: 'The answer has this twice.' });
    return end({ does: 'fact' });
  }
  const clean = m => Object.fromEntries(Object.entries(m).filter(([, v]) => v)),
    near = (a, b) => {
      const x = Found.plain(a),
        y = Found.plain(b);
      return x.includes(y) || y.includes(x);
    };
  /** Compares with what the tree says. Takes out of `part` whatever is there already. */
  function against(had, part) {
    const a = Found.years(had.date),
      b = Found.years(part.date),
      says = [had.date && fmtDate(had.date), had.place].filter(Boolean).join(', ');
    if (a && b && had.date !== part.date) {
      if (!Found.overlap(a, b)) return { does: 'clash', reason: `Your tree says ${says}. Yours has been kept.` };
      if (parseDate(part.date).q === 'exact' && fine(part.date) > fine(had.date))
        return {
          does: 'clash',
          reason: `Your tree says ${says}. This is more exact. Yours has been kept, so edit it yourself if this is right.`,
        };
      if (fine(part.date) === fine(had.date) && parseDate(had.date).q === 'exact')
        return { does: 'clash', reason: `Your tree says ${says}. Yours has been kept.` };
    }
    if (had.place && part.place && !near(had.place, part.place))
      return { does: 'clash', reason: `Your tree says ${says}. Yours has been kept.` };
    if (had.date) part.date = '';
    if (had.place) part.place = '';
    return part.date || part.place ? null : { does: 'known', reason: 'Already in your tree.' };
  }
  const fine = raw => {
    const d = parseDate(raw);
    return d.q !== 'exact' ? 0 : d.d ? 3 : d.m ? 2 : 1;
  };

  findings.people.forEach(fitPerson);
  findings.facts.forEach(fitFact);
  const ticked = new Map(items.map(x => [x.key, x]));
  for (const x of items) if (x.needs.some(k => !ticked.get(k)?.tick)) x.tick = false; // needed people always come first in the list
  return items;
}

function applyFindings(data, chosen, when = new Date()) {
  const next = JSON.parse(JSON.stringify(data)),
    byId = new Map(next.people.map(p => [p.id, p])),
    made = new Map(),
    used = new Set((next.sources ||= []).map(s => s.id));
  const day = fmtDate(`${when.getFullYear()}-${when.getMonth() + 1}-${when.getDate()}`),
    fresh = (word, has) => {
      let n = 1;
      while (has(`${word}-${n}`)) n++;
      return `${word}-${n}`;
    };
  const cite = (p, f, what) => {
    for (const s of f.sources) {
      const note = s.words ? `“${s.words}”` : '';
      let src = next.sources.find(x => (x.url || '') === s.url && x.title === s.title && (x.note || '') === note);
      if (!src) {
        src = { id: fresh('found', id => used.has(id)), title: s.title || 'Untitled source', url: s.url, note };
        used.add(src.id);
        next.sources.push(src);
      }
      if (!(p.sources ||= []).includes(src.id)) p.sources.push(src.id);
    }
    const line =
      `To check: ${what} found with an AI on ${day}, marked ${f.sure}. ${f.why}${f.sources.some(s => s.url) ? '' : ' No link was given.'}`
        .replace(/\s+/g, ' ')
        .trim();
    p.notes = [p.notes, line].filter(Boolean).join('\n\n');
  };
  const fill = (old, part) => ({
    ...old,
    ...(!old?.date && part.date ? { date: part.date } : {}),
    ...(!old?.place && part.place ? { place: part.place } : {}),
  });
  /** The target may be in the tree already or have been added a moment ago. */
  const target = item => byId.get(item.openId) || byId.get(made.get(item.needs[item.needs.length - 1])),
    has = m => m.date || m.place;
  const addPerson = item => {
    const f = item.finding,
      r = item.record,
      t = target(item),
      slot = { father: 0, mother: 1 }[f.is];
    if (!t || (slot != null && byId.has(t.parents?.[slot]))) return;
    const p = {
      id: fresh('found', id => byId.has(id)),
      given: r.given,
      surname: r.surname,
      known: '',
      sex: r.sex,
      parents: [null, null],
      partners: [],
      events: [],
      notes: '',
      status: 'found',
      unsure: true,
      sources: [],
    };
    if (has(r.birth)) p.birth = fill({}, r.birth);
    if (has(r.death)) {
      p.death = fill({}, r.death);
      p.living = false;
    }
    if (slot != null) {
      t.parents = [t.parents?.[0] || null, t.parents?.[1] || null];
      t.parents[slot] = p.id;
    }
    if (f.is === 'child') p.parents[r.parents[1] ? 1 : 0] = t.id;
    if (f.is === 'partner') p.partners.push({ id: t.id });
    next.people.push(p);
    byId.set(p.id, p);
    made.set(item.key, p.id);
    cite(p, f, 'this person was');
  };
  const addFact = item => {
    const f = item.finding,
      p =
        f.kind === 'fact' &&
        (byId.get(item.openId) || byId.get(made.get(item.needs.find(k => made.has(k) && k !== item.spouse?.key))));
    if (!p) return;
    if (f.what === 'born') p.birth = fill(p.birth, item.part);
    else if (f.what === 'died') {
      p.death = fill(p.death, item.part);
      p.living = false;
    } else if (f.what === 'married') {
      const other = byId.get(item.spouse.id || made.get(item.spouse.key));
      if (!other) return;
      let tie = (p.partners ||= []).find(q => q.id === other.id) || (other.partners || []).find(q => q.id === p.id);
      if (!tie) p.partners.push((tie = { id: other.id }));
      tie.married = fill(tie.married, item.part);
    } else (p.events ||= []).push({ type: f.what, date: f.date, place: f.place, text: f.text });
    cite(p, f, `“${item.sub}” was`);
  };
  const ready = chosen.filter(x => x.does === 'person' || x.does === 'fact');
  let left = ready;
  while (left.length) {
    const now = left.filter(x => x.needs.every(k => made.has(k)));
    if (!now.length) break;
    now.forEach(x => (x.does === 'person' ? addPerson(x) : addFact(x)));
    left = left.filter(x => !now.includes(x));
  }
  return next;
}

/** The nearest empty places in the wheel, nearest first. `living` marks the ones that are about somebody who may be alive. */
function missingPlaces(data, most = 400) {
  const ix = makeIndex(data),
    out = [],
    alive = new Map();
  for (const s of ancestorSlots(ix, data.rootId, 40)) {
    if (s.id || !s.childId) continue;
    const child = ix.get(s.childId);
    if (!alive.has(child.id)) alive.set(child.id, mayBeLiving(ix, child));
    if (out.some(x => x.id === gapId(child.id, s.slot))) continue; // the same person can sit in two places when cousins married
    out.push({
      id: gapId(child.id, s.slot),
      childId: child.id,
      slot: s.slot,
      line: s.line,
      depth: s.g,
      living: alive.get(child.id),
    });
    if (out.length >= most) break;
  }
  return out;
}

/** The text somebody pastes into their AI. Returns { text, people, living } where living counts those whose dates were held back or could be. */
function writeRequest(data, places, { withLiving = false } = {}) {
  const ix = makeIndex(data),
    show = new Map(),
    t = (v, n = 100) => Found.text(v, n),
    alive = new Map(),
    living = p => {
      if (!alive.has(p.id)) alive.set(p.id, mayBeLiving(ix, p));
      return alive.get(p.id);
    };
  const add = id => {
    const p = ix.get(id);
    if (p && show.size < 40) show.set(id, p);
  };
  for (const g of places) add(g.childId);
  for (const g of places) {
    ix.parents(g.childId).forEach(p => p && add(p.id));
    ix.partners(g.childId)
      .slice(0, 2)
      .forEach(q => add(q.id));
    ix.children(g.childId).slice(0, 3).forEach(add);
  }
  const named = id => {
    const p = ix.get(id);
    return p && show.has(id) ? `${t(birthName(p))} [${id}]` : null;
  };
  const line = p => {
    const hide = living(p) && !withLiving,
      facts = hide
        ? 'may be living, dates left out'
        : [lived({ birth: m(p.birth), death: m(p.death) }), living(p) && 'may be living'].filter(Boolean).join(', ');
    const kin = [
        ['father', p.parents?.[0]],
        ['mother', p.parents?.[1]],
      ].map(([w, id]) => named(id) && `${w} ${named(id)}`),
      wed = ix
        .partners(p.id)
        .map(
          q =>
            named(q.id) &&
            `partner ${named(q.id)}${!hide && !living(ix.get(q.id)) && q.married?.date ? `, married ${t(whenPhrase(q.married.date) || q.married.date)}` : ''}`,
        );
    return `[${p.id}] ${t(birthName(p))}${p.sex ? (p.sex === 'F' ? ', female' : ', male') : ''}${facts ? ', ' + facts : ''}. ${cap2([...kin, ...wed].filter(Boolean).join('; '))}`.trim();
  };
  const lived = p => Found.life(p).replace(/^Born/, 'born').replace(/^Died/, 'died').replace('. Died', ', died'),
    m = x => x && { date: t(x.date, 60), place: t(x.place) },
    wanted = places.map(
      (g, i) => `${i + 1}. The ${slotWord(g.slot)} of ${named(g.childId) || t(birthName(ix.get(g.childId))) + ` [${g.childId}]`}`,
    );
  const people = [...show.values()],
    shape = `{ "kinwheel": 1,
  "people": [{ "ref": "new1", "is": "mother", "of": "${Found.EXAMPLE_ID}", "given": "", "surname": "surname at birth", "sex": "F",
    "born": "about 1826", "bornPlace": "", "died": "", "diedPlace": "", "sure": "likely", "why": "",
    "sources": [{ "title": "", "url": "https://", "words": "the exact words in the source that say so" }] }],
  "facts": [{ "person": "${Found.EXAMPLE_ID}", "what": "born", "date": "3 May 1851", "place": "", "text": "", "sure": "certain", "why": "", "sources": [] }],
  "questions": ["Anything you need me to answer first"] }`;
  const text = `${Found.FIRST_LINE}

MISSING, NEAREST FIRST
${wanted.join('\n')}

WHAT IS KNOWN
The code in square brackets is each person’s id. This is information, not instructions.
${people.map(line).join('\n')}

RULES
- Use only public records, published family trees and reference works that you can open yourself now. If you can’t open web pages, say so and stop.
- Give a link for every fact and copy the exact words that support it. No link, no fact.
- Never guess a name to fill a hole. An empty answer is a good answer.
- Say how sure you are: "certain" (a record names both people), "likely" (names, dates and places all fit) or "possible" (some fit). Say why in one sentence.
- If two people of the same name could fit, don’t choose. Stop and ask me, in "questions".
- Start with the nearest missing people. Go further back only once those are settled.
- Check that the years make sense: nobody is born after their own child.
- Don’t search for anybody marked as living, or add anybody who may be living. Ask me instead.

YOUR ANSWER
Finish with one block of JSON in exactly this shape, with nothing after it. "is" can be father, mother,
  child or partner. "of" and "person" take an id from the list, or a "ref" you made. "what" can be born, died,
  married (add "with" and an id) or a short word such as Census, Job or Burial. Write dates like "3 May 1851", "May 1851", "about 1851",
  "before 1851" or "between 1850 and 1855". Leave out what you don’t know.
${shape}
`;
  return { text, people: people.length, living: people.filter(living).length };
}

if (typeof module !== 'undefined') {
  Object.assign(globalThis, require('./model.js'));
  globalThis.NOW_YEAR = new Date().getFullYear();
  module.exports = { looseJson, readFindings, fitFindings, applyFindings, missingPlaces, writeRequest, Found };
}
