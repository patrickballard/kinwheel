// The wheel, the fan and the branches layout, and the year bar that plays them.

const rad = d => (d * Math.PI) / 180;
const polar = (c, r, a) => [c.x + r * Math.sin(rad(a)), c.y - r * Math.cos(rad(a))]; // angles run clockwise from straight up
const xy = p => p.map(v => v.toFixed(2)).join(' ');

function sectorPath(c, r0, r1, a0, a1, inset) {
  const turn = r => Math.min((a1 - a0) / 2.02, (Math.asin(Math.min(1, inset / r)) * 180) / Math.PI);
  const ri = r0 + inset,
    ro = Math.max(ri + 0.2, r1 - inset),
    i0 = a0 + turn(ri),
    i1 = a1 - turn(ri),
    o0 = a0 + turn(ro),
    o1 = a1 - turn(ro);
  const outer = `M${xy(polar(c, ro, o0))}A${ro} ${ro} 0 ${o1 - o0 > 180 ? 1 : 0} 1 ${xy(polar(c, ro, o1))}`;
  return `${outer}L${xy(polar(c, ri, i1))}A${ri} ${ri} 0 ${i1 - i0 > 180 ? 1 : 0} 0 ${xy(polar(c, ri, i0))}Z`;
}
function arcPath(c, r, a0, a1, flip) {
  const [s, e] = flip ? [a1, a0] : [a0, a1];
  return `M${xy(polar(c, r, s))}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} ${flip ? 0 : 1} ${xy(polar(c, r, e))}`;
}

/** How deep each ring of the full wheel is. Rings with room for names get the space; rings too crowded to read become a thin edge. */
function ringDepths(G, reach) {
  const table = [1.32, 1.06, 0.98, 0.9, 0.88, 0.98, 1.12, 1.16];
  let depths = [];
  for (let pass = 0, unit = reach / 9; pass < 4; pass++) {
    let r = table[0];
    depths = [];
    const crowded = [];
    for (let g = 1; g <= G; g++) {
      const w = table[Math.min(g, 7)],
        arc = (2 * Math.PI * (r + w / 2) * unit) / 2 ** g,
        thin = crowded.length || arc < 9.5 || (arc < 44 && w * unit < 30);
      depths.push(thin ? null : w);
      thin ? crowded.push(g) : (r += w);
    }
    const edge = Math.min(0.44, 2.2 / (crowded.length || 1));
    depths = depths.map(w => w ?? edge);
    unit = reach / (table[0] + depths.reduce((a, b) => a + b, 0));
  }
  return { hub: table[0], depths };
}

/** Works out where every slice sits for a given space. Pure geometry. The wheel is the fan opened to a full turn. */
function fanLayout(slots, W, H, pad, portrait, full) {
  const G = slots.reduce((m, s) => Math.max(m, s.g), 1),
    sweep = full ? 360 : portrait ? 188 : 212,
    start = full ? 180 : portrait ? 90 - sweep / 2 : -sweep / 2;
  const aw = W - pad.l - pad.r,
    ah = H - pad.t - pad.b,
    rings = full ? ringDepths(G, Math.min(aw, ah) / 2) : null;
  const weight = g => (rings ? rings.depths[g - 1] : g <= 3 ? [0, 1, 1.08, 1.12][g] : g === 4 ? 0.84 : 0.62);
  const hub = rings ? rings.hub : portrait ? 0.72 : 0.82,
    edges = [hub];
  for (let g = 1; g <= G; g++) edges.push(edges[g - 1] + weight(g));
  const placed = slots.map(s => ({
    ...s,
    a0: start + s.frac * sweep,
    a1: start + (s.frac + 1 / 2 ** s.g) * sweep,
    u0: s.g ? edges[s.g - 1] : 0,
    u1: edges[s.g],
  }));
  const zero = { x: 0, y: 0 },
    box = { x0: -hub, x1: hub, y0: -hub, y1: hub };
  for (const s of placed)
    if (s.g)
      for (let i = 0; i <= 6; i++) {
        const [x, y] = polar(zero, s.u1, s.a0 + ((s.a1 - s.a0) * i) / 6);
        box.x0 = Math.min(box.x0, x);
        box.x1 = Math.max(box.x1, x);
        box.y0 = Math.min(box.y0, y);
        box.y1 = Math.max(box.y1, y);
      }
  const R = Math.max(12, Math.min(aw / (box.x1 - box.x0), ah / (box.y1 - box.y0)));
  const c = {
    x: pad.l + (aw - (box.x1 - box.x0) * R) / 2 - box.x0 * R,
    y: pad.t + (ah - (box.y1 - box.y0) * R) / 2 - box.y0 * R,
  };
  for (const s of placed) {
    s.r0 = s.u0 * R;
    s.r1 = s.u1 * R;
  }
  return {
    c,
    G,
    R,
    hub: hub * R,
    sweep,
    start,
    portrait,
    slots: placed,
    box: { x0: c.x + box.x0 * R, x1: c.x + box.x1 * R, y0: c.y + box.y0 * R, y1: c.y + box.y1 * R },
  };
}

const turnOf = a => ((a % 360) + 360) % 360;
const readsBackwards = a => turnOf(a) > 95 && turnOf(a) < 265;
/** Half a ring is too long to write along: the far end would be upside down. Keep the words in its upper part. */
function wordsRoom(s) {
  if (s.a1 - s.a0 < 120) return s;
  const onRight = turnOf((s.a0 + s.a1) / 2) < 180;
  return onRight
    ? { ...s, a0: s.a0 + 4, a1: Math.min(s.a1, s.a0 + 108) }
    : { ...s, a0: Math.max(s.a0, s.a1 - 108), a1: s.a1 - 4 };
}

/** Picks the wording, direction and size that fit a slice best. `at` is the angle the words are centred on. */
function fitLabel(slice, options, sub, biggest, fonts) {
  const s = wordsRoom(slice),
    mid = (s.r0 + s.r1) / 2,
    deep = s.r1 - s.r0,
    span = rad(s.a1 - s.a0),
    at = (s.a0 + s.a1) / 2;
  const long = span * mid,
    out = readsBackwards(at) ? -1 : 1,
    slope = Math.tan(Math.min(span / 2, 1.3));
  const endGap = Math.min(18, long * (long < 70 ? 0.1 : 0.16)),
    topGap = Math.min(12, deep * 0.22),
    rayGap = Math.min(16, deep * 0.18),
    sideGap = Math.min(4, long * 0.1);
  let best = null;
  for (const lines of options)
    for (const way of ['arc', 'ray'])
      for (const under of sub ? [sub, null] : [null]) {
        const rows = lines.map(t => ({ w: widthOf(t, fonts.main), h: 1.17 }));
        if (under) rows.push({ w: widthOf(under, UI_FONT) * 0.74, h: 1.02 });
        const tall = rows.reduce((n, r) => n + r.h, 0),
          wide = Math.max(...rows.map(r => r.w));
        let f = biggest,
          y = -tall / 2;
        if (way === 'arc') {
          f = Math.min(f, (deep - topGap) / tall);
          // each line has its own circle
          for (const r of rows) {
            const lift = -(y + r.h / 2) * out - 0.3;
            y += r.h;
            if (r.w > span * lift) f = Math.min(f, (long - endGap) / (r.w - span * lift));
          }
        } else f = Math.min(f, (deep - rayGap) / wide, (mid * slope - sideGap) / (tall / 2 + (wide / 2) * slope)); // the inner end is the narrow one
        if (f <= 0 || (under && f < 11.5)) continue;
        const score = f * (way === 'arc' ? 1.06 : 1) * (under ? (f >= 13 ? 1.62 : 1.12) : 1) * (lines.cost || 1);
        if (!best || score > best.score)
          best = { score, way, lines, sub: under, f, small: Math.max(f * 0.74, 10), at, rows, tall };
      }
  return best;
}

let labelId = 0;
const RIGHT_TO_LEFT = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
function drawLabel(c, s, fit) {
  const mid = (s.r0 + s.r1) / 2,
    a = fit.at ?? (s.a0 + s.a1) / 2,
    half = Math.min(170, (s.a1 - s.a0) / 2);
  const rows = [
    ...fit.lines.map(t => ({ t, f: fit.f, lead: fit.f * 1.17, cls: 'main' })),
    ...(fit.sub ? [{ t: fit.sub, f: fit.small, lead: fit.small * 1.38, cls: 'sub' }] : []),
  ];
  const tall = rows.reduce((n, r) => n + r.lead, 0),
    g = sv('g', { class: 'label' });
  let y = -tall / 2;
  const flip = readsBackwards(a);
  if (fit.way === 'ray')
    g.setAttribute('transform', `translate(${xy(polar(c, mid, a))}) rotate(${(turnOf(a) <= 180 ? a - 90 : a + 90).toFixed(2)})`);
  for (const r of rows) {
    const base = y + r.lead / 2 + r.f * 0.34;
    y += r.lead;
    if (fit.way === 'ray') {
      g.append(sv('text', { class: r.cls, y: base.toFixed(2), 'font-size': r.f.toFixed(2) }, r.t));
      continue;
    }
    if (RIGHT_TO_LEFT.test(r.t)) {
      // Safari writes these names back to front along a curve, so they are written straight
      const from = flip ? mid + base : mid - base,
        room = 2 * Math.sqrt(Math.max(1, (s.r1 - 3) ** 2 - (from + r.f * 0.75) ** 2)),
        f = Math.min(r.f, room / widthOf(r.t, r.cls === 'sub' ? UI_FONT : NAME_FONT)),
        place = `translate(${xy(polar(c, from, a))}) rotate(${(flip ? a + 180 : a).toFixed(2)})`;
      g.append(sv('text', { class: r.cls, 'font-size': f.toFixed(2), transform: place }, r.t));
      continue;
    }
    const id = 'arc' + labelId++;
    g.append(
      sv('path', { id, d: arcPath(c, flip ? mid + base : mid - base, a - half, a + half, flip), fill: 'none' }),
      sv('text', { class: r.cls, 'font-size': r.f.toFixed(2) }, sv('textPath', { href: '#' + id, startOffset: '50%' }, r.t)),
    );
  }
  return g;
}

const TITLES = /^(sir|lady|lord|dame|dr|rev|baron|baroness|captain|mrs?|miss)\.?$/i;
/** The ways a name can be broken over lines. Outer rings may leave out middle names. */
function nameOptions(p, g) {
  const full = birthName(p),
    words = full.split(/\s+/),
    out = [[full]];
  if (words.length > 7) return out;
  for (let i = 1; i < words.length; i++) out.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
  if (words.length > 2 && g < 6)
    for (let i = 1; i < words.length - 1; i++) {
      for (let j = i + 1; j < words.length; j++)
        out.push([words.slice(0, i), words.slice(i, j), words.slice(j)].map(w => w.join(' ')));
    }
  if (!p.shown && p.surname && words.length > 2 && g > 1) {
    const first = firstName(p);
    if (!TITLES.test(first))
      for (const o of [[`${first} ${p.surname}`], [first, p.surname]]) {
        o.cost = g < 4 ? 0.55 : 0.74;
        out.push(o);
      }
  }
  return out;
}

/** What to write where the full name can't be read yet: an initial and the surname, the surname, or last of all the first name. */
function shortNames(p) {
  const alone = w => {
    const o = [w];
    o.most = 8;
    return [o];
  }; // a first name on its own stays small
  const words = birthName(p).split(/\s+/),
    last = p.shown ? words.at(-1) : p.surname || words.at(-1),
    first = p.shown ? words[0] : p.given || '';
  if (words.length < 2) return [];
  return [
    ...(!first || TITLES.test(first.split(' ')[0]) ? [] : [[[`${first[0]}. ${last}`], [`${first[0]}.`, last]]]),
    [[last]],
    ...(first && !TITLES.test(first.split(' ')[0]) ? [alone(first.split(' ')[0])] : []),
  ];
}
/** "1756 to 1791" even when the full wording is "born about 1756, died 2 August 1791", which is too long for a slice. */
function shortYears(p) {
  const long = yearsText(p);
  if (long.length <= 16) return long || null;
  const b = parseDate(p.birth?.date),
    d = parseDate(p.death?.date),
    say = x => (x.q === 'exact' ? '' : x.q === 'between' ? 'about ' : x.q + ' ') + x.y;
  return b && d ? `${say(b)} to ${say(d)}` : long;
}

/** How much of the circle some curved words take up, in degrees. The line nearest the middle needs the most. */
function wordsTurn(fit, mid) {
  const out = readsBackwards(fit.at) ? -1 : 1;
  let y = -fit.tall / 2,
    most = 0;
  for (const r of fit.rows) {
    most = Math.max(most, (r.w * fit.f) / (mid - (y + r.h / 2 + 0.3 * out) * out * fit.f));
    y += r.h;
  }
  return (most * 180) / Math.PI;
}

/** Puts a round portrait beside the name when the name stays nearly as large as it would be alone. */
function fitWithPhoto(c, s, plain, fit) {
  const deep = s.r1 - s.r0,
    mid = (s.r0 + s.r1) / 2,
    degs = px => ((px / mid) * 180) / Math.PI,
    middle = (s.a0 + s.a1) / 2;
  const tries = [];
  if (s.a1 - s.a0 >= 120) {
    // half a ring: the words sit in the upper part and the picture under them
    const size = Math.min(deep - 9, 76),
      onRight = turnOf(middle) < 180,
      at = onRight ? s.a0 + 110 + degs(size / 2) : s.a1 - 110 - degs(size / 2);
    return size >= 16 ? { fit: plain, slot: s, r: size / 2, at: polar(c, mid, at) } : null;
  }
  for (const size of [deep - 9, (deep - 9) * 0.8]) {
    // beside the words, at the end where reading starts
    const turn = degs(size + 9),
      back = readsBackwards(middle),
      slot = back ? { ...s, a1: s.a1 - turn } : { ...s, a0: s.a0 + turn };
    const got = slot.a1 - slot.a0 > 4 && fit(slot);
    if (!got || got.way !== 'arc') continue;
    const words = wordsTurn(got, mid),
      all = degs(size + 8) + words,
      side = back ? -1 : 1;
    got.at = middle + side * (all / 2 - words / 2);
    tries.push({ fit: got, slot: s, r: size / 2, at: polar(c, mid, middle - side * (all / 2 - degs(size / 2))) });
  }
  // or at the wide end
  const size = Math.min(deep * 0.4, 2 * (s.r1 - deep * 0.2) * Math.sin(rad(s.a1 - s.a0) / 2) - 8),
    slot = { ...s, r1: s.r1 - size - 3 },
    got = fit(slot);
  if (got) tries.push({ fit: got, slot, r: size / 2, at: polar(c, s.r1 - size / 2 - 5, middle) });
  return (
    tries
      .filter(t => t.r >= 11 && t.fit.f >= Math.max(9, Math.min(s.g < 3 ? 15 : 99, plain.f * 0.78)))
      .sort((a, b) => b.fit.f * 2 + b.r - a.fit.f * 2 - a.r)[0] || null
  );
}

/** The name in the middle, broken over two lines where that leaves it narrowest. Shared with the picture and the video. */
function hubLines(p) {
  const words = birthName(p).split(/\s+/),
    wide = lines => Math.max(...lines.map(t => widthOf(t, NAME_FONT)));
  return words
    .map((_, i) => [words.slice(0, i).join(' '), words.slice(i).join(' ')].filter(Boolean))
    .slice(words.length > 1 ? 1 : 0)
    .sort((a, b) => wide(a) - wide(b))[0];
}

const PLAY_ICON = 'M8 5.500v13l11-6.500Z',
  PAUSE_ICON = 'M7.500 5.500h3v13h-3ZM13.500 5.500h3v13h-3Z',
  CROWD = 160,
  READABLE = 6.5;

const Tree = {
  box: null,
  zoom: null,
  drawn: false,
  run: null,
  timed: false,

  mount(view) {
    this.view = view;
    this.stage = el('div', { class: 'stage' });
    this.list = el('div', { class: 'branches', hidden: true });
    view.append(this.stage, this.list, this.makeBar());
    this.zoom = new Zoomer(this.stage, { min: 0.55, max: 8, limits: () => this.layout?.box, onmove: () => this.moved() });
    this.stage.addEventListener('pointermove', e => {
      const s = e.pointerType === 'mouse' && !this.zoom.points.size && !this.run && e.target.closest('.slice');
      s ? this.tip(s, e) : hideTip();
    });
    this.stage.addEventListener('pointerleave', hideTip);
    view.addEventListener('pointerdown', () => {
      if (!this.pointed) return;
      this.pointed = null;
      this.mark();
    });
    this.stage.addEventListener('click', e => {
      const s = e.target.closest('.slice');
      if (s && !(performance.now() - this.halted < 450)) openSel(s.dataset.sel);
    });
    this.stage.addEventListener('keydown', e => this.keys(e));
    this.stage.addEventListener('focusin', e => {
      const at = this.slotAt(e.target);
      if (at) this.edge(at);
    });
    new ResizeObserver(() => {
      if (App.view === 'tree' && this.drawn && this.barPlace !== this.placeBar().place) this.draw();
    }).observe($('#tools'));
  },

  /** How many generations above the middle to draw, or null for all of them. Branches starts with a few, because all of
   *  them would make a page many metres long. */
  chosenGens: deep => App.gens || (App.layout === 'branches' && deep > (isSmall() ? 3 : 4) ? (isSmall() ? 2 : 3) : null),
  slots() {
    const { ix, data } = App,
      deep = deepest(ix, data.rootId),
      small = data.people.length < 150 || !deep;
    this.maxGen = deep + (small ? 1 : 0);
    const gens = clamp(this.chosenGens(deep) || this.maxGen, 1, Math.max(1, this.maxGen));
    return ancestorSlots(ix, data.rootId, gens, small);
  },
  selOf: s => (s.id ? 'person:' + s.id : gapId(s.childId, s.slot)),
  slotAt(node) {
    const g = node?.closest?.('.slice');
    return g && this.nodes?.get(g.dataset.sel)?.find(n => n.g === g);
  },

  draw() {
    if (this.run && this.run.data !== App.data) this.stop();
    this.stage.hidden = App.layout === 'branches';
    this.list.hidden = App.layout !== 'branches';
    this.drawBar();
    App.layout === 'branches' ? this.drawBranches() : this.drawFan();
    this.mark();
  },

  /** The space the controls leave free. The top corners of a full wheel are empty, so it may rise between the buttons. */
  padding(W, H) {
    const small = isSmall(),
      low = H < 520,
      bar = this.placeBar(),
      under = $('.bottom').offsetHeight + (small ? 12 : low ? 8 : 16) + bar.takes;
    if (small && !low) return { t: 70, r: 8, b: under, l: 8 };
    const name = $('.nameplate').getBoundingClientRect(),
      right = $('.top-right').getBoundingClientRect(),
      floor = Math.max(name.bottom, right.bottom) + 6;
    if (App.layout !== 'wheel')
      return low ? { t: 12, r: 12, b: under, l: W > H * 1.6 ? 118 : 12 } : { t: 72, r: 24, b: under, l: 24 };
    const mid = low ? clamp((name.right + right.left) / 2, W * 0.35, W / 2) : W / 2,
      free = Math.min(mid - name.right, right.left - mid) - 6;
    let t = low ? 10 : 16;
    for (; t < floor; t += 3) {
      const R = (H - t - under) / 2,
        dy = t + R - floor;
      if (R * R - dy * dy <= Math.max(0, free) ** 2) break;
    }
    return { t, r: (low ? 12 : 24) + W - 2 * mid, b: under, l: low ? 12 : 24 };
  },

  drawFan() {
    const W = this.stage.clientWidth,
      H = this.stage.clientHeight;
    if (!W || !H) return;
    const { ix, data } = App,
      portrait = W < 760 && H > W * 1.1,
      slots = this.slots(),
      big = (this.big = slots.length > CROWD),
      pad = (this.pad = this.padding(W, H));
    const L = (this.layout = fanLayout(slots, W, H, pad, portrait, App.layout === 'wheel')),
      family = data.fileId + '|' + data.rootId,
      fresh = this.family !== family;
    this.family = family;
    this.timed = false;
    this.marked = [];
    this.photos = new Map((data.documents || []).filter(d => /^data:image\//.test(d.src || '')).map(d => [d.id, d]));
    const label = `Family wheel of ${possessive(birthName(ix.get(data.rootId)))} ancestors. Use the arrow keys to move between people.`;
    const svg = (this.svg = sv('svg', {
      role: 'group',
      'aria-label': label,
      class: [fresh && !this.run && 'intro', slots.length > 1500 && 'crowd'].filter(Boolean).join(' '),
    }));
    const world = (this.world = sv('g')),
      rings = Array.from({ length: L.G + 1 }, (_, g) =>
        sv('g', {
          class: 'ring',
          style: { '--at': (g / L.G).toFixed(3), 'transform-origin': `${L.c.x.toFixed(1)}px ${L.c.y.toFixed(1)}px` },
        }),
      );
    this.nodes = new Map();
    this.labels = [];
    for (const s of L.slots) {
      const sel = this.selOf(s),
        g = this.drawSlice(s, sel, big),
        at = { g, s };
      this.nodes.has(sel) ? this.nodes.get(sel).push(at) : this.nodes.set(sel, [at]);
      rings[s.g].append(g);
    }
    world.append(...rings.slice(1), rings[0]);
    if (!portrait && !big && App.layout === 'fan') this.ringNames(world);
    svg.append(
      sv(
        'defs',
        {},
        sv('clipPath', { id: 'roundPhoto', clipPathUnits: 'objectBoundingBox' }, sv('circle', { cx: '.5', cy: '.5', r: '.5' })),
      ),
      world,
    );
    this.stage.replaceChildren(svg);
    const least = this.labels.reduce((m, l) => Math.min(m, l.f), 12);
    this.zoom.max = clamp(14 / least, 8, 90);
    this.zoom.touched = false;
    this.drawn = true;
    this.zoom.set(this.home());
    if (App.year != null) this.showYear(App.year);
  },

  /** What a slice says to a screen reader. Worked out from its place in the wheel, which is quick for thousands of people. */
  sliceWords(s) {
    const { ix, data } = App,
      p = s.id && ix.get(s.id),
      root = ix.get(data.rootId);
    if (!p) return `${possessive(birthName(ix.get(s.childId)))} ${slotWord(s.slot)}. Name needed`;
    const word =
      s.g === 1 ? bySex(p, 'father', 'mother', 'parent') : greats(s.g - 2, bySex(p, 'grandfather', 'grandmother', 'grandparent'));
    const kin =
      s.g && `${possessive(firstName(root))} ${word}${s.g > 1 ? `, ${sideOf(ix, data.rootId, s.frac < 0.5 ? 0 : 1)} side` : ''}`;
    return [birthName(p), kin, yearsText(p), p.unsure && 'Not confirmed'].filter(Boolean).join('. ');
  },

  drawSlice(s, sel, big) {
    const { ix } = App,
      p = s.id && ix.get(s.id),
      c = this.layout.c;
    const g = sv('g', {
      class: 'slice' + (p ? (p.unsure ? ' unsure' : '') : ' gap') + (s.g ? '' : ' hub'),
      role: 'button',
      tabindex: s.g ? '-1' : '0',
      'aria-label': this.sliceWords(s),
      'data-sel': sel,
      style: { ...lineStyle(s.line), '--ring': Math.min(5, Math.max(0, s.g - 1)) },
    });
    if (!s.g) {
      this.drawHub(g, p);
      return g;
    }
    const long = rad(s.a1 - s.a0) * s.r0,
      gap = clamp(long * 0.05, 0.1, 1.7),
      round = p && !big ? clamp(Math.min(long, s.r1 - s.r0) * 0.06, 0, 4) : 0;
    s.gap = gap;
    if (!p && long < 40) g.classList.add('slight'); // dashes this close together only make noise
    g.append(
      sv('path', {
        class: 'plate',
        d: sectorPath(c, s.r0, s.r1, s.a0, s.a1, gap + round),
        ...(p ? { 'stroke-width': (round * 2).toFixed(2) } : {}),
      }),
    );
    const mid = (s.r0 + s.r1) / 2,
      wide = rad(s.a1 - s.a0) * mid,
      deep = s.r1 - s.r0,
      l = {
        s,
        g,
        slot: s,
        fit: undefined,
        node: null,
        f: Math.min(wide, deep) < 20 ? Math.min(wide / 1.3, deep / 9) : 7,
        most: Math.min(wide, deep) / 1.1,
        x: 0,
        y: 0,
      };
    [l.x, l.y] = polar(c, mid, (s.a0 + s.a1) / 2);
    this.labels.push(l);
    const photo = p && s.g <= 4 && p.photo && this.photos.get(p.photo);
    if (photo && this.fitOf(l)) {
      const got = fitWithPhoto(c, s, l.fit, slot => this.fitFor(s, slot));
      if (got) {
        l.fit = got.fit;
        l.slot = got.slot;
        g.append(this.portrait(photo, got.at[0], got.at[1], got.r));
      }
    }
    return g;
  },
  portrait(doc, x, y, r) {
    return sv(
      'g',
      { class: 'face' },
      sv('image', {
        href: doc.src,
        x: (x - r).toFixed(1),
        y: (y - r).toFixed(1),
        width: (r * 2).toFixed(1),
        height: (r * 2).toFixed(1),
        preserveAspectRatio: 'xMidYMin slice',
        'clip-path': 'url(#roundPhoto)',
      }),
      sv('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: r.toFixed(1) }),
    );
  },

  /** Names in one ring stay close in size, so a short name doesn't shout. */
  biggest(s) {
    return [24, 23, 21.5, 18.5, 16, 13.5, 11.5, 10][Math.min(7, s.g)] * clamp(this.layout.hub / 62, 1, 1.45);
  },
  fitFor(s, slot) {
    const { ix } = App,
      p = s.id && ix.get(s.id),
      child = s.childId && ix.get(s.childId),
      top = this.biggest(s);
    if (p) return fitLabel(slot, nameOptions(p, s.g), p.unsure ? 'not confirmed' : shortYears(p), top, { main: NAME_FONT });
    const who = possessive(firstName(child)),
      word = slotWord(s.slot);
    return fitLabel(slot, [[`${who} ${word}`], [who, word]], s.g < 4 ? 'name needed' : null, Math.min(17, top * 0.74), {
      main: UI_FONT,
    });
  },
  /** The full name, or a shorter form while the full one is still too small to read at this zoom. */
  fitOf(l, k) {
    if (l.fit === undefined) l.fit = this.fitFor(l.s, l.slot) || null;
    if (!k || l.fit?.f * k >= READABLE || !l.s.id) return l.fit;
    l.short ||= shortNames(App.ix.get(l.s.id)).map(o =>
      fitLabel(l.slot, o, null, Math.min(o[0].most || 99, this.biggest(l.s)), { main: NAME_FONT }),
    );
    return l.short.find(f => f?.f * k >= READABLE) || l.fit;
  },

  /** The middle: a name and years, with a second face that shows the year while the wheel is being played. */
  drawHub(g, p) {
    const { c, hub } = this.layout,
      r = Math.max(1, hub - 4),
      photo = p.photo && this.photos.get(p.photo),
      put = (box, rows, y) => {
        for (const [t, z, cls] of rows) {
          y += z * 1.2;
          box.append(sv('text', { class: cls, x: c.x.toFixed(1), y: (y - z * 0.3).toFixed(2), 'font-size': z.toFixed(2) }, t));
        }
      };
    const lines = hubLines(p),
      wide = Math.max(...lines.map(t => widthOf(t, NAME_FONT))),
      years = yearsText(p).replace(/^born .*, died /, 'died ');
    const face = photo ? r * 0.4 : 0,
      most = r * (photo ? 0.27 : lines.length > 1 ? 0.35 : 0.5), // one short name on its own can be bigger
      size = Math.min(most, (r * (photo ? 1.76 : 1.66)) / wide),
      low = years ? Math.min(Math.max(Math.min(size, r * 0.35) * 0.66, 10), (r * (photo ? 1.24 : 1.45)) / widthOf(years, UI_FONT)) : 0;
    const who = sv('g', { class: 'who' }),
      rows = [...lines.map(t => [t, size, 'main']), ...(years ? [[years, low, 'sub']] : [])],
      tall = rows.reduce((n, x) => n + x[1] * 1.2, 0);
    if (photo) who.append(this.portrait(photo, c.x, c.y - r * 0.5, face));
    put(who, rows, photo ? c.y - r * 0.08 : c.y - tall / 2);
    this.yearText = sv('text', {
      class: 'big',
      x: c.x.toFixed(1),
      y: (c.y + r * 0.1).toFixed(1),
      'font-size': (r * 0.66).toFixed(1),
    });
    this.aliveText = sv('text', {
      class: 'sub',
      x: c.x.toFixed(1),
      y: (c.y + r * 0.48).toFixed(1),
      'font-size': Math.max(r * 0.25, 9).toFixed(1),
    });
    g.append(
      sv('circle', { class: 'plate', cx: c.x, cy: c.y, r }),
      who,
      sv('g', { class: 'when', 'aria-hidden': 'true' }, this.yearText, this.aliveText),
    );
  },

  ringNames(world) {
    const L = this.layout;
    for (let g = 1; g <= Math.min(3, L.G); g++) {
      const any = L.slots.find(s => s.g === g),
        words = ['', 'Parents', 'Grandparents', 'Great-grandparents'][g];
      if (any.r1 - any.r0 < widthOf(words, UI_FONT) * 13 + 4) continue; // no room on a small screen
      // just outside the last slice, along its lower edge
      const end = L.start + L.sweep,
        [x, y] = polar(L.c, (any.r0 + any.r1) / 2, end),
        t = rad(end),
        off = 17;
      world.append(
        sv(
          'text',
          {
            class: 'ringname',
            'text-anchor': 'middle',
            transform: `translate(${(x + Math.cos(t) * off).toFixed(1)} ${(y + Math.sin(t) * off).toFixed(1)}) rotate(${end - 90})`,
          },
          words,
        ),
      );
    }
  },

  /** The outline used for "chosen" and for the keyboard, made only when a slice needs one. */
  edge({ g, s }) {
    if (g.querySelector('.edge')) return;
    const { c, hub } = this.layout;
    g.append(
      s.g
        ? sv('path', { class: 'edge', d: sectorPath(c, s.r0, s.r1, s.a0, s.a1, s.gap + 1) })
        : sv('circle', { class: 'edge', cx: c.x, cy: c.y, r: Math.max(1, hub - 5) }),
    );
  },

  /** The resting position: everything in view, making room for an open panel and for the welcome words. */
  home() {
    if (this.stage.clientWidth) this.placeBar();
    const b = this.layout?.box,
      W = this.stage.clientWidth,
      H = this.stage.clientHeight,
      small = isSmall(),
      panel = App.sel && !small ? 464 : 0,
      { l = 0, t = 0 } = App.room || {};
    const left = W - panel - l > 190 ? l : 0;
    if (!b || !(panel || left || t)) return { k: 1, x: 0, y: 0 };
    const x0 = left || (panel ? 18 : this.pad.l),
      x1 = W - (panel ? panel + 18 : this.pad.r),
      y0 = Math.max(this.pad.t, t, left && H >= 520 ? 70 : 0),
      y1 = H - this.pad.b;
    const k = clamp(Math.min((x1 - x0) / (b.x1 - b.x0), (y1 - y0) / (b.y1 - b.y0)), 0.2, 1);
    return { k, x: (x0 + x1) / 2 - ((b.x0 + b.x1) / 2) * k, y: (y0 + y1) / 2 - ((b.y0 + b.y1) / 2) * k };
  },
  fit(glide = true) {
    if (!this.layout) return;
    this.zoom.touched = false;
    glide ? this.zoom.glide(this.home()) : this.zoom.set(this.home());
  },

  moved() {
    if (!this.labels) return;
    const { k, x, y } = this.zoom.t;
    this.world?.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${k.toFixed(4)})`);
    const out = $('#tools output');
    if (out && App.view === 'tree') out.textContent = Math.round(k * 100) + '%';
    if (this.labels.length > CROWD) {
      clearTimeout(this.later);
      this.later = setTimeout(() => this.showLabels(), 90);
      if (this.fresh !== this.layout) this.showLabels();
    } else this.showLabels();
  },
  /** Names appear once they are big enough to read and on screen, so thousands of people stay quick. */
  showLabels() {
    this.fresh = this.layout;
    const { k, x, y } = this.zoom.t,
      W = this.stage.clientWidth,
      H = this.stage.clientHeight,
      all = this.labels.length <= CROWD;
    for (const l of this.labels) {
      let show = l.most * k >= READABLE && (l.s.r1 - l.s.r0) * k >= 15; // no stray names in the thin outer rings
      if (show && !all) {
        const m = (l.s.r1 - l.s.r0) * k + 60,
          px = l.x * k + x,
          py = l.y * k + y;
        show = px > -m && px < W + m && py > -m && py < H + m;
      }
      const fit = show && this.fitOf(l, k),
        want = fit && fit.f * k >= (l.s.id ? READABLE : 8) ? fit : null; // empty places speak up later than people
      if (want === (l.drawn || null)) continue;
      l.node?.remove();
      l.drawn = want;
      l.node = want && drawLabel(this.layout.c, l.slot, want);
      if (want) l.g.append(l.node);
    }
  },

  /** Lights up the chosen person, everywhere they appear, and the line down to the middle. */
  mark() {
    if (App.sel) this.pointed = null;
    const sel = App.sel || this.pointed,
      id = sel?.startsWith('person:') ? sel.slice(7) : sel?.startsWith('gap:') ? sel.split(':').slice(1, -1).join(':') : null;
    for (const g of this.marked || []) g.classList.remove('on', 'via');
    this.marked = [];
    const light = (key, cls) => {
      for (const at of this.nodes?.get(key) || []) {
        this.edge(at);
        at.g.classList.add(cls);
        this.marked.push(at.g);
      }
    };
    for (const x of id ? lineage(App.ix, App.data.rootId, id) || [] : []) if ('person:' + x !== sel) light('person:' + x, 'via');
    if (sel) light(sel, 'on');
    this.list.querySelectorAll('.card').forEach(c => c.classList.toggle('on', c.dataset.sel === sel));
  },
  show(sel) {
    if (isSmall()) this.pointed = sel; // the panel closes on a phone, so the outline stays on until the next touch
    if (App.layout === 'branches') {
      const card = this.list.querySelector(`[data-sel="${CSS.escape(sel)}"]`);
      if (card)
        return card.scrollIntoView({ block: 'center', inline: 'center', behavior: REDUCED.matches ? 'auto' : 'smooth' });
      App.layout = 'wheel'; // further out than the branches on screen
      drawTools();
      this.draw();
    }
    const at = this.nodes?.get(sel)?.[0];
    if (!at) return;
    const { s } = at,
      W = this.stage.clientWidth,
      H = this.stage.clientHeight,
      small = isSmall(),
      [px, py] = s.g ? polar(this.layout.c, (s.r0 + s.r1) / 2, (s.a0 + s.a1) / 2) : [this.layout.c.x, this.layout.c.y];
    const lab = this.labels.find(l => l.s === s),
      f = lab && this.fitOf(lab)?.f,
      k = clamp(f ? 26 / f : 1.6, 1.25, this.zoom.max),
      cx = small ? W / 2 : (W - 452) / 2;
    this.zoom.touched = true;
    this.zoom.glide({ k, x: cx - px * k, y: H / 2 - py * k }, 600);
  },
  tip(node, e) {
    const at = this.slotAt(node);
    if (!at) return;
    const p = at.s.id && App.ix.get(at.s.id);
    showTip(
      e.clientX,
      e.clientY,
      p ? birthName(p) : `${possessive(firstName(App.ix.get(at.s.childId)))} ${slotWord(at.s.slot)}`,
      p
        ? [relation(App.ix, App.data.rootId, p.id), yearsText(p), p.unsure && 'not confirmed'].filter(Boolean).join(', ')
        : 'Name needed. Select to add it.',
    );
  },
  keys(e) {
    const now = this.slotAt(document.activeElement);
    if (!now) return;
    const { s } = now,
      all = this.layout.slots,
      ring = all.filter(q => q.g === s.g).sort((a, b) => a.frac - b.frac),
      above = q => q.g === s.g + 1 && Math.floor(q.frac * 2 ** s.g + 1e-9) === Math.floor(s.frac * 2 ** s.g + 1e-9);
    let to = null;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      return openSel(now.g.dataset.sel);
    }
    if (!e.key.startsWith('Arrow')) return;
    if (e.key === 'ArrowUp') to = all.find(above);
    if (e.key === 'ArrowDown')
      to = all.find(q => q.g === s.g - 1 && q.frac <= s.frac + 1e-12 && q.frac + 1 / 2 ** q.g > s.frac + 1e-12);
    if (e.key === 'ArrowLeft') to = ring[ring.indexOf(s) - 1];
    if (e.key === 'ArrowRight') to = ring[ring.indexOf(s) + 1];
    e.preventDefault();
    if (to) {
      const g = this.nodes.get(this.selOf(to)).find(n => n.s === to).g;
      now.g.setAttribute('tabindex', '-1');
      g.setAttribute('tabindex', '0');
      g.focus();
    }
  },

  /* ---- the years ---- */

  /** Everyone in the wheel with the first and last year of their life, and the births and deaths in order. Worked out once. */
  lives() {
    const { ix, data } = App,
      key = data.rootId + '|' + (App.gens || '');
    if (this.lifeOf?.data === data && this.lifeOf.key === key) return this.lifeOf;
    const people = new Map(),
      slots = this.slots();
    for (const s of slots)
      if (s.id && !people.has(s.id)) {
        const known = lifeSpan(ix, ix.get(s.id)),
          from = known?.from ?? null;
        people.set(s.id, { id: s.id, g: s.g, from, to: known ? known.to : from == null ? null : from + 62, state: '' });
      }
    const root = people.get(data.rootId),
      dated = [...people.values()].filter(p => p.from != null),
      older = dated.filter(p => p !== root).map(p => p.from);
    const from = Math.min(...older),
      to = root.from ?? Math.max(...older) + 28,
      ok = older.length > 0 && to > from;
    const events = dated
      .flatMap(p => [{ y: p.from, p }, ...(p.to == null ? [] : [{ y: Math.max(p.to, p.from) + 1, p }])])
      .sort((a, b) => a.y - b.y);
    return (this.lifeOf = { data, key, people, events, span: ok ? { from, to } : null });
  },
  span() {
    return this.lives().span;
  },

  setState(p, state) {
    if (p.state === state) return;
    this.alive += (state === 'alive') - (p.state === 'alive');
    for (const { g } of this.nodes?.get('person:' + p.id) || []) {
      if (p.state) g.classList.remove(p.state);
      if (state) g.classList.add(state);
    }
    p.state = state;
  },
  /** Shows the wheel as it stood in one year. Only the slices whose birth or death was crossed are touched. */
  showYear(year) {
    const L = this.lives(),
      stateAt = p => (p.from == null || p.from > year ? 'unborn' : p.to != null && p.to < year ? 'dead' : 'alive');
    if (!this.timed) {
      this.timed = true;
      this.alive = 0;
      this.svg?.classList.remove('intro', 'landing');
      this.svg?.classList.add('timed', 'still');
      for (const p of L.people.values()) {
        p.state = '';
        this.setState(p, stateAt(p));
      }
      this.crossed = L.events.findIndex(e => e.y > year);
      if (this.crossed < 0) this.crossed = L.events.length;
      if (this.svg) {
        this.svg.getBoundingClientRect();
        requestAnimationFrame(() => this.svg.classList.remove('still'));
      }
    } else {
      const touched = new Set();
      while (this.crossed < L.events.length && L.events[this.crossed].y <= year) touched.add(L.events[this.crossed++].p);
      while (this.crossed > 0 && L.events[this.crossed - 1].y > year) touched.add(L.events[--this.crossed].p);
      for (const p of touched) this.setState(p, stateAt(p));
    }
    if (this.yearText) {
      this.writeYear(String(year));
      this.aliveText.textContent = `${this.alive} alive`;
    }
    this.sayYear(year);
  },
  /** Each figure keeps its own place, so the year doesn't shiver while it runs. */
  writeYear(text) {
    const { c, hub } = this.layout,
      step = (hub - 4) * 0.4;
    this.yearText.setAttribute('x', [...text].map((_, i) => (c.x + (i - (text.length - 1) / 2) * step).toFixed(1)).join(' '));
    this.yearText.textContent = text;
  },
  showAll(ripple) {
    if (!this.timed) return this.sayYear(null);
    this.timed = false;
    for (const p of this.lives().people.values()) this.setState(p, '');
    this.svg?.classList.remove('timed', 'still');
    if (ripple) this.svg?.classList.add('landing');
    this.sayYear(null);
  },
  tellYear(year) {
    if (App.year === year) return;
    App.year = year;
    document.dispatchEvent(new CustomEvent('kinwheel:year', { detail: year }));
  },
  /** Shows one year, or the finished wheel for null. */
  setYear(year) {
    if (this.run) this.finish(false);
    year = year == null || !Number.isFinite(+year) || !this.span() ? null : Math.round(+year);
    year == null ? this.showAll() : this.showYear(year);
    this.tellYear(year);
  },

  /** Shares the time out between the years and the births, so a crowded decade slows down and an empty century passes quickly. */
  pace() {
    const {
        people,
        span: { from, to },
      } = this.lives(),
      weight = new Map([[to, 1]]);
    for (const p of people.values())
      if (p.from != null && p.from <= to) weight.set(p.from, (weight.get(p.from) || 0) + 2 ** (-p.g / 2));
    const years = [...weight.keys()].filter(y => y >= from).sort((a, b) => a - b),
      births = [...weight.values()].reduce((a, b) => a + b, 0);
    const gaps = years.map((y, i) => (i ? (g => (g <= 12 ? g : 12 + Math.sqrt(g - 12) * 1.5))(y - years[i - 1]) : 0)),
      even = gaps.reduce((a, b) => a + b, 0) || 1;
    let at = 0;
    const knots = years.map((y, i) => ({ y, t: (at += i ? (0.55 * gaps[i]) / even + (0.45 * weight.get(y)) / births : 0) }));
    return t => {
      // how far through, 0 to 1, to a year
      const want = t * at;
      let i = 1;
      while (i < knots.length - 1 && knots[i].t < want) i++;
      const a = knots[i - 1],
        b = knots[i];
      return Math.min(to, Math.floor(a.y + (b.y - a.y) * clamp((want - a.t) / (b.t - a.t || 1), 0, 1) + 1e-6));
    };
  },

  async play({ seconds = 11 } = {}) {
    if (this.run) this.finish(false);
    if (App.view !== 'tree') {
      go('tree');
      await new Promise(r => setTimeout(r, 80));
    }
    if (App.layout === 'branches') {
      App.layout = 'wheel';
      drawTools();
      this.draw();
    }
    if (!this.span() || !this.svg) return;
    this.fit();
    hideTip();
    return new Promise(resolve => {
      const total = Math.max(2, seconds) * 1000,
        run = (this.run = {
          resolve,
          data: App.data,
          yearAt: this.pace(),
          gone: 0,
          last: null,
          paused: false,
          lead: Math.min(600, total * 0.06),
          hold: Math.min(450, total * 0.05),
          land: 1000,
        });
      run.years = total - run.lead - run.hold - run.land;
      run.halt = e => this.halt(e);
      for (const k of ['pointerdown', 'keydown', 'wheel'])
        document.addEventListener(k, run.halt, { capture: true, passive: k !== 'keydown' });
      this.showAll();
      this.showYear(this.span().from - 1);
      this.tellYear(this.span().from - 1);
      this.drawPlayButton();
      const step = now => {
        if (this.run !== run) return;
        if (App.view !== 'tree') return this.stop();
        if (run.last != null && !run.paused) run.gone += Math.min(100, now - run.last);
        run.last = now;
        run.raf = requestAnimationFrame(step);
        this.playFrame(run);
      };
      run.raf = requestAnimationFrame(step);
    });
  },
  playFrame(run) {
    let t = (run.gone - run.lead) / run.years;
    if (t < 0 || run.paused) return;
    if (REDUCED.matches) t = Math.floor(t * 12) / 12;
    if (run.gone >= run.lead + run.years + run.hold) {
      if (!run.landed) {
        run.landed = true;
        this.showAll(true);
        this.tellYear(null);
        this.drawPlayButton();
      }
      if (run.gone >= run.lead + run.years + run.hold + run.land) this.finish(true);
      return;
    }
    const year = run.yearAt(Math.min(1, t));
    if (year !== App.year) {
      this.showYear(year);
      this.tellYear(year);
    }
  },
  /** Any click, key or zoom ends the playing. The year bar's own controls look after themselves. */
  halt(e) {
    const run = this.run;
    if (!run || run.paused) return;
    if (this.bar.contains(e.target) && !(e.type === 'keydown' && e.key === 'Escape')) return;
    if (['Meta', 'Control', 'Shift', 'Alt'].includes(e.key) || e.metaKey) return; // a screen recorder's shortcut isn't aimed at the page
    if (this.stage.contains(e.target)) {
      this.halted = performance.now();
      if (e.type === 'keydown') {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    this.stop();
  },
  finish(landed) {
    const run = this.run;
    if (!run) return;
    this.run = null;
    cancelAnimationFrame(run.raf);
    for (const k of ['pointerdown', 'keydown', 'wheel']) document.removeEventListener(k, run.halt, { capture: true });
    this.svg?.classList.remove('landing');
    this.drawPlayButton();
    run.resolve(landed);
  },
  /** Straight to the finished wheel. */
  stop() {
    this.showAll();
    this.tellYear(null);
    this.finish(false);
  },

  /* ---- the year bar ---- */

  makeBar() {
    this.playButton = el('button', {
      type: 'button',
      class: 'yb-play',
      onclick: () => {
        if (!this.run || this.run.landed) return this.play();
        this.run.paused = !this.run.paused;
        this.drawPlayButton();
      },
    });
    this.slider = el('input', { type: 'range', step: '1', 'aria-label': 'Year' });
    this.slider.addEventListener('input', () => {
      const at = +this.slider.value;
      this.setYear(at >= +this.slider.max ? null : at);
    });
    this.yearOut = el('output', { class: 'yb-out' });
    this.ticks = sv('svg', { class: 'yb-ticks', viewBox: '0 0 1000 10', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    return (this.bar = el(
      'div',
      { class: 'yearbar', role: 'group', 'aria-label': 'The wheel through the years', hidden: true },
      this.playButton,
      el('div', { class: 'yb-track' }, this.ticks, this.slider),
      this.yearOut,
    ));
  },
  drawPlayButton() {
    const on = this.run && !this.run.paused && !this.run.landed;
    this.playButton.replaceChildren(
      sv('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, sv('path', { d: on ? PAUSE_ICON : PLAY_ICON })),
      el('span', {}, on ? 'Pause' : 'Play'),
    );
    this.playButton.setAttribute('aria-label', on ? 'Pause the years' : 'Play the years');
  },
  /** One small mark for each birth, in the colour of the side it belongs to. */
  drawBar() {
    const span = App.layout === 'branches' ? null : this.span();
    this.bar.hidden = !span;
    if (!span) return;
    this.slider.min = span.from;
    this.slider.max = span.to;
    const marks = ['', '', '', ''],
      line = new Map(this.slots().map(s => [s.id, s.line]));
    for (const p of this.lives().people.values())
      if (p.from != null && p.from <= span.to && line.get(p.id) != null)
        marks[line.get(p.id)] += `M${(((p.from - span.from) / (span.to - span.from)) * 1000).toFixed(1)} 0V10`;
    this.ticks.replaceChildren(...marks.map((d, i) => sv('path', { d, style: { stroke: `var(--m${i})` } })));
    this.drawPlayButton();
    this.sayYear(App.year);
  },
  sayYear(year) {
    if (!this.slider) return;
    const { min, max } = this.slider,
      at = year == null ? +max : clamp(year, +min, +max),
      text = year == null ? 'All years' : `${year}: ${this.alive ?? 0} alive`;
    this.slider.value = at;
    this.slider.style.setProperty('--done', ((at - min) / (max - min || 1)).toFixed(4));
    this.yearOut.textContent = text;
    this.slider.setAttribute('aria-valuetext', year == null ? 'All years, the finished wheel' : text);
  },
  /** Between the tabs and the tools when there's room, at the left on a phone lying down, otherwise above them both. */
  placeBar() {
    const W = innerWidth,
      H = innerHeight,
      free = W - (App.sel && !isSmall() ? 464 : 0),
      tabs = $('#tabs').getBoundingClientRect(),
      tools = $('#tools').getBoundingClientRect(),
      st = this.bar.style,
      set = o => {
        for (const k of ['left', 'right', 'bottom']) st.setProperty(k, o[k]);
      };
    const room = tools.left - tabs.right,
      level = Math.abs(tools.bottom - tabs.bottom) < 30,
      wide = Math.min(room - 28, 640);
    let place = 'above',
      takes = 54;
    if (level && room >= 270) {
      place = 'between';
      takes = 0;
      const l = tabs.right + (room - wide) / 2;
      set({
        left: l + 'px',
        right: W - Math.max(l + 250, Math.min(l + wide, free)) + 'px',
        bottom: H - Math.max(tabs.bottom, tools.bottom) + 'px',
      });
    } else if (H < 520 && W > H * 1.6) {
      place = 'side';
      takes = 0;
      set({ left: tabs.left + 'px', right: Math.max(W * 0.7, W - 255) + 'px', bottom: H - tabs.top + 8 + 'px' });
    } else {
      const side = isSmall() ? 8 : Math.max(16, (free - 620) / 2);
      set({ left: side + 'px', right: W - free + side + 'px', bottom: H - Math.min(tabs.top, tools.top) + 8 + 'px' });
    }
    this.bar.dataset.place = this.barPlace = place;
    this.bar.toggleAttribute('data-tight', this.bar.offsetWidth < 400);
    return { place, takes: this.bar.hidden ? 0 : takes };
  },

  drawBranches() {
    const { ix, data } = App,
      slots = this.slots(),
      above = new Map();
    for (const s of slots) if (s.childId) (above.get(s.childId) || above.set(s.childId, []).get(s.childId)).push(s);
    let made = 0;
    const node = (s, depth) => {
      const p = s.id && ix.get(s.id);
      made++;
      const card = el(
        'button',
        {
          type: 'button',
          class: 'card' + (p ? (p.unsure ? ' unsure' : '') : ' gap'),
          'data-sel': this.selOf(s),
          style: lineStyle(s.line),
          onclick: () => openSel(this.selOf(s)),
        },
        el('b', {}, p ? birthName(p) : `${possessive(firstName(ix.get(s.childId)))} ${slotWord(s.slot)}`),
        el(
          'span',
          {},
          p
            ? [p.unsure ? 'not confirmed' : yearsText(p), kinWord(ix, data.rootId, s.id)].filter(Boolean).join(', ') ||
                'starting person'
            : 'name needed',
        ),
      );
      const up = s.id && made < 700 ? above.get(s.id) : null;
      return el(
        'li',
        {},
        card,
        up &&
          depth < 40 &&
          el(
            'ul',
            {},
            up.map(q => node(q, depth + 1)),
          ),
      );
    };
    this.list.replaceChildren(el('ul', {}, node(slots[0], 0)));
    const drawn = [data.fileId, data.rootId, this.chosenGens(deepest(ix, data.rootId))].join('|');
    if (this.branched !== drawn) this.list.querySelector('.card').scrollIntoView({ block: 'center', inline: 'nearest' });
    this.branched = drawn;
  },
};

function showTip(x, y, title, text) {
  const t = $('#tip');
  t.replaceChildren(el('b', {}, title), text || '');
  t.hidden = false;
  t.style.left = clamp(x + 16, 8, innerWidth - t.offsetWidth - 8) + 'px';
  t.style.top = (y + 20 + t.offsetHeight > innerHeight - 8 ? y - t.offsetHeight - 12 : y + 20) + 'px';
}
const hideTip = () => {
  $('#tip').hidden = true;
};
