// node --test tests/places.test.mjs : reads places the way families write them and checks where they land.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const read = f => fs.readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8'),
  box = { module: { exports: {} } };
vm.createContext(box);
vm.runInContext(read('src/gazetteer.js'), box);
const places = box.module.exports.openTowns(read('towns.js'));
const km = (a, b) => Math.hypot(a.lat - b[0], (a.lon - b[1]) * Math.cos((b[0] * Math.PI) / 180)) * 111.2;

/* what was written ; where it is ; how many km off is still right ; "about" when only the county or country can be known ; "none" when silence is right */
const list = text =>
  text
    .trim()
    .split('\n')
    .map(l => {
      const [written, at, off, mark = ''] = l.split(' ; ').map(s => s.trim());
      return { written, at: at === 'none' ? null : at.split(',').map(Number), off: +off, about: mark === 'about' };
    });
const FIRST = list(`
Seaham, Durham, England ; 54.84,-1.34 ; 8
Cork, Co. Cork, Ireland ; 51.90,-8.47 ; 8
Boston, Suffolk, Massachusetts, USA ; 42.36,-71.06 ; 10
Boston, Lincolnshire, England ; 52.98,-0.02 ; 8
Paris, Lamar, Texas ; 33.66,-95.55 ; 8
Königsberg, Prussia ; 54.71,20.51 ; 10
Bavaria ; 48.9,11.4 ; 90 ; about
St. Mary's, Nottingham ; 52.95,-1.15 ; 8
Of Hucknall, Notts ; 53.03,-1.20 ; 8
SEAHAM DURHAM ENGLAND ; 54.84,-1.34 ; 8
Seaham, Durham, England, ; 54.84,-1.34 ; 8
Seaham,, England ; 54.84,-1.34 ; 8
Whitechapel, Middlesex, England ; 51.52,-0.06 ; 8
Bethnal Green, London, England ; 51.53,-0.05 ; 8
Whitby, Yorks ; 54.49,-0.62 ; 8
Oldham, Lancs, England ; 53.54,-2.12 ; 8
Consett, Co. Durham ; 54.85,-1.83 ; 8
Newcastle, Northumberland ; 54.97,-1.61 ; 10
Newcastle-under-Lyme, Staffs ; 53.01,-2.23 ; 8
Hull, East Riding of Yorkshire, England ; 53.74,-0.33 ; 8
Merthyr Tydfil, Glamorgan, Wales ; 51.75,-3.38 ; 8
Caerdydd, Cymru ; 51.48,-3.18 ; 8
Perth, Perthshire, Scotland ; 56.40,-3.43 ; 8
Perth, Western Australia ; -31.95,115.86 ; 15
Aberdeen, Scotland ; 57.14,-2.10 ; 8
Kirkcaldy, Fife ; 56.11,-3.16 ; 8
Stornoway, Ross and Cromarty, Scotland ; 58.21,-6.39 ; 8
Londonderry, Ireland ; 55.00,-7.32 ; 8
Belfast, Antrim, Ireland ; 54.60,-5.93 ; 8
Queenstown, County Cork, Ireland ; 51.85,-8.29 ; 8
Skibbereen, Cork ; 51.55,-9.27 ; 8
County Mayo, Ireland ; 53.9,-9.2 ; 45 ; about
Ireland ; 53.2,-8 ; 90 ; about
England ; 52.6,-1.5 ; 110 ; about
Yorkshire, England ; 53.9,-1.4 ; 60 ; about
Sussex, England ; 50.95,-0.2 ; 60 ; about
New York, New York, USA ; 40.71,-74.0 ; 15
New York New York USA ; 40.71,-74.0 ; 15
Brooklyn, Kings, New York, United States ; 40.65,-73.95 ; 12
Springfield, Sangamon Co., Ill. ; 39.80,-89.64 ; 10
Springfield, Hampden, Massachusetts ; 42.10,-72.59 ; 10
Lancaster, Lancaster County, Penna. ; 40.04,-76.31 ; 10
Lancaster, Lancashire ; 54.05,-2.80 ; 8
Richmond, Virginia ; 37.54,-77.46 ; 12
Richmond, Surrey, England ; 51.46,-0.30 ; 8
Salt Lake City, Salt Lake, Utah Territory ; 40.76,-111.89 ; 12
Kentucky, USA ; 37.6,-85 ; 150 ; about
Toronto, York, Ontario, Canada ; 43.70,-79.42 ; 15
Halifax, Nova Scotia ; 44.65,-63.57 ; 12
Halifax, Yorkshire ; 53.72,-1.86 ; 8
Hobart, Tasmania ; -42.88,147.33 ; 12
Breslau, Silesia, Prussia ; 51.10,17.03 ; 10
Danzig, West Prussia, Germany ; 54.35,18.65 ; 12
Lemberg, Galicia, Austria ; 49.84,24.02 ; 12
Prag, Böhmen ; 50.08,14.42 ; 12
Prague, Bohemia, Austria-Hungary ; 50.08,14.42 ; 12
Bohemia ; 49.9,14.5 ; 60 ; about
Pressburg, Hungary ; 48.15,17.11 ; 12
Kiev, USSR ; 50.45,30.52 ; 15
Vilna, Russia ; 54.69,25.28 ; 12
Köln, Rheinland, Preußen ; 50.93,6.95 ; 12
MUENCHEN, BAYERN, DEUTSCHLAND ; 48.14,11.58 ; 12
Strasbourg, Alsace, France ; 48.58,7.75 ; 10
Göteborg, Sverige ; 57.71,11.97 ; 12
Trondhjem, Norway ; 63.43,10.40 ; 12
Firenze, Toscana, Italia ; 43.77,11.25 ; 12
Palermo, Sicily ; 38.12,13.36 ; 12
Constantinople, Ottoman Empire ; 41.01,28.95 ; 20
Bombay, India ; 19.07,72.88 ; 20
Kingston, Jamaica ; 18.00,-76.79 ; 12
Paris ; 48.85,2.35 ; 10
Sherwood, Nottingham, England ; 52.98,-1.15 ; 10
Washington, D.C. ; 38.90,-77.04 ; 12
Jamaica ; 18.1,-77.3 ; 40 ; about
Kingdom of Hanover ; 52.8,9.3 ; 60 ; about
Celle, Hanover ; 52.62,10.08 ; 10
Old Church, Manchester ; 53.47,-2.23 ; 10 ; about
Lucea, Hanover, Jamaica ; 18.45,-78.17 ; 10
Hanover, Jamaica ; 18.45,-78.11 ; 20 ; about
Galicia, Spain ; 42.72,-8.37 ; 60 ; about
Durham ; none
Unknown ; none
At sea ; none
`);

/* Written before looking at any of its results. Its score is printed, and must not fall. */
const SECOND = list(`
Whitehaven, Cumberland, England ; 54.55,-3.59 ; 8
Kendal, Westmorland ; 54.33,-2.75 ; 8
Penzance, Cornwall, England, United Kingdom ; 50.12,-5.54 ; 8
Bakewell, Derbys. ; 53.21,-1.67 ; 8
Ely, Cambs, England ; 52.40,0.26 ; 8
Stoke on Trent, Staffordshire ; 53.00,-2.18 ; 10
St Albans, Herts ; 51.75,-0.34 ; 8
Holy Trinity, Hull, Yorkshire, England ; 53.74,-0.33 ; 10
Lambeth, Surrey, England ; 51.49,-0.12 ; 8
Aberystwyth, Cardiganshire, Wales ; 52.42,-4.08 ; 8
Llanelli, Carmarthenshire ; 51.68,-4.16 ; 8
Paisley, Renfrewshire, Scotland ; 55.85,-4.42 ; 8
Inverness, Inverness-shire, Scotland ; 57.48,-4.22 ; 8
Kirkwall, Orkney ; 58.98,-2.96 ; 8
Tralee, Co Kerry ; 52.27,-9.70 ; 8
Enniskillen, Fermanagh, Northern Ireland ; 54.34,-7.64 ; 8
Birr, King's County, Ireland ; 53.10,-7.91 ; 8
Portland, Multnomah, Oregon, United States ; 45.52,-122.68 ; 12
Portland, Cumberland, Maine ; 43.66,-70.26 ; 12
Columbus, Franklin Co, Ohio ; 39.96,-83.00 ; 12
Charleston, S.C. ; 32.78,-79.93 ; 12
St Louis, Missouri ; 38.63,-90.20 ; 12
Plymouth, Plymouth Colony, Massachusetts Bay ; 41.96,-70.67 ; 12
Harlan County, Kentucky ; 36.85,-83.2 ; 25 ; about
Montreal, Lower Canada ; 45.51,-73.57 ; 15
St. John's, Newfoundland ; 47.56,-52.71 ; 12
Ballarat, Victoria, Australia ; -37.56,143.85 ; 12
Dunedin, Otago, New Zealand ; -45.87,170.50 ; 12
Stettin, Pommern, Preussen ; 53.43,14.55 ; 12
Posen, Germany ; 52.41,16.93 ; 12
Tilsit, East Prussia ; 55.08,21.89 ; 12
Brünn, Mähren, Austria ; 49.20,16.61 ; 12
Klausenburg, Siebenbürgen ; 46.77,23.59 ; 12
Odessa, Russian Empire ; 46.48,30.73 ; 15
Nancy, Meurthe-et-Moselle, Lorraine, France ; 48.69,6.18 ; 10
Antwerpen, België ; 51.22,4.40 ; 12
Åbo, Finland ; 60.45,22.27 ; 12
Napoli, Campania, Italy ; 40.85,14.25 ; 12
Sweden ; 62,15.5 ; 260 ; about
Washington ; none
`);
const judge = l => {
  const got = places.find(l.written);
  if (!l.at) return got ? `should be left alone, was ${got.name}, ${got.country}` : '';
  if (!got) return 'not found';
  if (l.about !== Boolean(got.about)) return `${got.name}, ${got.country} ${got.about ? 'is only about' : 'claims to be exact'}`;
  const d = km(got, l.at);
  return d <= l.off ? '' : `${got.name}, ${got.country} is ${Math.round(d)} km out`;
};
const wrong = all => all.map(l => [l.written, judge(l)]).filter(r => r[1]);

test('places as families write them', () => {
  assert.ok(FIRST.length >= 60);
  assert.deepEqual(wrong(FIRST), []);
});
test('a second list, written before seeing its results', t => {
  const bad = wrong(SECOND);
  t.diagnostic(
    `${SECOND.length - bad.length} of ${SECOND.length} right${bad.length ? ': ' + bad.map(b => b.join(' : ')).join('; ') : ''}`,
  );
  assert.ok(SECOND.length >= 40 && bad.length <= 4);
});
test('never on the wrong continent', () => {
  for (const l of [...FIRST, ...SECOND]) {
    const got = places.find(l.written);
    if (got && l.at) assert.ok(km(got, l.at) < 1500, l.written);
  }
});
test('odd writing never breaks it', () => {
  for (const s of [
    '',
    ' ',
    ',,,',
    '???',
    '1234',
    '<b>',
    'x'.repeat(5000),
    'a, '.repeat(900),
    'constructor',
    '__proto__',
    '東京',
    'Москва',
    '\u0000',
    '(',
    'St.',
    'Of ',
    null,
    undefined,
    42,
  ])
    assert.doesNotThrow(() => places.find(s));
});
test('towns.js is one safe line of a sensible size', () => {
  const s = read('towns.js');
  assert.ok(s.length < 950000 && places.size >= 30000);
  assert.match(s, /^window\.KINWHEEL_TOWNS = "[^"\\<\n]*";\n$/);
  assert.equal(box.module.exports.openTowns(s.slice(s.indexOf('"') + 1, s.lastIndexOf('"'))).size, places.size);
});
test('quick enough for a big family', () => {
  const t = performance.now();
  for (let i = 0; i < 5000; i++)
    places.find(
      `Hucknall ${'abcdefghij'[i % 10]}${'abcdefghij'[((i / 10) | 0) % 10]}${'abcdefghij'[((i / 100) | 0) % 10]}${'abcde'[(i / 1000) | 0]}, Nottinghamshire, England`,
    );
  assert.ok(performance.now() - t < 1500);
});
test('the map keeps to its size and form', () => {
  const s = read('data/map.json'),
    m = JSON.parse(s);
  assert.ok(Buffer.byteLength(s) < 260000);
  assert.match(m.credit, /GeoNames/);
  for (const d of [...m.land, m.lakes, m.borders, m.states]) assert.match(d, /^[MlLz\d -]+$/);
  for (const k of ['land', 'sea', 'state', 'town']) assert.ok(m.names[k].split('|').every(l => l.split(';').length === 5));
});
