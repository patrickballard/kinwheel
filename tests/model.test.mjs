// node --test "tests/*.test.mjs"      Dates, relationships, living people and lifetimes. Every family here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const M = createRequire(import.meta.url)('../src/model.js');

const person = (id, given, surname, sex, more = {}) => ({
  id,
  given,
  surname,
  sex,
  parents: [null, null],
  partners: [],
  events: [],
  notes: '',
  ...more,
});
const born = date => ({ birth: { date, place: '' } }),
  kids = (...parents) => ({ parents });
/** Four generations of a made-up family. */
const family = () => [
  person('me', 'Wren', 'Holloway', 'F', { ...born('4 May 1990'), ...kids('dad', 'mum') }),
  person('bro', 'Tam', 'Holloway', 'M', { ...born('1993'), ...kids('dad', 'mum') }),
  person('dad', 'Joss', 'Holloway', 'M', {
    ...born('1960'),
    ...kids('gf', 'gm'),
    partners: [{ id: 'mum', married: { date: '1987', place: 'Ely' } }],
  }),
  person('mum', 'Ines', 'Marrable', 'F', { ...born('1962'), ...kids(null, 'nan') }),
  person('aunt', 'Bryony', 'Holloway', 'F', { ...born('1958'), ...kids('gf', 'gm') }),
  person('cousin', 'Kit', 'Lunt', '', { ...born('1985'), ...kids(null, 'aunt') }),
  person('cousinkid', 'Ada', 'Lunt', 'F', { ...born('2015'), ...kids('cousin', null) }),
  person('gf', 'Amos', 'Holloway', 'M', { ...born('1930'), death: { date: '2001', place: '' }, ...kids('ggf', null) }),
  person('gm', 'Pearl', 'Dray', 'F', born('1933')),
  person('nan', 'Odile', 'Marrable', 'F', born('1935')),
  person('ggf', 'Enoch', 'Holloway', 'M', { ...born('1899'), death: { date: '1970', place: '' } }),
];
const ix = M.makeIndex({ people: family() });

test('dates people type', () => {
  const reads = {
    '14/06/1952': '14 June 1952',
    '14.6.1952': '14 June 1952',
    '1952-06-14': '14 June 1952',
    'June 14, 1952': '14 June 1952',
    '14th June 1952': '14 June 1952',
    'june 1952': 'June 1952',
    1952: '1952',
    'about 1920': 'about 1920',
    c1920: 'about 1920',
    'circa 1920': 'about 1920',
    '1920?': 'about 1920',
    'before 1911': 'before 1911',
    'after 1911': 'after 1911',
    '1935 to 1958': 'between 1935 and 1958',
    '1935-1958': 'between 1935 and 1958',
    'between 1935 and 1940': 'between 1935 and 1940',
    '1820s': 'between 1820 and 1829',
    'Mar qtr 1893': 'between January 1893 and March 1893',
    'from 1901 to 1911': 'from 1901 to 1911',
  };
  for (const [typed, read] of Object.entries(reads)) {
    assert.equal(M.fmtDate(typed), read, typed);
    assert.ok(M.parseDate(typed), typed);
    assert.equal(M.fmtDate(read), read, 'reads its own words: ' + read);
  }
});

test('dates that are wrong are refused, not guessed', () => {
  for (const t of [
    '31 April 1920',
    '30/02/1950',
    '14 Foo 1952',
    '32/01/1950',
    '13/13/1950',
    '45',
    '12',
    '',
    null,
    'Deceased 1971',
    'soon',
    '0/0/1950',
    '100 BC',
    '14 June 52',
  ])
    assert.equal(M.parseDate(t), null, String(t));
});

test('day comes first unless it can’t', () => {
  assert.equal(M.fmtDate('03/04/1950'), '3 April 1950');
  assert.equal(M.fmtDate('04/23/1950'), '23 April 1950');
});

test('very old years and double years', () => {
  assert.equal(M.yearOf('893'), 893);
  assert.equal(M.fmtDate('about 893'), 'about 893');
  assert.equal(M.yearOf('AD 45'), 45);
  assert.equal(M.fmtDate('0045'), 'AD 45');
  assert.equal(M.yearOf('1 March AD 7'), 7);
  assert.equal(M.fmtDate('11 Feb 1699/00'), '11 February 1699/00');
  assert.equal(M.yearOf('11 Feb 1699/00'), 1700);
  assert.equal(M.yearOf('1699/1700'), 1700);
  assert.equal(M.yearOf('1723/4'), 1724);
  assert.ok(M.parseDate('29 Feb 1699/00'));
  assert.ok(M.sortKey('10 Jan 1699/00') > M.sortKey('10 Dec 1699'));
});

test('month names from other countries', () => {
  for (const t of ['3 août 1788', '3 agosto 1788', '3. August 1788', '3 de agosto de 1788', '3 aug. 1788'])
    assert.equal(M.fmtDate(t), '3 August 1788', t);
  assert.equal(M.fmtDate('12 Okt 1888'), '12 October 1888');
  assert.equal(M.fmtDate('1 mei 1900'), '1 May 1900');
  assert.equal(M.fmtDate('24 déc 1901'), '24 December 1901');
});

test('sorting puts before, exact and after in order', () => {
  const list = ['after 1900', '1900', 'before 1900', '1899', 'March 1900', '2 March 1900'];
  assert.deepEqual(
    list.sort((a, b) => M.sortKey(a) - M.sortKey(b)),
    ['1899', 'before 1900', '1900', 'March 1900', '2 March 1900', 'after 1900'],
  );
});

test('years on the wheel stay short', () => {
  const y = (b, d) => M.yearsText({ birth: { date: b }, death: { date: d } });
  assert.equal(y('14 June 1852', '3 May 1901'), '1852 to 1901');
  assert.equal(y('about June 1852', '1901'), 'about 1852 to 1901');
  assert.equal(y('between 1456 and 1457', '1509'), 'about 1457 to 1509');
  assert.equal(y('before 1852', '1901'), 'born before 1852, died 1901');
  assert.equal(y('1852', '1852'), 'born and died 1852');
  assert.equal(y('100 BC', '44 BC'), '100 BC to 44 BC');
  assert.equal(y('1852', ''), 'born 1852');
  assert.equal(y('', 'after 1901'), 'died after 1901');
  assert.equal(y('', ''), '');
});

test('relationships', () => {
  const words = {
    dad: 'father',
    mum: 'mother',
    bro: 'brother',
    aunt: 'aunt',
    gf: 'grandfather',
    nan: 'grandmother',
    ggf: 'great-grandfather',
    cousin: 'first cousin',
    cousinkid: 'first cousin once removed',
  };
  for (const [id, word] of Object.entries(words)) assert.equal(M.kinWord(ix, 'me', id), word, id);
  assert.equal(M.relation(ix, 'me', 'nan'), 'Wren’s grandmother, mother’s side');
  assert.equal(M.relation(ix, 'me', 'gf'), 'Wren’s grandfather, father’s side');
  assert.equal(M.kinWord(ix, 'ggf', 'me'), 'great-granddaughter');
  assert.equal(M.kinWord(ix, 'aunt', 'me'), 'niece');
  assert.equal(M.relation(ix, 'me', 'me'), '');
});

test('lines, siblings and partners', () => {
  assert.deepEqual(
    ['me', 'dad', 'gf', 'gm', 'mum', 'nan', 'aunt', 'cousin'].map(id => M.lineOf(ix, 'me', id)),
    [null, 0, 0, 1, 2, 3, 0, 0],
  );
  assert.deepEqual(ix.siblings('me'), ['bro']);
  assert.deepEqual(ix.children('gf'), ['aunt', 'dad']);
  assert.deepEqual(ix.partners('mum'), [{ id: 'dad', married: { date: '1987', place: 'Ely' } }]);
  assert.deepEqual(
    ix.partners('gm').map(p => p.id),
    ['gf'],
    'partners are also found through their children',
  );
});

test('ancestor slots leave a gap above each known person', () => {
  const slots = M.ancestorSlots(ix, 'me', 3);
  assert.equal(slots.length, 1 + 2 + 4 + 6);
  assert.equal(slots.filter(s => !s.id).length, 6);
  assert.deepEqual(slots.find(s => s.id === 'nan').line, 3);
});

test('who the wheel starts from', () => {
  assert.equal(M.guessRoot(family()), 'me', 'the first person, because they have parents');
  const people = family();
  people.unshift(
    people.splice(
      people.findIndex(p => p.id === 'ggf'),
      1,
    )[0],
  );
  assert.equal(M.guessRoot(people), 'cousinkid', 'the youngest of those with the most generations');
  assert.equal(M.guessRoot([person('x', 'Solo', 'One', '')]), 'x');
  assert.equal(M.guessRoot([]), null);
});

test('who may be living', () => {
  const now = new Date().getFullYear(),
    may = (p, others = []) => M.mayBeLiving(M.makeIndex({ people: [p, ...others] }), p);
  assert.equal(may(person('a', 'A', 'B', '')), true, 'nothing known means yes');
  assert.equal(may(person('a', 'A', 'B', '', born(String(now - 100)))), true);
  assert.equal(may(person('a', 'A', 'B', '', born(String(now - 130)))), false);
  assert.equal(may(person('a', 'A', 'B', '', born(`after ${now - 130}`))), true, '“after” leaves the end open');
  assert.equal(may(person('a', 'A', 'B', '', { ...born('1990'), death: { date: '', place: '' } })), false);
  assert.equal(may(person('a', 'A', 'B', '', { living: true, ...born('1800') })), true, 'what the family says wins');
  assert.equal(may(person('a', 'A', 'B', '', { events: [{ type: 'Census', date: '1881' }] })), false);
  assert.equal(may(person('a', 'A', 'B', '', born('44 BC'))), false);
  const child = person('c', 'C', 'B', '', { ...born('1850'), ...kids('a', null) }),
    old = person('a', 'A', 'B', 'M');
  assert.equal(may(old, [child]), false, 'a parent of somebody born in 1850');
  const mum = person('m', 'M', 'B', 'F', born(String(now - 90))),
    kid = person('k', 'K', 'B', '', kids(null, 'm'));
  assert.equal(may(kid, [mum]), true);
  assert.equal(may(person('k', 'K', 'B', '', kids(null, 'm')), [person('m', 'M', 'B', 'F', born('1700'))]), false);
});

test('a very deep tree doesn’t count back to invented years', () => {
  const line = Array.from({ length: 60 }, (_, i) =>
    person('p' + i, 'P' + i, 'Holloway', 'M', { ...kids(i < 59 ? 'p' + (i + 1) : null, null), ...(i ? {} : born('1950')) }),
  );
  const x = M.makeIndex({ people: line }),
    spans = line.map(p => M.lifeSpan(x, p)).filter(Boolean);
  assert.ok(spans.length > 1 && spans.length < 60);
  assert.ok(Math.min(...spans.map(s => s.from)) >= 1890);
});

test('lifetimes make sense even when dates don’t', () => {
  const span = (people, id) => {
    const x = M.makeIndex({ people });
    return M.lifeSpan(x, x.get(id));
  };
  assert.deepEqual(span(family(), 'ggf'), { from: 1899, to: 1970, guessed: false });
  assert.deepEqual(span(family(), 'me'), { from: 1990, to: null, guessed: false });
  const clash = span([person('a', 'A', 'B', 'M', { ...born('1850'), death: { date: '1820', place: '' } })], 'a');
  assert.ok(clash.guessed && clash.from === 1850 && clash.to > 1850 && clash.to < 1960);
  const guess = span(
    [
      person('a', 'A', 'B', 'M'),
      person('b', 'B', 'B', 'M', { ...kids('a', null) }),
      person('c', 'C', 'B', 'M', { ...born('1850'), ...kids('b', null) }),
    ],
    'a',
  );
  assert.ok(
    guess.guessed && guess.from < 1810 && guess.from > 1770 && guess.to > 1822,
    'worked out through a child with no dates',
  );
  assert.equal(span([person('a', 'A', 'B', '')], 'a'), null);
  for (const d of ['1700', '1990', 'after 1800', 'between 1900 and 1910']) {
    const s = span([person('a', 'A', 'B', '', { death: { date: d, place: '' } })], 'a');
    assert.ok(s.from <= s.to, d);
  }
});

/* ---- copies for sharing ---- */

const private_ = () => ({
  format: 'kinwheel/1',
  title: 'Wren’s family',
  fileId: 'f',
  rootId: 'wren-holloway',
  savedAt: 'x',
  edited: true,
  story: { title: 'Secret story', chapters: [] },
  sources: [
    { id: 's1', title: 'Interview with Wren', url: 'https://example.org/1', note: '' },
    { id: 's2', title: 'Living only', url: '', note: '' },
    { id: 's3', title: 'Parish register', url: '', note: 'Copied by Wren' },
    { id: 's4', title: 'Census', url: 'https://example.org/wren-holloway', note: '', publisher: 'Told by Gus' },
  ],
  places: {
    Secretville: { name: 'Secretville', lat: 1, lon: 1, country: '' },
    Oldtown: { name: 'Oldtown', lat: 2, lon: 2, country: '' },
  },
  documents: [
    { id: 'd1', title: 'Wren at school', src: 'data:image/png;base64,SECRETPIC', people: ['wren-holloway'] },
    { id: 'd2', title: 'Both of them', src: 'data:image/png;base64,BOTHPIC', people: ['wren-holloway', 'amos'] },
    { id: 'd3', title: 'Nobody named', src: 'data:image/png;base64,UNTAGGED', people: [] },
    {
      id: 'd4',
      title: 'Amos',
      src: 'data:image/png;base64,OLDPIC',
      people: ['amos'],
      caption: 'Kept by Wren',
      alt: 'Amos holding Wren',
      file: 'wren.png',
      credit: { author: 'Gus Pellow', page: 'https://example.org/gus' },
    },
  ],
  people: [
    person('wren-holloway', 'Wren', 'Holloway', 'F', {
      shown: 'Wrennie',
      title: 'Dr',
      known: 'Secretmarried',
      birth: { date: '4 May 1990', place: 'Secretville' },
      notes: 'Secret note',
      photo: 'd1',
      sources: ['s1', 's2'],
      livingNote: 'Secret living',
      events: [{ type: 'Job', date: '2015', place: 'Secretville', text: 'Secret job' }],
      partners: [{ id: 'gus', married: { date: '3 March 2018', place: 'Secretville' } }],
      ...kids('amos', null),
    }),
    person('gus', 'Gus', 'Pellow', 'M'),
    person('amos', 'Amos', 'Holloway', 'M', {
      birth: { date: '1930', place: 'Oldtown' },
      death: { date: '2001', place: 'Oldtown' },
      notes: 'Told to Wren',
      shown: 'Wren’s dad',
      title: 'Father of Wren',
      status: 'Gus to check',
      sources: ['s1', 's3', 's4'],
      photo: 'd4',
      events: [
        { type: 'Home', date: '1999', place: 'Oldtown', text: 'Living with daughter Wren' },
        { type: 'Job', date: '1950', place: 'Oldtown', text: 'Carpenter' },
        { type: 'Divorce', date: '1988', place: '', text: '' },
        { type: 'Birth of a daughter', date: '9 May 1965', place: 'Hiddenchurch', text: '' },
      ],
      partners: [{ id: 'lil', married: { date: '1960', place: 'Hiddenchurch' } }],
    }),
    person('lil', 'Lil', 'Voss', 'F', { living: true }),
  ],
});

test('a shared copy says nothing about anybody who may be living', () => {
  const copy = M.shareSafe(private_()),
    text = JSON.stringify(copy);
  for (const word of [
    'Wren',
    'wren',
    'Gus',
    'Pellow',
    'Lil',
    'Voss',
    'Secret',
    'secret',
    '1990',
    '2015',
    '2018',
    '1960',
    '1965',
    '1988',
    'Hiddenchurch',
    'SECRETPIC',
    'BOTHPIC',
    'UNTAGGED',
    'example.org/1',
    'Dr',
  ])
    assert.ok(!text.includes(word), `still says ${word}`);
  const root = copy.people.find(p => p.id === copy.rootId),
    dad = copy.people.find(p => p.given === 'Amos');
  assert.equal(root.given, 'Living');
  assert.equal(root.surname, '');
  assert.equal(root.hidden, true);
  assert.deepEqual(root.parents, ['amos', null]);
  assert.deepEqual(dad.events, [
    { type: 'Home', date: '1999', place: 'Oldtown', text: '' },
    { type: 'Job', date: '1950', place: 'Oldtown', text: 'Carpenter' },
  ]);
  assert.deepEqual(
    copy.documents.map(d => d.id),
    ['d4'],
  );
  assert.equal(dad.birth.date, '1930');
  assert.deepEqual(Object.keys(copy.places), ['Oldtown']);
  assert.equal(copy.shareSafe, true);
});

test('a shared copy can keep names when asked, and still nothing else', () => {
  const copy = M.shareSafe(private_(), { names: true }),
    text = JSON.stringify(copy.people);
  assert.equal(copy.people[0].given, 'Wren');
  assert.equal(copy.people[0].id, 'wren-holloway');
  for (const word of ['4 May', 'Secretville', 'Secret note', 'Secret job', 'SECRETPIC', '2018', 'Hiddenchurch'])
    assert.ok(!text.includes(word), `still says ${word}`);
});

test('making a shared copy leaves the family itself alone', () => {
  const d = private_(),
    before = JSON.stringify(d);
  M.shareSafe(d);
  assert.equal(JSON.stringify(d), before);
});

test('a place named after somebody living loses that part, and a town never does', () => {
  const d = private_(),
    amos = d.people.find(p => p.id === 'amos');
  d.people.push(person('flo', 'Florence', 'Pellow', 'F', born('1988')));
  amos.birth = { date: '1890', place: 'Florence, Italy' };
  amos.death = { date: '1950', place: 'Wren’s house, Looe, England' };
  amos.events = [
    { type: 'Census', date: '1939', place: 'Home of Wren, Padstow' },
    { type: 'Census', date: '1931', place: 'Bell House, Truro' },
  ];
  const got = M.shareSafe(d).people.find(p => p.id === 'amos');
  assert.equal(got.birth.place, 'Florence, Italy');
  assert.equal(got.death.place, 'Looe, England');
  assert.deepEqual(
    got.events.map(e => e.place),
    ['Padstow', 'Bell House, Truro'],
  );
});

test('a hidden family works like any other', () => {
  const c = M.shareSafe(private_()),
    x = M.makeIndex(c);
  assert.equal(M.relation(x, c.rootId, 'amos'), 'Living’s father');
  assert.equal(M.ancestorSlots(x, c.rootId, 3).filter(s => s.id).length, 2);
});

/* ---- joining two trees ---- */

test('joining trees matches people, fills gaps and keeps what was there', () => {
  const mine = {
    people: [
      person('a', 'Amos', 'Holloway', 'M', { ...born('1930'), ...kids('b', null) }),
      person('b', 'Enoch', 'Holloway', 'M'),
    ],
  };
  const theirs = [
    person('x', 'Amos', 'Holloway', 'M', { birth: { date: '1931', place: 'Ely' }, ...kids('y', 'z'), sources: ['s'] }),
    person('y', 'Enoch', 'Holloway', 'M', born('1899')),
    person('z', 'Ruth', 'Pask', 'F'),
  ];
  const r = M.joinTrees(mine, theirs, 'a', 'x', { sources: [{ id: 's', title: 'Book' }] }),
    amos = r.data.people.find(p => p.id === 'a');
  assert.equal(r.added, 1);
  assert.equal(r.matched, 2);
  assert.deepEqual(amos.birth, { date: '1930', place: 'Ely' });
  assert.deepEqual(amos.parents, ['b', 'z']);
  assert.equal(r.data.people.find(p => p.id === 'b').birth.date, '1899');
  assert.deepEqual(amos.sources, ['s']);
});

/* ---- size ---- */

test('30,000 people are indexed and walked in well under two seconds', () => {
  const people = Array.from({ length: 30000 }, (_, i) =>
    person('p' + i, 'Name' + i, 'Family', i % 2 ? 'F' : 'M', {
      ...born(String(2000 - Math.floor(Math.log2(i + 1)) * 28)),
      parents: [2 * i + 1, 2 * i + 2].map(n => (n < 30000 ? 'p' + n : null)),
    }),
  );
  const t = performance.now(),
    x = M.makeIndex({ people });
  for (const p of people) {
    x.partners(p.id);
    x.siblings(p.id);
    M.relation(x, 'p0', p.id);
    M.lineOf(x, 'p0', p.id);
    M.lifeSpan(x, p);
  }
  M.ancestorSlots(x, 'p0', 14);
  assert.ok(performance.now() - t < 2000, `took ${Math.round(performance.now() - t)} ms`);
});

test('a side is named after its grandparent, or by how they are related when they are unknown or hidden', () => {
  const people = [
    { id: 'me', parents: ['dad', 'mum'] },
    { id: 'dad', parents: ['gf', 'gm'] },
    { id: 'mum', parents: [null, null] },
    { id: 'gf', given: 'Silas', surname: 'Mossop' },
    { id: 'gm', given: 'Living', hidden: true },
  ];
  const ix = M.makeIndex({ people });
  assert.deepEqual(
    [0, 1, 2].map(l => M.sideName(ix, 'me', l)),
    ['Silas Mossop’s side', 'Father’s mother’s side', 'Mother’s father’s side'],
  );
});

test('with two mothers or two fathers, a side is named after the parent', () => {
  const ix = M.makeIndex({
    people: [
      person('lea', 'Lea', 'Fox', 'F', kids('amy', 'beth')),
      person('amy', 'Amy', 'Fox', 'F', kids('al', null)),
      person('beth', 'Beth', 'Lunt', 'F'),
      person('al', 'Al', 'Fox', 'M'),
    ],
  });
  assert.equal(M.relation(ix, 'lea', 'al'), 'Lea’s grandfather, Amy’s side');
  assert.equal(M.sideName(ix, 'lea', 2), 'Beth’s father’s side');
});
