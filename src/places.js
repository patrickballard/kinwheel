// The map: where everyone was born, married and died, with a line from each parent's birthplace to their child's.

const MAP = { lon0: -180, latTop: 84, unit: 200, w: 72000, h: 48800 }; // tools/make-map.mjs draws with the same numbers
const mercY = lat => (Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2)) * 180) / Math.PI;
const toMap = (lat, lon) => [(lon - MAP.lon0) * MAP.unit, (mercY(MAP.latTop) - mercY(lat)) * MAP.unit];
const placeKey = p => `${plain(p.name)}.${Math.round(p.lat * 100)}.${Math.round(p.lon * 100)}`;

/* ---- looking places up ---- */
const Towns = { book: null, asked: null, missing: false };
/** Loads the list of towns once, from the same folder as this page. A script tag works straight from disk, where fetch doesn't. */
function placesReady() {
  return (Towns.asked ||= new Promise(done => {
    const s = el('script', { src: 'towns.js', async: true });
    s.onload = () => {
      try {
        Towns.book = openTowns(window.KINWHEEL_TOWNS);
      } catch {
        Towns.missing = true;
      }
      delete window.KINWHEEL_TOWNS;
      s.remove();
      Family.data = null;
      done(Boolean(Towns.book));
    };
    s.onerror = () => {
      Towns.missing = true;
      s.remove();
      done(false);
    };
    document.head.append(s);
  }));
}
const carried = (data, text) => (data.places && Object.hasOwn(data.places, text) ? data.places[text] : null);
function lookUp(data, text) {
  const p = text ? carried(data, text) || Towns.book?.find(text) : null;
  return p && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? p : null;
}
/** The spot for a place as somebody wrote it, or null. Answers at once from what is loaded. */
function findPlace(text) {
  const p = lookUp(App.data, text);
  return p && { key: placeKey(p), ...p };
}
function* placesWritten(data) {
  for (const p of data.people) {
    if (p.birth?.place) yield p.birth.place;
    if (p.death?.place) yield p.death.place;
    for (const e of p.events || []) if (e.place) yield e.place;
    for (const q of p.partners || []) if (q.married?.place) yield q.married.place;
  }
}
/** Every place this family mentions, ready to be saved inside it. */
function packPlaces(data) {
  const out = {};
  for (const text of new Set(placesWritten(data))) {
    const p = lookUp(data, text);
    if (p) Object.defineProperty(out, text, { value: { ...p }, enumerable: true, configurable: true, writable: true });
  }
  return out;
}

/* ---- what the map needs to know about a family, worked out once ---- */
const Family = { data: null };
function placeIndex() {
  const { data, ix } = App;
  if (Family.data === data) return Family;
  const found = new Map(),
    lost = new Map(),
    seen = new Map(),
    from = new Map(),
    born = new Map();
  const spot = text => {
    if (!seen.has(text)) seen.set(text, findPlace(text));
    return seen.get(text);
  };
  const start = p => {
    if (!from.has(p.id)) from.set(p.id, yearOf(p.birth?.date) ?? lifeSpan(ix, p)?.from ?? null);
    return from.get(p.id);
  };
  const add = (text, person, what, date, year) => {
    if (!text) return null;
    const p = spot(text),
      into = p ? found : lost,
      key = p ? p.key : text;
    let at = into.get(key);
    if (!at) into.set(key, (at = { ...(p || { name: text }), key, items: [] }));
    at.items.push({ person, what, date, text, y: yearOf(date) ?? year });
    return p && at;
  };
  for (const p of data.people) {
    const y = start(p),
      b = add(p.birth?.place, p.id, 'Born', p.birth?.date, y);
    if (b) born.set(p.id, b);
    if (p.death?.place) add(p.death.place, p.id, 'Died', p.death.date, lifeSpan(ix, p)?.to ?? y);
    for (const e of p.events || []) add(e.place, p.id, e.type || 'Event', e.date, y);
    for (const q of p.partners || []) for (const id of [p.id, q.id]) add(q.married?.place, id, 'Married', q.married?.date, y);
  }
  const depth = new Map(),
    lines = new Map(),
    below = new Map();
  for (const s of ancestorSlots(ix, data.rootId, 60, false))
    if (s.id && !depth.has(s.id)) {
      depth.set(s.id, s.g);
      lines.set(s.id, s.line);
      below.set(s.id, s.childId);
    }
  const line = id => {
      if (!lines.has(id)) lines.set(id, lineOf(ix, data.rootId, id));
      return lines.get(id);
    },
    links = [];
  for (const c of data.people)
    for (const id of c.parents || []) {
      const a = born.get(id),
        b = born.get(c.id);
      if (!a || !b || a === b) continue;
      links.push({
        a,
        b,
        parent: id,
        child: c.id,
        y: from.get(c.id),
        line: line(id),
        g: depth.has(c.id) && depth.has(id) ? depth.get(c.id) : null,
      });
    }
  for (const [id, a] of born) {
    // where the child's birthplace isn't known, carry the line on to the next person down who has one
    let c = below.get(id);
    if (!c || born.has(c)) continue;
    while (c && !born.has(c)) c = below.get(c);
    if (c && born.get(c) !== a)
      links.push({ a, b: born.get(c), parent: id, child: c, y: from.get(c), line: line(id), g: depth.get(c), leap: true });
  }
  links.sort((x, y) => (y.g ?? 99) - (x.g ?? 99));
  const years = [...from.values()].filter(Number.isFinite); // spreading a big family into Math.min could overflow
  return Object.assign(Family, {
    data,
    found: [...found.values()],
    lost: [...lost.values()].sort((a, b) => b.items.length - a.items.length),
    links,
    home: born.get(data.rootId) || null,
    first: years.reduce((a, b) => Math.min(a, b), Infinity),
    last: links.reduce((a, l) => Math.max(a, l.y ?? 0), 0),
  });
}
const peopleIn = items => new Set(items.map(i => i.person)).size;
const milesApart = (a, b) => {
  const p = rad(a.lat),
    q = rad(b.lat),
    h = Math.sin((q - p) / 2) ** 2 + Math.cos(p) * Math.cos(q) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 7917.5 * Math.asin(Math.min(1, Math.sqrt(h)));
};

/* ---- drawing ---- */
/** A curve that starts thin at the parent and ends broad at the child, so its shape says which way the family went. `part` draws only the first bit. */
function moveShape([ax, ay], [bx, by], broad, part = 1, bend = 1) {
  const dx = bx - ax,
    dy = by - ay,
    d = Math.hypot(dx, dy) || 1,
    lift = Math.min(0.2 * d, 130) * bend * (dx >= 0 ? 1 : -1),
    cx = (ax + bx) / 2 + (dy / d) * lift,
    cy = (ay + by) / 2 - (dx / d) * lift;
  const ex = ax + (cx - ax) * part,
    ey = ay + (cy - ay) * part,
    fx = cx + (bx - cx) * part,
    fy = cy + (by - cy) * part,
    tx = ex + (fx - ex) * part,
    ty = ey + (fy - ey) * part;
  const side = (x0, y0, x1, y1, w) => {
      const l = Math.hypot(x1 - x0, y1 - y0) || 1;
      return [((-(y1 - y0) / l) * w) / 2, (((x1 - x0) / l) * w) / 2];
    },
    n = v => v.toFixed(1);
  const [px, py] = side(ax, ay, ex, ey, 0.9),
    [qx, qy] = side(ax, ay, tx, ty, (0.9 + broad * part) / 2),
    [rx, ry] = side(ex, ey, tx, ty, 0.9 + (broad - 0.9) * part);
  return `M${n(ax + px)} ${n(ay + py)}Q${n(ex + qx)} ${n(ey + qy)} ${n(tx + rx)} ${n(ty + ry)}L${n(tx - rx)} ${n(ty - ry)}Q${n(ex - qx)} ${n(ey - qy)} ${n(ax - px)} ${n(ay - py)}Z`;
}

const Places = {
  year: null, // set while the map plays through the years
  mount(view) {
    this.view = view;
    this.stage = el('div', { class: 'stage map' });
    this.card = el('section', { class: 'mapcard', 'aria-label': 'About this map' });
    view.append(this.stage, this.card, el('p', { class: 'credit' }, App.map.credit));
    const m = App.map,
      thin = (d, cls) => sv('path', { d, class: cls });
    this.world = sv(
      'g',
      { 'aria-hidden': 'true' },
      sv(
        'g',
        { class: 'land' },
        m.land.map(d => sv('path', { d })),
      ),
      thin(m.lakes, 'lake'),
      (this.states = thin(m.states, 'state')),
      thin(m.borders, 'border'),
      thin(m.nations, 'border'),
    );
    this.names = ['sea', 'land', 'state', 'town'].flatMap(kind =>
      m.names[kind].split('|').map(l => {
        const [name, lat, lon, from, to] = l.split(';'),
          [x, y] = toMap(+lat, +lon);
        return { kind, name, x, y, from: from / MAP.unit, to: (to || 1e9) / MAP.unit };
      }),
    );
    this.over = sv('g', {});
    this.stage.append(sv('svg', { role: 'group', 'aria-label': 'Map of family places' }, this.world, this.over));
    this.zoom = new Zoomer(this.stage, { onmove: () => this.moved(), limits: () => ({ x0: 0, y0: 0, x1: MAP.w, y1: MAP.h }) });
    this.card.addEventListener('toggle', () => this.cover(), true);
    this.stage.addEventListener('click', e => {
      const p = e.target.closest('.pin');
      if (p) this.pick(p.dataset.key);
    });
    this.stage.addEventListener('keydown', e => {
      const p = e.target.closest?.('.pin');
      if (p && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        this.pick(p.dataset.key);
      }
    });
    document.addEventListener('kinwheel:year', () => {
      if (App.view === 'places' && this.index && !this.view.hidden) {
        this.drawCard();
        this.paint();
      }
    });
  },

  /* ---- where to look ---- */
  frame(pts) {
    const W = this.stage.clientWidth,
      H = this.stage.clientHeight,
      small = isSmall(),
      under = Math.min(this.card.getBoundingClientRect().bottom, H * 0.45), // the card, unless it is open and fills the screen
      p = small
        ? { t: Math.max(100, under + 34), r: 46, b: 120, l: 46 }
        : { t: 100, r: App.sel && W > 1000 ? 500 : 90, b: 110, l: W > 1000 ? 380 : 90 };
    const least = 440,
      xs = pts.map(q => q[0]),
      ys = pts.map(q => q[1]),
      low = a => a.reduce((m, v) => Math.min(m, v)),
      high = a => a.reduce((m, v) => Math.max(m, v));
    const x0 = low(xs),
      x1 = high(xs),
      y0 = low(ys),
      y1 = high(ys),
      w = Math.max(least, x1 - x0),
      h = Math.max(least, y1 - y0),
      k = clamp(Math.min((W - p.l - p.r) / w, (H - p.t - p.b) / h), this.zoom.min, this.zoom.max);
    return { k, x: p.l + (W - p.l - p.r) / 2 - ((x0 + x1) / 2) * k, y: p.t + (H - p.t - p.b) / 2 - ((y0 + y1) / 2) * k };
  },
  /** Opens on the places the lines join, so one death far away doesn't shrink everything else. `all` takes in every place. */
  home(all) {
    const { found, links } = this.index,
      joined = new Set(links.flatMap(l => [l.a, l.b])),
      exact = found.filter(p => !p.about),
      at = p => toMap(p.lat, p.lon),
      some = !all && joined.size > 3,
      pts = (some ? [...joined] : exact.length ? exact : found).map(at);
    if (!pts.length) return this.frame([toMap(60, -11), toMap(36, 25)]);
    let view = this.frame(pts);
    if (!some) return view;
    // Places with no line come in too while the map hardly shrinks for them, or one near the edge would be cut in half.
    const least = view.k * 0.78,
      grown = (box, q) => [
        [Math.min(box[0][0], q[0]), Math.min(box[0][1], q[1])],
        [Math.max(box[1][0], q[0]), Math.max(box[1][1], q[1])],
      ];
    let box = pts.reduce(grown, [pts[0], pts[0]]);
    const rest = exact.filter(p => !joined.has(p)).map(p => [this.frame(grown(box, at(p))).k, at(p)]);
    for (const [k, q] of rest.sort((a, b) => b[0] - a[0])) {
      if (k < least) break;
      const next = this.frame(grown(box, q));
      if (next.k >= least) [box, view] = [grown(box, q), next];
    }
    return view;
  },
  draw() {
    const W = this.stage.clientWidth,
      H = this.stage.clientHeight;
    if (!W) return;
    this.stop();
    const need = !Towns.book && !Towns.missing && [...new Set(placesWritten(App.data))].some(t => !carried(App.data, t));
    this.index = placeIndex();
    this.waiting = need;
    this.zoom.min = Math.min(W / MAP.w, H / MAP.h) * 0.95;
    this.zoom.max = 4.5;
    this.drawCard();
    this.zoom.set(this.home());
    if (need)
      placesReady().then(() => {
        this.waiting = false;
        if (App.view === 'places') this.draw();
        else App.stale.add('places');
      });
  },
  fit(glide = true) {
    if (!this.index) return;
    glide ? this.zoom.glide(this.home(true), 700) : this.zoom.set(this.home());
  },

  /* ---- the card beside the map ---- */
  drawCard() {
    const { found, lost, links, first, last } = this.index,
      year = this.year ?? App.year,
      playing = this.year != null,
      was = $('details', this.card),
      open = was ? was.open : !isSmall() && innerHeight > 520;
    const button = (d, label, run) =>
      el(
        'button',
        { type: 'button', class: 'btn', onclick: run },
        sv('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, sv('path', { d })),
        label,
      );
    const kids = [],
      hint = this.missingWords();
    if (hint) kids.push(el('p', { class: 'hint', role: 'status' }, hint));
    if (links.length > 1 && last > first)
      kids.push(
        el(
          'div',
          { class: 'yearline' },
          playing
            ? button('M3 3h10v10H3z', 'Stop', () => this.stop(true))
            : button('M4 2l10 6-10 6z', 'Play the years', () => this.play()),
          (this.clock = el('output', { 'aria-live': 'off' }, year == null ? `${first} to ${last}` : String(Math.floor(year)))),
        ),
      );
    if (App.year != null && !playing)
      kids.push(
        el(
          'p',
          { class: 'small' },
          `This is the family as it was in ${App.year}. `,
          el(
            'button',
            {
              type: 'button',
              class: 'linkish',
              onclick: () => {
                Tree.setYear(null);
                this.drawCard();
                this.paint();
              },
            },
            'Show every year',
          ),
        ),
      );
    const more = [];
    if (links.length)
      more.push(
        el(
          'p',
          {},
          'Each line runs from where a parent was born to where their child was born, and gets wider on the way.' +
            (links.some(l => l.leap) ? ' Where a birthplace in between is not known, it goes on to the next one that is.' : ''),
        ),
        this.sides(),
        this.longest(),
      );
    if (lost.length && !this.waiting)
      more.push(
        el(
          'details',
          { class: 'lost' },
          el('summary', {}, `${count(lost.length, 'place')} not found`),
          el(
            'p',
            { class: 'small' },
            Towns.missing
              ? 'The list of towns is not in the same folder as this page, so these could not be looked up.'
              : 'Try adding a county or a country to these.',
          ),
          el(
            'ul',
            { tabindex: '0', 'aria-label': 'Places not found' },
            lost
              .slice(0, 200)
              .map(l => el('li', {}, el('span', {}, l.name), el('small', {}, count(peopleIn(l.items), 'person', 'people')))),
            lost.length > 200 ? el('li', {}, `and ${lost.length - 200} more`) : null,
          ),
        ),
      );
    if (more.length) kids.push(el('details', { class: 'about', open }, el('summary', {}, 'About this map'), more));
    this.card.replaceChildren(...kids);
    this.card.hidden = !kids.length;
    this.cover();
  },
  /** The parts of the map that sit under buttons and cards, where a name would be wasted. */
  cover() {
    const under = [...document.querySelectorAll('.nameplate, .top-right')].reduce(
      (m, n) => Math.max(m, n.getBoundingClientRect().bottom),
      0,
    );
    this.card.style.top = under + 12 + 'px';
    this.coverFor = App.sel;
    this.covered = [
      this.card,
      $('.credit', this.view),
      ...document.querySelectorAll('.nameplate, .top-right, .tabs, .tools, #panel'),
    ]
      .map(n => n.getBoundingClientRect())
      .filter(r => r.width)
      .map(r => [r.left - 4, r.top - 4, r.right + 4, r.bottom + 4]);
  },
  missingWords() {
    const { found, lost, links } = this.index;
    if (this.waiting) return found.length ? null : 'Looking up the places…';
    if (!found.length)
      return lost.length
        ? Towns.missing
          ? 'The places in this family can’t be shown, because the list of towns (towns.js) is not in the same folder as this page.'
          : 'None of the places written here could be found on the map.'
        : 'No places yet. Add where people were born and they will appear here.';
    if (found.length === 1)
      return `Only one place is known so far, ${found[0].name}. Add another birthplace to see how the family moved.`;
    if (links.length) return null;
    const births = found.map(p => [p.name, p.items.filter(i => i.what === 'Born').length]).filter(b => b[1]);
    return births.length === 1 && births[0][1] > 1
      ? `Everybody placed so far was born in ${births[0][0]}.`
      : 'Add where a parent and their child were born, and a line will join the two.';
  },
  sides() {
    const seen = new Set(this.index.links.map(l => l.line)),
      rows = [0, 1, 2, 3]
        .filter(l => seen.has(l))
        .map(l => el('li', { style: lineStyle(l) }, el('i', {}), sideName(App.ix, App.data.rootId, l)));
    return rows.length ? el('ul', { class: 'sides' }, rows) : null;
  },
  longest() {
    let best = null,
      far = 0;
    const own = this.index.links.some(l => l.g != null && !l.leap);
    for (const l of this.index.links)
      if (!l.leap && !l.a.about && !l.b.about && (!own || l.g != null)) {
        const d = milesApart(l.a, l.b);
        if (d > far) {
          far = d;
          best = l;
        }
      }
    if (!best || far < 5) return null;
    const p = App.ix.get(best.parent),
      c = App.ix.get(best.child),
      miles = far >= 1000 ? Math.round(far / 100) * 100 : far >= 100 ? Math.round(far / 10) * 10 : Math.round(far);
    const who = q => el('button', { type: 'button', class: 'linkish', onclick: () => openSel('person:' + q.id) }, birthName(q));
    return el(
      'p',
      {},
      'Longest move: about ',
      el('b', {}, `${miles.toLocaleString('en-GB')} miles`),
      '. ',
      who(p),
      ` was born in ${best.a.name}, and ${{ F: 'daughter', M: 'son' }[c.sex] || 'child'} `,
      who(c),
      ` in ${best.b.name}.`,
    );
  },

  /* ---- playing the years ---- */
  play() {
    const { links, last } = this.index,
      from = links.reduce((m, l) => Math.min(m, l.y ?? m), last) - 4,
      ms = clamp((last - from) * 45, 6000, 14000),
      began = performance.now(),
      step = REDUCED.matches ? 25 : 0;
    this.stop();
    this.year = from;
    this.pace = ((last - from) / ms) * 900;
    this.drawCard();
    $('button', this.card)?.focus({ preventScroll: true });
    this.zoom.glide(this.home(), 500);
    const tick = now => {
      const y = from + (last + this.pace - from) * Math.min(1, (now - began) / ms);
      if (now - began >= ms || App.view !== 'places') return this.stop(true);
      this.year = step ? Math.floor(y / step) * step : y;
      this.clock.textContent = Math.floor(Math.min(y, last));
      this.paint();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  },
  stop(redraw) {
    cancelAnimationFrame(this.raf);
    if (this.year == null) return;
    this.year = null;
    if (redraw) {
      const held = this.card.contains(document.activeElement);
      this.drawCard();
      this.paint();
      if (held) $('button', this.card)?.focus({ preventScroll: true });
    }
  },

  /* ---- drawing at the present zoom ---- */
  moved() {
    const { k, x, y } = this.zoom.t;
    if (!this.index) return;
    this.world.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${k})`);
    this.states.style.display = k * MAP.unit < 13 ? 'none' : '';
    const d = this.drawn; // while dragging, slide what is there and redraw when it has gone far or come to rest
    if (d && d.k === k && Math.abs(d.x - x) + Math.abs(d.y - y) < 260 && this.year == null && (d.x !== x || d.y !== y)) {
      this.over.setAttribute('transform', `translate(${(x - d.x).toFixed(1)} ${(y - d.y).toFixed(1)})`);
      clearTimeout(this.rest);
      this.rest = setTimeout(() => this.paint(), 140);
      return;
    }
    this.paint();
  },
  paint() {
    if (!this.index) return;
    clearTimeout(this.rest);
    if (this.coverFor !== App.sel) this.cover();
    const { k, x, y } = (this.drawn = { ...this.zoom.t }),
      W = this.stage.clientWidth,
      H = this.stage.clientHeight,
      year = this.year ?? App.year,
      now = year == null ? Infinity : year;
    const on = ([a, b], m = 280) => a > -m && a < W + m && b > -m && b < H + m,
      taken = [],
      hits = r => taken.some(t => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1]);
    const free = r => !hits(r) && taken.push(r),
      spots = [],
      groups = [],
      where = new Map(),
      then = i => (i.y == null ? now === Infinity : i.y <= now);
    for (const p of this.index.found) {
      const items = now === Infinity ? p.items : p.items.filter(then);
      if (!items.length) continue;
      p.xy ||= toMap(p.lat, p.lon);
      spots.push({ p, items, q: [p.xy[0] * k + x, p.xy[1] * k + y] });
    }
    spots.sort((a, b) => (a.p.about ? 1 : 0) - (b.p.about ? 1 : 0) || b.items.length - a.items.length);
    for (const s of spots) {
      let g = groups.find(o => Math.abs(o.q[0] - s.q[0]) < 38 && Math.hypot(o.q[0] - s.q[0], o.q[1] - s.q[1]) < 38);
      if (!g) groups.push((g = { q: s.q, all: [] }));
      g.all.push(s);
      where.set(s.p, g);
    }
    const lines = this.lines(where, now, on),
      pins = [],
      home = this.index.home && where.get(this.index.home);
    for (const g of groups) {
      g.people = peopleIn(g.all.flatMap(s => s.items));
      g.r = 11 + Math.min(11, Math.sqrt(g.people) * 1.5);
      taken.push([g.q[0] - g.r - 2, g.q[1] - g.r - 2, g.q[0] + g.r + 2, g.q[1] + g.r + 2]);
    }
    const named = new Set();
    taken.push(...this.covered);
    for (const g of groups) {
      if (!on(g.q)) continue;
      const {
          q: [a, b],
          r,
          all,
          people,
        } = g,
        inside = n => a < 0 || a > W || (n[0] > 6 && n[2] < W - 6),
        top = all[0].p,
        name = all.length > 1 ? `${top.name} and ${all.length - 1} more` : top.about ? `Somewhere in ${top.name}` : top.name,
        key = all.length > 1 ? 'zoom:' + all.map(s => s.p.key).join('|') : 'place:' + top.key;
      for (const s of all) named.add(s.p.name);
      const w = widthOf(name, UI_FONT) * 14 + 6,
        spot = [
          [0, r + 17, 'middle', -w / 2],
          [r + 6, 5, 'start', 0],
          [-r - 6, 5, 'end', -w],
          [0, -r - 8, 'middle', -w / 2],
        ].find(([dx, dy, , left]) => {
          const n = [a + dx + left, b + dy - 14, a + dx + left + w, b + dy + 5];
          return inside(n) && free(n);
        });
      pins.push(
        sv(
          'g',
          {
            class:
              'pin' +
              (App.sel === key || all.some(s => App.sel === 'place:' + s.p.key) ? ' on' : '') +
              (top.about ? ' about' : '') +
              (g === home ? ' heart' : ''),
            'data-key': key,
            role: 'button',
            tabindex: '0',
            'aria-label': `${name}, ${count(people, 'person', 'people')}`,
            transform: `translate(${a.toFixed(1)} ${b.toFixed(1)})`,
          },
          sv('circle', { class: 'reach', r: Math.max(20, r) }),
          g === home ? sv('circle', { class: 'ring', r: r + 4.5 }) : null,
          sv('circle', { class: 'dot', r }),
          sv('text', { class: 'n', y: 4.5 }, people),
          spot ? sv('text', { class: 'l', x: spot[0], y: spot[1], 'text-anchor': spot[2] }, name) : null,
        ),
      );
    }
    const focus = document.activeElement?.closest?.('.pin')?.dataset.key;
    this.over.removeAttribute('transform');
    this.over.replaceChildren(
      sv('g', { class: 'moves' }, lines),
      sv('g', { class: 'names', 'aria-hidden': 'true' }, this.labels(k, x, y, on, free, named)),
      ...pins,
    );
    if (focus) this.over.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  },
  lines(where, now, on) {
    const joined = new Map();
    for (const l of this.index.links) {
      if (l.y == null ? now !== Infinity : l.y > now) continue;
      const a = where.get(l.a),
        b = where.get(l.b);
      if (!a || !b || a === b) continue;
      const own = l.g != null,
        id = [Math.round(a.q[0] * 8), Math.round(a.q[1] * 8), Math.round(b.q[0] * 8), Math.round(b.q[1] * 8), l.line, own].join(),
        was = joined.get(id);
      if (was) {
        was.n++;
        was.g = Math.min(was.g, l.g ?? 9);
        was.y = Math.min(was.y, l.y ?? was.y);
      } else joined.set(id, { a, b, n: 1, g: l.g ?? 9, own, line: l.line, y: l.y ?? -Infinity, link: l });
    }
    const all = [...joined.values()].filter(l => on(l.a.q, 1500) || on(l.b.q, 1500));
    if (all.length > 700) all.sort((p, q) => q.own - p.own || q.n - p.n).length = 700;
    all.sort((p, q) => p.own - q.own || q.g - p.g);
    const crowd = all.length > 160 ? 0.55 : 1;
    return all.map(l => {
      // nearer generations are stronger; aunts, uncles and cousins stay in the background
      const strength = l.own ? Math.max(0.42, 1 - l.g * 0.09) : 0.34 * crowd,
        broad = (l.own ? 4.6 : 2.2) + Math.min(3.5, Math.log2(l.n) * 1.1),
        part = this.year != null && !REDUCED.matches ? clamp((now - l.y) / (this.pace || 1), 0.02, 1) : 1;
      return sv(
        'path',
        {
          d: moveShape(l.a.q, l.b.q, broad, 1 - (1 - part) ** 2, 1 + ((l.line ?? 1.5) - 1.5) * 0.16),
          style: lineStyle(l.line),
          opacity: strength.toFixed(2),
        },
        sv(
          'title',
          {},
          `${l.link.a.name} to ${l.link.b.name}, ${l.n > 1 ? `${l.n} people` : `${birthName(App.ix.get(l.link.child))}${l.link.y ? `, ${l.link.y}` : ''}`}`,
        ),
      );
    });
  },
  labels(k, x, y, on, free, named) {
    const out = [],
      size = { sea: 13.5, land: 12, state: 11.5, town: 12.5 };
    for (const t of this.names) {
      if (k < t.from || k > t.to) continue;
      const a = t.x * k + x,
        b = t.y * k + y;
      if (!on([a, b], 200) || (t.kind === 'town' && named.has(t.name))) continue;
      const caps = t.kind === 'land',
        text = caps ? t.name.toUpperCase() : t.name,
        w = widthOf(text, UI_FONT) * size[t.kind] * (caps ? 1.09 : 1.02) + 10,
        dot = t.kind === 'town';
      if (!free(dot ? [a - 5, b - 9, a + w + 4, b + 9] : [a - w / 2, b - 9, a + w / 2, b + 9])) continue;
      if (dot) out.push(sv('circle', { cx: a.toFixed(1), cy: b.toFixed(1), r: 2 }));
      out.push(
        sv('text', { class: t.kind, x: (dot ? a + 6 : a).toFixed(1), y: (b + 4).toFixed(1), 'font-size': size[t.kind] }, text),
      );
    }
    return out;
  },
  pick(key) {
    if (!key.startsWith('zoom:')) return openSel(key);
    const keys = new Set(key.slice(5).split('|')),
      all = this.index.found.filter(p => keys.has(p.key)),
      to = this.frame(all.map(p => toMap(p.lat, p.lon)));
    // already as close as it helps to go
    if (to.k < this.zoom.t.k * 1.15) return openSel('place:' + all.sort((a, b) => b.items.length - a.items.length)[0].key);
    this.zoom.glide(to, 700);
  },
};
