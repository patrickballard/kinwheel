// The family in numbers: things people read out to each other. Everything here comes from the tree itself, and guesses are left out.

const Numbers = {
  mount(view) {
    this.view = view;
  },

  draw() {
    const kin = Kin.all(),
      { ix, data } = App,
      root = kin.by.get(data.rootId),
      living = new Map();
    const alive = x => {
      if (!living.has(x.id)) living.set(x.id, mayBeLiving(ix, x.p));
      return living.get(x.id);
    };
    const all = kin.list.filter(x => !x.p.hidden),
      sure = all.filter(x => !x.p.unsure),
      exact = d => d && d.q === 'exact';
    const gone = sure.filter(x => !alive(x)),
      full = gone.filter(x => exact(x.born) && exact(x.died) && x.died.y >= x.born.y && x.died.y - x.born.y <= 115);
    const c = (this.c = {
      kin,
      ix,
      data,
      root,
      alive,
      all,
      sure,
      gone,
      full,
      exact,
      first: root.p.hidden ? 'the person in the middle' : firstName(root.p),
      up: all.filter(x => x.up > 0),
    });
    const facts = [
      this.furthest(c),
      this.longest(c),
      this.chain(c),
      this.biggest(c),
      this.names(c),
      this.handedDown(c),
      this.oldestParent(c),
      this.fullest(c),
      this.meeting(c),
      this.sameDay(c),
      this.countries(c),
    ].filter(Boolean);
    const wide = facts.length % 3 === 1 ? [2, facts.length - 1] : facts.length % 3 === 2 ? [2] : []; // fills the last row on a wide screen
    if (facts.length > 4) for (const i of wide) facts[i].classList.add('wide');
    const known = this.known(c),
      charts = [this.lengths(c), this.months(c)].filter(Boolean);
    this.view.replaceChildren(
      el(
        'div',
        { class: 'page numbers' },
        el(
          'header',
          {},
          el('h1', {}, 'In numbers'),
          el(
            'p',
            {},
            `Worked out from the ${Time.big(all.length)} ${all.length === 1 ? 'person' : 'people'} in this tree`,
            c.up.length
              ? `, ${Time.big(c.up.length)} of them ${c.up.length === 1 ? 'an ancestor' : 'ancestors'} of ${c.first}`
              : '',
            '. Guessed dates are left out unless it says so, and so are the ages and birthdays of ',
            `${alive(root) && !root.p.hidden ? 'anyone else' : 'anyone'} who may be living.`,
          ),
        ),
        known,
        facts.length
          ? el('section', { class: 'facts-page', 'aria-label': 'Facts' }, facts)
          : el(
              'p',
              { class: 'num-none' },
              'Add more people and dates, and the longest life, the biggest family and more will show up here.',
            ),
        charts.length ? el('div', { class: 'num-charts' }, charts) : null,
      ),
    );
  },

  /* ---- pieces ---- */
  who(x, words) {
    return el(
      'button',
      { type: 'button', class: 'num-who', style: lineStyle(x.line), onclick: () => openSel('person:' + x.id) },
      words || x.name,
    );
  },
  /** Holds a comma or full stop on the same line as the name before it. */
  keep(words) {
    const out = [];
    for (const w of words.filter(w => w != null && w !== '')) {
      const last = out.at(-1),
        mark = typeof w === 'string' && /^[,.)]/.test(w) && last?.nodeName === 'BUTTON';
      if (mark) {
        out.pop();
        out.push(el('span', { class: 'num-keep' }, last, w[0]), w.slice(1));
      } else out.push(w);
    }
    return out;
  },
  /** One fact: what it is, a large number or name, and a sentence with people to open. */
  fact(label, big, unit, ...words) {
    return el(
      'div',
      { class: 'fact' },
      el('h2', {}, label),
      el('p', { class: 'big' }, el('b', { class: String(big).length > 6 ? 'long' : '' }, big), unit && el('span', {}, unit)),
      el('p', {}, this.keep(words.flat(Infinity))),
    );
  },
  kin(x) {
    if (App.ix.get(App.data.rootId).hidden) return ''; // it would say "Living’s grandfather"
    const w = relation(App.ix, App.data.rootId, x.id);
    return w && !/not worked out/.test(w) ? `, ${w}` : '';
  },
  /** Age between two dates. `sure` is false when a birthday that year could make it one less. */
  age(a, b) {
    const y = b.y - a.y;
    if (a.m && b.m && (a.m !== b.m || (a.d && b.d)))
      return { n: y - (b.m < a.m || (b.m === a.m && b.d < a.d) ? 1 : 0), sure: true };
    return { n: y, sure: false };
  },

  /* ---- how much is known ---- */
  known(c) {
    const { ix, data } = c,
      gens = [];
    let layer = new Map([[`${data.rootId}|`, { id: data.rootId, line: null, n: 1 }]]);
    for (let g = 1; g <= 8 && layer.size; g++) {
      // people reached by two routes fill two places, as they do on the wheel
      const next = new Map(),
        sides = [0, 0, 0, 0];
      let n = 0;
      for (const s of layer.values())
        (ix.get(s.id).parents || []).forEach((id, slot) => {
          if (!id || !ix.get(id)) return;
          const p = ix.get(id),
            line = g === 1 ? slot * 2 : g === 2 ? s.line + slot : s.line,
            k = `${id}|${line}`,
            at = next.get(k) || { id, line, n: 0 };
          at.n += s.n;
          next.set(k, at);
          if (!p.shown && !p.given && !p.surname) return; // in the tree, but without a name
          sides[line] += s.n;
          n += s.n;
        });
      if (next.size) gens.push({ g, n, of: 2 ** g, sides });
      layer = next;
    }
    if (!gens.length) return null;
    const root = c.root.p,
      deep = deepest(ix, root.id),
      furthest = [...ancestorDepths(ix, root.id).values()].filter(v => v.n === deep).length,
      name = g => ['', 'Parents', 'Grandparents', 'Great-grandparents'][g] || `${g - 2}× great-grandparents`;
    const side = l => sideName(ix, root.id, l);
    const quarter = (r, l) => {
      const parts = r.g === 1 ? 2 : 4,
        each = r.of / parts;
      return el(
        'i',
        { style: lineStyle(l) },
        el('b', { style: { width: Math.max(r.sides[l] ? 1.5 : 0, (r.sides[l] / each) * 100).toFixed(2) + '%' } }),
      );
    };
    const pct = r => {
      const v = (r.n / r.of) * 100;
      return v === 100 ? 'all' : !v ? 'none' : v < 1 ? 'under 1%' : `${Math.min(99, Math.round(v))}%`;
    };
    return el(
      'section',
      { class: 'known' },
      el('h2', {}, `How much of ${root.hidden ? 'this' : possessive(c.first)} family is known`),
      el('p', {}, 'Each row is one generation, split into the four sides. The filled part is people with a name.'),
      el(
        'div',
        { class: 'known-key', 'aria-hidden': 'true' },
        [0, 1, 2, 3].map(l => el('span', { style: lineStyle(l) }, side(l))),
      ),
      el(
        'dl',
        {},
        gens.map(r =>
          el(
            'div',
            {},
            el('dt', {}, name(r.g)),
            el(
              'dd',
              { class: 'track' + (r.g === 1 ? ' two' : ''), 'aria-hidden': 'true' },
              (r.g === 1 ? [0, 2] : [0, 1, 2, 3]).map(l => quarter(r, l)),
            ),
            el(
              'dd',
              { class: 'got' },
              el('b', {}, `${r.n.toLocaleString('en-GB')} of ${r.of.toLocaleString('en-GB')}`),
              el('small', {}, pct(r)),
            ),
          ),
        ),
      ),
      deep > 8
        ? el(
            'p',
            { class: 'num-note' },
            `${count(deep - 8, 'more generation goes', 'more generations go')} further back. ` +
              `The furthest is ${name(deep)}, with ${count(furthest, 'person', 'people')}.`,
          )
        : null,
    );
  },

  /* ---- facts ---- */
  furthest(c) {
    const x = c.gone.filter(x => x.up > 0 && c.exact(x.born)).sort((a, b) => a.born.y - b.born.y)[0];
    return x && x.born.y < NOW_YEAR - 105
      ? this.fact(
          'Furthest back',
          x.born.y,
          'earliest exact birth',
          this.who(x),
          `${this.kin(x)}. The earliest exact birth year of any ancestor of ${c.first} here.`,
        )
      : null;
  },
  longest(c) {
    const best = c.full.map(x => ({ x, a: this.age(x.born, x.died) })).sort((p, q) => q.a.n - p.a.n || q.a.sure - p.a.sure);
    if (best.length < 5) return null;
    const { x, a } = best[0];
    return this.fact(
      'Longest life',
      a.sure ? a.n : `${a.n - 1} or ${a.n}`,
      'years',
      this.who(x),
      `, ${x.born.y} to ${x.died.y}. The longest of the ${Time.big(best.length)} people in the tree with both dates known.`,
    );
  },
  /** The fewest known lives, each overlapping the next, that reach the earliest one. */
  chain(c) {
    const pool = c.full.filter(x => x !== c.root),
      steps = [c.root],
      start = c.root.born;
    if (!start || !c.exact(start)) return null;
    for (let edge = start.y; steps.length < 40;) {
      const next = pool.filter(x => x.born.y < edge && x.died.y > edge).sort((a, b) => a.born.y - b.born.y)[0];
      if (!next) break;
      steps.push(next);
      edge = next.born.y;
    }
    const last = steps.at(-1);
    if (steps.length < 4 || start.y - last.born.y < 100) return null;
    return this.fact(
      'Lives end to end',
      steps.length,
      'lives',
      `That is all it takes to get from ${c.first} back to ${last.born.y}, each one alive when the one before was born: `,
      steps.map((x, i) => [i ? (i === steps.length - 1 ? ' and ' : ', ') : '', this.who(x)]),
      '. Counting everybody in the tree.',
    );
  },
  biggest(c) {
    const by = new Map();
    for (const x of c.sure) {
      const [a, b] = x.p.parents || [];
      if (!a && !b) continue;
      const k = `${a || ''}|${b || ''}`;
      by.set(k, (by.get(k) || 0) + 1);
    }
    const top = [...by].sort((a, b) => b[1] - a[1])[0];
    if (!top || top[1] < 4) return null;
    const folks = top[0]
      .split('|')
      .map(id => c.kin.by.get(id))
      .filter(Boolean);
    return this.fact(
      'Biggest family',
      top[1],
      'children',
      folks.map((x, i) => [i ? ' and ' : '', this.who(x)]),
      '. The most children of any parents in the tree.',
    );
  },
  given: x =>
    (x.p.given || '')
      .trim()
      .split(/[\s.]+/)[0]
      .toLowerCase()
      .normalize('NFC'),
  names(c) {
    const by = new Map();
    for (const x of c.all) {
      const n = this.given(x);
      if (n.length > 2 && !/^(unknown|unnamed|private|living)$/.test(n)) (by.get(n) || by.set(n, []).get(n)).push(x);
    }
    const [top, next] = [...by.values()].sort((a, b) => b.length - a.length);
    if (!top || top.length < 4) return null;
    const latest = top.filter(x => x.born && !c.alive(x)).sort((a, b) => b.born.y - a.born.y)[0];
    return this.fact(
      'Most used first name',
      firstName(top[0].p),
      `${Time.big(top.length)} people`,
      `1 in ${Math.round(c.all.length / top.length)} of everybody in the tree.`,
      next?.length > 3 ? ` ${firstName(next[0].p)} comes next, with ${Time.big(next.length)}.` : '',
      latest ? [' The latest born is ', this.who(latest, `${latest.name}, ${latest.born.y}`), '.'] : '',
    );
  },
  handedDown(c) {
    const run = new Map(),
      up = x => {
        // the longest line of parents and children who share a first name, counted upwards
        const path = [];
        let at = x;
        while (at && !run.has(at.id) && !path.includes(at)) {
          path.push(at);
          const n = this.given(at);
          at = n.length > 2 && (at.p.parents || []).map(id => c.kin.by.get(id)).find(q => q && this.given(q) === n);
        }
        let tail = (at && run.get(at.id)) || [];
        for (const p of path.reverse()) {
          tail = [p, ...tail];
          run.set(p.id, tail);
        }
        return run.get(x.id);
      };
    const best = c.sure.map(up).sort((a, b) => b.length - a.length)[0];
    if (!best || best.length < 3) return null;
    const old = best.slice().reverse(),
      years = x => {
        const t = c.alive(x) ? '' : yearsText(x.p);
        return t && ` (${t})`;
      },
      few = old.length > 5 ? [old[0], old[1], old.at(-1)] : old;
    return this.fact(
      'Handed down',
      firstName(best[0].p),
      `${best.length} in a row`,
      'Parent to child each time: ',
      few.map((x, i) => [
        i ? (i === few.length - 1 ? (few === old ? ' and ' : ' and on down to ') : ', ') : '',
        this.who(x),
        years(x),
      ]),
      '.',
    );
  },
  oldestParent(c) {
    const found = [];
    for (const k of c.gone)
      if (c.exact(k.born))
        for (const id of k.p.parents || []) {
          const x = c.kin.by.get(id);
          if (!x || x.p.unsure || c.alive(x) || !c.exact(x.born)) continue;
          const a = this.age(x.born, k.born);
          if (a.n > (x.p.sex === 'F' ? 53 : 85) || (x.died && x.died.y + 1 < k.born.y)) continue;
          found.push({ x, k, a });
        }
    if (found.length < 5) return null;
    const { x, k, a } = found.sort((p, q) => q.a.n - p.a.n)[0];
    return a.n < 45
      ? null
      : this.fact(
          'Oldest parent',
          a.sure ? a.n : `${a.n - 1} or ${a.n}`,
          'years old',
          this.who(x),
          ', when ',
          this.who(k),
          ` was born in ${k.born.y}. Of the ${Time.big(found.length)} births where both dates are known.`,
        );
  },
  fullest(c) {
    if (c.full.length < 12) return null;
    Time.gather(); // the timeline's own answer, so the two pages agree
    const year = Time.fullest,
      there = Time.aliveIn(year),
      loose = Time.loose(there, year);
    return this.fact(
      'Fullest year',
      year,
      `${Time.big(there.length)} people alive`,
      `More of the tree was alive in ${year} than in any other year. `,
      loose ? `${Time.big(loose)} of them are on dates worked out from the family. ` : '',
      el(
        'button',
        {
          type: 'button',
          class: 'num-who plain',
          onclick: () => {
            Time.mode = 'lives';
            Time.year = year;
            Time.held = true;
            App.year = null;
            Time.tree = App.ix;
            App.stale.add('timeline');
            go('timeline');
          },
        },
        'See who',
      ),
    );
  },
  /** Two relatives alive in the root's lifetime at the same moment, with the most generations between them. */
  meeting(c) {
    const at = x => {
        const from = c.exact(x.born) ? x.born.y : null,
          to = c.exact(x.died) ? x.died.y : from != null && x.p.living === true ? NOW_YEAR : null;
        return from != null && to != null ? { x, from, to } : null;
      },
      r = at(c.root);
    if (!r) return null;
    const by = new Map();
    for (const x of c.sure) {
      if (x === c.root || x.gen == null) continue;
      const s = at(x);
      if (!s || Math.max(s.from, r.from) >= Math.min(s.to, r.to)) continue;
      (by.get(x.gen) || by.set(x.gen, []).get(x.gen)).push(s);
    }
    const gens = [...by.keys()].sort((a, b) => b - a);
    let best = null;
    for (const g of gens)
      for (const h of gens) {
        if (g - h < 3 || (best && g - h <= best.gap)) continue;
        const old = by.get(g).reduce((a, b) => (b.to > a.to ? b : a)),
          young = by.get(h).reduce((a, b) => (b.from < a.from ? b : a));
        if (Math.max(old.from, young.from, r.from) < Math.min(old.to, young.to, r.to)) best = { gap: g - h, old, young };
      }
    return (
      best &&
      this.fact(
        'Furthest apart, alive together',
        best.gap,
        'generations between them',
        this.who(best.old.x),
        this.kin(best.old.x),
        ', and ',
        this.who(best.young.x),
        this.kin(best.young.x),
        `. Both were alive at the same moment in ${possessive(c.first)} own lifetime.`,
      )
    );
  },
  sameDay(c) {
    const by = new Map(),
      day = x => (c.exact(x.born) && x.born.d ? x.born.m * 100 + x.born.d : 0),
      open = [...c.gone, ...(c.alive(c.root) ? [c.root] : [])];
    let n = 0;
    for (const x of new Set(open)) {
      const d = day(x);
      if (!d || d === 101) continue;
      n++;
      (by.get(d) || by.set(d, []).get(d)).push(x);
    } // 1 January is often only a year in disguise
    const mine = by.get(day(c.root)),
      best = mine?.length > 1 ? mine : [...by.values()].sort((a, b) => b.length - a.length)[0];
    if (n < 20 || !best || best.length < 2) return null;
    const d = best[0].born,
      few = best.slice(0, 4);
    return this.fact(
      'Same birthday',
      `${d.d} ${MONTHS[d.m - 1]}`,
      count(best.length, 'person', 'people'),
      few.map((x, i) => [
        i ? (i === few.length - 1 && best.length <= 4 ? ' and ' : ', ') : '',
        this.who(x, `${x.name} (${x.born.y})`),
      ]),
      best.length > 4 ? ` and ${best.length - 4} more.` : '.',
    );
  },
  countries(c) {
    const { data } = c,
      of = new Map(),
      land = t => {
        if (!of.has(t)) of.set(t, data.places?.[t]?.country || findPlace(t)?.country || '');
        return of.get(t);
      },
      by = new Map();
    let placed = 0;
    for (const x of c.all) {
      const mine = new Set([x.p.birth, x.p.death, ...(x.p.events || [])].map(e => e?.place && land(e.place)).filter(Boolean));
      if (mine.size) placed++;
      for (const l of mine) (by.get(l) || by.set(l, []).get(l)).push(x);
    }
    if (by.size < 2) return null;
    const top = [...by].sort((a, b) => b[1].length - a[1].length),
      show = top.slice(0, 5);
    return this.fact(
      'Countries',
      by.size,
      'in this family',
      show.map(([l, xs], i) => [
        i ? ', ' : '',
        el(
          'span',
          { class: 'num-keep' },
          l,
          ' (',
          xs.length === 1 ? this.who(xs[0], firstName(xs[0].p)) : Time.big(xs.length),
          ')',
        ),
      ]),
      top.length > 5 ? ` and ${top.length - 5} more` : '',
      `. From the ${count(placed, 'person', 'people')} with a place written down.`,
    );
  },

  /* ---- charts: one plain colour, a label on every mark ---- */
  chart(title, words, bars, high, extra) {
    return el(
      'section',
      { class: 'num-chart' },
      el('h2', {}, title),
      el('p', {}, words),
      el(
        'ol',
        { style: { '--n': bars.length } },
        bars.map(b =>
          el(
            'li',
            { class: b.v === high.v ? 'most' : '' },
            el('i', { style: { height: Math.max(b.v ? 2 : 0, (b.v / high.v) * 100).toFixed(1) + '%' } }, el('b', {}, b.v)),
            el('span', {}, b.label),
            b.small && el('small', {}, b.small),
          ),
        ),
      ),
      extra,
    );
  },
  lengths(c) {
    const by = new Map(),
      limit = NOW_YEAR - 110;
    for (const x of c.full)
      if (x.born.y <= limit) {
        const k = Math.floor(x.born.y / 100) * 100;
        (by.get(k) || by.set(k, []).get(k)).push(x.died.y - x.born.y);
      }
    const bars = [...by]
      .filter(([, a]) => a.length >= 5)
      .sort((a, b) => a[0] - b[0])
      .map(([k, a]) => ({
        v: Math.round(a.reduce((s, n) => s + n, 0) / a.length),
        label: k + 99 > limit ? `${k} to ${limit}` : `${k}s`,
        small: `${Time.big(a.length)} people`,
      }));
    if (bars.length < 2) return null;
    return this.chart(
      'Average length of life',
      'In years, by the century people were born in. Everybody in the tree with both dates known.',
      bars,
      bars.reduce((a, b) => (b.v > a.v ? b : a)),
      el('p', { class: 'num-note' }, 'Children who died young are often missing from family trees, so real averages were lower.'),
    );
  },
  months(c) {
    const born = [...new Set([...c.gone, c.root])].filter(
      x => c.exact(x.born) && x.born.m && !(x.born.m === 1 && x.born.d === 1),
    );
    if (born.length < 24) return null;
    const bars = MONTHS.map((m, i) => ({ v: born.filter(x => x.born.m === i + 1).length, label: m.slice(0, 3) })),
      high = bars.reduce((a, b) => (b.v > a.v ? b : a)),
      top = bars.map((b, i) => (b.v === high.v ? MONTHS[i] : '')).filter(Boolean);
    return this.chart(
      'Birthdays by month',
      `${listWords(top)} ${top.length > 1 ? 'have' : 'has'} the most, with ${high.v}${top.length > 1 ? ' each' : ''}. ` +
        `From the ${Time.big(born.length)} people whose month of birth is known.`,
      bars,
      high,
    );
  },
};
