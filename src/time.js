// The timeline: a picture of every life beside the years, and a plain list of dates.

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/** Facts about everybody that the timeline and the numbers share, worked out once for each version of the tree. */
const Kin = {
  all() {
    if (this.ix === App.ix) return this.found;
    const { ix, data } = App,
      mates = this.mates(data),
      up = ancestorDepths(ix, data.rootId),
      line = this.lines(ix, data, up, mates),
      gen = this.generations(ix, data, up, mates);
    const list = data.people.map(p => {
      const span = p.hidden ? null : lifeSpan(ix, p),
        born = parseDate(p.birth?.date),
        died = parseDate(p.death?.date);
      return {
        p,
        id: p.id,
        name: birthName(p),
        span,
        born,
        died,
        line: line.get(p.id) ?? null,
        gen: gen.get(p.id) ?? null,
        up: up.get(p.id)?.n ?? null,
      };
    });
    this.ix = ix;
    return (this.found = { list, by: new Map(list.map(x => [x.id, x])), mates });
  },
  /** Who had a child with, or married, whom. Built in one pass, because asking person by person is slow in a big tree. */
  mates(data) {
    const m = new Map(data.people.map(p => [p.id, new Set()])),
      join = (a, b) => {
        if (a !== b && m.has(a) && m.has(b)) {
          m.get(a).add(b);
          m.get(b).add(a);
        }
      };
    for (const p of data.people) {
      for (const q of p.partners || []) join(p.id, q.id);
      if (p.parents?.[0] && p.parents[1]) join(p.parents[0], p.parents[1]);
    }
    return m;
  },
  /** The same answer as lineOf for the family close by, carried on to cousins, their children and the people they married. */
  lines(ix, data, up, mates) {
    const line = new Map(),
      root = ix.get(data.rootId),
      own = new Set([data.rootId]);
    for (const id of own) for (const c of ix.children(id)) own.add(c); // the person in the middle and everyone after them belong to all four sides
    for (const id of up.keys()) {
      // walked outwards from the root, so each one finds the person below already done
      const { n, via } = up.get(id);
      if (!n) continue;
      line.set(
        id,
        n === 1 ? root.parents.indexOf(id) * 2 : n === 2 ? line.get(via) + ix.get(via).parents.indexOf(id) : line.get(via),
      );
    }
    let todo = data.people.filter(p => !line.has(p.id) && !own.has(p.id));
    for (let turn = 0; todo.length && turn < 60; turn++) {
      const now = [];
      for (const p of todo) {
        const from = [...(p.parents || []), ...mates.get(p.id), ...ix.children(p.id)].find(id => line.has(id));
        if (from) now.push([p.id, line.get(from)]);
      }
      if (!now.length) break;
      for (const [id, l] of now) line.set(id, l);
      todo = todo.filter(p => !line.has(p.id));
    }
    return line;
  },
  /** How many generations above (or below, as a minus) the person in the middle. */
  generations(ix, data, up, mates) {
    const gen = new Map([...up].map(([id, v]) => [id, v.n])),
      queue = [...gen.keys()];
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i],
        g = gen.get(id),
        set = (k, v) => {
          if (k && ix.get(k) && !gen.has(k)) {
            gen.set(k, v);
            queue.push(k);
          }
        };
      for (const c of ix.children(id)) set(c, g - 1);
      for (const q of mates.get(id)) set(q, g);
      for (const q of ix.get(id).parents || []) set(q, g + 1);
    }
    return gen;
  },
};

const Time = {
  mode: 'lives',
  k: 1,
  year: null,
  held: false,

  mount(view) {
    this.view = view;
    document.addEventListener('kinwheel:year', e => {
      if (!this.sending) this.heard(e.detail);
    });
    addEventListener('hashchange', () =>
      setTimeout(() => {
        if (App.view === 'timeline') this.mark();
      }),
    );
    addEventListener('keydown', e => this.pageKeys(e));
    let wide = 0;
    new ResizeObserver(([r]) => {
      const w = r.contentRect.width;
      if (!w || !this.lives || App.view !== 'timeline' || this.mode !== 'lives') return;
      if (wide && wide !== w) {
        this.layOut();
      }
      wide = w;
    }).observe(view);
  },

  /** Every life that can be drawn, and how many of them there were in each year. Worked out once for each version of the tree. */
  gather() {
    const { list } = Kin.all();
    if (this.gathered === list) return;
    this.gathered = list;
    this.lives = list
      .filter(x => x.span && x.span.from <= NOW_YEAR)
      .map(x => ({
        ...x,
        from: x.span.from,
        to: Math.max(x.span.from, Math.min(x.span.to ?? NOW_YEAR, NOW_YEAR)),
        open: x.span.to == null,
        softStart: !x.born,
        softEnd: x.span.to != null && !x.died,
      }));
    if (this.lives.length) this.countYears();
  },
  aliveIn(year) {
    return this.lives.filter(x => x.from <= year && x.to >= year);
  },
  /** How many of these people are only placed in that year by guesses. */
  loose: (people, year) =>
    people.filter(
      x => (x.softStart && !(x.died && x.died.y === year)) || (x.softEnd && year > (x.born?.y ?? x.from) + 30),
    ).length,

  draw() {
    this.gather();
    if (this.tree !== App.ix) {
      this.tree = App.ix;
      this.year = null;
      this.held = false;
      this.k = 1;
    }
    if (App.year != null) {
      this.year = App.year;
      this.held = true;
    }
    this.mode === 'lives' ? this.drawLives() : this.drawList();
  },

  modeSwitch() {
    const pick = m => () => {
      if (this.mode !== m) {
        this.mode = m;
        hideTip();
        this.draw();
        $('.time-switch [aria-pressed=true]', this.view)?.focus();
      }
    };
    return el(
      'div',
      { class: 'time-switch', role: 'group', 'aria-label': 'How to show the timeline' },
      [
        ['lives', 'Lives'],
        ['list', 'List'],
      ].map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(this.mode === k), onclick: pick(k) }, t)),
    );
  },

  /* ---------- the picture ---------- */

  drawLives() {
    this.view.classList.add('has-lives');
    if (!this.lives.length)
      return this.view.replaceChildren(
        el(
          'div',
          { class: 'page' },
          el(
            'header',
            {},
            el('h1', {}, 'Timeline'),
            el('p', {}, 'No dates yet. Add a birth date to someone and their life will show up here.'),
          ),
        ),
      );
    if (this.year == null) this.year = this.fullest;
    const zoom = el(
      'div',
      { class: 'zoom time-zoom', role: 'group', 'aria-label': 'Zoom' },
      el('button', { type: 'button', 'aria-label': 'Zoom out', onclick: () => this.zoomBy(1 / 1.6) }, icon('minus')),
      el('button', { type: 'button', 'aria-label': 'Zoom in', onclick: () => this.zoomBy(1.6) }, icon('plus')),
    );
    this.world = el('div', { class: 'lives-world' });
    this.scroller = el('div', { class: 'lives-scroll', onscroll: () => this.scrolled() }, this.world);
    this.flag = el('button', {
      type: 'button',
      class: 'lives-flag',
      role: 'slider',
      'aria-label': 'Year',
      'aria-orientation': 'horizontal',
      'aria-valuemin': this.first,
      'aria-valuemax': this.last,
      onkeydown: e => this.flagKeys(e),
    });
    this.now = el('aside', { class: 'lives-now', 'aria-label': 'Who was alive' });
    const away = this.lives.length < App.data.people.length ? App.data.people.length - this.lives.length : 0;
    this.notes = el(
      'p',
      { class: 'lives-notes' },
      this.lives.some(x => x.softStart || x.softEnd) && 'Faded ends are worked out from the rest of the family, not known. ',
      away ? `${count(away, 'person has', 'people have')} no dates to go on, so ${away === 1 ? 'isn’t' : 'aren’t'} drawn.` : '',
    );
    this.view.replaceChildren(
      el('h1', { class: 'sr' }, 'Timeline'),
      el('div', { class: 'lives' }, el('div', { class: 'lives-top' }, this.modeSwitch(), zoom), this.scroller, this.now),
    );
    this.pointer();
    this.layOut(true);
  },

  /** How many were alive in every year, in one pass. */
  countYears() {
    this.first = Math.min(...this.span(x => x.from));
    this.last = Math.max(...this.span(x => x.to));
    const step = new Map(),
      add = (y, n) => step.set(y, (step.get(y) || 0) + n);
    for (const x of this.lives) {
      add(x.from, 1);
      add(x.to + 1, -1);
    }
    let n = 0,
      best = 0;
    this.alive = new Map();
    for (let y = this.first; y <= this.last; y++) {
      n += step.get(y) || 0;
      this.alive.set(y, n);
      if (n > best) {
        best = n;
        this.fullest = y;
      }
    }
  },
  /** Smallest and largest, without spreading thousands of values into one call. */
  span(of) {
    let lo = Infinity,
      hi = -Infinity;
    for (const x of this.lives) {
      const v = of(x);
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return [lo, hi];
  },

  /** Two sides above the person in the middle and two below, latest births nearest to them, so the picture opens out as it goes back. */
  bands() {
    const { data, ix } = App,
      root = ix.get(data.rootId),
      rest = this.lives.filter(x => x.id !== data.rootId),
      near = x => x.line == null && x.gen != null && x.gen <= 0;
    const side = l => sideName(ix, data.rootId, l);
    const make = (people, name, line, upwards) => {
      const rows = [],
        ends = [],
        gap = 2;
      const late = (a, b) => b.from - a.from || b.to - a.to;
      for (const group of [people.filter(x => x.up != null), people.filter(x => x.up == null)]) {
        // the direct line sits nearest the middle, brothers, sisters and cousins beyond
        const start = rows.length;
        for (const x of group.sort(late)) {
          let i = ends.findIndex((e, at) => at >= start && e > x.to + gap);
          if (i < 0) {
            i = ends.length;
            rows.push([]);
          }
          ends[i] = x.from;
          rows[i].push(x);
        }
      }
      return { rows, name, line, upwards };
    };
    const middle = this.lives.filter(x => x.id === data.rootId),
      of = l => rest.filter(x => x.line === l);
    return [
      make(of(1), side(1), 1, true),
      make(of(0), side(0), 0, true),
      { rows: middle.length ? [middle] : [], middle: true },
      make(rest.filter(near), `${possessive(firstName(root))} own family`, null, false),
      make(of(2), side(2), 2, false),
      make(of(3), side(3), 3, false),
      make(
        rest.filter(x => x.line == null && !near(x)),
        'Others in this tree',
        null,
        false,
      ),
    ].filter(b => b.rows.length);
  },

  /** Row heights: names near the middle get room to be read, and the far rows thin out so the whole picture fits. */
  heights(bands, room) {
    const small = isSmall(),
      most = small ? 20 : 19,
      rows = bands.filter(b => !b.middle).flatMap(b => b.rows.map((_, i) => i)),
      n = rows.length;
    let least = small ? 8 : 4.6;
    if (!n) return () => most;
    if (!small && room / n < 5.4 && room / n > 3.9) least = Math.max(3.6, room / n - 0.8); // finer lines, when that is enough to show everybody at once
    if (room / n >= most) {
      const h = Math.min(30, room / n);
      return () => h;
    }
    const at = (s, i) => least + (most - least) * Math.exp(-((i / s) ** 2)),
      sum = s => rows.reduce((t, i) => t + at(s, i), 0);
    let lo = small ? 4 : 1.3,
      hi = 4000;
    if (sum(lo) >= room) return i => at(lo, i);
    for (let t = 0; t < 30; t++) {
      const mid = Math.sqrt(lo * hi);
      sum(mid) < room ? (lo = mid) : (hi = mid);
    }
    return i => at(lo, i);
  },

  /** Keeps clear of the buttons along the top, however many lines they take. */
  roof() {
    this.view.style.setProperty('--roof', Math.ceil($('.top').getBoundingClientRect().bottom) + 14 + 'px');
  },

  layOut(first) {
    this.roof();
    const W = this.scroller.clientWidth,
      H = this.scroller.clientHeight,
      small = isSmall();
    if (!W) return;
    const world = App.timeMode !== 'family',
      top = (this.top = world ? 62 : 32),
      GAP = 18,
      ROOT = 30;
    const spare = Math.max(4, Math.round((60 - (this.last - this.first)) / 2)),
      from = (this.from = Math.floor((this.first - spare) / 10) * 10),
      to = (this.end = Math.min(this.last + spare, NOW_YEAR + 3));
    const side = small ? W / 2 : 0,
      padL = (this.padL = small ? W / 2 : 26),
      padR = small ? side : 26;
    this.ppy = Math.max(((W - (small ? 36 : padL + padR)) / (to - from)) * this.k, small ? 3.1 * this.k : 1.25);
    this.W = Math.round(padL + padR + (to - from) * this.ppy);
    const bands = (this.banded = this.bands()),
      room = (H - top - 14 - GAP * bands.length - ROOT) * this.k,
      high = this.heights(bands, room);
    let y = top + 6;
    this.rows = [];
    for (const b of bands) {
      if (b.middle) {
        y += 4;
        this.rows.push({ y, h: ROOT, lives: b.rows[0], middle: true });
        this.middleY = y + ROOT / 2;
        y += ROOT + 2;
        continue;
      }
      b.y = y;
      y += GAP - 2;
      const order = b.rows.map((lives, i) => ({ lives, h: high(i) }));
      if (b.upwards) order.reverse();
      for (const r of order) {
        this.rows.push({ ...r, y });
        y += r.h;
      }
      b.end = y;
      y += 2;
    }
    const spareH = Math.max(0, H - y - 10); // a small family sits in the middle of the page, not at the top
    if (spareH) {
      for (const r of this.rows) r.y += spareH / 2;
      for (const b of bands)
        if (b.y != null) {
          b.y += spareH / 2;
          b.end += spareH / 2;
        }
      if (this.middleY) this.middleY += spareH / 2;
    }
    this.H = Math.max(H, Math.round(y + 10));
    for (const r of this.rows)
      for (const x of r.lives) {
        x.row = r;
        x.x = this.xOf(x.from);
        x.w = Math.max(3, this.xOf(x.to) - x.x);
      }
    this.dress(bands, small);
    const [out, near] = this.view.querySelectorAll('.time-zoom button');
    out.disabled = this.k <= 1;
    near.disabled = this.k >= 6.5;
    if (first || small) this.rest();
    this.paint();
    this.setYear(this.year, true);
  },
  xOf(year) {
    return this.padL + (year - this.from) * this.ppy;
  },
  yearAt(x) {
    return clamp(Math.round((x - this.padL) / this.ppy + this.from - 0.5), this.first, this.last);
  },

  /** The resting place. A phone has the person in the middle on screen and the chosen year under the line. A wide window
   *  starts at the top, so a picture too tall for it is cut off at the bottom, where people know to scroll. */
  rest() {
    const s = this.scroller;
    this.quiet = true;
    const middle = (this.middleY || this.H / 2) - this.top - (s.clientHeight - this.top) * (this.banded[0]?.middle ? 0.1 : 0.5);
    s.scrollTop = isSmall() ? middle : 0;
    s.scrollLeft = isSmall()
      ? this.xOf(this.year) - s.clientWidth / 2
      : Math.max(0, this.xOf(this.held ? this.year : this.last) - s.clientWidth * 0.8);
  },

  /** Everything that stays put: years, world moments, side names and the year line. */
  dress(bands, small) {
    const step = [5, 10, 20, 25, 50, 100].find(s => s * this.ppy >= 62) || 200,
      ticks = [],
      lanes = [[], []],
      lines = [];
    for (let y = Math.ceil(this.from / step) * step; y <= this.end; y += step)
      ticks.push({ x: this.xOf(y), node: el('span', { class: 'tick', style: { left: this.xOf(y) + 'px' } }, String(y)) });
    this.ticks = ticks;
    const labels = [];
    if (App.timeMode !== 'family') {
      const seen = (App.moments || [])
        .filter(m => +m.date >= this.from && +m.date <= this.end)
        .sort((a, b) => (b.weight || 1) - (a.weight || 1) || a.date - b.date);
      for (const m of seen) {
        const x = this.xOf(+m.date),
          w = widthOf(m.title, UI_FONT) * 12 + 14;
        if (x + w > this.W - 4) continue;
        const lane = lanes.findIndex(l => l.every(([a, b]) => x + w < a || x > b));
        if (lane < 0) continue;
        lanes[lane].push([x - 4, x + w]);
        lines.push(
          el('i', {
            class: 'moment',
            style: { left: x + 'px', top: 14 + lane * 17 + 'px', height: this.H - 14 - lane * 17 + 'px' },
          }),
        );
        labels.push(
          el(
            'button',
            {
              type: 'button',
              class: 'moment-name',
              tabindex: '-1',
              style: { left: x + 'px', top: 3 + lane * 17 + 'px' },
              onclick: () => this.hold(+m.date),
            },
            m.title,
          ),
        );
      }
    }
    this.line = el('div', { class: 'lives-line' });
    this.axis = el(
      'div',
      { class: 'lives-axis', style: { height: this.top + 'px' } },
      labels,
      ticks.map(t => t.node),
    );
    const names = bands
      .filter(b => b.name)
      .map(b =>
        el(
          'div',
          {
            class: 'side',
            style: { top: b.y + 'px', height: b.end - b.y + 'px', '--top': this.top - 2 + 'px', ...lineStyle(b.line) },
          },
          el('span', {}, b.name),
        ),
      );
    this.nodes = new Map();
    this.bars = el('div', { class: 'lives-bars' });
    Object.assign(this.world.style, { width: this.W + 'px', height: this.H + 'px' });
    this.world.replaceChildren(this.axis, ...lines, this.bars, ...names);
    if (small) {
      this.scroller.after(this.line);
      this.line.append(this.flag);
      this.line.style.left = '50%';
      this.flag.style.top = this.top - 28 + 'px';
      this.scroller.parentNode.querySelectorAll('.lives-line').forEach(n => n !== this.line && n.remove());
    } else {
      this.world.append(this.line);
      this.axis.append(this.flag);
    }
  },

  /** Draws only the bars on screen, so thousands of people stay quick. */
  paint() {
    const s = this.scroller,
      y0 = s.scrollTop - 160,
      y1 = s.scrollTop + s.clientHeight + 160,
      x0 = s.scrollLeft - 300,
      x1 = s.scrollLeft + s.clientWidth + 300,
      keep = new Set(),
      add = [];
    for (const r of this.rows) {
      if (r.y + r.h < y0 || r.y > y1) continue;
      for (const x of r.lives) {
        if (x.x > x1 || x.x + x.w < x0) continue;
        keep.add(x.id);
        if (!this.nodes.has(x.id)) {
          const n = this.bar(x);
          this.nodes.set(x.id, n);
          add.push(n);
        }
      }
    }
    for (const [id, n] of this.nodes)
      if (!keep.has(id) && n !== document.activeElement) {
        n.remove();
        this.nodes.delete(id);
      }
    this.bars.append(...add);
  },
  bar(x) {
    const dots = devicePixelRatio || 1,
      snap = v => Math.round(v * dots) / dots; // whole screen dots, so thin bars all look the same weight
    const r = x.row,
      thick = Math.max(2.5, r.middle ? r.h - 4 : r.h - (r.h > 12 ? 3 : r.h > 4.4 ? 1.3 : 1.1)),
      size = r.middle ? 15 : clamp(r.h * 0.66, 11, 13),
      pad = (x.softStart ? 14 : 8) + 8;
    const fits = t => widthOf(t, NAME_FONT) * size + pad <= x.w,
      name = thick < 13 ? '' : [x.name, firstName(x.p)].find(fits) || '';
    const beside = r.middle && name !== x.name,
      room = Math.min(x.x, this.scroller.clientWidth / 2) - 16, // before the bar starts
      label = widthOf(x.name, NAME_FONT) * size > room ? firstName(x.p) : x.name;
    return el(
      'button',
      {
        type: 'button',
        tabindex: r.middle || (!this.middleY && r === this.rows[0]) ? '0' : '-1',
        'data-id': x.id,
        class:
          'life' +
          (x.softStart ? ' soft-start' : '') +
          (x.softEnd ? ' soft-end' : '') +
          (x.open ? ' open' : '') +
          (r.middle ? ' middle' : '') +
          (beside ? ' bare' : '') +
          (this.lit(x) ? ' lit' : '') +
          (App.sel === 'person:' + x.id ? ' on' : ''),
        'aria-label': [x.name, relation(App.ix, App.data.rootId, x.id), yearsText(x.p) || 'dates worked out from the family']
          .filter(Boolean)
          .join('. '),
        style: {
          left: x.x.toFixed(1) + 'px',
          top: snap(r.y) + 'px',
          width: x.w.toFixed(1) + 'px',
          height: snap(thick) + 'px',
          'font-size': size + 'px',
          ...lineStyle(x.line),
        },
      },
      beside ? el('span', { class: 'beside' }, label) : name && el('span', {}, name),
    );
  },
  lit(x) {
    return x.from <= this.year && x.to >= this.year;
  },
  mark() {
    this.nodes?.forEach((n, id) => n.classList.toggle('on', App.sel === 'person:' + id));
  },

  /* ---------- the year line ---------- */

  setYear(year, force) {
    year = clamp(Math.round(year), this.first, this.last);
    if (year === this.year && !force) return;
    this.year = year;
    const n = this.alive.get(year) || 0,
      words = `${year}: ${count(n, 'person', 'people')} in the family alive`;
    this.flag.textContent = year;
    this.flag.setAttribute('aria-valuenow', year);
    this.flag.setAttribute('aria-valuetext', words);
    if (!isSmall()) {
      this.line.style.left = this.flag.style.left = this.xOf(year + 0.5) + 'px';
      this.flag.classList.toggle('held', this.held);
      this.line.classList.toggle('held', this.held);
    }
    for (const t of this.ticks) t.node.classList.toggle('under', Math.abs(t.x - this.xOf(year + 0.5)) < 46); // the year itself covers these
    this.nodes.forEach((node, id) => node.classList.toggle('lit', this.lit(this.byId(id))));
    cancelAnimationFrame(this.asked);
    this.asked = requestAnimationFrame(() => this.tell());
  },
  big: n => n.toLocaleString('en-GB'),
  byId(id) {
    if (this.mapped !== this.lives) {
      this.mapped = this.lives;
      this.map = new Map(this.lives.map(x => [x.id, x]));
    }
    return this.map.get(id);
  },
  /** Keeps a year and passes it on to the wheel and the map. */
  hold(year) {
    this.held = true;
    this.quiet = true;
    this.setYear(year, true);
    this.pass();
    const s = this.scroller,
      x = this.xOf(this.year + 0.5);
    if (isSmall()) s.scrollLeft = this.xOf(this.year) - s.clientWidth / 2;
    else if (x < s.scrollLeft + 30 || x > s.scrollLeft + s.clientWidth - 30) s.scrollLeft = x - s.clientWidth / 2;
  },
  letGo() {
    this.held = false;
    this.setYear(this.year, true);
    this.pass();
  },
  pass() {
    clearTimeout(this.passing);
    this.passing = setTimeout(() => {
      const y = this.held ? this.year : null;
      if (App.year === y) return;
      this.sending = true;
      try {
        Tree.setYear(y);
        if (App.year !== y) {
          App.year = y;
          document.dispatchEvent(new CustomEvent('kinwheel:year', { detail: y }));
        }
      } finally {
        this.sending = false;
      }
    }, 140);
  },
  /** The wheel or the map chose a year. */
  heard(year) {
    if (this.tree !== App.ix || this.mode !== 'lives' || !this.world?.isConnected) return;
    this.held = year != null;
    if (App.view !== 'timeline') {
      App.stale.add('timeline');
      return;
    }
    if (year != null) this.hold(year);
    else this.setYear(this.year, true);
  },

  scrolled() {
    if (this.painting) return;
    this.painting = requestAnimationFrame(() => {
      this.painting = 0;
      if (!this.scroller.clientWidth) return;
      this.paint();
      if (!isSmall()) return;
      if (this.quiet) {
        this.quiet = false;
        return;
      } // our own scrolling, not a finger
      const y = this.yearAt(this.scroller.scrollLeft + this.scroller.clientWidth / 2 + this.ppy / 2);
      if (y !== this.year) {
        this.held = true;
        this.setYear(y);
        this.pass();
      }
    });
  },

  pointer() {
    const s = this.scroller,
      at = e => this.yearAt(e.clientX - s.getBoundingClientRect().left + s.scrollLeft);
    let down = null;
    s.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const bar = !down && e.target.closest('.life');
      if (bar) {
        const x = this.byId(bar.dataset.id);
        this.tip(x, e.clientX, e.clientY);
      } else hideTip();
      if (down && !down.moved && Math.abs(e.clientX - down.x) > 3) {
        down.moved = true;
        this.held = true;
        s.setPointerCapture(e.pointerId);
      }
      if (down?.moved || !this.held) this.setYear(at(e));
    });
    s.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && !e.button) down = { x: e.clientX, moved: false, bar: e.target.closest('.life') };
    });
    s.addEventListener('pointerup', e => {
      if (down?.moved) {
        this.skip = true;
        setTimeout(() => {
          this.skip = false;
        }, 60);
        this.hold(at(e));
      }
      down = null;
    });
    s.addEventListener('pointercancel', () => {
      down = null;
    });
    s.addEventListener('pointerleave', hideTip);
    s.addEventListener('click', e => {
      if (this.skip || e.target.closest('.moment-name')) return;
      const bar = e.target.closest('.life');
      if (bar) return openSel('person:' + bar.dataset.id);
      if (!isSmall() && !(e.target === this.flag && !e.detail))
        this.held && Math.abs(at(e) - this.year) < 2 ? this.letGo() : this.hold(at(e));
    });
    s.addEventListener('focusin', e => {
      const b = e.target.closest('.life');
      if (b?.matches(':focus-visible')) {
        const r = b.getBoundingClientRect();
        this.tip(this.byId(b.dataset.id), clamp(r.left, 20, innerWidth), r.bottom - 14);
      }
    });
    s.addEventListener('focusout', hideTip);
    s.addEventListener('keydown', e => {
      const b = e.target.closest('.life');
      if (b && e.key.startsWith('Arrow')) {
        e.preventDefault();
        e.stopPropagation();
        this.step(this.byId(b.dataset.id), e.key);
      }
    });
  },
  tip(x, cx, cy) {
    const known = yearsText(x.p),
      worked =
        x.softStart && x.softEnd
          ? 'dates worked out from the family'
          : x.softStart
            ? 'birth worked out from the family'
            : x.softEnd
              ? 'death worked out from the family'
              : '';
    showTip(
      cx,
      cy,
      x.name,
      [relation(App.ix, App.data.rootId, x.id), known, worked, x.p.unsure && 'not confirmed'].filter(Boolean).join(', '),
    );
  },
  /** Arrow keys from one bar to the next: along the row, or to the nearest life in the row above or below. */
  step(x, key) {
    const row = x.row,
      along = [...row.lives].sort((a, b) => a.from - b.from),
      i = along.indexOf(x),
      mid = x.x + x.w / 2;
    let to = null;
    if (key === 'ArrowLeft') to = along[i - 1];
    if (key === 'ArrowRight') to = along[i + 1];
    if (key === 'ArrowUp' || key === 'ArrowDown') {
      const next = this.rows[this.rows.indexOf(row) + (key === 'ArrowUp' ? -1 : 1)];
      to = next && [...next.lives].sort((a, b) => Math.abs(a.x + a.w / 2 - mid) - Math.abs(b.x + b.w / 2 - mid))[0];
    }
    if (!to) return;
    const s = this.scroller,
      y = to.row.y;
    if (y < s.scrollTop + this.top + 10) s.scrollTop = y - this.top - 40;
    else if (y + 30 > s.scrollTop + s.clientHeight) s.scrollTop = y - s.clientHeight + 60;
    if (to.x + 40 > s.scrollLeft + s.clientWidth || to.x + to.w < s.scrollLeft + 40) {
      this.quiet = true;
      s.scrollLeft = to.x - 60;
    }
    this.paint();
    this.nodes.get(to.id)?.focus({ preventScroll: true });
  },
  flagKeys(e) {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key],
      to = e.key === 'Home' ? this.first : e.key === 'End' ? this.last : by ? this.year + by * (e.shiftKey ? 10 : 1) : null;
    if (to == null) return;
    e.preventDefault();
    e.stopPropagation();
    this.hold(to);
  },
  pageKeys(e) {
    if (
      App.view !== 'timeline' ||
      this.mode !== 'lives' ||
      !this.lives?.length ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      $('dialog[open]')
    )
      return;
    if (![document.body, $('#main')].includes(document.activeElement)) return;
    if (e.key === '+' || e.key === '=') this.zoomBy(1.6);
    else if (e.key === '-') this.zoomBy(1 / 1.6);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') this.flagKeys(e);
  },
  zoomBy(f) {
    const s = this.scroller,
      k = clamp(this.k * f, 1, 6.6);
    if (Math.abs(k - this.k) < 0.01) return;
    const cx = isSmall() ? s.clientWidth / 2 : clamp(this.xOf(this.year) - s.scrollLeft, 0, s.clientWidth),
      year = isSmall() ? this.year : (s.scrollLeft + cx - this.padL) / this.ppy + this.from,
      away = (s.scrollTop + s.clientHeight / 2 - (this.middleY || 0)) / this.H;
    this.k = k;
    this.layOut();
    this.quiet = true;
    s.scrollLeft = this.xOf(year) - cx;
    s.scrollTop = (this.middleY || 0) + away * this.H - s.clientHeight / 2;
    this.paint();
  },

  /** The words and names beside the picture for the chosen year. */
  tell() {
    if (!this.now?.isConnected) return;
    const y = this.year,
      alive = this.aliveIn(y).sort((a, b) => a.from - b.from || (a.name < b.name ? -1 : 1)),
      loose = this.loose(alive, y);
    const show = this.showAll ? alive.length : 60,
      small = isSmall();
    const row = x =>
      el(
        'button',
        {
          type: 'button',
          onclick: () => openSel('person:' + x.id),
          style: lineStyle(x.line),
          class: x.id === App.data.rootId ? 'middle' : '',
        },
        el('i'),
        el('span', {}, x.name),
        el('small', {}, y === x.from && !x.softStart ? 'born' : (x.softStart ? 'about ' : '') + (y - x.from)),
      );
    const list = el(
      'div',
      { class: 'lives-people' },
      alive.slice(0, show).map(row),
      alive.length > show &&
        el(
          'button',
          {
            type: 'button',
            class: 'rest',
            onclick: () => {
              this.showAll = true;
              this.tell();
              this.showAll = false;
            },
          },
          `Show all ${Time.big(alive.length)}`,
        ),
    );
    const verb = y >= NOW_YEAR ? 'may be alive' : alive.length === 1 ? 'was alive' : 'were alive';
    const head = el(
      'div',
      { class: 'lives-head' },
      el('b', { class: 'lives-year' }, y),
      el('p', {}, el('strong', {}, Time.big(alive.length)), ` of the family ${verb}`),
    );
    const extra = loose
        ? el(
            'p',
            { class: 'lives-loose' },
            loose === alive.length
              ? 'All of them on dates worked out from the family.'
              : `${Time.big(loose)} of them on dates worked out from the family.`,
          )
        : null,
      near = this.nearMoment(y);
    const hint = small
      ? null
      : el(
          'p',
          { class: 'lives-hint' },
          this.held
            ? [`Held at ${y}. `, el('button', { type: 'button', onclick: () => this.letGo() }, 'Let go')]
            : y === this.fullest && !this.touched
              ? 'The fullest year. Move across the picture to change it, click to hold it.'
              : 'Click the picture to hold this year.',
        );
    if (y !== this.fullest) this.touched = true;
    const top = $('.lives-people', this.now)?.scrollTop || 0;
    if (!small)
      this.now.replaceChildren(
        ...[head, hint, extra, near, el('h2', {}, 'Alive that year, oldest first'), list, this.notes].filter(Boolean),
      );
    else {
      const open = this.sheet,
        btn = el(
          'button',
          {
            type: 'button',
            class: 'lives-open',
            'aria-expanded': String(Boolean(open)),
            onclick: () => {
              this.sheet = !this.sheet;
              this.tell();
              $('.lives-open', this.now).focus();
            },
          },
          head,
          el('span', {}, open ? 'Close' : 'Who'),
        );
      this.now.replaceChildren(btn, ...(open ? [extra, near, list, this.notes].filter(Boolean) : []));
    }
    if (this.lastTold === y) $('.lives-people', this.now)?.scrollTo(0, top);
    this.lastTold = y;
  },
  nearMoment(y) {
    if (App.timeMode === 'family') return null;
    const m = (App.moments || [])
      .filter(m => Math.abs(m.date - y) <= 6)
      .sort((a, b) => Math.abs(a.date - y) - Math.abs(b.date - y) || b.weight - a.weight)[0];
    return m
      ? el(
          'p',
          { class: 'lives-moment' },
          el('b', {}, +m.date === y ? 'That year' : m.date),
          ' ',
          m.url ? outLink(m.url, m.title) : m.title,
          `. ${m.text}`,
        )
      : null;
  },

  /* ---------- the list ---------- */

  items() {
    const { list } = Kin.all(),
      { ix } = App,
      out = [],
      seen = new Set(),
      at = x => (x?.place ? `, ${x.place}` : ''),
      what = e => (e.type ? e.type[0].toLowerCase() + e.type.slice(1) : 'event'); // the rest may hold a name
    const add = (date, title, text, people, line) => {
      if (parseDate(date)) out.push({ date, title, text, people, line, key: sortKey(date) });
    };
    for (const { p, name, line } of list) {
      add(p.birth?.date, `${name} is born`, cap(fmtDate(p.birth?.date)) + at(p.birth), [p.id], line);
      add(p.death?.date, `${name} dies`, cap(fmtDate(p.death?.date)) + at(p.death), [p.id], line);
      for (const e of p.events || [])
        add(
          e.date,
          e.type === 'Military service' ? `${name} serves` : `${name}: ${what(e)}`,
          [[cap(fmtDate(e.date)), e.place].filter(Boolean).join(', '), e.text].filter(Boolean).join('. '),
          [p.id],
          line,
        );
      for (const q of p.partners || []) {
        const o = ix.get(q.id),
          k = [p.id, q.id].sort().join();
        if (!o || !q.married || seen.has(k)) continue;
        seen.add(k);
        add(
          q.married.date,
          `${name} marries ${birthName(o)}`,
          cap(fmtDate(q.married.date)) + at(q.married) + (p.unsure || o.unsure ? '. Not confirmed as this family' : ''),
          [p.id, q.id],
          line,
        );
      }
    }
    if (App.timeMode !== 'family' && out.length) {
      const ys = out.map(i => parseDate(i.date).y),
        a = ys.reduce((x, y) => Math.min(x, y)) - 20,
        z = ys.reduce((x, y) => Math.max(x, y)) + 20;
      for (const m of App.moments || []) if (+m.date >= a && +m.date <= z) out.push({ ...m, past: true, key: sortKey(m.date) });
    }
    return out.sort((a, b) => a.key - b.key || (a.past ? 1 : 0) - (b.past ? 1 : 0));
  },
  entry(i) {
    const d = parseDate(i.date),
      same = d.to && String(d.y).slice(0, 2) === String(d.to.y).slice(0, 2),
      year = d.q === 'between' ? `${d.y} to ${same ? String(d.to.y).slice(2) : d.to.y}` : d.y;
    const title =
      i.past && i.url
        ? outLink(i.url, i.title)
        : i.people?.length === 1
          ? el('button', { type: 'button', onclick: () => openSel('person:' + i.people[0]) }, i.title)
          : i.title;
    return el(
      'li',
      {},
      el('div', { class: 'year' }, d.q === 'exact' || d.q === 'between' ? null : el('small', {}, d.q), year),
      el(
        'div',
        { class: 'what' + (i.past ? ' past' : ''), style: i.past ? {} : lineStyle(i.line) },
        el('h2', {}, title),
        i.text && i.text !== String(d.y) && el('p', {}, i.text),
        i.people?.length > 1 &&
          el(
            'div',
            { class: 'chips' },
            i.people.map(id => this.chip(id)),
          ),
      ),
    );
  },
  chip(id) {
    const x = Kin.all().by.get(id);
    return el(
      'button',
      { type: 'button', class: 'chip', onclick: () => openSel('person:' + id) },
      el('i', { style: lineStyle(x.line) }),
      x.name,
    );
  },
  /** Long lists arrive in blocks of 40 as they come near the screen. */
  blocks(items) {
    const box = el('ol', { class: 'time' }),
      SIZE = 40;
    let next = 0;
    this.watch?.disconnect();
    const more = el('li', { class: 'more-time', 'aria-hidden': 'true' });
    const fill = () => {
      box.append(...items.slice(next, next + SIZE).map(i => this.entry(i)), more);
      next += SIZE;
      if (next >= items.length) {
        this.watch?.disconnect();
        more.remove();
      }
    };
    this.watch = new IntersectionObserver(
      seen => {
        if (seen.some(s => s.isIntersecting)) {
          fill();
          if (next < items.length) {
            this.watch.unobserve(more);
            this.watch.observe(more);
          }
        }
      },
      { root: this.view, rootMargin: '1400px' },
    );
    fill();
    if (next < items.length) this.watch.observe(more);
    this.jump = year => {
      while (next < items.length && parseDate(items[Math.min(next, items.length) - 1].date).y < year) fill();
      const i = items.findIndex(x => parseDate(x.date).y >= year);
      while (next <= i) fill();
      box.children[i]?.scrollIntoView({ block: 'center' });
    };
    return box;
  },
  drawList() {
    this.view.classList.remove('has-lives');
    this.roof();
    const items = this.items(),
      undated = Kin.all().list.filter(x => !x.born && !x.p.hidden),
      years = items.map(i => parseDate(i.date).y),
      from = years[0],
      to = years.at(-1),
      step = to - from > 260 ? 100 : 50,
      stops = [];
    for (let y = Math.ceil((from + 1) / step) * step; y <= to; y += step) stops.push(y);
    this.view.replaceChildren(
      el('div', { class: 'lives-top over-list' }, this.modeSwitch()),
      el(
        'div',
        { class: 'page time-page' },
        el(
          'header',
          {},
          el('h1', {}, 'Timeline'),
          el(
            'p',
            {},
            App.timeMode === 'family'
              ? 'Every date in the tree, in order.'
              : 'Every date in the tree, beside what was happening in the world. Filled dots are family.',
          ),
        ),
        items.length > 60 &&
          stops.length > 1 &&
          el(
            'div',
            { class: 'time-stops', role: 'group', 'aria-label': 'Go to a year' },
            el('span', {}, 'Go to'),
            stops.map(y => el('button', { type: 'button', onclick: () => this.jump(y) }, y)),
          ),
        undated.length
          ? el(
              'details',
              { class: 'time-undated' },
              el('summary', {}, `${count(undated.length, 'person has', 'people have')} no birth date yet`),
              el('p', {}, 'A birth year for any of these would place them on the timeline.'),
              el(
                'div',
                { class: 'chips' },
                undated.slice(0, 60).map(x => this.chip(x.id)),
                undated.length > 60 && el('span', {}, `and ${undated.length - 60} more`),
              ),
            )
          : null,
        items.length ? this.blocks(items) : el('p', {}, 'No dates yet. Add a birth date to someone and it will show up here.'),
      ),
    );
    this.view.scrollTop = 0;
  },
};
