// Sharing: a picture or a ten second video of the wheel, with or without names. Everything is drawn here, on this device.

const Share = {
  SECONDS: 10,
  FPS: 30,
  OPEN: 0.5, // a video starts on the finished wheel for this long, because its first frame is the still other sites show
  RUN: [1, 7.3],
  BLOOM: 7.5,
  WEBM:
    'This browser can only make a WebM video. X, Instagram and WhatsApp don’t take those. ' +
    'Use Chrome, Edge or Safari, or save the picture instead.',
  SHAPES: {
    square: { w: 1080, h: 1080, label: 'Square', hint: 'For most posts' },
    wide: { w: 1600, h: 900, label: 'Wide', hint: 'For computers' },
    tall: { w: 1080, h: 1920, label: 'Tall', hint: 'For stories' },
    poster: { w: 4096, h: 4096, label: 'Poster', hint: 'For printing' },
  },
  // the page's own colours, light and dark, because the picture can be the opposite of the page
  INKS: {
    light: {
      paper: '#F1F5F7',
      sheet: '#FFFFFF',
      ghost: '#D3DDE4',
      ink: '#1B2A45',
      ink2: '#4A596F',
      text: '#1B2A45',
      fade: 0.13,
      pale: 0.7,
      b: ['#65C9A5', '#DCB04B', '#7AACEC', '#E68A74'],
      m: ['#0A7F60', '#8C610B', '#3262A9', '#B14937'],
    },
    dark: {
      paper: '#151E2D',
      sheet: '#202A3C',
      ghost: '#2C3950',
      ink: '#E6ECF2',
      ink2: '#B3BFCC',
      text: '#FFFFFF',
      fade: 0.09,
      pale: 0.62,
      b: ['#2C7F65', '#8A6A22', '#3C68A6', '#A34C3C'],
      m: ['#55B895', '#D0A548', '#7DA9E6', '#E0836F'],
      bright: ['#65C9A5', '#DCB04B', '#7AACEC', '#E68A74'],
    },
  },

  /* ---- colour, mixed the way the page's color-mix(in oklab) does it ---- */
  mixes: new Map(),
  lab(hex) {
    const [r, g, b] = [1, 3, 5]
      .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
      m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  },
  mix(from, to, amount) {
    const step = Math.round(clamp(amount, 0, 1) * 60),
      key = from + to + step;
    if (this.mixes.has(key)) return this.mixes.get(key);
    const a = this.lab(from),
      b = this.lab(to),
      [L, A, B] = a.map((v, i) => v + ((b[i] - v) * step) / 60);
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3,
      m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3,
      s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    const out = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    const css = `rgb(${out.map(v => Math.round(255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055, 0, 1))).join(' ')})`;
    this.mixes.set(key, css);
    return css;
  },

  /* ---- what the family looks like in time ---- */

  /** When each slice starts and ends. Undated people are placed from the person below them, and nobody stays alive for centuries. */
  lives(slots) {
    const { ix } = App,
      below = new Map();
    for (const s of slots) {
      const p = ix.get(s.id),
        span = lifeSpan(ix, p),
        child = below.get(s.childId),
        from = span?.from ?? (child ? child.from : NOW_YEAR - 30),
        living = mayBeLiving(ix, p);
      s.life = { from, to: living ? null : (span?.to ?? from + 62), living, known: yearOf(p.birth?.date), dated: Boolean(span) };
      if (!below.has(s.id)) below.set(s.id, s.life);
    }
  },
  /** Turns years into moments, giving more time to the years when more happens. */
  clock(slots) {
    const last = slots[0].life.from,
      first = slots.reduce((low, s) => Math.min(low, s.life.from), last - 1),
      n = last - first + 1,
      busy = new Float64Array(n),
      soft = new Float64Array(n);
    const add = (year, w) => {
      if (year >= first && year <= last) busy[year - first] += w;
    };
    for (const s of slots) {
      const w = 2 ** (-0.55 * s.g);
      add(Math.min(last, s.life.from), w);
      if (s.life.to) add(s.life.to, w * 0.4);
    }
    const reach = clamp(Math.round(n / 60), 1, 6);
    let total = 0;
    for (let i = 0; i < n; i++)
      for (let j = -reach; j <= reach; j++)
        if (busy[i + j]) {
          soft[i] += busy[i + j];
          total += busy[i + j];
        }
    const sum = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + 0.4 / n + (0.6 * soft[i]) / (total || 1);
    const at = year => sum[clamp(year - first, 0, n - 1)] / sum[n - 1],
      when = part => {
        let lo = 0,
          hi = n - 1;
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          sum[mid] / sum[n - 1] <= part ? (lo = mid) : (hi = mid - 1);
        }
        return first + lo;
      };
    // agrees with the facts line when a guess is only a few years out
    const written = slots.reduce((low, s) => (s.life.living || !s.life.known ? low : Math.min(low, s.life.known)), Infinity),
      floor = written - first <= 6 ? written : first;
    // the year stops at the start of the decade the oldest living person was born in, so nobody can work out their age
    const recent = slots.filter(s => s.life.living).map(s => s.life.from),
      quiet = recent.length ? Math.floor(recent.reduce((a, b) => Math.min(a, b)) / 10) * 10 : Infinity;
    return { first, last, floor, at, when, quiet: slots.some(s => s.life.dated) ? quiet : first }; // no dates at all, no years
  },

  /** "9 generations, 201 people, back to 1533". The year is a written one, and never a living person's. */
  facts(slots) {
    const deep = deepest(App.ix, App.data.rootId),
      all = !App.gens || App.gens >= deep, // a very big wheel can't draw everybody, but the family is still that size
      G = all ? deep : slots.reduce((n, s) => Math.max(n, s.g), 0),
      people = all ? App.data.people.length : new Set(slots.map(s => s.id)).size;
    const old = slots.reduce((low, s) => (s.life.living || !s.life.known ? low : Math.min(low, s.life.known)), Infinity);
    return [count(G + 1, 'generation'), count(people, 'person', 'people'), old < Infinity && `back to ${old}`].filter(Boolean);
  },

  /* ---- where everything goes ---- */

  /** Fits the wheel into a box. The middle is opened wider than on the page, to make room for the year. */
  place(slots, box) {
    const L = fanLayout(slots, 1000, 1000, { t: 0, r: 0, b: 0, l: 0 }, false, true),
      far = L.slots.reduce((n, s) => Math.max(n, s.r1), L.hub),
      hub = Math.max(L.hub, far * 0.215);
    const out = r => (far === L.hub ? r : hub + ((r - L.hub) * (far - hub)) / (far - L.hub)),
      b = { x0: -hub, x1: hub, y0: -hub, y1: hub },
      zero = { x: 0, y: 0 };
    for (const s of L.slots)
      if (s.g) {
        s.r0 = out(s.r0);
        s.r1 = out(s.r1);
        for (let i = 0; i <= 8; i++) {
          const [x, y] = polar(zero, s.r1, s.a0 + ((s.a1 - s.a0) * i) / 8);
          b.x0 = Math.min(b.x0, x);
          b.x1 = Math.max(b.x1, x);
          b.y0 = Math.min(b.y0, y);
          b.y1 = Math.max(b.y1, y);
        }
      }
    const k = Math.min(box.w / (b.x1 - b.x0), box.h / (b.y1 - b.y0), box.w / (hub * 3.2)),
      w = (b.x1 - b.x0) * k,
      h = (b.y1 - b.y0) * k;
    const c = { x: box.x + (box.w - w) / 2 - b.x0 * k, y: box.y + (box.h - h) / 2 - b.y0 * k };
    for (const s of L.slots) {
      s.r0 *= k;
      s.r1 *= k;
    }
    return { c, hub: hub * k, slots: L.slots, x: c.x + b.x0 * k, y: c.y + b.y0 * k, w, h };
  },
  /** Shape of the picture: a box for the wheel and a place for the name and the facts. */
  frame(slots, w, h) {
    const u = Math.min(w, h) / 1080,
      site = this.address();
    if (w > h * 1.2)
      return {
        u,
        wheel: this.place(slots, { x: w - h + 14 * u, y: 44 * u, w: h - 60 * u, h: h - 88 * u }),
        brand: { x: 78 * u, y: h / 2 - (site ? 125 : 92) * u, size: 112 * u, align: 'left', stack: 52 * u, gap: 66 * u, site },
      };
    if (h > w * 1.2) {
      const wheel = this.place(slots, { x: 40 * u, y: 0, w: w - 80 * u, h: w * 1.12 }),
        all = wheel.h + (site ? 360 : 300) * u,
        up = (h - all) / 2 - wheel.y;
      wheel.c.y += up;
      wheel.y += up;
      return {
        u,
        wheel,
        brand: { x: w / 2, y: wheel.y + wheel.h + 160 * u, size: 104 * u, align: 'center', line: 42 * u, gap: 96 * u, site },
      };
    }
    return {
      u,
      wheel: this.place(slots, { x: 40 * u, y: 40 * u, w: w - 80 * u, h: h - 188 * u }),
      brand: { x: 48 * u, y: h - 74 * u, size: 66 * u, align: 'row', line: 32 * u, right: w - 48 * u, site },
    };
  },
  /** The page's own web address, as people would type it. Empty when it was built without one. */
  address: () => ($('link[rel=canonical]')?.href || '').replace(/^https?:\/\/(www\.)?|\/$/g, ''),
  scenes: new Map(),
  scene(w, h, names) {
    if (this.sceneOf !== App.data || this.sceneGens !== App.gens) {
      this.scenes.clear();
      this.sceneOf = App.data;
      this.sceneGens = App.gens;
    }
    const key = `${w}x${h}${names ? 'n' : ''}`;
    if (this.scenes.has(key)) return this.scenes.get(key);
    const deep = deepest(App.ix, App.data.rootId),
      slots = ancestorSlots(App.ix, App.data.rootId, clamp(App.gens || deep, 1, Math.max(1, deep)), false),
      { u, wheel, brand } = this.frame(slots, w, h);
    this.lives(wheel.slots);
    const clock = this.clock(wheel.slots),
      [t0, t1] = this.RUN,
      moment = year => t0 + clock.at(year) * (t1 - t0);
    for (const s of wheel.slots) {
      s.born = s.g ? moment(Math.min(s.life.from, clock.last)) : t1;
      s.died = s.life.to != null && s.life.to <= clock.last ? moment(s.life.to) : Infinity;
      if (!s.g) continue;
      const long = rad(s.a1 - s.a0) * s.r0,
        gap = long < 3 * u ? 0 : clamp(long * 0.05, 0.1 * u, 2 * u); // gaps between hair-thin slices only shimmer
      s.round = !gap ? 0 : clamp(Math.min(long, s.r1 - s.r0) * 0.06, 0, 4 * u);
      s.inset = gap + s.round;
      s.path = new Path2D(sectorPath(wheel.c, s.r0, s.r1, s.a0, s.a1, s.inset));
      if (names) s.fit = this.fit(s, w, u);
    }
    const scene = { u, wheel, brand, clock, slots: wheel.slots, facts: this.facts(wheel.slots) };
    this.scenes.set(key, scene);
    return scene;
  },
  /** The page's own rules for fitting a name, worked out at the size the picture will be looked at. */
  fit(s, w, u) {
    const p = App.ix.get(s.id),
      print = w > 3000 ? (s.g > 5 ? 3.4 : 1.9) : 1,
      q = u / print,
      top = [0, 30, 27, 23, 20, 17][Math.min(5, s.g)] * print,
      least = print > 1 ? 11 / q : 10.5,
      full = birthName(p);
    const split = p.shown
      ? p.shown.includes(' ')
        ? [p.shown.split(' ').slice(0, -1).join(' '), p.shown.split(' ').at(-1)]
        : [p.shown]
      : [p.given, p.surname].filter(Boolean);
    const years = s.life.living ? null : p.unsure ? 'not confirmed' : yearsText(p) || null;
    const f = fitLabel({ ...s, r0: s.r0 / q, r1: s.r1 / q }, split.length > 1 ? [[full], split] : [[full]], years, top, {
      main: NAME_FONT,
    });
    return f && f.f >= least ? { ...f, f: f.f * q, small: f.small * q } : null;
  },

  /* ---- drawing ---- */

  /** Draws the wheel, the name Kinwheel and the facts. `grow` runs from 0 to 1 through the video, which opens on the finished
   *  wheel and then lets its colour drain away; `year` stops at a year; with neither it is the finished wheel. */
  draw(ctx, { w, h, year = null, names = false, dark = false, grow = null }) {
    const S = this.scene(w, h, names),
      base = this.INKS[dark ? 'dark' : 'light'],
      [t0, t1] = this.RUN;
    const ink = base.bright && !names ? { ...base, b: base.bright, fade: 0.1 } : base; // the darker colours are only there to carry white names
    const sec = grow != null ? grow * this.SECONDS : year != null ? t0 + S.clock.at(Math.round(year)) * (t1 - t0) : Infinity,
      open = grow != null ? 1 - this.ease((sec - this.OPEN) / 0.4) : 0;
    ctx.save();
    ctx.fillStyle = ink.paper;
    ctx.fillRect(0, 0, w, h);
    ctx.lineJoin = 'round';
    this.slices(ctx, S, ink, sec, open);
    if (names)
      for (const s of S.slots)
        if (s.fit && (open || sec > s.born)) this.label(ctx, S.wheel.c, s, ink, open || clamp((sec - s.born - 0.25) / 0.3, 0, 1));
    this.middle(ctx, S, ink, sec, open, names);
    this.brand(ctx, S, ink, open || clamp((sec - this.BLOOM - 0.15) / 0.5, 0, 1));
    ctx.restore();
  },
  ease: p => 1 - (1 - clamp(p, 0, 1)) ** 3,
  slices(ctx, S, ink, sec, open) {
    const { c } = S.wheel,
      sets = new Map(),
      ghosts = new Path2D(),
      still = sec === Infinity,
      unsure = [];
    const into = (colour, s, path) => {
      const key = colour + '|' + s.round.toFixed(1);
      (sets.get(key) || sets.set(key, { colour, round: s.round, path: new Path2D() }).get(key)).path.addPath(path);
    };
    for (const s of S.slots) {
      if (!s.g) continue;
      const rest = App.ix.get(s.id).unsure ? 0.66 : Math.min(5, s.g - 1) * ink.fade;
      if (open) {
        if (open < 1) ghosts.addPath(s.path);
        else if (App.ix.get(s.id).unsure) unsure.push(s);
        into(this.mix(ink.b[s.line], ink.paper, 1 - (1 - rest) * open), s, s.path);
        continue;
      }
      const grown = still ? 1 : this.ease((sec - s.born) / 0.45);
      if (grown < 1) ghosts.addPath(s.path);
      if (grown <= 0) continue;
      const bloom = still ? 1 : this.ease((sec - this.BLOOM - s.g * 0.05) / 0.55),
        gone = still ? 1 : this.ease((sec - s.died) / 0.6);
      const deep = Math.max((s.r1 - s.r0) * grown, s.inset * 2.2),
        path = grown < 1 ? new Path2D(sectorPath(c, s.r1 - deep, s.r1, s.a0, s.a1, s.inset)) : s.path;
      const from = ink.pale * gone;
      into(this.mix(ink.b[s.line], ink.paper, from + (rest - from) * bloom), s, path);
      if (bloom >= 1 && App.ix.get(s.id).unsure) unsure.push(s);
    }
    const outlines = alpha => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ink.ghost;
      ctx.lineWidth = 1.5 * S.u;
      ctx.stroke(ghosts);
      ctx.restore();
    };
    if (!open) outlines(1);
    for (const { colour, round, path } of sets.values()) {
      ctx.fillStyle = ctx.strokeStyle = colour;
      ctx.fill(path);
      if (round > 0.4) {
        ctx.lineWidth = round * 2;
        ctx.stroke(path);
      }
    }
    if (open) outlines(1 - open); // over the colour while it drains, so they don't jump in when it has gone
    ctx.lineWidth = 1.6 * S.u;
    ctx.setLineDash([5 * S.u, 5 * S.u]);
    for (const s of unsure) {
      ctx.strokeStyle = ink.m[s.line];
      ctx.stroke(s.path);
    }
    ctx.setLineDash([]);
  },

  /** A name along its slice. Canvas has no text on a curve, so letters are set one at a time; joined-up scripts are kept whole and straight. */
  label(ctx, c, s, ink, alpha) {
    if (!alpha) return; // Safari remembers words first drawn invisible as blank, and leaves them out when they should show
    const { fit } = s,
      mid = (s.r0 + s.r1) / 2,
      a = fit.at ?? (s.a0 + s.a1) / 2,
      turn = turnOf(a),
      flip = readsBackwards(a);
    const rows = [
      ...fit.lines.map(t => ({ t, f: fit.f, lead: fit.f * 1.17, font: NAME_FONT })),
      ...(fit.sub ? [{ t: fit.sub, f: fit.small, lead: fit.small * 1.38, font: UI_FONT }] : []),
    ];
    let y = -rows.reduce((n, r) => n + r.lead, 0) / 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = App.ix.get(s.id).unsure ? ink.ink : ink.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    if (fit.way === 'ray') {
      ctx.translate(...polar(c, mid, a));
      ctx.rotate(rad(turn <= 180 ? a - 90 : a + 90));
    }
    for (const r of rows) {
      const base = y + r.lead / 2 + r.f * 0.34;
      y += r.lead;
      ctx.font = this.font(r.font, r.f);
      fit.way === 'ray' ? ctx.fillText(r.t, 0, base) : this.curve(ctx, c, flip ? mid + base : mid - base, a, r, flip);
    }
    ctx.restore();
  },
  font: (font, size) => font.replace('100px', size.toFixed(2) + 'px'),
  curve(ctx, c, radius, a, r, flip) {
    const joined = /[\u0590-\u08FF\u0900-\u0EFF\u1000-\u109F\u1780-\u17FF]/.test(r.t),
      whole = widthOf(r.t, r.font) * r.f;
    let done = '';
    for (const ch of joined ? [r.t] : r.t.match(/\P{M}\p{M}*/gu) || []) {
      const from = widthOf(done, r.font),
        to = widthOf((done += ch), r.font),
        x = ((from + to) / 2) * r.f - whole / 2,
        at = a + ((((flip ? -1 : 1) * x) / radius) * 180) / Math.PI;
      if (ch === ' ') continue;
      ctx.save();
      ctx.translate(...polar(c, radius, at));
      ctx.rotate(rad(flip ? at + 180 : at));
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
  },

  /** The middle of the wheel: the year while time runs, then the mark, or the person's name. */
  middle(ctx, S, ink, sec, open, names) {
    const { c, hub } = S.wheel,
      { clock, u } = S,
      [t0, t1] = this.RUN,
      now = clock.when(clamp((sec - t0) / (t1 - t0), 0, 1)),
      still = sec === Infinity;
    const stop = clock.quiet <= clock.last ? t0 + clock.at(clock.quiet) * (t1 - t0) - 0.35 : t1 + 0.25,
      end = still || clock.quiet <= clock.first ? 1 : Math.max(open, clamp((sec - stop) / 0.5, 0, 1)), // 1 is no year at all
      r = hub - 7 * u;
    ctx.save();
    ctx.fillStyle = ink.sheet;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, 7);
    ctx.fill();
    if (end < 1) this.year(ctx, c, Math.min(Math.max(now, clock.floor), clock.quiet - 1), r, ink, clamp(1 - end * 2.2, 0, 1));
    ctx.globalAlpha = clamp(end * 2 - 1, 0, 1); // the year has gone before the name or the mark arrives, so they never overlap
    if (end > 0.5) names ? this.person(ctx, S, ink, r) : this.mark(ctx, c.x, c.y, r * (0.56 + 0.1 * this.ease(end)), ink);
    ctx.restore();
  },
  year(ctx, c, year, r, ink, alpha) {
    if (!alpha) return;
    const size = r * 0.74,
      cell = Math.max(...'0123456789'.split('').map(d => widthOf(d, NAME_FONT))) * size,
      text = String(year);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ink.ink;
    ctx.font = this.font(NAME_FONT, size);
    ctx.textAlign = 'center';
    // each figure keeps its own place, so the year doesn't jitter
    [...text].forEach((d, i) => ctx.fillText(d, c.x + (i - (text.length - 1) / 2) * cell, c.y + size * 0.35));
    ctx.restore();
  },
  person(ctx, S, ink, r) {
    const { c } = S.wheel,
      s = S.slots[0],
      p = App.ix.get(s.id),
      lines = hubLines(p),
      wide = Math.max(...lines.map(t => widthOf(t, NAME_FONT))),
      f = Math.min(r * 0.32, (r * 1.6) / wide),
      years = s.life.living ? '' : yearsText(p);
    const small = Math.min(f * 0.7, (r * 1.5) / Math.max(1, widthOf(years, UI_FONT))),
      rows = [
        ...lines.map(t => [t, f, NAME_FONT, ink.ink]),
        ...(years ? [[years, small, UI_FONT, ink.ink2]] : []),
      ];
    let y = c.y - rows.reduce((n, q) => n + q[1] * 1.24, 0) / 2;
    ctx.textAlign = 'center';
    for (const [t, z, font, colour] of rows) {
      y += z * 1.24;
      ctx.fillStyle = colour;
      ctx.font = this.font(font, z);
      ctx.fillText(t, c.x, y - z * 0.32);
    }
  },

  /** The mark: a dark middle, a quarter ring for each grandparent, and eight short pieces with two still to find. */
  mark(ctx, x, y, r, ink) {
    const c = { x, y },
      piece = (r0, r1, a0, a1, colour) => {
        ctx.fillStyle = colour;
        ctx.fill(new Path2D(sectorPath(c, r0 * r, r1 * r, a0, a1, r * 0.024)));
      };
    ctx.fillStyle = ink.ink;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.3, 0, 7);
    ctx.fill();
    for (let i = 0; i < 4; i++) piece(0.36, 0.69, 180 + i * 90, 270 + i * 90, ink.b[i]);
    for (const i of [0, 1, 3, 4, 5, 7])
      piece(0.7, 1, 180 + i * 45, 225 + i * 45, this.mix(ink.b[i >> 1], ink.paper, ink.fade < 0.1 ? 0.2 : 0.38));
  },
  brand(ctx, S, ink, alpha) {
    const { brand: b, facts, u } = S,
      font = NAME_FONT,
      r = b.size * 0.56,
      gap = b.size * 0.3,
      wide = r * 2 + gap + widthOf('Kinwheel', font) * b.size,
      x = b.align === 'center' ? b.x - wide / 2 : b.x;
    this.mark(ctx, x + r, b.y, r, ink);
    ctx.fillStyle = ink.ink;
    ctx.font = this.font(font, b.size);
    ctx.textAlign = 'left';
    ctx.fillText('Kinwheel', x + r * 2 + gap, b.y + b.size * 0.335);
    ctx.save();
    ctx.fillStyle = ink.ink2;
    const line = (text, at, y, biggest, room, faded) => {
      if (!faded) return;
      const size = Math.min(biggest, room / Math.max(1, widthOf(text, UI_FONT)));
      ctx.globalAlpha = faded;
      ctx.font = this.font(UI_FONT, size);
      ctx.fillText(text, at, y);
    };
    // the web address shows all through a video, the facts only beside the finished wheel
    if (b.stack) {
      const row = i => b.y + b.size * 0.5 + b.gap * (i + 1.35);
      if (b.site) line(b.site, x + 4 * u, row(0), b.stack * 0.8, 560 * u, 1);
      facts.forEach((t, i) => line(t, x + 4 * u, row(i + (b.site ? 1 : 0)), b.stack, Infinity, alpha));
    } else if (b.align === 'row') {
      const room = b.right - x - wide - 40 * u;
      ctx.textAlign = 'right';
      line(facts.join(', '), b.right, b.y + (b.site ? -5 * u : b.size * 0.335), b.line, room, alpha);
      if (b.site) line(b.site, b.right, b.y + 34 * u, b.line * 0.88, room, 1);
    } else {
      ctx.textAlign = 'center';
      if (b.site) line(b.site, b.x, b.y + b.gap + 10 * u, b.line * 0.95, 960 * u, 1);
      line(facts.join(', '), b.x, b.y + b.gap + (b.site ? 72 : 12.6) * u, b.line, 960 * u, alpha);
    }
    ctx.restore();
  },

  /* ---- making files ---- */
  size(kind, o) {
    const { w, h } = this.SHAPES[o.shape];
    return kind === 'video' && w > 2000 ? this.SHAPES.square : { w, h };
  },
  fileName: (w, h, type) => `kinwheel-${w}x${h}.${type}`, // never the family's name
  async picture(o) {
    const { w, h } = this.SHAPES[o.shape],
      canvas = el('canvas', { width: w, height: h });
    this.draw(canvas.getContext('2d'), { w, h, names: o.names, dark: o.dark });
    const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
    canvas.width = canvas.height = 0; // phones run out of room for big canvases
    if (!blob) throw new Error('This device ran out of room for a picture that size. Try a smaller shape.');
    return new File([blob], this.fileName(w, h, 'png'), { type: 'image/png' });
  },
  /** The best kind of video this browser can make. H.264 in an MP4 is what X, Instagram and WhatsApp accept. */
  videoType() {
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return null;
    const can = t => MediaRecorder.isTypeSupported(t),
      h264 = ['avc1.640028', 'avc1.4D0028', 'avc1.42E028', 'avc1'].map(c => 'video/mp4;codecs=' + c).find(can);
    if (h264) return h264;
    if (can('video/mp4') && !can('video/webm')) return 'video/mp4'; // older Safari, where a plain MP4 is always H.264
    return ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(can) || null;
  },
  /** Records the canvas in real time. Stops the clock while the page is hidden, because browsers stop drawing then. */
  record(canvas, o, { onprogress, signal }) {
    const type = this.videoType(),
      { w, h } = this.size('video', o),
      ctx = canvas.getContext('2d', { alpha: false }),
      frames = this.SECONDS * this.FPS,
      parts = [];
    canvas.width = w;
    canvas.height = h;
    const paint = n => this.draw(ctx, { w, h, names: o.names, dark: o.dark, grow: n / frames });
    paint(0);
    const first = canvas.captureStream(0),
      byHand = first.getVideoTracks()[0].requestFrame,
      stream = byHand ? first : canvas.captureStream(this.FPS),
      track = stream.getVideoTracks()[0];
    const tape = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5000000 });
    return new Promise((done, fail) => {
      let start = null,
        last = 0,
        raf = 0,
        away = 0;
      const hide = () => {
        if (document.hidden) {
          away = performance.now();
          if (tape.state === 'recording') tape.pause();
        } else if (away) {
          if (start != null) start += performance.now() - away;
          away = 0;
          if (tape.state === 'paused') tape.resume();
        }
      };
      const tidy = () => {
        cancelAnimationFrame(raf);
        document.removeEventListener('visibilitychange', hide);
        track.stop();
      };
      const stop = () => {
        if (tape.state !== 'inactive') tape.stop();
      };
      const step = now => {
        raf = requestAnimationFrame(step);
        if (away) return;
        start ??= now;
        const n = Math.min(frames, Math.floor(((now - start) * this.FPS) / 1000 + 0.01));
        if (n > last) {
          last = n;
          paint(n);
          if (byHand) track.requestFrame();
          onprogress(n / frames);
        }
        if (n >= frames) {
          cancelAnimationFrame(raf);
          setTimeout(stop, 80);
        }
      };
      tape.ondataavailable = e => {
        if (e.data.size) parts.push(e.data);
      };
      tape.onerror = e => {
        tidy();
        fail(e.error || new Error('stopped'));
      };
      tape.onstop = () => {
        tidy();
        if (signal.aborted) return fail(new DOMException('cancelled', 'AbortError'));
        const kind = type.startsWith('video/mp4') ? 'mp4' : 'webm';
        done(new File(parts, this.fileName(w, h, kind), { type: 'video/' + kind }));
      };
      signal.addEventListener('abort', stop, { once: true });
      document.addEventListener('visibilitychange', hide);
      tape.start();
      if (byHand) track.requestFrame();
      raf = requestAnimationFrame(step);
    });
  },

  /* ---- the dialog ---- */
  open() {
    Tree.stop();
    const o = (this.now = {
      kind: 'picture',
      names: false,
      shape: 'square',
      dark: matchMedia('(prefers-color-scheme: dark)').matches,
      playing: !REDUCED.matches,
      file: null,
      tape: null,
    });
    const d = dialog('share', close => this.build(o, close));
    d.setAttribute('aria-labelledby', 'shareTitle');
    d.addEventListener('close', () => {
      o.closed = true;
      o.tape?.abort();
      cancelAnimationFrame(o.raf);
      if (o.url) URL.revokeObjectURL(o.url);
    });
    o.fit = new ResizeObserver(() => this.preview(o));
    o.fit.observe(o.stage);
    this.refresh(o);
    if (!TOUCH) $('input:checked', d).focus();
  },
  build(o, close) {
    o.canvas = el('canvas', { role: 'img' });
    o.video = el('video', {
      controls: true,
      playsinline: true,
      loop: true,
      muted: true,
      hidden: true,
      'aria-label': 'Your finished video',
    });
    o.play = el('button', {
      type: 'button',
      class: 'btn',
      onclick: () => {
        o.playing = !o.playing;
        o.began = null;
        this.refresh(o);
        o.play.focus();
      },
    });
    o.stage = el('div', { class: 'share-stage' }, o.canvas, o.video);
    o.warn = el('p', { class: 'note share-warn', hidden: true });
    o.about = el('p', { class: 'share-about' });
    o.bar = el('progress', { max: 1, value: 0, 'aria-label': 'Making your video' });
    o.status = el('p', { class: 'share-status', role: 'status' });
    o.actions = el('div', { class: 'share-actions' });
    const change =
      (key, turn = v => v) =>
      v => {
        o[key] = turn(v);
        this.forget(o);
        this.refresh(o);
      };
    o.fields = el(
      'fieldset',
      { class: 'share-fields' },
      this.pick(
        'Make a',
        'kind',
        [
          ['picture', 'Picture'],
          ['video', 'Video'],
        ],
        'picture',
        change('kind'),
      ),
      this.pick(
        'Names',
        'names',
        [
          ['no', 'No names'],
          ['yes', 'With names'],
        ],
        'no',
        change('names', v => v === 'yes'),
      ),
      o.about,
      o.warn,
      this.pick(
        'Shape',
        'shape',
        Object.entries(this.SHAPES).map(([k, s]) => [k, s.label, s.hint]),
        'square',
        change('shape'),
      ),
      this.pick(
        'Background',
        'dark',
        [
          ['light', 'Light'],
          ['dark', 'Dark'],
        ],
        o.dark ? 'dark' : 'light',
        change('dark', v => v === 'dark'),
      ),
    );
    return [
      el(
        'header',
        { class: 'share-head' },
        el('h2', { id: 'shareTitle' }, 'Share this wheel'),
        el('button', { type: 'button', class: 'btn square quiet', 'aria-label': 'Close', onclick: close }, icon('close')),
      ),
      o.stage,
      el('div', { class: 'share-side' }, o.fields, el('div', { class: 'share-foot' }, o.bar, o.status, o.actions)),
    ];
  },
  pick(legend, name, options, chosen, use) {
    return el(
      'fieldset',
      { class: 'share-pick', 'data-name': name },
      el('legend', {}, legend),
      el(
        'div',
        { class: 'share-options' },
        options.map(([value, label, hint]) =>
          el(
            'label',
            { 'data-value': value },
            el('input', { type: 'radio', name: 'share-' + name, value, checked: value === chosen, onchange: () => use(value) }),
            el(
              'span',
              {},
              hint ? el('i', { 'aria-hidden': 'true' }) : null,
              el('b', {}, label),
              hint ? el('small', {}, hint) : null,
            ),
          ),
        ),
      ),
    );
  },
  forget(o) {
    o.file = null;
    o.status.textContent = '';
    if (o.url) {
      URL.revokeObjectURL(o.url);
      o.url = null;
      o.video.removeAttribute('src');
      o.video.load();
    }
  },
  /** Brings the words, buttons and preview into line with the choices. */
  refresh(o) {
    const video = o.kind === 'video',
      type = this.videoType(),
      busy = Boolean(o.tape),
      poster = $('[data-value=poster]', o.fields);
    $('input', poster).disabled = video;
    $('small', poster).textContent = video ? 'Pictures only' : this.SHAPES.poster.hint;
    if (video && o.shape === 'poster') {
      o.shape = 'square';
      $('input[value=square]', o.fields).checked = true;
    }
    const { w, h } = this.size(o.kind, o),
      slots = this.scene(w, h, o.names).slots,
      living = new Set(slots.map(s => s.id).filter(id => mayBeLiving(App.ix, App.ix.get(id)))).size;
    o.about.textContent = o.names
      ? 'Shows names, and dates for people who have died.'
      : 'Only the shape of the family. No names, places or dates of living people.';
    o.warn.hidden = !o.names || !living;
    const who = living === 1 ? 'One person' : living.toLocaleString('en-GB') + ' people';
    o.warn.textContent = `${who} in this wheel may still be living. Ask them before you post their name.`;
    o.fields.disabled = busy;
    o.bar.hidden = !busy;
    o.video.hidden = !o.url;
    o.canvas.hidden = Boolean(o.url);
    o.play.textContent = o.playing ? 'Pause' : 'Play';
    o.canvas.setAttribute(
      'aria-label',
      `Preview: the family wheel, ${o.names ? 'with names' : 'with no names'}. ${this.facts(slots).join(', ')}.`,
    );
    o.actions.replaceChildren(...this.buttons(o, video, type, busy));
    if (!o.status.textContent && slots.length < 2) o.status.textContent = 'Add some parents first, and the wheel will fill up.';
    if (!o.status.textContent && video && !type)
      o.status.textContent = 'This browser can’t make videos. You can save the picture instead.';
    if (!o.status.textContent && video && type?.includes('webm')) o.status.textContent = this.WEBM;
    this.preview(o);
  },
  buttons(o, video, type, busy) {
    const b = (label, name, run, solid) =>
      el('button', { type: 'button', class: 'btn' + (solid ? ' solid' : ''), onclick: run }, name && icon(name), label);
    if (busy) return [b('Cancel', 'close', () => o.tape.abort())];
    const phone = TOUCH && navigator.canShare,
      send = o.file && phone && navigator.canShare({ files: [o.file] });
    if (video && !o.file) {
      const good = type && !type.includes('webm'),
        make = b(`Make the video (${this.SECONDS} seconds)`, null, () => this.make(o), good); // recorded as it plays
      return [
        type && make,
        !good && b('Switch to the picture', 'photo', () => $('input[value=picture]', o.fields).click(), true),
        o.play,
      ].filter(Boolean);
    }
    const save = b(video ? 'Save the video' : 'Save', 'down', () => this.save(o), !(phone && (send || !video)));
    if (video) return [send && b('Share…', 'out', () => this.send(o), true), save].filter(Boolean);
    return [
      phone && b('Share…', 'out', () => this.send(o), true),
      save,
      window.ClipboardItem && navigator.clipboard?.write && b('Copy picture', 'copy', () => this.copy(o)),
    ].filter(Boolean);
  },

  preview(o) {
    cancelAnimationFrame(o.raf);
    if (o.tape || o.closed) return;
    const { w, h } = this.size(o.kind, o),
      room = o.stage.getBoundingClientRect(),
      k = Math.min((room.width - 24) / w, (room.height - 24) / h),
      dots = Math.min(1, k * Math.min(2, devicePixelRatio || 1));
    if (k <= 0) return;
    for (const n of [o.canvas, o.video]) {
      n.style.width = w * k + 'px';
      n.style.height = h * k + 'px';
    }
    o.canvas.width = Math.round(w * dots);
    o.canvas.height = Math.round(h * dots);
    const ctx = o.canvas.getContext('2d'),
      paint = grow => {
        ctx.setTransform(o.canvas.width / w, 0, 0, o.canvas.height / h, 0, 0);
        this.draw(ctx, { w, h, names: o.names, dark: o.dark, grow });
      };
    if (o.kind === 'picture' || !o.playing) return paint(null);
    const step = now => {
      o.raf = requestAnimationFrame(step);
      o.began ??= now;
      paint((((now - o.began) / 1000) % (this.SECONDS + 0.5)) / this.SECONDS);
    };
    o.raf = requestAnimationFrame(step);
  },

  async make(o) {
    const tape = (o.tape = new AbortController());
    o.status.textContent = '';
    cancelAnimationFrame(o.raf);
    this.refresh(o);
    $('button', o.actions)?.focus();
    let told = 0;
    const onprogress = p => {
      o.bar.value = p;
      const left = Math.ceil((1 - p) * this.SECONDS);
      if (left !== told) {
        told = left;
        o.status.textContent = left ? `Making your video. ${count(left, 'second')} left. Keep this page open.` : 'Finishing.';
      }
    };
    try {
      await document.fonts.ready;
      onprogress(0);
      o.file = await this.record(o.canvas, o, { onprogress, signal: tape.signal });
    } catch (e) {
      o.failed =
        e.name === 'AbortError' ? 'Cancelled.' : 'The video didn’t work in this browser. You can save the picture instead.';
    }
    o.tape = null;
    if (o.closed) return;
    o.status.textContent = o.file ? `Your video is ready. ${(o.file.size / 1048576).toFixed(1)} MB.` : o.failed;
    if (o.file) {
      o.url = URL.createObjectURL(o.file);
      o.video.src = o.url;
      if (!REDUCED.matches) o.video.play().catch(() => {});
    }
    o.began = null;
    this.refresh(o);
    $('button', o.actions)?.focus();
  },
  async ready(o) {
    if (!o.file) {
      const want = JSON.stringify([o.names, o.shape, o.dark]),
        file = await this.picture(o);
      if (want === JSON.stringify([o.names, o.shape, o.dark])) o.file = file;
      return file;
    }
    return o.file;
  },
  async save(o) {
    try {
      const f = await this.ready(o);
      download(f.name, f, f.type);
      o.status.textContent = `Saved to your downloads as ${f.name}.`;
    } catch (e) {
      o.status.textContent = e.message;
    }
  },
  async copy(o) {
    // the promise goes in unfinished, which Safari insists on
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': this.ready(o) })]);
      o.status.textContent = 'Copied. Paste it into your post or message.';
    } catch {
      o.status.textContent = 'This browser didn’t allow the copy. Use Save instead.';
    }
  },
  async send(o) {
    try {
      const f = await this.ready(o),
        pack = { files: [f] };
      if (!navigator.canShare(pack)) {
        o.status.textContent = 'This phone can’t share it from here. Use Save instead.';
        return;
      }
      await navigator.share(pack);
    } catch (e) {
      if (e.name !== 'AbortError')
        o.status.textContent =
          e.name === 'NotAllowedError' ? 'Ready now. Press Share… again.' : 'Sharing didn’t work. Use Save instead.';
    }
  },
};
