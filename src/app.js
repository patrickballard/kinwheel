// Start-up, moving between views, saving and search.

const PAGE = document.documentElement.outerHTML; // the untouched page, reused by "Save a copy"
// Opened from disk, Safari takes the page's own rule about scripts to mean any script anywhere, so it is said again more tightly.
if (location.protocol === 'file:')
  document.head.append(el('meta', { 'http-equiv': 'Content-Security-Policy', content: 'script-src file:' }));
const readJson = id => JSON.parse($('#' + id).textContent);
const App = {
  map: readJson('map-data'),
  moments: readJson('moments-data'),
  example: readJson('example-data'),
  data: null,
  ix: null,
  view: null,
  sel: null,
  layout: 'wheel',
  gens: null,
  year: null,
  room: { l: 0, t: 0 },
  docMode: 'gallery',
  timeMode: 'both',
  ptab: 'life',
  undo: [],
  stale: new Set(),
};
const VIEWS = {
  tree: ['Wheel', Tree],
  timeline: ['Timeline', Time],
  places: ['Map', Places],
  documents: ['Photos', Docs],
  numbers: ['Numbers', Numbers],
  story: ['Story', Story],
};

function setData(d) {
  App.data = d;
  App.ix = makeIndex(d);
  App.stale = new Set(Object.keys(VIEWS));
  App.year = null;
  App.near = null;
  $('#familyTitle').textContent = d.title;
  document.title = d.example ? 'Kinwheel: your whole family in one wheel' : `${d.title} · Kinwheel`;
  document.body.toggleAttribute('data-example', Boolean(d.example));
  document.body.toggleAttribute('data-copy', Boolean(App.copy));
  $('#tabs [data-view=story]')?.toggleAttribute('hidden', !d.story);
}

/* ---- moving around: the address after # holds the view and whatever is open ---- */
function go(view, sel) {
  const h = '#' + view + (sel ? '/' + encodeURIComponent(sel) : '');
  location.hash === h ? route() : (location.hash = h);
}
const openSel = sel => {
  hideTip();
  if (!sel.startsWith('person:')) App.ptab = 'life';
  go(App.view, sel);
};
const closeSel = () => go(App.view);

function route() {
  const [v, ...rest] = location.hash.slice(1).split('/'),
    view = VIEWS[v] && (v !== 'story' || App.data.story) ? v : 'tree',
    moved = view !== App.view;
  let sel = null;
  try {
    sel = rest.length ? decodeURIComponent(rest.join('/')) : null;
  } catch {
    sel = null;
  }
  if (Start.on && (sel || view !== 'tree')) Start.leave(false);
  const changed = sel !== App.sel,
    hadPanel = !$('#panel').hidden;
  App.view = view;
  App.sel = sel;
  for (const k of Object.keys(VIEWS)) $('#view-' + k).hidden = k !== view;
  document.body.toggleAttribute('data-scrolls', ['documents', 'timeline', 'numbers', 'story'].includes(view));
  document
    .querySelectorAll('#tabs a')
    .forEach(a => (a.dataset.view === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (moved) {
    hideTip();
    hush();
    drawTools();
  }
  if (App.stale.has(view)) {
    App.stale.delete(view);
    VIEWS[view][1].draw();
  } else if (moved && (view === 'tree' || view === 'places')) VIEWS[view][1].fit(false);
  $('.top-right').inert = false; // first, because closing the panel may hand the focus back to one of these buttons
  const open = sel && !sel.startsWith('doc:') ? drawPanel(changed) : (drawPanel(false), false);
  coverButtons();
  if (view === 'tree') {
    Tree.mark();
    if (open !== hadPanel && !Tree.zoom.touched && App.layout !== 'branches') Tree.fit(!moved);
  }
  if (view === 'places' && (changed || moved)) {
    open !== hadPanel && sel?.startsWith('place:') ? Places.fit() : Places.moved();
  }
  if (sel?.startsWith('doc:') && changed) openViewer(sel.slice(4));
}

/** On a wide window an open panel lies over the buttons in the corner, so the keyboard has to pass them by. */
function coverButtons() {
  $('.top-right').inert = !$('#panel').hidden && !isSmall();
}

function drawTools() {
  const t = $('#tools'),
    m = $('#mode'),
    v = App.view;
  const seg = (key, options, label) => {
    m.setAttribute('role', 'group');
    m.setAttribute('aria-label', label);
    m.replaceChildren(
      ...options.map(([k, text]) =>
        el(
          'button',
          {
            type: 'button',
            'aria-pressed': String(App[key] === k),
            onclick: () => {
              App[key] = k;
              drawTools();
              VIEWS[v][1].draw();
            },
          },
          text,
        ),
      ),
    );
  };
  m.replaceChildren();
  m.removeAttribute('role');
  m.removeAttribute('aria-label');
  if (v === 'documents')
    seg(
      'docMode',
      [
        ['gallery', 'Gallery'],
        ['list', 'List'],
      ],
      'How to show documents',
    );
  if (v === 'timeline')
    seg(
      'timeMode',
      [
        ['both', 'Family and world'],
        ['family', 'Family only'],
      ],
      'What to show',
    );
  const zoom = z => [
    el(
      'div',
      { class: 'zoom', role: 'group', 'aria-label': 'Zoom' },
      el('button', { type: 'button', 'aria-label': 'Zoom out', onclick: () => z.zoom.step(1 / 1.5) }, icon('minus')),
      v === 'tree' ? el('output', { 'aria-live': 'off' }, '100%') : null,
      el('button', { type: 'button', 'aria-label': 'Zoom in', onclick: () => z.zoom.step(1.5) }, icon('plus')),
    ),
    el(
      'button',
      { type: 'button', class: 'btn square', style: { width: '46px' }, 'aria-label': 'Fit to screen', onclick: () => z.fit() },
      icon('fit'),
    ),
  ];
  const kids = [];
  if (v === 'tree') {
    const slots = ancestorSlots(App.ix, App.data.rootId, 40),
      gaps = slots.filter(s => !s.id).length,
      deep = deepest(App.ix, App.data.rootId);
    if (gaps && !App.data.example)
      kids.push(
        el('button', { type: 'button', class: 'btn', onclick: () => openSel('find') }, `${gaps.toLocaleString('en-GB')} to find`),
      );
    if (deep > 4) {
      const s = choose(
        Array.from({ length: deep }, (_, i) => [String(i + 1), `${i + 2} generations`]).slice(1),
        String(Math.min(Tree.chosenGens(deep) || deep, deep)),
      );
      s.setAttribute('aria-label', 'Generations to show');
      s.addEventListener('change', () => {
        App.gens = +s.value;
        Tree.draw();
      });
      kids.push(s);
    }
    const lay = choose(
      [
        ['wheel', 'Wheel'],
        ['fan', 'Fan'],
        ['branches', 'Branches'],
      ],
      App.layout,
    );
    lay.setAttribute('aria-label', 'Tree layout');
    lay.addEventListener('change', () => {
      App.layout = lay.value;
      drawTools();
      Tree.draw();
    });
    kids.push(lay);
    if (App.layout !== 'branches') kids.push(...zoom(Tree));
  }
  if (v === 'places') kids.push(...zoom(Places));
  if (v === 'documents' && !App.data.example)
    kids.push(
      el(
        'button',
        { type: 'button', class: 'btn', onclick: () => pickFile('image/*', addPictures, true) },
        icon('photo'),
        'Add pictures',
      ),
    );
  if (v === 'story') kids.push(el('button', { type: 'button', class: 'btn', onclick: () => print() }, icon('print'), 'Print'));
  t.replaceChildren(...kids);
  if (v === 'tree' && Tree.zoom) Tree.moved();
}

/* ---- changes ---- */
async function commit(change, message, quiet) {
  if (App.data.example) return Start.offer(); // Ada's family is only for looking at
  const next = JSON.parse(JSON.stringify(App.data));
  change(next);
  next.savedAt = new Date().toISOString();
  next.edited = true;
  App.undo.push(App.data);
  if (App.undo.length > 25) App.undo.shift();
  setData(next);
  drawTools();
  route();
  const kept = await Store.set(next.fileId, next);
  if (kept) Families.note(next);
  if (!kept)
    return say('Changed, but this browser can’t keep it. Save a copy before you close the page.', 'Save a copy', saveCopy);
  if (message) quiet ? say(message) : say(message, 'Undo', undo);
}
async function undo() {
  const back = App.undo.pop();
  if (!back) return say('Nothing to undo.');
  setData(back);
  drawTools();
  if (App.sel?.startsWith('person:') && !App.ix.get(App.sel.slice(7))) ((App.sel = null), go(App.view));
  else route();
  await Store.set(back.fileId, { ...back, savedAt: new Date().toISOString() });
  Families.note(back);
  say('Undone.');
}

const today = () => new Date().toISOString().slice(0, 10);
const slug = (title = App.data.title) =>
  title
    .normalize('NFD')
    .replace(/[\u0300-\u036f’']/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'family-tree';
const inScript = o =>
  JSON.stringify(o)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
/** The whole page as one file, holding another family. Used for copies people keep or send. */
function pageWith(data) {
  const swap = (html, id, value) => {
    const open = `<script type="application/json" id="${id}">`,
      a = html.indexOf(open) + open.length,
      b = html.indexOf('</scr' + 'ipt>', a);
    return html.slice(0, a) + inScript(value) + html.slice(b);
  };
  return '<!doctype html>\n' + swap(swap(PAGE, 'family-data', data), 'example-data', null);
}
/** Finds every place first, so the copy can draw its own map without the list of towns. */
async function packed(data) {
  await placesReady();
  return { ...data, places: packPlaces(data) };
}
async function saveCopy() {
  download(`${slug()}-${today()}.html`, pageWith(await packed(App.data)), 'text/html');
  say('Saved a copy to your downloads. It opens in any browser.');
}
async function saveShareCopy() {
  const safe = { ...shareSafe(App.data), fileId: App.data.fileId.replace(/-shared$/, '') + '-shared' };
  delete safe.story; // a story can mention anybody
  download(`${slug(safe.title)}-to-share-${today()}.html`, pageWith(await packed(safe)), 'text/html');
  say('Saved a copy without notes or the details of living people. Look through the photos, captions and places before you send it.');
}

async function mainMenu() {
  if (openMenu?.button === $('#menuBtn')) return closeMenu(true);
  await Families.load();
  const { data } = App,
    own = !data.example,
    short = Families.list.slice(-6),
    row = (title, hint, on, run) => ({ icon: on ? 'tick' : 'person', label: title, hint, run: on ? () => {} : run });
  const switcher = [
    App.example && row(App.example.title, 'The example', !own, () => Families.show(null)),
    ...short.map(f => row(f.title, tally(f.people), own && f.fileId === data.fileId, () => Families.show(f.fileId))),
    own && !Families.list.some(f => f.fileId === data.fileId) && row(data.title, 'The copy you opened', true),
  ].filter(Boolean);
  menu($('#menuBtn'), [
    ...switcher,
    { icon: 'plus', label: own || short.length ? 'Open or start another family' : 'Make yours', run: () => Start.open() },
    ...(Families.list.length ? [{ icon: 'edit', label: 'Rename or remove a family', run: () => Start.manage() }] : []),
    ...(own
      ? [
          '-',
          { icon: 'down', label: 'Save a copy', hint: 'One file with everything in it', run: saveCopy },
          {
            icon: 'lock',
            label: 'Save a copy to share',
            hint: 'Leaves out living people’s details and all notes',
            run: saveShareCopy,
          },
          {
            icon: 'file',
            label: 'Download a family tree file (.ged)',
            hint: 'For other family tree sites. Includes living people',
            run: () => {
              download(`${slug()}-${today()}.ged`, toGedcom(data), 'text/plain');
              say('Downloaded.');
            },
          },
          {
            icon: 'join',
            label: 'Join a family tree file to this one',
            hint: 'From Ancestry, MyHeritage or a relative',
            run: importTree,
          },
          ...(App.undo.length ? ['-', { icon: 'undo', label: 'Undo the last change', run: undo }] : []),
          { text: 'Your family is kept in this browser only. Save a copy so you still have it if the browser is cleared.' },
        ]
      : []),
    '-',
    { icon: 'out', label: 'See the code', hint: 'All of Kinwheel is on GitHub', run: () => window.open(CODE, '_blank', 'noopener') },
  ]);
}
function addMenu() {
  menu(
    $('#addBtn'),
    [
      { icon: 'person', label: 'Add a person', run: () => personForm({}) },
      { icon: 'photo', label: 'Add a photo or scan', run: () => pickFile('image/*', addPictures, true) },
      { icon: 'event', label: 'Add an event', run: () => eventForm(App.sel?.startsWith('person:') ? App.sel.slice(7) : null) },
    ],
    true,
  );
}

/* ---- search ---- */
const bareText = t =>
  (t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
/** What each person can be found by. Family words such as "grandmother" are worked out for close ancestors only in a big tree. */
function searchable() {
  if (App.near) return App.near;
  const { ix, data } = App,
    close = data.people.length < 600 ? null : new Set(ancestorSlots(ix, data.rootId, 6, false).map(s => s.id));
  return (App.near = data.people.map(p => [
    p,
    bareText([p.given, p.surname, p.known, p.shown, p.title, yearsText(p), p.birth?.place].join(' ')),
    !close || close.has(p.id) ? bareText(relation(ix, data.rootId, p.id)) : '',
  ]));
}
function searchAll(q) {
  const { ix, data } = App,
    want = bareText(q).split(/\s+/).filter(Boolean),
    hit = t => {
      const s = bareText(t);
      return want.every(w => s.includes(w));
    },
    out = [];
  for (const [p, facts, kin] of searchable())
    if (want.every(w => facts.includes(w) || (q.length > 2 && kin.includes(w)))) {
      out.push({
        title: birthName(p),
        sub: [relation(ix, data.rootId, p.id) || 'In the middle', yearsText(p)].filter(Boolean).join(', '),
        line: lineOf(ix, data.rootId, p.id),
        person: p,
        run: () => go(App.view === 'places' ? 'tree' : App.view, 'person:' + p.id),
      });
      if (out.length > (q ? 40 : 7)) break;
    }
  if (!q) return out.slice(0, 8);
  for (const p of placeIndex().found)
    if (hit(p.name)) out.push({ title: p.name, sub: 'Place', run: () => go('places', 'place:' + p.key) });
  for (const d of allDocs())
    if (hit([d.title, d.caption, d.text].join(' ')))
      out.push({ title: d.title, sub: 'Picture', run: () => go('documents', 'doc:' + d.id) });
  for (const c of data.story?.chapters || [])
    if (
      hit(
        c.title +
          ' ' +
          c.body
            .filter(b => typeof b === 'string')
            .join(' ')
            .replace(/\[\[[^|\]]+\||\]\]|\[\^[\w-]+\]/g, ''),
      )
    )
      out.push({
        title: c.title,
        sub: 'In the story',
        run: () => {
          go('story');
          setTimeout(() => $('#ch-' + c.id)?.scrollIntoView(), 60);
        },
      });
  return out.slice(0, 40);
}
function openSearch() {
  dialog('finder', (close, d) => {
    d.dataset.light = '1';
    d.setAttribute('aria-label', 'Search');
    const box = el('input', {
        type: 'search',
        placeholder: 'Search people and places',
        'aria-label': 'Search',
        role: 'combobox',
        'aria-expanded': 'true',
        'aria-controls': 'found',
        autocomplete: 'off',
      }),
      list = el('ul', { id: 'found', role: 'listbox', 'aria-label': 'Results' });
    let items = [],
      at = 0;
    const pick = i => {
      const r = items[i];
      if (r) {
        close();
        r.run();
      }
    };
    const mark = () => {
      [...list.children].forEach((c, i) => c.setAttribute('aria-selected', String(i === at)));
      const c = list.children[at];
      if (items.length) {
        box.setAttribute('aria-activedescendant', c.id);
        c.scrollIntoView({ block: 'nearest' });
      } else box.removeAttribute('aria-activedescendant');
    };
    const draw = () => {
      items = searchAll(box.value.trim());
      at = 0;
      list.replaceChildren(
        ...(items.length
          ? items.map((r, i) =>
              el(
                'li',
                {
                  role: 'option',
                  id: 'hit-' + i,
                  onclick: () => pick(i),
                  onpointermove: () => {
                    if (at !== i) {
                      at = i;
                      mark();
                    }
                  },
                },
                r.person ? badge(r.person, r.line, true, r.person.id === App.data.rootId) : null,
                el('span', {}, el('b', {}, r.title), el('small', {}, r.sub)),
              ),
            )
          : [el('li', { class: 'empty' }, 'Nothing matches. Try a surname, a year or a town.')]),
      );
      mark();
    };
    box.addEventListener('input', draw);
    box.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (items.length) {
          at = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          mark();
        }
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        pick(at);
      }
    });
    draw();
    setTimeout(() => box.focus());
    return [box, list];
  });
}

/* ---- start ---- */
/** A saved copy opens on its own family, with any changes made to it in this browser since. */
async function openCopy(inside) {
  const kept = await Store.get(inside.fileId),
    newer = kept?.edited && kept.savedAt > inside.savedAt;
  if (newer) setData(kept);
  route();
  if (kept?.edited && kept.savedAt < inside.savedAt)
    say('This file is newer than the changes saved in this browser.', 'Use my changes', () => {
      App.undo.push(App.data);
      setData(kept);
      drawTools();
      route();
    });
}
/** Straight back to the family that was open last, or the welcome on Ada's family. */
async function openLast() {
  const kept = Families.last && (await Store.get(Families.last));
  if (kept?.people?.length) {
    setData(kept);
    return route();
  }
  if (location.hash.length > 1 && location.hash !== '#tree') return route();
  Start.welcome();
  route();
  if (!Families.seen) {
    Families.change(f => {
      f.seen = true;
    });
    Start.play(7);
  }
}

async function start() {
  const mac = /Mac|iP(hone|ad)/.test(navigator.platform);
  $('#searchBtn').classList.add('search');
  $('#searchBtn').setAttribute('aria-label', 'Search');
  $('#shareBtn').replaceChildren(icon('share'), el('span', {}, 'Share'));
  $('#shareBtn').setAttribute('aria-label', 'Share'); // the word itself is hidden on a phone
  $('#searchBtn').append(icon('search'), el('span', {}, 'Search'), el('kbd', { 'aria-hidden': 'true' }, mac ? '⌘K' : 'Ctrl K'));
  $('#addBtn').append(icon('plus'));
  $('#tabs').append(...Object.entries(VIEWS).map(([k, [label]]) => el('a', { href: '#' + k, 'data-view': k }, label)));
  const inside = readJson('family-data');
  App.copy = Boolean(inside);
  if (App.example) App.example.example = true;
  setData(inside || App.example);
  for (const [k, [, v]] of Object.entries(VIEWS)) v.mount($('#view-' + k));
  $('#menuBtn').addEventListener('click', mainMenu);
  $('#addBtn').addEventListener('click', addMenu);
  $('#searchBtn').addEventListener('click', openSearch);
  $('#shareBtn').addEventListener('click', () => Share.open());
  $('#startBtn').addEventListener('click', () => Start.open());
  Start.mount();
  addEventListener('hashchange', route);
  addEventListener('keydown', e => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName),
      busy = $('dialog[open]');
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (!busy) openSearch();
      return;
    }
    if (typing || busy || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '/') {
      e.preventDefault();
      openSearch();
    }
    if (e.key === 'Escape' && App.sel) closeSel();
    const z = App.view === 'tree' && App.layout !== 'branches' ? Tree : App.view === 'places' ? Places : null;
    if (z && (e.key === '+' || e.key === '=')) z.zoom.step(1.5);
    if (z && e.key === '-') z.zoom.step(1 / 1.5);
    if (z && e.key === '0') z.fit();
  });
  let resizing,
    size = innerWidth + 'x' + innerHeight;
  addEventListener('resize', () => {
    clearTimeout(resizing);
    resizing = setTimeout(() => {
      const now = innerWidth + 'x' + innerHeight;
      if (now === size) return;
      size = now;
      Start.measure();
      coverButtons();
      App.stale.add('tree').add('places');
      if (App.view === 'tree' || App.view === 'places') {
        App.stale.delete(App.view);
        VIEWS[App.view][1].draw();
      }
    }, 120);
  });
  await Promise.race([
    Promise.all([
      document.fonts.load(NAME_FONT.replace('100px', '20px')),
      document.fonts.load(UI_FONT.replace('100px', '20px')),
    ]).catch(() => {}),
    new Promise(r => setTimeout(r, 1500)),
  ]);
  await Promise.race([Families.load(), new Promise(r => setTimeout(r, 1200))]);
  App.copy ? await openCopy(inside) : await openLast();
  // somebody still here after ten seconds may want their own family, and with the towns loaded all of it works with the wifi off
  if (!App.copy) setTimeout(placesReady, 10000);
}
start().finally(() => document.body.removeAttribute('data-loading'));
