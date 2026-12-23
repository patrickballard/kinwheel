// node tools/make-towns.mjs <folder of downloads> : packs towns.js from GeoNames (geonames.org, CC BY 4.0).
// The folder needs cities500.txt, GB.txt, IE.txt, admin1CodesASCII.txt, admin2Codes.txt, countryInfo.txt and alt/<country>.txt
// (from download.geonames.org/export/dump and .../alternatenames), and ne_50m_admin_0_countries.geojson for the middle of each country.
//
// The packed text is a list of lines that each start with ~ and hold fields split by } :
//   ~C}GB}United Kingdom}lat,lon            a country and its middle
//   ~R}England}ENG}box}towns                a region, the box its towns stand in, then the towns
//   (a box is south, west, height and width in twentieths of a degree, two characters each, from 90 south and 180 west)
//   ~S}Nottinghamshire}}box}towns           a county inside the region above
// A town is one size mark (SIZES), three characters for the spot inside the box (BASE), then its names split by | .
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const from = process.argv[2];
if (!from) throw new Error('Give the folder that holds the downloads.');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  rows = f =>
    fs
      .readFileSync(path.join(from, f), 'utf8')
      .split('\n')
      .filter(l => l && l[0] !== '#')
      .map(l => l.split('\t'));
const SIZES = '0123456789:;=>?@[]',
  BASE = Array.from({ length: 91 }, (_, i) => String.fromCharCode(35 + i))
    .filter(c => !'\\<}'.includes(c))
    .join(''),
  SIDE = Math.floor(Math.sqrt(BASE.length ** 3));
const fold = s =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ł/g, 'l')
    .replace(/đ|ð/g, 'd')
    .replace(/[^a-z]/g, '');
const tidy = s =>
  s
    .replace(/[’ʻ‘`]/g, "'")
    .replace(/\s*\(.*\)/, '')
    .replace(/[|}~"\\<\d:;=>?@[\]]/g, '')
    .trim();
const latin = s => /^[\p{Script=Latin}\p{M} .'’()/-]+$/u.test(s);

const TWO_LEVELS = /^(US|GB|IE|FR|IT|ES|BE|CA)$/,
  EUROPE =
    /^(DE|FR|IT|ES|PT|CH|AT|NL|BE|LU|DK|NO|SE|FI|IS|PL|CZ|SK|HU|RO|BG|GR|HR|SI|RS|BA|ME|MK|AL|LT|LV|EE|UA|BY|RU|MD|MT|CY)$/;
const least = {
  US: 1320,
  CA: 1500,
  AU: 1800,
  NZ: 1500,
  GB: 1,
  IE: 1,
  NO: 1200,
  SE: 1700,
  DK: 1700,
  FI: 4000,
  IS: 500,
  DE: 5000,
  NL: 5000,
  BE: 9000,
  CH: 3500,
  AT: 3500,
  PL: 5000,
  CZ: 5000,
  SK: 6000,
  IT: 7500,
  FR: 6000,
  LT: 3000,
  LV: 3000,
  EE: 3000,
  HU: 9000,
  PT: 8000,
  ES: 12000,
  GR: 8000,
  HR: 6000,
  SI: 5000,
  RU: 40000,
  UA: 18000,
  RO: 15000,
  JM: 3000,
  BB: 1000,
  IL: 15000,
  LB: 10000,
  ZA: 20000,
  CN: 300000,
  IN: 200000,
};
const size = c => +c[14],
  wanted = c => {
    if (c[6] !== 'P' || /^PPL[HWQ]$/.test(c[7])) return false;
    if (c[7] === 'PPLX') return size(c) >= (c[8] === 'US' ? 20000 : /^(GB|IE)$/.test(c[8]) ? 1 : 150000);
    return size(c) >= (least[c[8]] ?? (EUROPE.test(c[8]) ? 10000 : 60000)) || c[7] === 'PPLC';
  };
/* Villages in Britain and Ireland: anywhere with a known size, a parish of the same name, or a name in another language too. */
const villages = f => {
  const all = rows(f),
    parish = new Map();
  for (const c of all)
    if (/^(ADM[345]|PRSH)$/.test(c[7])) {
      const k = fold(c[1]);
      (parish.get(k) || parish.set(k, []).get(k)).push(c);
    }
  return all.filter(
    c =>
      c[6] === 'P' &&
      !/^PPL[HWQ]$/.test(c[7]) &&
      (size(c) ||
        (parish.get(fold(c[1]))?.some(p => Math.hypot(p[4] - c[4], (p[5] - c[5]) * 0.6) < 0.05) && (c.parish = true)) ||
        c[3].split(',').some(a => a && fold(a) !== fold(c[1]))),
  );
};
const picked = new Map();
for (const c of rows('cities500.txt')) if (wanted(c)) picked.set(c[0], c);
for (const c of [...villages('GB.txt'), ...villages('IE.txt')]) picked.set(c[0], c);

/* Other names families use: English, German for the old German lands, Hungarian, Polish, Swedish and so on. */
const TONGUES = {
  PL: 'pl de en',
  CZ: 'cs de en',
  LV: 'de en',
  LT: 'lt de pl en',
  EE: 'de en',
  RO: 'ro hu de en',
  HU: 'hu de en',
  SK: 'hu de en',
  SI: 'sl de en',
  HR: 'hr de it en',
  RS: 'sr hu de en',
  RU: 'de en',
  UA: 'pl de en ru',
  BY: 'pl en ru',
  FR: 'fr de en',
  IT: 'it de en',
  BE: 'fr nl en',
  NL: 'nl en',
  CH: 'de fr it en',
  DK: 'da de en',
  FI: 'sv en',
  DE: 'en de da',
  AT: 'de en',
  GB: 'en cy',
  IE: 'en',
  SE: 'sv en',
  NO: 'no nb en',
  ES: 'es en ca eu',
  PT: 'pt en',
  GR: 'en',
  TR: 'en',
};
const other = new Map();
for (const [iso, tongues] of Object.entries(TONGUES))
  for (const [, id, lang, name, , , slang] of rows(`alt/${iso}.txt`)) {
    const t = picked.get(id);
    if (!t || !tongues.split(' ').includes(lang) || slang === '1' || !name || !latin(name) || name.length > 26) continue;
    if (size(t) < (/^(GB|IE)$/.test(iso) ? 0 : /^(PL|CZ|LT|LV|EE|SK)$/.test(iso) ? 2500 : 6000)) continue;
    const list = other.get(id) || other.set(id, []).get(id);
    if (fold(name).length > 2 && fold(name) !== fold(t[1]) && !list.some(n => fold(n) === fold(name))) list.push(name);
  }

const cleanRegion = s =>
  s
    .replace(/^(The |Sir )/, '')
    .replace(/^(Royal |Metropolitan |City and )?(Borough|County|City|District|State|Republic|Municipality) of (the )?/, '')
    .replace(/^County /, '')
    .replace(/^City and County of /, '')
    .replace(
      / (County Borough|county borough|county|City and County Council|County|Oblast'?|oblast|Voivodeship|Krai|Kray|Region|Republic|Parish|Province|Council|City)$/,
      '',
    )
    .replace(/^Provin[cz](e|ia) (of |di |dell'|de |d')?/i, '');
const FIX = {
  'Uíbh Fhailí': 'Offaly',
  'An Cabhán': 'Cavan',
  'An Longfort': 'Longford',
  Arkhangelskaya: 'Arkhangelsk',
  'Eilean Siar': 'Western Isles',
  'Baden-Wurttemberg': 'Baden-Württemberg',
};
const regionName = s => FIX[s] || cleanRegion(s),
  one = new Map(rows('admin1CodesASCII.txt').map(r => [r[0], r[1]])),
  two = new Map(rows('admin2Codes.txt').map(r => [r[0], r[1]]));
const mid = new Map(
  JSON.parse(fs.readFileSync(path.join(from, 'ne_50m_admin_0_countries.geojson'), 'utf8')).features.map(({ properties: p }) => [
    p.ISO_A2_EH,
    [p.LABEL_Y, p.LABEL_X],
  ]),
);

const tree = new Map(),
  seen = new Map();
let total = 0,
  extra = 0;
for (const c of [...picked.values()].sort((a, b) => size(b) - size(a))) {
  const name = tidy(c[1]);
  if (!name || !latin(name)) continue;
  const twin = c[8] + c[10] + fold(name),
    near = seen.get(twin) || seen.set(twin, []).get(twin);
  if (near.some(o => Math.hypot(o[4] - c[4], (o[5] - c[5]) * 0.6) < 0.06)) continue;
  near.push(c);
  const r1 = `${c[8]}.${c[10]}`,
    r2 = TWO_LEVELS.test(c[8]) && two.has(`${r1}.${c[11]}`) ? `${r1}.${c[11]}` : '';
  const land = tree.get(c[8]) || tree.set(c[8], new Map()).get(c[8]),
    reg = land.get(r1) || land.set(r1, new Map()).get(r1);
  (reg.get(r2) || reg.set(r2, []).get(r2)).push(c);
  total++;
}
const h = n => Math.round(n * 100);
function box(towns) {
  const step = n => Math.floor(n * 20 + 1e-6),
    la = towns.map(c => +c[4] + 90),
    lo = towns.map(c => +c[5] + 180),
    a = step(Math.min(...la)),
    b = step(Math.min(...lo)),
    high = step(Math.max(...la)) - a + 1,
    wide = step(Math.max(...lo)) - b + 1;
  const y0 = a / 20 - 90,
    x0 = b / 20 - 180,
    dy = high / 20,
    dx = wide / 20;
  return {
    head: [a, b, high, wide].map(n => BASE[n % BASE.length] + BASE[Math.floor(n / BASE.length)]).join(''),
    text: towns
      .map(c => {
        let n = Math.round(((c[4] - y0) / dy) * (SIDE - 1)) * SIDE + Math.round(((c[5] - x0) / dx) * (SIDE - 1));
        const spot = [0, 0, 0]
          .map(() => {
            const d = BASE[n % BASE.length];
            n = Math.floor(n / BASE.length);
            return d;
          })
          .join('');
        const names = [tidy(c[1]), ...(other.get(c[0]) || []).map(tidy).filter(Boolean).slice(0, 6)];
        extra += names.length - 1;
        return (
          SIZES[size(c) ? Math.max(0, Math.min(SIZES.length - 1, Math.floor(Math.log2(size(c))) - 6)) : c.parish ? 1 : 0] +
          spot +
          names.join('|')
        );
      })
      .join(''),
  };
}
let text = '';
for (const r of rows('countryInfo.txt')) {
  const iso = r[0],
    land = tree.get(iso),
    m =
      mid.get(iso) ||
      (land &&
        (() => {
          const c = [...[...land.values()][0].values()][0][0];
          return [+c[4], +c[5]];
        })());
  if (!m) continue;
  text += `~C}${iso}}${tidy(r[4]).replace(/^The /, '')}}${h(m[0])},${h(m[1])}`;
  for (const [k1, subs] of land || []) {
    const own = subs.get('') || [],
      b = own.length ? box(own) : { head: '', text: '' },
      code = k1.split('.')[1];
    text += `~R}${regionName(tidy(one.get(k1) || ''))}}${/^[A-Z]+$/.test(code) ? code : ''}}${b.head}}${b.text}`;
    for (const [k2, towns] of subs)
      if (k2) {
        const s = box(towns);
        text += `~S}${regionName(tidy(two.get(k2)))}}}${s.head}}${s.text}`;
      }
  }
}
if (/["\\<]/.test(text)) throw new Error('the packed text holds a character that would need escaping');
fs.writeFileSync(path.join(root, 'towns.js'), `window.KINWHEEL_TOWNS = "${text}";\n`);
console.log(
  'towns.js',
  Math.round(fs.statSync(path.join(root, 'towns.js')).size / 1000),
  'kB,',
  total,
  'places,',
  extra,
  'other names',
);
for (const iso of ['GB', 'IE', 'US', 'DE', 'FR', 'IT', 'PL'])
  console.log(iso, [...tree.get(iso).values()].flatMap(r => [...r.values()]).flat().length);
