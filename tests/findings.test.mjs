// node --test tests/findings.test.mjs    Every name here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { readFindings, fitFindings, applyFindings, missingPlaces, writeRequest, looseJson, Found } = createRequire(
  import.meta.url,
)('../src/findings.js');

const person = (id, given, surname, sex, over = {}) => ({
  id,
  given,
  surname,
  known: '',
  sex,
  parents: [null, null],
  partners: [],
  events: [],
  notes: '',
  ...over,
});
const family = () => ({
  format: 'kinwheel/1',
  title: 'Harker',
  fileId: 't',
  rootId: 'r',
  sources: [],
  documents: [],
  places: {},
  people: [
    person('r', 'Nell', 'Harker', 'F', {
      living: true,
      birth: { date: '4 June 1988', place: 'Hexham, England' },
      parents: ['d', null],
    }),
    person('d', 'Colin', 'Harker', 'M', { birth: { date: '1955', place: 'Durham, England' }, parents: ['g', null] }),
    person('g', 'Wilfred', 'Harker', 'M', {
      birth: { date: '1890', place: 'Whitby, England' },
      death: { date: '1971', place: 'Whitby, England' },
      parents: ['gg', null],
      partners: [{ id: 'gw' }],
    }),
    person('gw', 'Edith', 'Marrow', 'F', { birth: { date: 'about 1895' }, death: { date: '1960' } }),
    person('gg', 'Thomas', 'Harker', 'M', { birth: { date: '1851' }, death: { date: '1910' } }),
  ],
});
const src = (words = 'Thomas, son of Mary Holt', url = 'https://records.example.org/a/1') => [
  { title: 'Whitby parish register', url, words },
];
const fit = (text, d = family()) => fitFindings(d, readFindings(typeof text === 'string' ? text : JSON.stringify(text)));

const TIDY = JSON.stringify(
  {
    kinwheel: 1,
    people: [
      {
        ref: 'new1',
        is: 'mother',
        of: 'gg',
        given: 'Mary',
        surname: 'Holt',
        sex: 'F',
        born: 'about 1826',
        bornPlace: 'Leeds, England',
        died: '1890',
        diedPlace: '',
        sure: 'certain',
        why: 'The register names them both.',
        sources: src(),
      },
      {
        ref: 'new2',
        is: 'father',
        of: 'new1',
        given: 'Amos',
        surname: 'Holt',
        sex: 'M',
        born: '1799',
        sure: 'likely',
        why: 'Same street in 1841.',
        sources: src('Amos Holt, Mary Holt'),
      },
    ],
    facts: [
      {
        person: 'gg',
        what: 'Census',
        date: '1881',
        place: 'Whitby, England',
        text: 'A cooper',
        sure: 'certain',
        why: '',
        sources: src('Thomas Harker, 30, cooper'),
      },
    ],
    questions: ['Did Thomas have a brother?'],
  },
  null,
  2,
);

const MESSY = `Of course. Here is what I found [1], after a long look {really}.

\`\`\`json
{
  “people”: [ // two people
    { 'ref': 'new1', 'relation': 'Mother of', of: "gg", "name": "Mary Holt",
      "born": {"date": "c. 1826", "place": "Leeds, England"}, "why": "It says "Mary, his mother", which fits", confidence: "High",
      "source": {"title": "Parish register", "link": "[register](https://records.example.org/a/1)", "quote": “Thomas, son of Mary Holt”,}, },
    { "ref": "new2", "is": "father", "of": "new1", "given": "Amos", "surname": "Holt", "born": "1799?",
      "sources": ["https://records.example.org/a/2"], },
  ],
  "facts": [ { "person": "Wilfred Harker", "what": "Job", "text": "It’s said he was a cooper", "sure": "possible" }, ]
}
\`\`\`
Let me know if you'd like me to go further back.`;

const BAD = JSON.stringify({
  people: [
    {
      ref: 'a',
      is: 'mother',
      of: 'gg',
      given: '<img src=x onerror=alert(1)>Mary',
      surname: 'Holt',
      born: '1860',
      sure: 'certain',
      sources: [{ title: '<b>x</b>', url: 'javascript:alert(1)', words: 'y'.repeat(9000) }],
    },
    { ref: 'b', is: 'father', of: 'nobody', given: 'Amos', surname: 'Holt', sure: 'certain', sources: src() },
    { ref: 'c', is: 'father', of: 'g', given: 'Silas', surname: 'Vane', sure: 'certain', sources: src() },
    { ref: 'd1', is: 'mother', of: 'd1', given: 'Loop', surname: 'Loop', sure: 'certain', sources: src() },
    { is: 'mother', of: 'd', given: 'Unknown', surname: '' },
    7,
    null,
    'text',
  ],
  facts: [
    { person: 'g', what: 'born', date: '1892', sure: 'certain', sources: src() },
    { person: 'gg', what: 'died', date: '40 Octember 1911', sure: 'certain' },
  ],
});

test('a tidy answer is read, fitted and added', () => {
  const f = readFindings(TIDY),
    items = fitFindings(family(), f),
    before = family(),
    next = applyFindings(
      before,
      items.filter(x => x.tick),
      new Date(2026, 11, 23),
    );
  assert.deepEqual(f.problems, []);
  assert.equal(f.people.length, 2);
  assert.deepEqual(f.questions, ['Did Thomas have a brother?']);
  assert.deepEqual(
    items.map(x => [x.does, x.title, x.sub, x.tick]),
    [
      ['person', 'Mary Holt', 'Mother of Thomas Harker', true],
      ['person', 'Amos Holt', 'Father of Mary Holt', true],
      ['fact', 'Thomas Harker', 'Census in 1881 in Whitby, England. A cooper', true],
    ],
  );
  assert.equal(items[0].detail, 'Born about 1826 in Leeds, England. Died in 1890');
  assert.deepEqual(before, family(), 'the family passed in is left alone');
  const thomas = next.people.find(p => p.id === 'gg'),
    mary = next.people.find(p => p.id === thomas.parents[1]),
    amos = next.people.find(p => p.id === mary.parents[0]);
  assert.equal(mary.given, 'Mary');
  assert.equal(mary.unsure, true);
  assert.equal(amos.surname, 'Holt');
  assert.equal(thomas.unsure, undefined);
  assert.equal(thomas.events[0].text, 'A cooper');
  assert.match(mary.notes, /23 December 2026, marked certain/);
  const source = next.sources.find(s => s.id === mary.sources[0]);
  assert.equal(source.url, 'https://records.example.org/a/1');
  assert.match(source.note, /son of Mary Holt/);
  assert.equal(new Set(next.sources.map(s => s.id)).size, next.sources.length);
});

test('a messy answer is mended', () => {
  const f = readFindings(MESSY),
    [mary, amos] = f.people;
  assert.deepEqual(
    [mary.given, mary.surname, mary.is, mary.of, mary.sure, mary.birth.date, mary.birth.place],
    ['Mary', 'Holt', 'mother', 'gg', 'certain', 'about 1826', 'Leeds, England'],
  );
  assert.equal(mary.why, 'It says "Mary, his mother", which fits');
  assert.deepEqual(mary.sources[0], {
    title: 'Parish register',
    url: 'https://records.example.org/a/1',
    words: 'Thomas, son of Mary Holt',
  });
  assert.equal(amos.birth.date, 'about 1799');
  assert.equal(amos.sure, 'possible');
  assert.equal(amos.sources[0].title, 'records.example.org');
  assert.ok(f.problems.some(p => /Amos Holt.*how sure/.test(p)));
  const items = fit(MESSY);
  assert.deepEqual(
    items.map(x => [x.does, x.tick]),
    [
      ['person', true],
      ['person', false],
      ['fact', false],
    ],
  );
});

test('a bad answer adds nothing', () => {
  const f = readFindings(BAD),
    items = fitFindings(family(), f);
  assert.ok(!JSON.stringify(f).match(/[<>]|javascript/));
  assert.ok(f.people[0].sources[0].words.length <= 500);
  assert.deepEqual(
    items.map(x => x.does),
    ['wrong', 'wrong', 'clash', 'wrong', 'clash'],
  );
  assert.match(items[0].reason, /born after Thomas Harker/);
  assert.match(items[1].reason, /Nobody in your tree/);
  assert.match(items[2].reason, /already has Thomas Harker as the father/);
  assert.match(items[4].reason, /Your tree says 1890, Whitby, England/);
  assert.ok(f.problems.some(p => /without a name/.test(p)));
  assert.ok(f.problems.some(p => /Octember/.test(p)));
  assert.deepEqual(applyFindings(family(), items), family());
});

test('text with no answer in it says so plainly', () => {
  for (const [t, re] of [
    ['', /nothing to read/],
    ['I found nobody, sorry.', /no answer block/],
    ['{ hello: 1 }', /can’t be read/],
    ['{"people":[],"facts":[]}', /back up/],
    ['x'.repeat(500000), /too long/],
  ])
    assert.match(readFindings(t).problems[0], re);
  assert.match(readFindings(writeRequest(family(), missingPlaces(family())).text).problems[0], /That is the request/);
});

test('an answer that stops half way keeps the whole entries', () => {
  const f = readFindings(TIDY.slice(0, TIDY.indexOf('"Amos"') + 3));
  assert.equal(f.people.length, 1);
  assert.match(f.problems[0], /stops part way/);
});

test('hostile text does not hang or poison anything', () => {
  const t = Date.now();
  for (const s of [
    '{'.repeat(200000),
    '[{"'.repeat(60000),
    '{"a":"'.repeat(50000),
    '" '.repeat(150000),
    '{"people":[' + '{"given":"A","is":"father","of":"g"},'.repeat(9000),
  ])
    readFindings(s);
  assert.ok(Date.now() - t < 4000, `${Date.now() - t} ms`);
  readFindings(
    '{"__proto__":{"people":[]},"people":[{"__proto__":{"x":1},"constructor":{"prototype":{"y":1}},"is":"father","of":"g","given":"A"}]}',
  );
  assert.equal({}.x, undefined);
  assert.equal({}.y, undefined);
});

test('only plain web links survive', () => {
  for (const u of [
    'javascript:alert(1)',
    'data:text/html,x',
    'file:///etc/passwd',
    'https://user:pw@example.org/',
    'http://localhost/',
    'https://',
    'ftp://example.org/',
  ])
    assert.equal(Found.link(u), '', u);
  assert.equal(Found.link('see https://example.org/a?b=1'), 'https://example.org/a?b=1');
});

test('things without a link start unticked, and so does what hangs on them', () => {
  const items = fit({
    people: [
      { ref: 'a', is: 'mother', of: 'gg', given: 'Mary', surname: 'Holt', sure: 'certain' },
      { ref: 'b', is: 'father', of: 'a', given: 'Amos', surname: 'Holt', sure: 'certain', sources: src() },
    ],
  });
  assert.deepEqual(
    items.map(x => x.tick),
    [false, false],
  );
  assert.deepEqual(items[1].needs, ['n1']);
  assert.equal(applyFindings(family(), [items[1]]).people.length, 5, 'Amos can’t be added without Mary');
  assert.equal(applyFindings(family(), items).people.length, 7);
});

test('somebody already there is known, but a missing birthplace still counts', () => {
  const items = fit({
    people: [
      {
        is: 'father',
        of: 'g',
        given: 'Thomas',
        surname: 'Harker',
        born: '1851',
        bornPlace: 'Whitby, England',
        sure: 'certain',
        sources: src(),
      },
    ],
  });
  assert.deepEqual(
    items.map(x => [x.does, x.sub]),
    [
      ['known', 'Father of Wilfred Harker'],
      ['fact', 'Born in Whitby, England'],
    ],
  );
  const next = applyFindings(family(), items),
    t = next.people.find(p => p.id === 'gg');
  assert.deepEqual(t.birth, { date: '1851', place: 'Whitby, England' });
  assert.equal(next.people.length, 5);
});

test('two answers for one place are left for the person to choose', () => {
  const two = n => ({ is: 'mother', of: 'gg', given: n, surname: 'Holt', sure: 'likely', sources: src() }),
    items = fit({ people: [two('Mary'), two('Hannah'), two('Mary')] });
  assert.deepEqual(
    items.map(x => [x.does, x.tick, x.rivals]),
    [
      ['person', false, ['n2']],
      ['person', false, ['n1']],
      ['known', false, []],
    ],
  );
  assert.equal(applyFindings(family(), items).people.length, 6, 'only the first can take the place');
});

test('exact dates never replace vague ones without asking', () => {
  const items = fit({
    facts: [
      { person: 'gg', what: 'born', date: '3 May 1851', sure: 'certain', sources: src() },
      { person: 'gw', what: 'born', date: '1700', sure: 'certain', sources: src() },
    ],
  });
  assert.match(items[0].reason, /more exact/);
  assert.equal(items[1].does, 'clash');
});

test('marriages, children and partners', () => {
  const items = fit({
    people: [
      { ref: 'w', is: 'wife', of: 'gg', given: 'Ruth', surname: 'Penn', born: '1853', sure: 'certain', sources: src() },
      { ref: 'k', is: 'daughter', of: 'gg', given: 'Ivy', surname: 'Harker', born: '1880', sure: 'certain', sources: src() },
    ],
    facts: [
      { person: 'gg', what: 'married', with: 'w', date: '3 May 1874', place: 'Whitby', sure: 'certain', sources: src() },
      { person: 'g', what: 'marriage', date: '1919', sure: 'certain', sources: src() },
      { person: 'gg', what: 'Census', date: '1921', sure: 'certain', sources: src() },
    ],
  });
  assert.deepEqual(
    items.map(x => x.does),
    ['person', 'person', 'fact', 'fact', 'wrong'],
  );
  assert.equal(items[2].sub, 'Married Ruth Penn on 3 May 1874 in Whitby');
  const next = applyFindings(
      family(),
      items.filter(x => x.tick),
    ),
    by = n => next.people.find(p => p.given === n);
  assert.deepEqual(by('Ruth').partners, [{ id: 'gg', married: { date: '3 May 1874', place: 'Whitby' } }]);
  assert.deepEqual(by('Ivy').parents, ['gg', null]);
  assert.equal(by('Ivy').sex, 'F');
  assert.deepEqual(by('Wilfred').partners, [{ id: 'gw', married: { date: '1919' } }]);
});

test('somebody who may be living starts unticked', () => {
  const [x] = fit({
    people: [{ is: 'mother', of: 'r', given: 'Gwen', surname: 'Lark', born: '1958', sure: 'certain', sources: src() }],
  });
  assert.equal(x.tick, false);
  assert.match(x.reason, /may be living/);
});

test('the request is nearest first, short, and holds back living people’s dates', () => {
  const gaps = missingPlaces(family());
  assert.deepEqual(
    gaps.map(g => g.id),
    ['gap:r:1', 'gap:d:1', 'gap:g:1', 'gap:gg:0', 'gap:gg:1'],
  );
  assert.deepEqual(
    gaps.map(g => g.living),
    [true, true, false, false, false],
  );
  const quiet = writeRequest(family(), gaps),
    open = writeRequest(family(), gaps, { withLiving: true });
  for (const secret of ['1988', 'Hexham', '1955', 'Durham']) {
    assert.ok(!quiet.text.includes(secret), secret);
    assert.ok(open.text.includes(secret), secret);
  }
  assert.equal(quiet.living, 2);
  assert.ok(quiet.text.includes('[gg] Thomas Harker, male, born in 1851, died in 1910'));
  assert.ok(quiet.text.length < 5000, quiet.text.length);
  assert.ok(!/undefined|null|NaN/.test(quiet.text));
});

test('loose JSON reads the shapes AIs really send', () => {
  const v = s => JSON.parse(JSON.stringify(looseJson(s, 0).value));
  assert.deepEqual(v('{a:1,"b":[1,2,],}'), { a: '1', b: ['1', '2'] });
  assert.deepEqual(v("{'it': 'it's fine'}"), { it: "it's fine" });
  assert.deepEqual(v('{"a":"x"\n"b":"y"}'), { a: 'x', b: 'y' });
  assert.deepEqual(v('{"a":"one\ntwo","b":None}'), { a: 'one\ntwo', b: null });
  assert.deepEqual(v('{"a":"\\u00e9\\n\\"q\\""}'), { a: 'é\n"q"' });
});
