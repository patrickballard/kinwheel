// The first screen, opening a family tree file, starting from a few names, and the families kept in this browser.

Object.assign(ICONS, { tick: 'M5 12.5l4.500 4.500L19 7.500', more: 'M9 5l7 7-7 7', share: 'M12 15V4M8 8l4-4 4 4M6 12v8h12v-8' });

/* ---- the families kept in this browser: a small list, so opening the menu never loads every tree ---- */
const Families = {
  KEY: 'kinwheel:families',
  list: [],
  last: null,
  seen: false,
  work: Promise.resolve(),
  async load() {
    const kept = await Store.get(this.KEY);
    if (kept) Object.assign(this, { list: kept.list || [], last: kept.last || null, seen: Boolean(kept.seen) });
  },
  /** One change at a time, each starting from what is stored, so two open pages don't undo each other. */
  change(fn) {
    return (this.work = this.work.then(async () => {
      await this.load();
      fn(this);
      return Store.set(this.KEY, { list: this.list, last: this.last, seen: this.seen });
    }));
  },
  note(d) {
    if (d.example)
      return this.change(f => {
        f.last = null;
      });
    return this.change(f => {
      const row = { fileId: d.fileId, title: d.title, people: d.people.length },
        at = f.list.findIndex(x => x.fileId === d.fileId);
      at < 0 ? f.list.push(row) : (f.list[at] = row);
      f.last = d.fileId;
    });
  },
  async show(fileId) {
    const d = fileId ? await Store.get(fileId) : App.example;
    if (!d) return say('That family isn’t in this browser any more.');
    showFamily(d);
    this.note(d);
  },
  async rename(fileId, title) {
    if (App.data.fileId === fileId)
      return commit(
        n => {
          n.title = title;
        },
        'Renamed.',
        true,
      );
    const d = await Store.get(fileId);
    if (!d) return;
    d.title = title;
    await Store.set(fileId, d);
    await this.change(f => {
      const row = f.list.find(x => x.fileId === fileId);
      if (row) row.title = title;
    });
  },
  async remove(fileId) {
    await Store.drop(fileId);
    await this.change(f => {
      f.list = f.list.filter(x => x.fileId !== fileId);
      if (f.last === fileId) f.last = null;
    });
    if (App.data.fileId !== fileId) return;
    this.list.length ? await this.show(this.list.at(-1).fileId) : App.example ? await this.show(null) : null;
  },
};

/** Swaps the family on screen without touching what is stored. */
function showFamily(d) {
  Tree.stop();
  App.undo = [];
  App.gens = null;
  App.sel = null;
  Start.leave(false);
  setData(d);
  history.replaceState(null, '', '#tree');
  App.view = null;
  route();
  drawTools();
}

/** Puts a new family on screen and keeps it in this browser. */
async function openTree({ people, title, rootId, sources = [], documents = [], places = {}, story }) {
  const data = {
    format: 'kinwheel/1',
    title: title || 'My family',
    fileId: 'tree-' + newId().slice(2),
    rootId: rootId || people[0].id,
    savedAt: new Date().toISOString(),
    edited: true,
    sources,
    people,
    documents,
    places,
    ...(story ? { story } : {}),
  };
  showFamily(data);
  const kept = await Store.set(data.fileId, data);
  if (kept) await Families.note(data);
  else say('Opened, but this browser can’t keep it. Save a copy before you close the page.', 'Save a copy', saveCopy);
  return kept;
}

const tally = n => count(n, 'person', 'people');

/* ---- reading whatever file somebody has ---- */
const TREE_FILE = /\.(ged|gedcom|gdz|zip|gz|json|html?)$/i,
  // phones grey out endings they don't know, so there every file can be chosen
  TREE_ACCEPT = TOUCH ? '' : '.ged,.gedcom,.gdz,.zip,.gz,.json,.html,.htm,text/plain';
const TreeFile = {
  async read(file) {
    const got = await readFamilyFile(new Uint8Array(await file.arrayBuffer()), file.name);
    if (!got.people?.length) throw new Error('That file has no people in it.');
    return {
      warnings: [],
      ...got,
      title:
        got.title ||
        file.name
          .replace(/^.*[\\/]/, '')
          .replace(/\.\w+$/, '')
          .replace(/[_-]+/g, ' '),
    };
  },
  /** Reads a file and hands it on, or explains kindly why not. Only messages written for people are shown. */
  async take(file, use) {
    const wait = dialog('waiting', () => [el('p', { role: 'status' }, 'Reading the file.')]);
    wait.addEventListener('cancel', e => e.preventDefault());
    await new Promise(r => setTimeout(r, 40));
    let got;
    try {
      got = await this.read(file);
    } catch (e) {
      console.info(e);
      wait.close();
      return Start.sorry(e?.name === 'Error' && e.message ? e.message : 'Something in that file couldn’t be read.', use);
    }
    wait.close();
    use(got, file);
  },
};

const MADE_OF = [
  ['c', 'You, in the middle', 'c', ''],
  ['f', 'Your father', 'c', 'M'],
  ['m', 'Your mother', 'c', 'F'],
  ['ff', 'His father', 'f', 'M'],
  ['fm', 'His mother', 'f', 'F'],
  ['mf', 'Her father', 'm', 'M'],
  ['mm', 'Her mother', 'm', 'F'],
];
const EXPORT_HELP = [
  [
    'Ancestry',
    [
      'Open your tree on the Ancestry website.',
      'In the bar on the left, choose More (three dots), then Tree Settings.',
      'Choose Export tree, then Export, and wait until the button stops spinning.',
      'Choose Download your GEDCOM file. It comes inside a zip file, and you can open that here as it is.',
    ],
    'Only the tree’s owner can do this. You don’t need a paid membership.',
  ],
  [
    'MyHeritage',
    [
      'On the MyHeritage website, point at Family tree and choose Manage trees.',
      'Next to your tree, choose Export to GEDCOM.',
      'Leave photos out if it asks, choose Begin the export, and save the file when it’s ready.',
    ],
  ],
  [
    'Findmypast',
    [
      'Choose Family tree, then View all trees.',
      'Next to your tree, choose the Export tree icon. It sits between the settings and the bin.',
      'When it finishes, download the file.',
    ],
  ],
  [
    'FamilySearch',
    null,
    'FamilySearch can’t save this file itself. Its help pages say to use a partner program that copies your tree from FamilySearch, then save a .ged file from that program.',
  ],
  [
    'Geni',
    ['Sign in to Geni and go to geni.com/gedcom.', 'Choose the GEDCOM Export page and follow the steps.'],
    'Geni limits the file by how many people you added yourself.',
  ],
  [
    'Something else',
    null,
    'Look for Export in the File menu or the tree’s settings, and pick GEDCOM. That is the name most programs use for a .ged file.',
  ],
];

const Start = {
  on: false,
  mount() {
    this.box = $('#welcome');
    let hide;
    const over = el(
      'div',
      { class: 'letgo', popover: 'manual', 'aria-hidden': 'true' },
      el(
        'div',
        {},
        $('.nameplate .mark').cloneNode(true),
        el('b', {}, 'Let go to open it'),
        el('span', {}, `It stays on this ${DEVICE}.`),
      ),
    );
    document.body.append(over);
    const files = e => [...(e.dataTransfer?.types || [])].includes('Files'),
      cover = on => {
        try {
          on ? over.matches(':popover-open') || over.showPopover() : over.hidePopover();
        } catch {
          over.classList.toggle('on', on);
        }
      };
    addEventListener(
      'dragover',
      e => {
        if (!files(e)) return;
        e.preventDefault();
        placesReady(); // the towns for the map, so nothing more is needed once the file is open
        clearTimeout(hide);
        hide = setTimeout(() => cover(false), 180);
        if (App.view !== 'documents') cover(true);
      },
      true,
    );
    addEventListener(
      'drop',
      e => {
        if (!files(e)) return;
        e.preventDefault();
        cover(false);
        const all = [...e.dataTransfer.files],
          tree = all.find(f => TREE_FILE.test(f.name)),
          pictures = all.filter(f => f.type.startsWith('image/'));
        if (tree || !pictures.length) {
          e.stopPropagation();
          if (all[0]) this.file(tree || all[0]);
        } else if (App.view !== 'documents') addPictures(pictures);
      },
      true,
    );
  },

  /* ---- the first ten seconds ---- */
  welcome() {
    const lead = $('.nameplate .mark').cloneNode(true);
    this.box.replaceChildren(
      el(
        'div',
        { class: 'welcome-words' },
        el('h1', { id: 'welcomeName' }, lead, 'Kinwheel'),
        el('p', { class: 'promise' }, 'Your whole family in one wheel.'),
        el(
          'p',
          { class: 'explain' },
          'You go in the middle. Each ring out is a generation further back, and each colour is one grandparent’s side. ',
          el(
            'span',
            {},
            `This one is Ada Lovelace’s: ${tally(App.data.people.length)} over ${deepest(App.ix, App.data.rootId) + 1} generations.`,
          ),
        ),
        el(
          'div',
          { class: 'welcome-do' },
          el('button', { type: 'button', class: 'btn solid big', onclick: () => this.open() }, 'Make yours'),
          el(
            'button',
            {
              type: 'button',
              class: 'btn big',
              onclick: () => {
                this.leave();
                $('#main').focus({ preventScroll: true });
              },
            },
            'Look round Ada’s family',
          ),
        ),
        el('p', { class: 'free' }, `Free. No account. Nothing leaves your ${DEVICE}. `, outLink(CODE, 'See the code')),
      ),
    );
    this.box.hidden = false;
    this.on = true;
    document.body.toggleAttribute('data-welcome', true);
    this.measure();
  },
  /** Tells the wheel how much space the words take: beside them on a wide window, below them on a tall one. */
  measure() {
    if (!this.on) return;
    const r = this.box.firstChild.getBoundingClientRect(),
      above = innerWidth <= 1100 && innerHeight > innerWidth;
    App.room = above ? { l: 0, t: Math.ceil(r.bottom) + 6 } : { l: Math.ceil(r.right) + 28, t: 0 };
  },
  leave(refit = true) {
    if (!this.on) return;
    this.on = false;
    App.room = { l: 0, t: 0 };
    document.body.removeAttribute('data-welcome');
    this.box.classList.add('going');
    setTimeout(
      () => {
        if (!this.on) {
          this.box.hidden = true;
          this.box.classList.remove('going');
          this.box.replaceChildren();
        }
      },
      REDUCED.matches ? 0 : 260,
    );
    if (!refit || App.view !== 'tree') return;
    if (isSmall()) {
      const from = Tree.zoom.t;
      Tree.draw();
      Tree.zoom.set(from);
    } // the tools come back below the wheel, so it is laid out again
    Tree.fit(true);
  },

  /* ---- three ways in ---- */
  open() {
    const offline = el('p', { class: 'offline', hidden: true }, 'It even works with your wifi off.');
    placesReady().then(ready => (offline.hidden = !ready)); // true once the towns for the map are here as well
    dialog('ways', (close, d) => {
      d.setAttribute('aria-labelledby', 'waysTitle');
      d.dataset.light = '1';
      const choose = () =>
        pickFile(TREE_ACCEPT, ([f]) => {
          close();
          this.file(f);
        });
      const steps = ([name, list, note]) =>
        el(
          'details',
          { name: 'getting' },
          el('summary', {}, name, icon('more')),
          el(
            'div',
            {},
            list &&
              el(
                'ol',
                {},
                list.map(t => el('li', {}, t)),
              ),
            note && el('p', {}, note),
          ),
        );
      const way = (title, text, run) =>
        el(
          'button',
          {
            type: 'button',
            class: 'way',
            onclick: () => {
              close();
              run();
            },
          },
          el('span', {}, el('b', {}, title), el('span', {}, text)),
          icon('more'),
        );
      return [
        el(
          'div',
          { class: 'ways-top' },
          el('h2', { id: 'waysTitle' }, 'Make yours'),
          el('button', { type: 'button', class: 'btn square quiet', 'aria-label': 'Close', onclick: close }, icon('close')),
        ),
        el(
          'button',
          { type: 'button', class: 'dropfile', onclick: choose },
          icon('file'),
          el('b', {}, 'Open a family tree file'),
          el(
            'span',
            {},
            isSmall()
              ? 'A .ged file, a Kinwheel file or a page saved from Kinwheel.'
              : 'Drop it anywhere on this page, or press here to choose it. A .ged file, a Kinwheel file or a page saved from Kinwheel.',
          ),
        ),
        offline,
        el('div', { class: 'getting' }, el('h3', {}, 'How to get your file from'), EXPORT_HELP.map(steps)),
        el(
          'div',
          { class: 'ways-other' },
          way('Start with names', 'You, your parents and grandparents. Two minutes.', () => this.names()),
          way('Ask your AI to look', 'Kinwheel writes the request. You check what comes back.', () => this.find()),
        ),
      ];
    });
  },
  sorry(message, use) {
    dialog('', close =>
      el(
        'div',
        { class: 'form' },
        el('h2', {}, 'That file didn’t open'),
        el('p', {}, message),
        el('p', { style: { 'margin-top': '10px' } }, 'Nothing has changed.'),
        el(
          'div',
          { class: 'actions' },
          el('button', { type: 'button', class: 'btn', onclick: close }, 'Close'),
          el(
            'button',
            {
              type: 'button',
              class: 'btn solid',
              onclick: () =>
                pickFile(TREE_ACCEPT, ([f]) => {
                  close();
                  TreeFile.take(f, use);
                }),
            },
            'Choose another file',
          ),
        ),
      ),
    );
  },
  /** Ada's family can't be changed, so anything that would change it leads here. */
  offer() {
    dialog('', close =>
      el(
        'div',
        { class: 'form' },
        el('h2', {}, 'This is Ada’s family'),
        el('p', {}, 'It’s only here to look round. Make your own to add people, photos and notes.'),
        el(
          'div',
          { class: 'actions' },
          el('button', { type: 'button', class: 'btn', onclick: close }, 'Keep looking'),
          el(
            'button',
            {
              type: 'button',
              class: 'btn solid',
              onclick: () => {
                close();
                this.open();
              },
            },
            'Make yours',
          ),
        ),
      ),
    );
  },
  async find() {
    if (App.data.example) {
      const last = Families.list.at(-1);
      if (!last) return this.names(() => openSel('find'));
      await Families.show(last.fileId);
    }
    if (App.view !== 'tree') go('tree', 'find');
    else openSel('find');
  },

  /* ---- after opening a file: who goes in the middle ---- */
  file(file) {
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    TreeFile.take(file, got =>
      got.kind === 'kinwheel' && got.people.some(p => p.id === got.rootId) ? this.land(got, got.rootId) : this.middle(got),
    );
  },
  middle(got) {
    const ix = makeIndex(got),
      first = guessRoot(got.people);
    let id = ix.get(first) ? first : got.people[0].id;
    dialog('middle', (close, d) => {
      d.setAttribute('aria-labelledby', 'middleTitle');
      const card = el('div', { class: 'chosen', 'aria-live': 'polite' }),
        use = el('button', {
          type: 'button',
          class: 'btn solid big',
          onclick: () => {
            close();
            this.land(got, id);
          },
        });
      const draw = () => {
        const p = ix.get(id),
          up = deepest(ix, id);
        card.replaceChildren(
          $('.nameplate .mark').cloneNode(true),
          el(
            'div',
            {},
            el('b', {}, birthName(p)),
            el(
              'span',
              {},
              [yearsText(p), up ? `${count(up, 'generation')} above them` : 'nobody recorded above them']
                .filter(Boolean)
                .join(', '),
            ),
          ),
        );
        use.textContent = `Put ${firstName(p)} in the middle`;
      };
      const other = personPicker({
        people: got.people,
        ix,
        label: 'Or pick somebody else',
        placeholder: 'Type a name',
        onpick: v => {
          id = v;
          draw();
        },
        more: p => {
          const up = deepest(ix, p.id);
          return up ? `${count(up, 'generation')} above` : 'nobody above';
        },
      });
      draw();
      if (!TOUCH) setTimeout(() => use.focus());
      return el(
        'div',
        { class: 'form' },
        el('h2', { id: 'middleTitle' }, 'Who goes in the middle?'),
        el('p', {}, `Your file has ${tally(got.people.length)}. The wheel shows everybody this person comes from.`),
        card,
        el('div', { class: 'pickline' }, use),
        other.box,
        !App.data.example &&
          el(
            'p',
            { class: 'joinline' },
            `Is this the same family as ${App.data.title}? `,
            el(
              'button',
              {
                type: 'button',
                class: 'aslink',
                onclick: () => {
                  close();
                  joinForm(got, got.title);
                },
              },
              'Join it to that one',
            ),
          ),
      );
    });
  },
  async land(got, rootId) {
    const root = got.people.find(p => p.id === rootId),
      title = got.kind === 'kinwheel' && got.title ? got.title : `${possessive(birthName(root))} family`;
    const kept = await openTree({ ...got, title, rootId }),
      { fileId } = App.data;
    if (!kept) return;
    const size = `${tally(got.people.length)} over ${count(deepest(App.ix, rootId) + 1, 'generation')}`,
      line = `${size}. Nothing left your ${DEVICE}.`,
      notes = got.warnings || [];
    await this.play(6); // said afterwards, because on many screens the message covers the year bar
    if (App.data.fileId !== fileId) return; // another family has been opened meanwhile
    notes.length
      ? say(line, notes.length === 1 ? 'See a note' : `See ${notes.length} notes`, () => this.notes(notes))
      : say(line);
  },
  notes(list) {
    dialog('', close =>
      el(
        'div',
        { class: 'form' },
        el('h2', {}, 'Worth knowing about this file'),
        el('p', {}, 'Everything else was read as it was.'),
        el(
          'ul',
          { class: 'ask' },
          list.slice(0, 60).map(t => el('li', {}, t)),
        ),
        el('div', { class: 'actions' }, el('button', { type: 'button', class: 'btn solid', onclick: close }, 'Done')),
      ),
    );
  },
  play(seconds) {
    if (App.view === 'tree' && App.layout === 'wheel' && !REDUCED.matches) return Tree.play({ seconds });
  },

  /* ---- a few names, laid out as they sit in the family ---- */
  names(after) {
    dialog('sevens', (close, d) => {
      d.setAttribute('aria-labelledby', 'sevensTitle');
      const warn = el('p', { class: 'bad', role: 'alert' }),
        box = {};
      const card = ([key, label, , sex], i) => {
        const name = textBox('', { 'aria-label': `${label}: name`, placeholder: i ? 'Name' : 'First and last name' }),
          year = textBox('', { inputmode: 'numeric', 'aria-label': `${label}: year of birth`, placeholder: 'Born' });
        box[key] = { name, year, label, sex };
        return el(
          'div',
          {
            class: 'seven',
            'data-who': key,
            style: key === 'c' ? {} : lineStyle({ f: 0, m: 2, ff: 0, fm: 1, mf: 2, mm: 3 }[key]),
          },
          el('span', { 'aria-hidden': 'true' }, label),
          el('div', {}, name, year),
        );
      };
      const make = () => {
        warn.textContent = '';
        for (const b of Object.values(box)) [b.name, b.year].forEach(i => i.removeAttribute('aria-invalid'));
        const stop = (input, text) => {
          warn.textContent = text;
          input.setAttribute('aria-invalid', 'true');
          input.focus();
        };
        if (!box.c.name.value.trim()) return stop(box.c.name, 'Put one name in the middle to begin. The rest can wait.');
        for (const b of Object.values(box))
          if (b.year.value.trim() && !parseDate(b.year.value))
            return stop(b.year, 'That year can’t be read. Use four numbers, like 1948.');
        for (const [key, , child] of MADE_OF) {
          const y = yearOf(box[key].year.value),
            kid = yearOf(box[child].year.value);
          if (key !== 'c' && y && kid && y > kid - 12)
            return stop(
              box[key].year,
              `${box[key].label} can’t have been born in ${y} if their child was born in ${kid}. Check the two years.`,
            );
        }
        const people = this.seven(box);
        close();
        openTree({ people, title: `${possessive(birthName(people[0]))} family`, rootId: people[0].id }).then(kept => {
          if (after) return after();
          if (kept)
            say(
              people.length < 7
                ? `Press an empty place to fill it in. Nothing left your ${DEVICE}.`
                : `Press anybody to add more about them. Nothing left your ${DEVICE}.`,
            );
        });
      };
      setTimeout(() => box.c.name.focus());
      return el(
        'form',
        {
          class: 'form',
          novalidate: true,
          onsubmit: e => {
            e.preventDefault();
            make();
          },
        },
        el('h2', { id: 'sevensTitle' }, after ? 'First, a few names' : 'Start with names'),
        el(
          'p',
          {},
          after
            ? 'Your AI needs somebody to start from. Fill in what you know and use the surname each person was born with.'
            : 'Only one name is needed. Use the surname each person was born with.',
        ),
        el('div', { class: 'sevens' }, MADE_OF.map(card)),
        warn,
        el(
          'div',
          { class: 'actions' },
          el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'),
          el('button', { type: 'submit', class: 'btn solid' }, after ? 'Next' : 'Make the wheel'),
        ),
      );
    });
  },
  /** Turns the seven boxes into people. A blank parent is kept without a name when a grandparent was given. */
  seven(box) {
    const ids = {},
      has = k => box[k].name.value.trim() || box[k].year.value.trim(),
      need = {
        c: true,
        f: has('f') || has('ff') || has('fm'),
        m: has('m') || has('mf') || has('mm'),
        ff: has('ff'),
        fm: has('fm'),
        mf: has('mf'),
        mm: has('mm'),
      };
    for (const k of Object.keys(need)) if (need[k]) ids[k] = newId();
    return MADE_OF.filter(([k]) => ids[k]).map(([k, , , sex]) => {
      const words = box[k].name.value.trim().split(/\s+/).filter(Boolean);
      let cut = words.length > 1 ? words.length - 1 : words.length;
      while (cut > 1 && /^(de|del|della|der|den|di|da|du|la|le|van|von|ten|ter|st\.?)$/i.test(words[cut - 1])) cut--;
      const up = k === 'c' ? ['f', 'm'] : k.length === 1 ? [k + 'f', k + 'm'] : [],
        year = box[k].year.value.trim(),
        partner = k === 'f' ? 'm' : k === 'ff' ? 'fm' : k === 'mf' ? 'mm' : null;
      return {
        id: ids[k],
        given: words.slice(0, cut).join(' '),
        surname: words.slice(cut).join(' '),
        known: '',
        sex,
        living: null,
        parents: [ids[up[0]] || null, ids[up[1]] || null],
        partners: partner && ids[partner] ? [{ id: ids[partner] }] : [],
        events: [],
        notes: '',
        ...(year ? { birth: { date: fmtDate(year), place: '' } } : {}),
      };
    });
  },

  /* ---- renaming and removing ---- */
  manage() {
    dialog('', (close, d) => {
      d.setAttribute('aria-labelledby', 'formTitle');
      const rows = el('ul', { class: 'families' });
      const row = f => {
        const li = el('li');
        const plainRow = () =>
          li.replaceChildren(
            el('span', {}, el('b', {}, f.title), el('small', {}, count(f.people, 'person', 'people'))),
            el('button', { type: 'button', class: 'btn', 'aria-label': `Rename ${f.title}`, onclick: rename }, 'Rename'),
            el('button', { type: 'button', class: 'btn', 'aria-label': `Remove ${f.title}`, onclick: sure }, 'Remove'),
          );
        const rename = () => {
          const box = textBox(f.title, { 'aria-label': 'Name of this family' }),
            save = async () => {
              const t = box.value.trim();
              if (t && t !== f.title) {
                f.title = t;
                await Families.rename(f.fileId, t);
              }
              plainRow();
            };
          box.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              save();
            }
          });
          li.replaceChildren(box, el('button', { type: 'button', class: 'btn solid', onclick: save }, 'Save'));
          box.select();
        };
        const sure = () => {
          li.replaceChildren(
            el('p', {}, `Remove ${f.title} from this browser? If you haven’t saved a copy, it will be gone for good.`),
            el(
              'div',
              { class: 'row' },
              el('button', { type: 'button', class: 'btn', onclick: plainRow }, 'Keep it'),
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn danger',
                  onclick: async () => {
                    await Families.remove(f.fileId);
                    say(`Removed ${f.title}.`);
                    Families.list.length ? li.remove() : close();
                  },
                },
                'Remove it',
              ),
            ),
          );
          $('.btn', li).focus();
        };
        plainRow();
        return li;
      };
      rows.append(...Families.list.map(row));
      return el(
        'div',
        { class: 'form' },
        el('h2', { id: 'formTitle' }, 'Families in this browser'),
        el('p', {}, `They’re kept on this ${DEVICE} only.`),
        rows,
        el('div', { class: 'actions' }, el('button', { type: 'button', class: 'btn solid', onclick: close }, 'Done')),
      );
    });
  },
};
