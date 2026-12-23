// node build.mjs                                   builds index.html, which opens on the example family
// node build.mjs family.ged [out.html]             builds a page that opens on your family (.ged or .json)
// node build.mjs family.ged family.json           turns a .ged into Kinwheel's own file, to add to by hand
//               --middle "First Last"              puts that person in the middle of the wheel
// SITE=https://example.org node build.mjs          the same, for a page you put at your own web address
// Styles, code, fonts and data all go into one page that works offline. Nothing is sent anywhere.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)),
  at = (...p) => path.join(here, ...p);
const text = f => fs.readFileSync(at(f), 'utf8').replace(/\r\n/g, '\n'), // Windows may have changed the line endings
  b64 = f => fs.readFileSync(at(f)).toString('base64');
const { birthName, deepest, makeIndex, placesOf, plain, readFamilyFile, yearsText } = createRequire(import.meta.url)(
  './src/model.js',
);
const SCRIPTS = [
  'model',
  'gazetteer',
  'findings',
  'ui',
  'tree',
  'views',
  'time',
  'numbers',
  'places',
  'story',
  'panel',
  'forms',
  'find',
  'share',
  'start',
  'app',
];
const STYLES = ['base', 'tree', 'start', 'share', 'time', 'numbers', 'places', 'find'];
const TITLE = 'Kinwheel',
  ADDRESS = 'https://patrickballard.github.io/kinwheel/',
  ABOUT =
    'Your whole family in one wheel. Open the family tree file you already have, or type a few names. Free, and nothing leaves your computer.';
const count = (n, one, many) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/** Ends with a plain message instead of a stack of code. */
function stop(message) {
  console.error(message);
  process.exit(1);
}

function readArguments(args) {
  const rest = [],
    found = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--middle') {
      found.middle = args[++i];
      if (!found.middle) stop('Put a name after --middle, like --middle "Mary Smith".');
    } else if (args[i] === '--help' || args[i] === '-h')
      stop('node build.mjs [family.ged or family.json] [out.html or out.json] [--middle "First Last"]');
    else if (args[i].startsWith('--')) stop(`I don’t know ${args[i]}. The only option is --middle "First Last".`);
    else rest.push(args[i]);
  }
  return { file: rest[0], out: rest[1], ...found };
}

/* ---- the family ---- */

/** Finds the person asked for by name. Stops with the choices when it isn't clear who is meant. */
function whoIsMiddle(people, name) {
  const want = plain(name),
    names = p =>
      [
        birthName(p),
        `${p.given} ${p.surname}`,
        `${p.given} ${p.known}`,
        `${p.given.split(' ')[0]} ${p.surname}`,
        `${p.given.split(' ')[0]} ${p.known}`,
      ].map(plain);
  const byId = people.filter(p => p.id === name),
    whole = people.filter(p => names(p).slice(0, 3).includes(want)),
    short = people.filter(p => names(p).slice(3).includes(want));
  const list = [byId, whole, short].find(l => l.length) || [],
    say = p => `  ${birthName(p)}${yearsText(p) ? ', ' + yearsText(p) : ''}   (id ${p.id})`;
  if (list.length === 1) return list[0].id;
  if (list.length)
    stop(
      `${count(list.length, 'person is', 'people are')} called ${name}. Use the id of the one you mean:\n${list.slice(0, 20).map(say).join('\n')}`,
    );
  const near = people.filter(p => name.split(' ').some(w => w.length > 2 && plain(birthName(p)).includes(plain(w)))).slice(0, 8);
  return stop(
    `Nobody in the file is called ${name}.${near.length ? ` Did you mean one of these?\n${near.map(say).join('\n')}` : ''}`,
  );
}

/** Width and height of a JPG, PNG, GIF or WebP, read from its first bytes. */
function pictureSize(b) {
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20), 'image/png'];
  if (b.toString('latin1', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8), 'image/gif'];
  if (b.toString('latin1', 8, 12) === 'WEBP') {
    const kind = b.toString('latin1', 12, 16);
    if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1, 'image/webp'];
    if (kind === 'VP8L') {
      const n = b.readUInt32LE(21);
      return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1, 'image/webp'];
    }
    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff, 'image/webp'];
  }
  if (b[0] === 0xff && b[1] === 0xd8)
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) {
        i++;
        continue;
      }
      if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1]))
        return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5), 'image/jpeg'];
      i += b[i + 1] === 0xff ? 1 : 2 + b.readUInt16BE(i + 2);
    }
  return null;
}

/** Documents that name a file get their picture from the "pictures" folder beside the family file. Only that folder is read. */
function addPictures(data, media, folder) {
  let found = 0,
    missing = 0;
  const inside = fs.existsSync(folder) ? new Map(fs.readdirSync(folder).map(f => [f.toLowerCase(), f])) : new Map();
  for (const doc of media) {
    const { file, ...rest } = doc,
      name = inside.get(file.split(/[\\/]/).at(-1).toLowerCase());
    let bytes = null,
      size = null;
    try {
      bytes = name && fs.readFileSync(path.join(folder, name));
      size = bytes && pictureSize(bytes);
    } catch {
      /* a folder or a damaged picture */
    }
    if (!size) {
      missing++;
      continue;
    }
    data.documents.push({
      date: '',
      caption: '',
      text: '',
      people: [],
      ...rest,
      src: `data:${size[2]};base64,${bytes.toString('base64')}`,
      w: size[0],
      h: size[1],
    });
    found++;
  }
  const have = new Set(data.documents.map(d => d.id));
  for (const p of data.people) if (p.photo && !have.has(p.photo)) delete p.photo;
  return { found, missing };
}

/** Looks up every place in the town list that comes with Kinwheel, so the page needs nothing else to draw the map. */
function addPlaces(data) {
  const places = [...new Set(data.people.flatMap(placesOf))];
  let towns = null;
  if (fs.existsSync(at('towns.js')))
    try {
      const js = text('towns.js'),
        raw = JSON.parse(
          js
            .slice(js.indexOf('=') + 1)
            .trim()
            .replace(/;$/, ''),
        );
      towns = createRequire(import.meta.url)('./src/gazetteer.js').openTowns(raw);
    } catch (e) {
      console.warn('The town list couldn’t be read, so places are not on the map yet. ' + e.message);
    }
  if (towns)
    for (const p of places)
      if (!data.places[p]) {
        const t = towns.find(p);
        if (t) data.places[p] = { name: t.name, lat: t.lat, lon: t.lon, country: t.country || '' };
      }
  return { all: places.length, found: places.filter(p => data.places[p]).length };
}

async function readFamily(file, middle) {
  if (!fs.existsSync(file)) stop(`There is no file called ${file}.`);
  let f;
  try {
    f = await readFamilyFile(fs.readFileSync(file), path.basename(file));
  } catch (e) {
    stop(e.message);
  }
  const { kind, media = [], warnings, ...family } = f,
    stamp = fs.statSync(file).mtime.toISOString();
  const fileId =
    'tree-' +
    createHash('sha256')
      .update(path.basename(file) + family.people[0].id)
      .digest('hex')
      .slice(0, 12);
  // the same file keeps its saved changes
  const data = { format: 'kinwheel/1', fileId, savedAt: stamp, edited: false, ...family };
  if (middle) data.rootId = whoIsMiddle(data.people, middle);
  const pics = addPictures(data, media, path.join(path.dirname(path.resolve(file)), 'pictures')),
    places = addPlaces(data);
  report(
    data,
    warnings.filter(w => kind !== 'ged' || !media.length || !w.startsWith('The file names')),
    pics,
    places,
  );
  return data;
}

function report(data, warnings, pics, places) {
  const root = data.people.find(p => p.id === data.rootId);
  console.log(
    `${data.title}: ${count(data.people.length, 'person', 'people')}, ${count(deepest(makeIndex(data), data.rootId) + 1, 'generation', 'generations')}. ${birthName(root)} is in the middle.`,
  );
  if (places.all)
    console.log(
      places.found
        ? `${places.found.toLocaleString('en-GB')} of ${count(places.all, 'place is', 'places are')} on the map.`
        : `${count(places.all, 'place', 'places')} written down, none on the map yet.`,
    );
  if (pics.found) console.log(`${count(pics.found, 'picture', 'pictures')} put in.`);
  if (pics.missing)
    console.log(
      `${count(pics.missing, 'picture', 'pictures')} not found. Put ${pics.missing === 1 ? 'it' : 'them'} in a folder called “pictures” next to the family file, or leave ${pics.missing === 1 ? 'it' : 'them'} out.`,
    );
  for (const w of warnings) console.log('Note: ' + w);
}

/* ---- the page ---- */

const face = (name, file, weight, style = 'normal') =>
  `@font-face{font-family:"${name}";src:url(data:font/woff2;base64,${b64('fonts/' + file)}) format("woff2");font-weight:${weight};font-style:${style};font-display:swap}`;
const fonts = () =>
  [
    face('Besley', 'Besley-normal-400-900.woff2', '400 900'),
    face('Besley', 'Besley-italic-400-900.woff2', '400 900', 'italic'),
    face('Libre Franklin', 'LibreFranklin-normal-400-700.woff2', '400 700'),
  ].join('\n');
const inPage = o =>
  JSON.stringify(o)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
const attribute = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const put = (s, key, value) => {
  if (!s.includes(key)) throw new Error('index.html has lost its ' + key);
  return s.replace(key, () => value);
};

/** What X, Messages, Slack and the rest read to show a title and picture for a link. The words are the same whoever's family is inside. */
function social(site) {
  if (!site) return '';
  let base;
  try {
    base = new URL(site.includes('://') ? site : 'https://' + site);
  } catch {
    stop('SITE should be the web address of the page, like https://example.org');
  }
  const home = base.href.replace(/index\.html$/, '').replace(/\/?$/, '/'),
    picture = home + 'og.png';
  const tags = [
    ['name', 'description', ABOUT],
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', TITLE],
    ['property', 'og:title', TITLE],
    ['property', 'og:description', ABOUT],
    ['property', 'og:url', home],
    ['property', 'og:image', picture],
    ['property', 'og:image:width', '1500'],
    ['property', 'og:image:height', '788'],
    ['property', 'og:image:alt', 'A family drawn as a wheel, with four colours for four grandparents'],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:title', TITLE],
    ['name', 'twitter:description', ABOUT],
    ['name', 'twitter:image', picture],
  ];
  return (
    `<link rel="canonical" href="${attribute(home)}">\n` +
    tags.map(([k, n, v]) => `<meta ${k}="${n}" content="${attribute(v)}">`).join('\n') +
    '\n'
  );
}

/** Tells the browser what to refuse: every connection, and any script but the page's own and the list of towns beside it. */
function lock(js) {
  const rules = [
    "default-src 'none'",
    `script-src 'sha256-${createHash('sha256').update(js).digest('base64')}' 'self'`,
    "style-src 'unsafe-inline'",
    'font-src data:',
    'img-src data: blob:',
    'media-src blob:',
    "connect-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ];
  return `<meta http-equiv="Content-Security-Policy" content="${rules.join('; ')}">\n`;
}

function buildPage(family) {
  const js = SCRIPTS.map(f => text(`src/${f}.js`).replace(/^if \(typeof module[\s\S]*$/m, '')).join('\n'); // the last lines are only for Node
  if (/<\/script/i.test(js)) throw new Error('The code holds a closing script tag, which would cut the page short.');
  const css = STYLES.map(f => text(`src/styles/${f}.css`)).join('\n');
  let page = put(text('src/index.html'), '/*{{css}}*/', put(css, '/*{{fonts}}*/', fonts()));
  page = put(page, '<!--{{social}}-->\n', social(process.env.SITE ?? (family ? '' : ADDRESS)));
  page = put(page, '{{family}}', family ? inPage(family) : 'null');
  page = put(page, '{{example}}', family ? 'null' : inPage(JSON.parse(text('data/example.json'))));
  for (const part of ['map', 'moments']) page = put(page, `{{${part}}}`, inPage(JSON.parse(text(`data/${part}.json`))));
  return put(put(page, '/*{{js}}*/', js), '<meta charset="utf-8">\n', '<meta charset="utf-8">\n' + lock(js));
}

const { file, out, middle } = readArguments(process.argv.slice(2));
if (out && path.resolve(out) === path.resolve(file))
  stop('That would write over your family file. Give the new file another name.');
if (middle && !file) stop('--middle goes with a family file: node build.mjs family.ged --middle "Mary Smith"');
if (out && /\.json$/i.test(out) && fs.existsSync(out))
  stop(`There is already a file called ${out}. Move it or pick another name, so nothing in it is lost.`);
const family = file ? await readFamily(file, middle) : null,
  target = path.resolve(out || (file ? file.replace(/\.\w+$/, '') + '.html' : at('index.html')));
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, family && /\.json$/i.test(target) ? JSON.stringify(family, null, 1) : buildPage(family));
console.log(`Built ${target} (${Math.round(fs.statSync(target).size / 1024).toLocaleString('en-GB')} kB)`);
