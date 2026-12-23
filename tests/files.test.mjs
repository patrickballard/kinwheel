// node --test "tests/*.test.mjs"      Opening and writing family files. Every family here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const M = createRequire(import.meta.url)('../src/model.js'),
  here = path.dirname(fileURLToPath(import.meta.url));

const ged = (body, char = 'UTF-8') =>
  `0 HEAD\n1 SOUR TEST\n1 GEDC\n2 VERS 5.5.1\n1 CHAR ${char}\n${body.trim().replace(/\n\s+/g, '\n')}\n0 TRLR\n`;
const people = body => Object.fromEntries(M.readGedcom(ged(body)).people.map(p => [p.id.slice(4), p]));
const one = lines => people(`0 @I1@ INDI\n${lines}`).I1;
const open = (text, name = 'x.ged') => M.readFamilyFile(typeof text === 'string' ? Buffer.from(text) : text, name);
const fails = (bytes, name, words) =>
  assert.rejects(open(bytes, name), e => {
    assert.match(e.message, words);
    assert.ok(!/undefined|null|token|JSON/i.test(e.message), e.message);
    return true;
  });

/* ---- letters ---- */

const ACCENTED = '0 @I1@ INDI\n1 NAME Zoë Renée /Brontë-Müller/\n1 BIRT\n2 PLAC Besançon, España\n';
const NAMED = p => [p.given, p.surname, p.birth.place].join('|'),
  WANT = 'Zoë Renée|Brontë-Müller|Besançon, España';
const latin = s => Buffer.from(s, 'latin1');
/** Writes accents the ANSEL way: the accent first, then its letter. */
const ansel = s =>
  Buffer.concat(
    [...s].map(c => {
      const [b, m] = c.normalize('NFD');
      return m
        ? Buffer.from([{ '\u0300': 0xe1, '\u0301': 0xe2, '\u0303': 0xe4, '\u0308': 0xe8, '\u0327': 0xf0 }[m], b.charCodeAt(0)])
        : Buffer.from(c, 'latin1');
    }),
  );

test('every common way of storing letters', async () => {
  const utf16be = Buffer.from('\ufeff' + ged(ACCENTED, 'UNICODE'), 'utf16le').swap16();
  const files = {
    'UTF-8': Buffer.from(ged(ACCENTED)),
    'UTF-8 with a mark': Buffer.from('\ufeff' + ged(ACCENTED)),
    'UTF-16': Buffer.from('\ufeff' + ged(ACCENTED, 'UNICODE'), 'utf16le'),
    'UTF-16 the other way': utf16be,
    'UTF-16 with no mark': Buffer.from(ged(ACCENTED, 'UNICODE'), 'utf16le'),
    'UTF-16 the other way with no mark': utf16be.subarray(2),
    ANSI: latin(ged(ACCENTED, 'ANSI')),
    ANSEL: ansel(ged(ACCENTED, 'ANSEL')),
    'says ANSEL, holds ANSI': latin(ged(ACCENTED, 'ANSEL')),
    'says ANSI, holds ANSEL': ansel(ged(ACCENTED, 'ANSI')),
    'says ANSEL, holds UTF-8': Buffer.from(ged(ACCENTED, 'ANSEL')),
    'says UTF-8, holds ANSI': latin(ged(ACCENTED)),
    'converted twice': Buffer.from(
      latin(ged(ACCENTED))
        .toString('latin1')
        .replace(/[\x80-\xff]/g, c => Buffer.from(c, 'utf8').toString('latin1')),
    ),
  };
  for (const [how, bytes] of Object.entries(files)) {
    const r = await open(bytes);
    assert.equal(NAMED(r.people[0]), WANT, how);
    assert.equal(r.kind, 'ged');
  }
});

test('ANSEL letters that aren’t accents, and every kind of line ending', async () => {
  const r = await open(
    Buffer.concat([
      Buffer.from(ged('0 @I1@ INDI\n1 NAME X /Y/\n', 'ANSEL').replace('X /Y/', '')).subarray(0, 0),
      Buffer.from('0 HEAD\r1 CHAR ANSEL\r0 @I1@ INDI\r1 NAME '),
      Buffer.from([0xb1]),
      Buffer.from('ukasz /'),
      Buffer.from([0xa2]),
      Buffer.from('re'),
      Buffer.from([0xcf]),
      Buffer.from('/\r0 TRLR'),
    ]),
  );
  assert.equal(M.birthName(r.people[0]), 'łukasz Øreß');
});

test('old DOS letters', async () => {
  const r = await open(
    Buffer.concat([
      Buffer.from('0 HEAD\n1 CHAR IBMPC\n0 @I1@ INDI\n1 NAME Ren'),
      Buffer.from([0x82]),
      Buffer.from(' /M'),
      Buffer.from([0x81]),
      Buffer.from('ller/\n0 TRLR\n'),
    ]),
  );
  assert.equal(M.birthName(r.people[0]), 'René Müller');
});

/* ---- wrong files ---- */

test('wrong files get a helpful answer', async () => {
  await fails(Buffer.alloc(0), 'a.ged', /empty/);
  await fails(Buffer.from(' \n '), 'a.ged', /empty/);
  await fails(Buffer.from('%PDF-1.7 …'), 'tree.pdf', /PDF/);
  await fails(Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0]), 'a.png', /picture/);
  await fails(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]), 'a.jpg', /picture/);
  await fails(Buffer.from('anything'), 'Smith.ftm', /Family Tree Maker/);
  await fails(Buffer.from('SQLite format 3\0'), 'Smith.rmtree', /RootsMagic/);
  await fails(Buffer.from('anything'), 'Smith.paf', /Personal Ancestral File/);
  await fails(Buffer.from('SQLite format 3\0'), 'renamed.ged', /program/);
  await fails(Buffer.from('PK\x03\x04 broken'), 'a.zip', /zip/);
  await fails(Buffer.from('<!doctype html><p>Hello'), 'a.html', /web page/);
  await fails(Buffer.from('Dear Gran, here is the tree'), 'letter.txt', /GEDCOM/);
  await fails(Buffer.from(ged('0 @F1@ FAM')), 'a.ged', /no people/);
  await fails(Buffer.from('{"people":[{"id":'), 'a.json', /damaged/);
  await fails(Buffer.from('{"cats":[]}'), 'a.json', /people/);
  await fails(Buffer.from('{"people":[]}'), 'a.json', /no people/);
  await fails(Buffer.from('<script type="application/json" id="family-data">null</script>'), 'a.html', /example/);
});

/** A zip with one file in it. */
const zip = (name, data) => {
  const packed = zlib.deflateRawSync(data),
    n = Buffer.from(name),
    local = Buffer.alloc(30),
    dir = Buffer.alloc(46),
    end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(n.length, 26);
  dir.writeUInt32LE(0x02014b50);
  dir.writeUInt16LE(8, 10);
  dir.writeUInt32LE(packed.length, 20);
  dir.writeUInt32LE(data.length, 24);
  dir.writeUInt16LE(n.length, 28);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46 + n.length, 12);
  end.writeUInt32LE(30 + n.length + packed.length, 16);
  return Buffer.concat([local, n, packed, dir, n, end]);
};
test('a .ged inside a zip is opened, and a zip without one is explained', async () => {
  const r = await open(zip('tree/My_Family.ged', Buffer.from(ged(ACCENTED))), 'download.zip');
  assert.equal(NAMED(r.people[0]), WANT);
  assert.equal(r.title, 'My Family');
  await fails(zip('photo.txt', Buffer.from('hello')), 'a.zip', /zip/);
});

/* ---- names ---- */

test('names in all their forms', () => {
  const p = one('1 NAME Dr. John Robert /Smith/ Jr.\n2 NPFX Dr.\n2 NSFX Jr.\n2 NICK Jack\n1 SEX M\n1 TITL Mayor of Ely');
  assert.deepEqual([p.given, p.surname, p.title], ['John Robert', 'Smith', 'Dr., Mayor of Ely, Jr.']);
  assert.deepEqual(
    p.events.map(e => [e.type, e.text]),
    [['Also known as', 'Jack']],
  );
  const w = one(
    '1 NAME Mary /Dray/\n2 _MARNM Holloway\n1 NAME Mary /Holloway/\n2 TYPE married\n1 NAME Polly /Dray/\n2 TYPE aka\n1 SEX F',
  );
  assert.deepEqual([w.given, w.surname, w.known, w.events[0].text], ['Mary', 'Dray', 'Holloway', 'Polly Dray']);
  const m = one('1 NAME Mary /Holloway/\n2 TYPE married\n1 NAME Mary /Dray/\n2 TYPE birth');
  assert.deepEqual([m.surname, m.known], ['Dray', 'Holloway']);
});
test('missing, unknown and unusual names', () => {
  assert.equal(M.birthName(one('1 NAME //')), 'Name not known');
  assert.equal(M.birthName(one('1 SEX F')), 'Name not known');
  assert.equal(M.birthName(one('1 NAME [--?--] /Unknown/')), 'Name not known');
  assert.equal(M.birthName(one('1 NAME Unknown /Dray/')), 'Dray');
  assert.equal(M.birthName(one('1 NAME Cher')), 'Cher');
  assert.equal(M.birthName(one('1 NAME John /Smith')), 'John Smith');
  assert.equal(M.birthName(one('1 NAME\n2 GIVN Ana\n2 SPFX de\n2 SURN Luz')), 'Ana de Luz');
  assert.equal(M.birthName(one('1 NAME /Nagy/ Ilona')), 'Nagy Ilona');
  assert.equal(M.birthName(one('1 NAME HILL, Tom')), 'Tom HILL');
});
test('events are named the way a person would say them, and files give the family its name', async () => {
  const p = one(
    '1 NAME A /B/\n1 EVEN\n2 TYPE MilitaryService\n1 EVEN\n2 TYPE Alt. Birth\n2 DATE 1850\n1 FACT Miner\n2 TYPE Occupation\n1 EVEN\n2 TYPE WonTheCup',
  );
  assert.deepEqual(
    p.events.map(e => e.type),
    ['Military service', 'Birth, another record', 'Job', 'Won the cup'],
  );
  const names = {
    'Smith Family Tree.ged': 'Smith Family Tree',
    'smith-family-tree-2024-03-01 (2).ged': 'Smith family tree',
    'my_tree.ged': 'My tree',
    'Smith-Jones.ged': 'Smith-Jones',
    '.ged': 'My family',
  };
  for (const [file, title] of Object.entries(names)) assert.equal((await open(ged('0 @I1@ INDI'), file)).title, title, file);
});
test('living and private people are kept and marked', async () => {
  const r = await open(
    ged('0 @I1@ INDI\n1 NAME Living /Dray/\n0 @I2@ INDI\n1 NAME Private //\n0 @I3@ INDI\n1 NAME Ann /Dray/\n1 RESN confidential'),
  );
  assert.deepEqual(
    r.people.map(p => p.living),
    [true, true, true],
  );
  assert.equal(r.people.length, 3);
  assert.ok(r.warnings.some(w => /2 living people/.test(w)));
});

/* ---- births, deaths and dates ---- */

test('christenings and burials stand in for missing births and deaths', () => {
  const p = one('1 NAME A /B/\n1 CHR\n2 DATE 3 MAR 1820\n2 PLAC Ely\n1 BURI\n2 DATE 9 JUN 1890');
  assert.equal(p.birth.date, 'about 1820');
  assert.equal(p.birth.place, '');
  assert.equal(p.death.date, 'about 1890');
  assert.equal(p.living, false);
  assert.equal(one('1 NAME A /B/\n1 BIRT\n2 DATE 1 JAN 1819\n1 CHR\n2 DATE 3 MAR 1820').birth.date, '1 January 1819');
  const grown = people(
    '0 @I1@ INDI\n1 NAME A /B/\n1 BAPM\n2 DATE 1840\n0 @I2@ INDI\n1 BIRT\n2 DATE 1838\n0 @F1@ FAM\n1 HUSB @I1@\n1 CHIL @I2@',
  );
  assert.equal(grown.I1.birth, undefined, 'baptised as a grown-up');
});
test('dates as programs write them', () => {
  const d = (v, more = {}) => M.gedToDate(v, more),
    same = {
      '14 JUN 1852': '14 June 1852',
      'ABT 1852': 'about 1852',
      'CAL 1852': 'about 1852',
      'EST 1852': 'about 1852',
      'Abt. 1852': 'about 1852',
      'BEF JUN 1852': 'before June 1852',
      'BET 1850 AND 1852': 'between 1850 and 1852',
      'BET 3 AND 5 MAR 1820': 'between 3 March 1820 and 5 March 1820',
      'FROM 1850 TO 1852': 'from 1850 to 1852',
      'FROM 1850': 'from 1850',
      'TO 1852': 'until 1852',
      '11 FEB 1699/00': '11 February 1699/00',
      '@#DJULIAN@ 25 MAR 1700': '25 March 1700',
      'JULIAN 25 MAR 1700': '25 March 1700',
      'INT 1820 (the year of the flood)': '1820 (the year of the flood)',
      '(the year of the flood)': 'the year of the flood',
      '31 APR 1820': 'April 1820 (31 APR 1820)',
      'Easter 1820': 'about 1820 (Easter 1820)',
      '1820 or 1822': 'between 1820 and 1822 (1820 or 1822)',
      893: '893',
      'ABT 45 BC': 'about 45 BC',
      '44 B.C.': '44 BC',
      '@#DFRENCH R@ 11 NIVO 6': '11 Nivôse year 6 (French republican calendar)',
      'FRENCH_R 11 NIVO 6': '11 Nivôse year 6 (French republican calendar)',
      '@#DHEBREW@ 13 CSH 5760': '13 Cheshvan 5760 (Hebrew calendar)',
      UNKNOWN: '',
      '?': '',
      Deceased: '',
      '': '',
    };
  for (const [raw, read] of Object.entries(same)) assert.equal(d(raw), read, raw);
  assert.equal(M.parseDate('about 1820 (Easter 1820)').y, 1820);
  assert.equal(M.parseDate('11 Nivôse year 6 (French republican calendar)'), null);
  assert.equal(M.parseDate('about 45 BC'), null);
  assert.equal(d('45'), '45', 'could be 1945, so it’s left alone');
  assert.equal(d('ABT 45', { early: true }), 'about AD 45');
  assert.equal(d('', { phrase: 'After the harvest' }), 'After the harvest');
});
test('notes: long lines, web page tags, shared notes and broken lines', () => {
  const p = people(
    '0 @I1@ INDI\n1 NAME A /B/\n1 NOTE First par\n2 CONC t\n2 CONT <p>Second &amp; last</p>\n1 NOTE @N1@\n0 @N1@ NOTE Shared words\nwith a stray line',
  ).I1;
  assert.equal(p.notes, 'First part\nSecond & last\n\nShared words\nwith a stray line');
});

/* ---- families ---- */

const trio = (fam, more = '') =>
  people(
    `0 @A@ INDI\n1 NAME Ann /Dray/\n1 SEX F\n0 @B@ INDI\n1 NAME Bea /Lunt/\n1 SEX F\n0 @C@ INDI\n1 NAME Cy /Dray/\n${more}0 @F@ FAM\n${fam}`,
  );
test('nobody is dropped from a family', () => {
  assert.deepEqual(trio('1 HUSB @A@\n1 WIFE @B@\n1 CHIL @C@').C.parents, ['ged-A', 'ged-B'], 'two mothers');
  assert.deepEqual(trio('1 HUSB @A@\n1 HUSB @B@\n1 CHIL @C@').C.parents, ['ged-A', 'ged-B'], 'both called HUSB');
  assert.deepEqual(trio('1 WIFE @A@\n1 WIFE @B@\n1 CHIL @C@').C.parents, ['ged-A', 'ged-B'], 'both called WIFE');
  assert.deepEqual(trio('1 HUSB @A@\n1 CHIL @C@').C.parents, [null, 'ged-A'], 'a mother called HUSB');
  assert.deepEqual(trio('1 HUSB @A@\n1 WIFE @B@').A.partners, [{ id: 'ged-B' }]);
});
test('links given from one side only', () => {
  assert.deepEqual(trio('1 WIFE @A@', '1 FAMC @F@\n').C.parents, [null, 'ged-A'], 'the child says so, the family doesn’t');
  assert.deepEqual(trio('1 WIFE @A@\n1 CHIL @C@').C.parents, [null, 'ged-A'], 'the family says so, the child doesn’t');
  const p = people('0 @A@ INDI\n1 SEX F\n1 FAMS @F@\n0 @B@ INDI\n1 SEX M\n1 FAMS @F@\n0 @C@ INDI\n1 FAMC @F@');
  assert.deepEqual(p.C.parents, ['ged-B', 'ged-A'], 'there is no family record at all');
});
test('birth parents come before adopted, foster and step parents', () => {
  const base =
    '0 @A@ INDI\n1 NAME Ann /A/\n1 SEX F\n0 @B@ INDI\n1 NAME Bea /B/\n1 SEX F\n0 @D@ INDI\n1 NAME Dan /D/\n1 SEX M\n0 @E@ INDI\n1 NAME Ed /E/\n1 SEX M\n';
  const p = people(
    `${base}0 @C@ INDI\n1 NAME Cy /D/\n1 FAMC @F1@\n2 PEDI adopted\n1 FAMC @F2@\n2 PEDI birth\n0 @F1@ FAM\n1 HUSB @D@\n1 WIFE @A@\n1 CHIL @C@\n0 @F2@ FAM\n1 HUSB @E@\n1 WIFE @B@\n1 CHIL @C@`,
  ).C;
  assert.deepEqual(p.parents, ['ged-E', 'ged-B']);
  assert.deepEqual(
    p.events.map(e => e.text),
    ['Adopted by Dan D and Ann A'],
  );
  const q = people(
    `${base}0 @C@ INDI\n1 NAME Cy /D/\n0 @F1@ FAM\n1 HUSB @D@\n1 WIFE @A@\n1 CHIL @C@\n2 _FREL Step\n2 _MREL Natural\n0 @F2@ FAM\n1 HUSB @E@\n1 CHIL @C@\n2 _FREL Natural`,
  ).C;
  assert.deepEqual(q.parents, ['ged-E', 'ged-A'], 'a stepfather with the birth mother');
  assert.deepEqual(
    people(`${base}0 @C@ INDI\n1 FAMC @F1@\n2 PEDI adopted\n0 @F1@ FAM\n1 HUSB @D@\n1 WIFE @A@\n1 CHIL @C@`).C.parents,
    ['ged-D', 'ged-A'],
    'adoptive parents when they are the only ones',
  );
});
test('a ring of ancestors is cut where the dates are impossible', async () => {
  const r = await open(
    ged(
      '0 @A@ INDI\n1 NAME Old /Oak/\n1 SEX M\n1 BIRT\n2 DATE 1800\n0 @B@ INDI\n1 NAME Mid /Oak/\n1 SEX M\n1 BIRT\n2 DATE 1830\n0 @C@ INDI\n1 NAME Young /Oak/\n1 SEX M\n1 BIRT\n2 DATE 1860\n0 @1@ FAM\n1 HUSB @A@\n1 CHIL @B@\n0 @2@ FAM\n1 HUSB @B@\n1 CHIL @C@\n0 @3@ FAM\n1 HUSB @C@\n1 CHIL @A@\n0 @4@ FAM\n1 HUSB @A@\n1 WIFE @A@\n1 CHIL @A@',
    ),
  );
  assert.deepEqual(
    r.people.map(p => p.parents),
    [
      [null, null],
      ['ged-A', null],
      ['ged-B', null],
    ],
  );
  assert.ok(
    r.warnings.some(w => /Young Oak.*Old Oak/.test(w)),
    r.warnings.join(),
  );
});
test('two people with one number are both kept', async () => {
  const r = await open(ged('0 @I1@ INDI\n1 NAME Ann /Oak/\n0 @I1@ INDI\n1 NAME Bob /Elm/\n0 INDI\n1 NAME Cat /Ash/'));
  assert.deepEqual(r.people.map(M.birthName), ['Ann Oak', 'Bob Elm', 'Cat Ash']);
  assert.equal(new Set(r.people.map(p => p.id)).size, 3);
  assert.ok(r.warnings.length);
});
test('sources, links and places on the map', async () => {
  const r = await open(
    ged(
      '0 @I1@ INDI\n1 NAME Ann /Oak/\n1 BIRT\n2 DATE 1850\n2 PLAC Ely, , Cambridgeshire\n3 MAP\n4 LATI N52.4\n4 LONG W0.26\n2 SOUR @S1@\n3 PAGE Page 7\n3 DATA\n4 WWW https://example.org/7\n0 @S1@ SOUR\n1 TITL Parish register\n1 AUTH St Mary',
    ),
  );
  assert.deepEqual(r.sources, [
    { id: 'src-S1-1', title: 'Parish register', url: 'https://example.org/7', note: 'Page 7. St Mary' },
  ]);
  assert.deepEqual(r.people[0].sources, ['src-S1-1']);
  assert.deepEqual(r.places, { 'Ely, Cambridgeshire': { name: 'Ely', lat: 52.4, lon: -0.26, country: 'Cambridgeshire' } });
});
test('identity numbers and contact details are never brought in', () => {
  const p = one(
    '1 NAME Ann /Oak/\n1 SSN 123-45-6789\n1 EMAIL ann@example.org\n1 PHON 01234 567890\n1 RESI\n2 EMAIL ann@example.org\n2 ADDR 1 High Street',
  );
  assert.ok(!/6789|example\.org|01234|High Street/.test(JSON.stringify(p)));
});

/* ---- nonsense must never crash it ---- */

test('damaged files either open or explain themselves', async () => {
  const whole = Buffer.from(
    ged(
      '0 @I1@ INDI\n1 NAME Ann /Oak/\n1 BIRT\n2 DATE BET 1850 AND\n2 PLAC ,,\n1 FAMC @F1@\n1 FAMS @F9@\n0 @I2@ INDI\n1 NAME /\n1 NOTE @@x\n0 @F1@ FAM\n1 HUSB @I2@\n1 HUSB\n1 CHIL @I1@\n1 MARR Y\n2 DATE FROM',
    ),
  );
  let seed = 7;
  const next = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 1500; i++) {
    const b = Buffer.from(whole.subarray(0, i % 3 ? whole.length : next(whole.length)));
    for (let k = 0; k < 6 && b.length; k++) b[next(b.length)] = next(256);
    try {
      const r = await open(b);
      const x = M.makeIndex(r);
      for (const p of r.people) {
        M.lifeSpan(x, p);
        M.mayBeLiving(x, p);
        M.relation(x, r.rootId, p.id);
      }
      M.shareSafe({ ...r });
      M.toGedcom(r);
    } catch (e) {
      assert.equal(e.constructor, Error, e.stack);
      assert.ok(e.message.length > 20);
    }
  }
});

/* ---- Kinwheel's own files ---- */

const KIN = {
  format: 'kinwheel/1',
  title: 'The Oaks',
  fileId: 'x',
  rootId: 'a',
  people: [
    {
      id: 'a',
      given: 'Ann',
      surname: 'Oak',
      sex: 'F',
      birth: { date: '1990', place: 'Ely' },
      parents: ['b', null],
      partners: ['c'],
      unsure: true,
      photo: 'd',
    },
    { id: 'b', name: 'Bob Oak' },
    { id: 'c', given: 'Cat', birth: 1991 },
  ],
  documents: [
    { id: 'd', title: 'Ann', src: 'data:image/png;base64,AAAA', w: 10, h: 12, people: ['a'] },
    { id: 'bad', title: 'x', src: 'https://example.org/spy.png' },
  ],
  sources: [{ id: 's', title: 'Book', url: 'javascript:alert(1)' }],
  places: { Ely: { name: 'Ely', lat: 52.4, lon: 0.26, country: 'England' }, Bad: { lat: 'x' } },
};
test('a Kinwheel .json and a saved page', async () => {
  const page = `<!doctype html><html><script type="application/json" id="family-data">${JSON.stringify(KIN).replace(/</g, '\\u003c')}</script><script>throw 1</script></html>`;
  for (const [text, name] of [
    [JSON.stringify(KIN), 'oaks.json'],
    [page, 'oaks.html'],
  ]) {
    const r = await open(text, name),
      [a, b, c] = r.people;
    assert.equal(r.kind, 'kinwheel');
    assert.equal(r.title, 'The Oaks');
    assert.equal(r.rootId, 'a');
    assert.deepEqual(a.parents, ['b', null]);
    assert.deepEqual(a.partners, [{ id: 'c' }]);
    assert.equal(a.unsure, true);
    assert.equal(M.birthName(b), 'Bob Oak');
    assert.equal(c.birth.date, '1991');
    assert.deepEqual(
      r.documents.map(d => d.id),
      ['d'],
      'pictures from the internet are never loaded',
    );
    assert.equal(r.sources[0].url, '');
    assert.deepEqual(Object.keys(r.places), ['Ely']);
  }
});
test('a hand-written family with mistakes opens with warnings', async () => {
  const r = await open(
    JSON.stringify([{ id: 'a', given: 'Ann', parents: ['a', 'ghost'] }, { id: 'a', given: 'Bob' }, { given: 'Cat' }, 7, null]),
    'x.json',
  );
  assert.equal(r.people.length, 3);
  assert.deepEqual(r.people[0].parents, [null, null]);
  assert.ok(r.warnings.some(w => w.includes('ghost')));
  assert.equal(new Set(r.people.map(p => p.id)).size, 3);
});

/* ---- there and back ---- */

test('writing a .ged and reading it again gives the same family', () => {
  const p = (id, given, surname, sex, more = {}) => ({
    id,
    given,
    surname,
    known: '',
    sex,
    parents: [null, null],
    partners: [],
    events: [],
    notes: '',
    ...more,
  });
  const data = {
    title: 'The Oaks & Elms',
    rootId: 'kid',
    sources: [
      { id: 'reg', title: 'Parish register', url: 'https://example.org/a_b', note: 'Page 7' },
      { id: 'bk', title: 'Family bible', url: '', note: '' },
    ],
    people: [
      p('kid', 'Ann', 'Oak', 'F', {
        birth: { date: '14 June 1852', place: 'Ely, Cambridgeshire' },
        death: { date: 'about 1920 (Easter 1920)', place: '' },
        parents: ['dad', 'mum'],
        unsure: true,
        notes: 'Line one\n\nMail: a@b.org ' + 'long words '.repeat(60).trim() + '\n  indented @I1@',
        sources: ['reg', 'bk'],
        title: 'Dr, Mayor of Ely, Jr',
        known: 'Elm',
        shown: 'Lady Elm',
      }),
      p('dad', 'Bob', 'Oak', 'M', {
        birth: { date: 'between 1820 and 1822', place: '' },
        death: { date: '', place: '' },
        partners: [{ id: 'mum', married: { date: '11 February 1849/50', place: 'Ely' } }],
        events: [
          { type: 'Job', date: 'from 1840 to 1850', place: 'Ely', text: 'Smith' },
          { type: 'Won a cow', date: 'before 1849', place: '', text: 'At the fair' },
        ],
      }),
      p('mum', 'Cat', 'Ash', 'F', { birth: { date: '1 January 893', place: '' }, death: { date: 'about 45 BC', place: 'Rome' } }),
      p('two', 'Dee', 'Fir', 'F', { living: true, partners: [{ id: 'three' }] }),
      p('three', 'Eve', 'Yew', 'F', { birth: { date: '11 Nivôse year 6 (French republican calendar)', place: '' } }),
      p('baby', 'Flo', 'Fir', '', { parents: ['two', 'three'] }),
      p('single', 'Gil', 'Fir', 'M', { parents: [null, 'baby'] }),
      p('noname', '', '', ''),
    ],
  };
  const r = M.readGedcom(M.toGedcom(data)),
    ids = new Map(r.people.map((q, i) => [q.id, data.people[i].id])),
    src = new Map(r.sources.map((s, i) => [s.id, data.sources[i].id]));
  const same = q => ({
    given: q.given,
    surname: q.surname,
    known: q.known,
    shown: q.shown || '',
    title: q.title || '',
    sex: q.sex,
    birth: q.birth || null,
    death: q.death || null,
    events: q.events,
    notes: q.notes,
    unsure: Boolean(q.unsure),
    living: q.death ? false : (q.living ?? null),
  });
  assert.deepEqual(r.people.map(same), data.people.map(same));
  assert.deepEqual(
    r.people.map(q => q.parents.map(x => ids.get(x) || null)),
    data.people.map(q => q.parents),
  );
  assert.deepEqual(
    r.people.map(q => (q.sources || []).map(s => src.get(s))),
    data.people.map(q => q.sources || []),
  );
  assert.deepEqual(
    r.sources.map(({ id, ...s }) => s),
    data.sources.map(({ id, ...s }) => s),
  );
  assert.equal(r.title, data.title);
  assert.equal(ids.get(r.rootId), 'kid');
  assert.deepEqual(r.people[1].partners[0].married, data.people[1].partners[0].married);
  assert.deepEqual(r.warnings, []);
  assert.ok(
    M.toGedcom(data)
      .split('\r\n')
      .every(l => l.length < 256 && /^(\d \S|$)/.test(l)),
    'lines other programs can read',
  );
});

/* ---- speed, the build and the written guide ---- */

test('30,000 people are read in under two seconds', async () => {
  const lines = [];
  for (let i = 1; i <= 30000; i++)
    lines.push(
      `0 @I${i}@ INDI`,
      `1 NAME Name${i} /Family${i % 900}/`,
      `1 SEX ${i % 2 ? 'M' : 'F'}`,
      '1 BIRT',
      `2 DATE ${1 + (i % 28)} JUN ${1500 + (i % 500)}`,
      `2 PLAC Town ${i % 700}, County`,
      '2 SOUR @S1@',
      `3 PAGE ${i % 5000}`,
      '1 DEAT',
      `2 DATE ABT ${1560 + (i % 460)}`,
      '1 NOTE Some words',
      '2 CONT and some more',
    );
  for (let i = 1; i < 10000; i++)
    lines.push(`0 @F${i}@ FAM`, `1 HUSB @I${2 * i + 1}@`, `1 WIFE @I${2 * i}@`, `1 CHIL @I${i}@`, '1 MARR', '2 DATE 1700');
  const bytes = Buffer.from(ged(lines.join('\n') + '\n0 @S1@ SOUR\n1 TITL Register')),
    t = performance.now(),
    r = await open(bytes);
  assert.equal(r.people.length, 30000);
  assert.ok(performance.now() - t < 2000, `took ${Math.round(performance.now() - t)} ms`);
});

test('the example in docs/format.md builds into a page', async () => {
  const guide = fs.readFileSync(path.join(here, '../docs/format.md'), 'utf8'),
    json = /```json\n(\{\n[\s\S]*?"format": "kinwheel\/1"[\s\S]*?)\n```/.exec(guide)[1],
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kin-'));
  try {
    fs.writeFileSync(path.join(dir, 'family.json'), json);
    fs.mkdirSync(path.join(dir, 'pictures'));
    fs.writeFileSync(
      path.join(dir, 'pictures', 'tilda.png'),
      Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
    );
    const said = execFileSync(process.execPath, [path.join(here, '../build.mjs'), path.join(dir, 'family.json')], {
        encoding: 'utf8',
      }),
      r = await open(fs.readFileSync(path.join(dir, 'family.html')), 'family.html');
    assert.match(said, /5 people, 3 generations/);
    assert.match(said, /1 picture put in/);
    assert.ok(!said.includes('Note:'), said);
    assert.equal(r.people.length, 5);
    assert.equal(r.documents[0].w, 1);
    assert.equal(r.warnings.length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});
