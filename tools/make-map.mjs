// node tools/make-map.mjs <folder of downloads> : draws data/map.json from Natural Earth (public domain) and GeoNames town sizes (CC BY 4.0).
// The folder needs ne_10m_land, ne_10m_lakes, ne_10m_admin_0_boundary_lines_land, ne_10m_admin_0_boundary_lines_map_units,
// ne_50m_admin_1_states_provinces_lines, ne_50m_admin_1_states_provinces, ne_50m_admin_0_countries, ne_50m_geography_marine_polys (.geojson)
// from github.com/nvkelso/natural-earth-vector, and cities500.txt from download.geonames.org/export/dump.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const from = process.argv[2];
if (!from) throw new Error('Give the folder that holds the downloads.');
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/map.json');
const shapes = f => JSON.parse(fs.readFileSync(path.join(from, f + '.geojson'), 'utf8')).features;

/* One step on the map is a two-hundredth of a degree. src/places.js uses the same numbers. */
const UNIT = 200,
  TOP = 84,
  SOUTH = -58,
  rad = d => (d * Math.PI) / 180;
const merc = lat => (Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2)) * 180) / Math.PI,
  topY = merc(TOP);
const spot = ([lon, lat]) => [
  Math.round((lon + 180) * UNIT),
  Math.round((topY - merc(Math.max(SOUTH, Math.min(TOP, lat)))) * UNIT),
];

/* Families in the example come from Britain, and most users from Britain, Ireland, western Europe and North America, so those coasts keep more detail. */
const DETAIL = [
  [-11, 49, 2.2, 61, 10.5],
  [-6, 36, 20, 60, 2.3],
  [-85, 24, -60, 49, 2.2],
  [165, -48, 180, -34, 1.8],
  [140, -44, 155, -28, 1.6],
];
const care = ([x, y], real = 90 - (2 * Math.atan(Math.exp((-(topY - y / UNIT) * Math.PI) / 180)) * 180) / Math.PI) => {
  const lon = x / UNIT - 180;
  if (real > 66) return 0.22;
  if (real > 60 && lon < -50) return 0.35;
  return DETAIL.find(d => lon >= d[0] && real >= d[1] && lon <= d[2] && real <= d[3])?.[4] || 1;
};
const tri = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
/** Visvalingam: keep taking away the point that matters least, until every point left matters more than `least`. */
function thin(pts, least, closed) {
  const p = pts.filter((q, i) => !i || q[0] !== pts[i - 1][0] || q[1] !== pts[i - 1][1]);
  if (closed && p.length > 1 && p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1]) p.pop();
  const n = p.length;
  if (n < 4) return p;
  const L = p.map((_, i) => i - 1),
    R = p.map((_, i) => i + 1),
    w = new Float64Array(n),
    gone = new Uint8Array(n);
  if (closed) {
    L[0] = n - 1;
    R[n - 1] = 0;
  }
  const score = i => (L[i] < 0 || R[i] >= n ? Infinity : tri(p[L[i]], p[i], p[R[i]]) * care(p[i]) ** 2);
  const heap = [],
    up = i => {
      while (i) {
        const q = (i - 1) >> 1;
        if (heap[q][0] <= heap[i][0]) break;
        [heap[q], heap[i]] = [heap[i], heap[q]];
        i = q;
      }
    };
  const add = (s, i) => {
    heap.push([s, i]);
    up(heap.length - 1);
  };
  const pop = () => {
    const t = heap[0],
      e = heap.pop();
    if (heap.length) {
      heap[0] = e;
      for (let i = 0; ;) {
        let m = 2 * i + 1;
        if (m >= heap.length) break;
        if (m + 1 < heap.length && heap[m + 1][0] < heap[m][0]) m++;
        if (heap[i][0] <= heap[m][0]) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return t;
  };
  for (let i = 0; i < n; i++) add((w[i] = score(i)), i);
  let left = n;
  while (heap.length && left > (closed ? 3 : 2)) {
    const [s, i] = pop();
    if (gone[i] || s !== w[i]) continue;
    if (s >= least) break;
    gone[i] = 1;
    left--;
    const a = L[i],
      b = R[i];
    if (a >= 0) R[a] = b;
    if (b < n) L[b] = a;
    for (const j of [a, b])
      if (j >= 0 && j < n && !gone[j]) {
        w[j] = Math.max(s, score(j));
        add(w[j], j);
      }
  }
  return p.filter((_, i) => !gone[i]);
}
const size = r =>
  Math.abs(
    r.reduce((s, a, i) => {
      const b = r[(i + 1) % r.length];
      return s + a[0] * b[1] - b[0] * a[1];
    }, 0),
  ) / 2;
const num = (n, first) => (n < 0 || first ? '' : ' ') + n;
function pen(r, closed) {
  let [x, y] = r[0],
    d = `M${x}${num(y)}l`;
  r.slice(1).forEach(([a, b], i) => {
    d += num(a - x, !i) + num(b - y);
    x = a;
    y = b;
  });
  return d + (closed ? 'z' : '');
}
const polys = g => (g ? (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) : []),
  lines = g => (!g ? [] : g.type === 'LineString' ? [g.coordinates] : g.coordinates);
/** Each piece of land is its own path, so pieces off screen need not be drawn. */
const fill = (features, least, small) =>
  features
    .flatMap(f => polys(f.geometry))
    .map(rings => {
      const done = rings
        .map(r => thin(r.map(spot), least, true))
        .filter((r, i) => r.length > 2 && size(r) * care(r[0]) ** 2 > (i ? small * 4 : small));
      return done.length && done[0].length ? done.map(r => pen(r, true)).join('') : '';
    })
    .filter(Boolean);
/** Borders arrive in thousands of scraps. Join scraps that meet end to end, so they can be thinned as one line. */
function join(all) {
  const ends = new Map(),
    id = p => p.join(),
    note = l => {
      for (const p of [l[0], l.at(-1)]) (ends.get(id(p)) || ends.set(id(p), new Set()).get(id(p))).add(l);
    };
  all.forEach(note);
  const used = new Set(),
    out = [];
  for (const l of all) {
    if (used.has(l)) continue;
    used.add(l);
    let line = l;
    for (let turn = 0; turn < 2; turn++) {
      for (;;) {
        const near = ends.get(id(line.at(-1))),
          next = near.size === 2 && [...near].find(o => !used.has(o));
        if (!next) break;
        used.add(next);
        line = [...line, ...(id(next[0]) === id(line.at(-1)) ? next : [...next].reverse()).slice(1)];
      }
      line = [...line].reverse();
    }
    out.push(line);
  }
  return out;
}
const stroke = (features, least) =>
  join(
    features
      .flatMap(f => lines(f.geometry))
      .filter(l => l?.length > 1)
      .map(l => l.map(spot)),
  )
    .map(l => thin(l, least))
    .filter(l => l.length > 1)
    .map(l => pen(l))
    .join('');

const land = fill(
  shapes('ne_10m_land')
    .filter(f => f.geometry)
    .map(f => ({
      geometry: { type: 'MultiPolygon', coordinates: polys(f.geometry).filter(p => Math.max(...p[0].map(c => c[1])) > SOUTH) },
    })),
  640,
  420,
).sort((a, b) => b.length - a.length);
const lakes = fill(
  shapes('ne_10m_lakes').filter(f => f.properties.scalerank <= 2 && !/reservoir/i.test(f.properties.featurecla)),
  260,
  2600,
).join('');
const borders = stroke(shapes('ne_10m_admin_0_boundary_lines_land'), 800);
const nations = stroke(
  shapes('ne_10m_admin_0_boundary_lines_map_units').filter(f =>
    lines(f.geometry).some(l => l.some(([x, y]) => x > -9 && x < 2 && y > 50 && y < 56)),
  ),
  40,
);
const states = stroke(
  shapes('ne_50m_admin_1_states_provinces_lines').filter(f =>
    /^(USA|CAN|AUS)$/.test(f.properties.adm0_a3 || f.properties.ADM0_A3),
  ),
  200,
);

/* ---- names. "from" and "to" are screen pixels per degree, so they don't depend on the unit above ---- */
const round = n => Math.round(n * 100) / 100;
const SHORT = {
  'United States of America': 'United States',
  'Dem. Rep. Congo': 'Congo (DRC)',
  'Central African Rep.': 'Central African Republic',
  Czechia: 'Czechia',
  'Bosnia and Herz.': 'Bosnia and Herzegovina',
  'Dominican Rep.': 'Dominican Republic',
  'Eq. Guinea': 'Equatorial Guinea',
  'S. Sudan': 'South Sudan',
  'W. Sahara': 'Western Sahara',
  'Solomon Is.': 'Solomon Islands',
  'Falkland Is.': 'Falkland Islands',
};
const labels = [];
for (const { properties: p } of shapes('ne_50m_admin_0_countries').sort(
  (a, b) => a.properties.LABELRANK - b.properties.LABELRANK || b.properties.POP_EST - a.properties.POP_EST,
)) {
  if (/Antarctica/.test(p.NAME) || p.LABELRANK > 7) continue;
  const name = SHORT[p.NAME] || p.NAME,
    rank = Math.max(p.LABELRANK, p.MIN_LABEL),
    uk = name === 'United Kingdom';
  labels.push({
    name,
    lat: round(p.LABEL_Y),
    lon: round(p.LABEL_X),
    from: uk ? 7 : Math.round(rank <= 2 ? 3 : 3 * 1.62 ** (rank - 1.6)),
    to: uk ? 45 : Math.round(rank <= 2.6 ? 150 : 520),
    kind: 'land',
  });
}
for (const [name, lat, lon] of [
  ['England', 52.75, -1.25],
  ['Scotland', 56.85, -4.35],
  ['Wales', 52.35, -3.75],
  ['Northern Ireland', 54.6, -6.75],
])
  labels.push({ name, lat, lon, from: 45, to: 620, kind: 'land' });
const within = (p, r) => {
  let on = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0])
      on = !on;
  return on;
};
const middle = g => {
  // the spot furthest from any edge, on a coarse grid
  const r = polys(g)
      .map(p => p[0])
      .sort((a, b) => b.length - a.length)[0],
    xs = r.map(p => p[0]),
    ys = r.map(p => p[1]),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  let best = [0, 0],
    far = -1;
  for (let i = 1; i < 24; i++)
    for (let j = 1; j < 24; j++) {
      const p = [x0 + ((x1 - x0) * i) / 24, y0 + ((y1 - y0) * j) / 24];
      if (!within(p, r)) continue;
      let d = 1e9;
      for (const q of r) d = Math.min(d, Math.hypot((q[0] - p[0]) * 0.6, q[1] - p[1]));
      if (d > far) {
        far = d;
        best = p;
      }
    }
  return [best, far];
};
const SEAS = {
  'Irish Sea': [53.75, -4.9, 60],
  'North Sea': [56.2, 3.2, 9],
  'English Channel': [50.05, -1.9, 45],
  'Atlantic Ocean': [40, -38, 3],
  'Pacific Ocean': [5, -140, 3],
  'Indian Ocean': [-22, 78, 3],
  'Celtic Sea': [50.6, -7.8, 45],
};
for (const [name, [lat, lon, at]] of Object.entries(SEAS))
  labels.push({ name, lat, lon, from: at, to: at < 5 ? 40 : 600, kind: 'sea' });
for (const { properties: p, geometry } of shapes('ne_50m_geography_marine_polys')) {
  const raw = p.name_en || p.name || '',
    name = /^[A-Z ]+$/.test(raw) ? raw.replace(/\w+/g, w => w[0] + w.slice(1).toLowerCase()) : raw;
  if (!name || SEAS[name] || /Ocean|Atlantic|Pacific|Inner Seas|Southern/i.test(name) || p.scalerank > 5) continue;
  const [[lon, lat], wide] = middle(geometry);
  if (lat < SOUTH || lat > 78) continue;
  labels.push({
    name,
    lat: round(lat),
    lon: round(lon),
    from: Math.max(6, Math.round(Math.min(110, 46 / wide))),
    to: 700,
    kind: 'sea',
  });
}
for (const { properties: p } of shapes('ne_50m_admin_1_states_provinces'))
  if (/^(USA|CAN|AUS)$/.test(p.adm0_a3) && p.latitude)
    labels.push({
      name: p.name,
      lat: round(p.latitude),
      lon: round(p.longitude),
      from: p.adm0_a3 === 'USA' ? 24 : 16,
      to: 420,
      kind: 'state',
    });

/* Towns to steer by. Each appears at the zoom where it stands clear of every bigger one. */
const towns = fs
    .readFileSync(path.join(from, 'cities500.txt'), 'utf8')
    .split('\n')
    .map(l => l.split('\t'))
    .filter(c => (+c[14] > 40000 && c[7] !== 'PPLX' && !/^(CN|IN)$/.test(c[8])) || (+c[14] > 900000 && c[7] !== 'PPLX'))
    .map(c => ({ name: c[1], lat: +c[4], lon: +c[5], n: +c[14], at: c[8] }))
    .sort((a, b) => b.n - a.n),
  kept = [];
const HOME = /^(GB|IE|US|CA|AU|NZ|FR|DE|NL|BE|IT|PL|CZ|AT|CH|SE|NO|DK|ES)$/;
for (const t of towns) {
  const near = kept.reduce((m, k) => Math.min(m, Math.hypot((k.lon - t.lon) * 1, (k.lat - t.lat) * 1.5)), 99),
    at = Math.max(105 / near, t.n > 5e6 ? 11 : t.n > 1e6 ? 18 : t.n > 3e5 ? 34 : 60);
  if (at > (/^(GB|IE)$/.test(t.at) ? 420 : HOME.test(t.at) ? 100 : 40)) continue;
  kept.push(t);
  labels.push({ name: t.name, lat: round(t.lat), lon: round(t.lon), from: Math.round(at), to: 0, kind: 'town' });
}
const pack = kind =>
  labels
    .filter(l => l.kind === kind)
    .map(l => [l.name, l.lat, l.lon, l.from, l.to || ''].join(';'))
    .join('|');
const map = {
  credit: 'Map: Natural Earth. Places: GeoNames, CC BY 4.0',
  land,
  lakes,
  borders,
  nations,
  states,
  names: { land: pack('land'), sea: pack('sea'), state: pack('state'), town: pack('town') },
};
const text = JSON.stringify(map);
fs.writeFileSync(out, text + '\n');
console.log(
  'map.json',
  Math.round(Buffer.byteLength(text) / 1000),
  'kB',
  Object.entries(map)
    .map(([k, v]) => `${k} ${Math.round(JSON.stringify(v).length / 1000)}`)
    .join(', '),
  'towns',
  kept.length,
  'pieces',
  land.length,
);
